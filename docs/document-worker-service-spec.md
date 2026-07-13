# Document Worker Service — Build Spec

## 0. Purpose of this document

You (the implementing agent) are building a new, standalone Python service called
the **document worker**. It is the ingestion/processing backend for a "chat with
your documents" feature being added to Axion, a learning-canvas product (FastAPI +
SQLAlchemy + Alembic backend, Next.js frontend, tldraw-based canvas, Postgres).

This spec is self-contained: it gives you the product decisions already made, the
shared database contract you must honor, the full pipeline you must implement, the
module layout, config, and acceptance criteria. Where a detail was intentionally
left open (e.g. exact LiteParse API), it's called out explicitly — verify against
current docs rather than guessing.

**Read this whole document before writing code.** Section 2 (scope) and Section 3
(shared schema contract) constrain everything else.

## 1. Product context (already decided, do not re-litigate)

- Users can already upload PDF/Markdown/plain-text files onto the canvas as
  blocks (existing feature, Cloudinary-backed storage, see
  `backend/app/core/storage.py` and `docs/backend.md`).
- New feature: users can upload documents **directly in chat** and ask questions
  about them. This requires a RAG pipeline.
- Documents are parsed locally first (not fed to the LLM raw) using **LiteParse**
  (LlamaIndex's local/offline parser), then chunked and embedded for retrieval.
  LiteParse runs with no external API calls — this is a hard requirement, not a
  preference: parsing must not send user document bytes to a third-party service.
- Documents are a **user-wide library**: parsed/embedded once per user, reusable
  across any canvas or chat that user owns. A chat only stores *attachment*
  references to library documents, never copies of parsed text or vectors.
- Uploading the same file twice must not re-parse/re-embed it. Dedup is scoped
  **per user** (not globally across users) — this was a deliberate choice for
  privacy and deletion-safety: if two unrelated users happen to upload
  byte-identical files, we do not want one user's deletion to affect another
  user's copy, and we do not want to build the cross-user ACL/consent story
  right now. Do not implement global dedup.
- Query routing (deciding whether a chat turn needs retrieval at all), hybrid
  retrieval, reranking, citations, and hierarchical-summary-based whole-document
  answers are **Axion backend** responsibilities, not this service's. See
  Section 2.
- Architecture split already agreed:
  - **Axion backend** — auth, document-library metadata, chat attachments,
    retrieval decisions, citations, user-facing APIs. Enqueues ingestion work
    and reads ready chunks/vectors/summaries.
  - **Document worker (this service)** — downloads uploaded bytes, verifies
    hashes, runs LiteParse, normalizes to Markdown, chunks, embeds, computes
    hierarchical summaries, writes it all back to shared Postgres. Retries
    failures, runs independently scalable from the API.
  - **Shared Postgres (+ pgvector) and Cloudinary** — originals in Cloudinary,
    everything else (parsed content, chunks, vectors, summaries, job state) in
    the same Docker Postgres instance the Axion backend already uses (not the
    Neon/Drizzle auth database — see `CLAUDE.md`'s "Two separate databases"
    note). This is a genuinely shared database, not two databases synced over
    HTTP.

## 2. Scope

### In scope (this service)
- Polling/claiming ingestion jobs from a shared Postgres table.
- Downloading original file bytes (via the Cloudinary URL the backend already
  uploaded) and verifying content hash.
- Running LiteParse locally to get Markdown + page/structure metadata.
- Structure-aware chunking with token-bounded overlap.
- Embedding chunks (batched, via LangChain's Google embeddings integration —
  see Section 6.4).
- Hierarchical summarization (chunk/section groupings → section summaries →
  document summary) so whole-document questions don't require top-k retrieval.
- Per-user content-hash dedup at the document level; content-hash based
  idempotent resume at the chunk level.
- Writing all derived state (parsed content, status, chunks, vectors,
  summaries) directly to the shared Postgres tables defined in Section 3.
- Retry/backoff, stuck-job recovery, resource limits against hostile/malformed
  files, structured logging/metrics, health checks, Docker packaging.

### Out of scope (do not build these here — Axion backend's job)
- The document-library REST API (list/upload/delete/attach-to-chat endpoints).
- The `/upload` → `document_assets` row creation + Cloudinary upload
  transaction that enqueues a job (backend enqueues; you consume).
- Query-time retrieval-or-not classification, query rewriting, hybrid
  vector+lexical search, reranking, citation formatting, prompt assembly.
- Chat UI, `/attach` and `/docs` slash commands, document library panel.
- Any user-facing HTTP API beyond this service's own `/health` (and optional
  `/metrics`).

If something you need to do your job (e.g. an index or column) doesn't exist
yet in the shared schema, say so in your PR/handoff notes rather than
silently inventing a divergent schema — Section 3 is a contract, not a
suggestion, because the Axion backend reads these exact tables.

## 3. Shared schema contract

The Docker Postgres instance is shared with the Axion backend
(`backend/app/core/database.py`; `DATABASE_URL` in `backend/.env`, **not** the
Neon URL). Table/column ownership below tells you who writes what. **Schema
migrations for these tables are owned by the Axion backend's Alembic setup**
(mirroring how `video_generation_jobs` and `chat_sessions`/`chat_messages`
were added — see `backend/app/models/video_job.py` and
`backend/app/migrations/versions/`). This service does **not** run its own
migrations. Bring your own SQLAlchemy models that mirror this schema for
querying, and at startup run a schema sanity check (see Section 8) that fails
fast with a clear error if expected tables/columns are missing, rather than
silently limping along.

Flag explicitly in your handoff: the Postgres server must have the `pgvector`
extension available (`CREATE EXTENSION IF NOT EXISTS vector;`) before this
schema can be migrated in. Confirm with whoever owns the Postgres deployment
whether the current image supports it (e.g. `pgvector/pgvector:pg16`); this is
outside this service's control.

### `document_assets` (backend-owned row lifecycle; **you update status/content columns**)

User-wide library entry. One row per unique `(user_id, content_hash)`.

| column | type | notes |
|---|---|---|
| `id` | UUID PK | |
| `user_id` | String | denormalized JWT `sub`, no FK — matches `Canvas`/`Block` convention |
| `filename` | String | original filename as uploaded |
| `content_hash` | String(64) | sha256 hex of raw bytes |
| `byte_size` | BigInteger | |
| `mime_type` | String | detected, not trusted from client |
| `storage_url` | Text | Cloudinary URL of the original (backend writes this) |
| `storage_public_id` | Text | Cloudinary public_id (backend writes this) |
| `page_count` | Integer, nullable | **you** set this after parsing |
| `parsed_markdown` | Text, nullable | **you** set this after parsing. If parsed output exceeds ~2MB, upload it to Cloudinary as a raw resource instead and store the URL in `parsed_markdown_url` (add that column if you take this path) — don't bloat Postgres rows with huge blobs |
| `status` | String(32) | **you own the transitions**: `uploaded` → `queued` → `parsing` → `chunking` → `embedding` → `summarizing` → `ready` \| `failed`. Backend sets `uploaded`, then `queued` when it inserts the job row |
| `status_detail` | Text, nullable | short human-readable progress text, **you** write it |
| `error_message` | Text, nullable | **you** write it on failure; never include raw file content, only a short diagnostic |
| `created_at`, `updated_at` | timestamptz | |

Unique constraint: `(user_id, content_hash)`.

### `document_ingestion_jobs` (fully worker-owned)

Internal queue/attempt-tracking. One row per ingestion attempt lineage for a
document asset (a retried job reuses the same row, incrementing `attempt`).

| column | type | notes |
|---|---|---|
| `id` | UUID PK | |
| `document_asset_id` | UUID FK → `document_assets.id` (CASCADE) | |
| `status` | String(32) | `queued` → `claimed` → `running` → `succeeded` \| `failed` |
| `stage` | String(32), nullable | `downloading`\|`parsing`\|`chunking`\|`embedding`\|`summarizing`\|`done` |
| `attempt` | Integer, default 0 | |
| `max_attempts` | Integer, default 3 | |
| `claimed_by` | String, nullable | worker instance id (hostname + pid), for debugging stuck jobs |
| `claimed_at` | timestamptz, nullable | |
| `heartbeat_at` | timestamptz, nullable | updated periodically while running; used by the stuck-job reaper |
| `next_attempt_at` | timestamptz, nullable | backoff scheduling |
| `error` | Text, nullable | |
| `created_at`, `updated_at` | timestamptz | |

Index: `(status, next_attempt_at)` for efficient claiming.

### `document_chunks` (fully worker-owned)

| column | type | notes |
|---|---|---|
| `id` | UUID PK | |
| `document_asset_id` | UUID FK → `document_assets.id` (CASCADE) | |
| `chunk_index` | Integer | 0-based order within the document |
| `heading_path` | Text, nullable | e.g. `"Chapter 2 > 2.1 Refund Policy"` |
| `page_start`, `page_end` | Integer, nullable | from LiteParse page mapping |
| `content` | Text | the chunk text, what gets embedded and later fed to the LLM |
| `content_hash` | String(64) | sha256 of normalized chunk text — enables idempotent resume, see Section 6 |
| `token_count` | Integer | |
| `embedding` | `vector(EMBEDDING_DIM)` (pgvector) | see Section 7 for dimension |
| `tsv` | `tsvector` GENERATED ALWAYS AS `to_tsvector('english', content)` STORED | for the backend's future hybrid lexical+vector search — you don't query it, just make sure `content` is populated so Postgres can generate it |
| `created_at` | timestamptz | |

Unique: `(document_asset_id, chunk_index)`. Indexes: HNSW (or IVFFlat if the
pgvector version predates HNSW) on `embedding`, GIN on `tsv`.

### `document_summaries` (fully worker-owned)

| column | type | notes |
|---|---|---|
| `id` | UUID PK | |
| `document_asset_id` | UUID FK → `document_assets.id` (CASCADE) | |
| `level` | String(16) | `chunk` \| `section` \| `document` |
| `scope_ref` | Text | for `section`: the heading path; for `document`: literal `"root"`; for `chunk`: the chunk id (only written if a section had to be summarized in two passes — see Section 6) |
| `summary_text` | Text | |
| `token_count` | Integer | |
| `model` | String | the LangChain chat model identifier used (see Section 6.5) |
| `created_at` | timestamptz | |

### `chat_document_attachments` (backend-owned, you never touch this table)

Links a `chat_sessions` row to a `document_assets` row. Mentioned here only so
you understand why `document_assets` must not be deleted out from under an
attachment, and why deleting a document asset should be a backend-side
decision (cascades through this join table), not something this service does.

## 4. Job lifecycle

1. **Enqueue (backend, not you):** after upload + hash check, if
   `(user_id, content_hash)` doesn't exist yet, backend creates a
   `document_assets` row (`status='uploaded'`) and a `document_ingestion_jobs`
   row (`status='queued'`) in one transaction. If the hash already exists for
   that user, backend just creates the `chat_document_attachments` row and
   never enqueues anything — that's the "don't re-embed a duplicate upload"
   path, and it happens entirely on the backend side before you ever see it.

2. **Claim (you):** main loop periodically runs, inside a transaction:
   ```sql
   SELECT * FROM document_ingestion_jobs
   WHERE status = 'queued' AND (next_attempt_at IS NULL OR next_attempt_at <= now())
   ORDER BY created_at
   FOR UPDATE SKIP LOCKED
   LIMIT :batch_size;
   ```
   then set `status='claimed'`, `claimed_by`, `claimed_at`, `heartbeat_at=now()`
   and commit before starting work. `SKIP LOCKED` is what makes horizontal
   scaling of this service safe — multiple worker processes/replicas can poll
   the same table without double-processing a job.

   Plain polling (default a few seconds) is sufficient for v1, per the
   original architecture decision — don't build `LISTEN`/`NOTIFY` pub-sub
   unless latency actually becomes a problem later. Simpler is correct here.

3. **Run pipeline (you):** see Section 6. Update `stage`, `heartbeat_at`, and
   mirror user-facing progress onto `document_assets.status` /
   `status_detail` as you go, in the same transaction as each stage's writes
   so a crash mid-stage never leaves the two tables inconsistent.

4. **Finish (you):** on success, `document_ingestion_jobs.status='succeeded'`,
   `document_assets.status='ready'`. On failure, increment `attempt`; if
   `attempt < max_attempts`, set back to `queued` with a backoff
   `next_attempt_at` (e.g. `now() + 2^attempt minutes`, capped); otherwise
   `status='failed'` on both tables with `error`/`error_message` set.

5. **Stuck-job reaper (you):** a periodic background task requeues jobs stuck
   in `claimed`/`running` whose `heartbeat_at` is older than
   `WORKER_STUCK_JOB_THRESHOLD_SECONDS` — this recovers from a worker process
   crashing mid-job. Respect `max_attempts` the same way as a normal failure.

No HTTP call-back to the Axion backend is needed for status propagation (this
is a deliberate difference from the existing Manim video-job integration,
which is a stateless external render service with no DB access and therefore
has to push status via a signed webhook — see
`backend/app/routers/video_jobs.py` for that pattern). Here, the worker and
backend share the database, so the backend can just read
`document_assets`/`document_ingestion_jobs` directly (e.g. for a
`GET /documents/{id}` polling endpoint on the backend side). Don't build a
webhook path unless a future requirement (e.g. push notification) demands it.

## 5. Non-goals reminder for the pipeline

Do not implement query-time retrieval, reranking, or answer generation in
this service. Do not expose a public "ask a question" endpoint. Your output
is rows in `document_chunks` and `document_summaries` — what the backend does
with them at query time is not your concern.

## 6. Ingestion pipeline stages

### 6.1 Download & verify

- Fetch the original bytes from `document_assets.storage_url`.
- Recompute sha256 and confirm it matches `content_hash`. Mismatch → fail the
  job immediately (don't parse unverified bytes) with a clear `error`.
- Enforce `MAX_DOCUMENT_BYTES` and (once page count is known) `MAX_DOCUMENT_PAGES`
  — reject oversized documents rather than let parsing run unbounded.

### 6.2 Parse (LiteParse)

- Build a small internal adapter/interface, e.g. `ingestion/parser.py` with a
  `Parser` protocol (`parse(path: Path) -> ParsedDocument`), so the actual
  LiteParse call is isolated behind one module. **Verify the real LiteParse
  package name, install method, and API against its current documentation
  when you implement this file** — do not assume method signatures; this spec
  intentionally does not hardcode them because they weren't verified upstream
  when this spec was written.
- `ParsedDocument` (your own internal shape, not LiteParse's): full Markdown
  text, a list of pages with `{page_number, markdown, char_range}`, and an
  optional detected title.
- Run parsing in a subprocess (e.g. `ProcessPoolExecutor`, or an explicit
  subprocess with a hard wall-clock timeout), not inline in the async worker
  loop. User-uploaded files are untrusted input — isolate the parse so a
  crash, hang, or resource-exhaustion attempt (decompression bomb, malformed
  PDF, huge embedded image) can't take down the worker process, and enforce a
  timeout (`WORKER_JOB_TIMEOUT_SECONDS` for the whole job, plus a shorter
  per-stage cap) that kills and fails the job cleanly instead of hanging
  the queue.
- Persist `parsed_markdown` (or `parsed_markdown_url`, see Section 3) and
  `page_count` onto `document_assets`.

### 6.3 Chunk

- Structure-aware first: split on Markdown headings, carrying a
  `heading_path` breadcrumb (e.g. `"H1 > H2"`) for each resulting section.
- Then recursively split each section into token-bounded chunks with overlap
  (`CHUNK_TARGET_TOKENS` / `CHUNK_OVERLAP_TOKENS`, defaults ~600/100 — tune
  once you've picked the embedding model's realistic context needs).
- Map each chunk back to `page_start`/`page_end` using the page `char_range`
  data from parsing.
- Compute `content_hash` per chunk (sha256 of normalized — trimmed,
  whitespace-collapsed — chunk text).
- **Idempotent resume:** before inserting, check which `content_hash`
  values already exist for this `document_asset_id`. If a retried job is
  reprocessing a document that got partway through chunking/embedding last
  time, skip recomputing/re-embedding chunks whose hash is already present
  with a non-null `embedding`. This is what actually saves the compute on
  retry — cross-document chunk reuse (e.g. shared boilerplate between two
  different files) is a possible future optimization, not a v1 requirement;
  don't build it now.
- Upsert rows keyed on `(document_asset_id, chunk_index)`.

### 6.4 Embed

- Embeddings are the **Gemini Embedding 2** model
  (https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/embedding-2).
  Axion does not use `litellm` anywhere — every agent in this codebase is
  built on LangChain/LangGraph directly (see `backend/app/agents/diagram/llm.py`'s
  `_model_from_env`, which picks `ChatAnthropic` / `ChatOpenAI` /
  `ChatGoogleGenerativeAI` by provider prefix). Follow that same convention
  here: use LangChain's Google embeddings integration (`langchain-google-genai`'s
  `GoogleGenerativeAIEmbeddings`, or `langchain-google-vertexai`'s
  `VertexAIEmbeddings` if the Gemini Enterprise Agent Platform requires
  Vertex-style project/location/service-account auth rather than a plain API
  key — check the linked docs page to confirm which surface actually serves
  this model before committing to a package). Mirror the existing
  `google.oauth2.service_account.Credentials.from_service_account_file(...)`
  pattern already used for `ChatGoogleGenerativeAI` in
  `agents/diagram/llm.py` if the embedding client needs the same credentials.
- Wrap the chosen client behind a small adapter (`ingestion/embedder.py`) with
  an `embed(texts: list[str]) -> list[list[float]]` interface, the same way
  Section 6.2 asks you to isolate LiteParse behind an adapter — so a future
  model swap doesn't ripple through the pipeline code.
- Batch requests (don't call once per chunk); retry on rate-limit/5xx with
  backoff.
- `EMBEDDING_DIM` must exactly match Gemini Embedding 2's output dimension —
  this is a pgvector column width, fixed at migration time, so treat a
  mismatch as a fatal startup-time config error, not something to silently
  truncate/pad. Confirm the exact dimension from the linked model docs rather
  than assuming a number.
- Write vectors onto the corresponding `document_chunks.embedding` columns.

### 6.5 Summarize (hierarchical)

Goal: let the backend answer "summarize this document" (or a 300-page
document in general) without doing top-k retrieval over arbitrary chunks.

- Group chunks by top-level `heading_path` into section groups.
- For each section: if the concatenated chunk text fits the summarizer
  model's context budget, summarize it directly in one call
  (`level='section'`, `scope_ref=heading_path`). If it doesn't fit, first
  summarize sub-groups of chunks (`level='chunk'` rows, `scope_ref` = a
  stable id for that chunk group) and reduce those into the section summary.
  This is the only case `level='chunk'` rows get written.
- Reduce all section summaries into a single `level='document'`,
  `scope_ref='root'` summary. If there are too many sections to fit in one
  reduce call, do a second recursive reduce pass over the section summaries
  first (classic map-reduce summarization) — don't just truncate.
- Use `SUMMARY_MODEL` for the reduce calls, resolved the same way every other
  agent in this codebase resolves its chat model: a provider-prefixed string
  (`anthropic/...`, `openai/...`, `gemini/...`) mapped to `ChatAnthropic` /
  `ChatOpenAI` / `ChatGoogleGenerativeAI` via LangChain, mirroring
  `_model_from_env` in `backend/app/agents/diagram/llm.py`. Reuse that helper
  (or a copy of it) rather than inventing a second provider-resolution
  scheme — defaults to whatever `LLM_MODEL`-equivalent config the deployment
  provides.
- Small documents (below some section-count/token threshold) can skip
  straight to a single document-level summary without intermediate section
  summaries — don't force multi-level summarization when one call suffices.

### 6.6 Finalize

- `document_assets.status='ready'`, clear `error_message`.
- `document_ingestion_jobs.status='succeeded'`, `stage='done'`.

## 7. Configuration

New `.env` for this service (mirror the style of `backend/.env` documented in
`CLAUDE.md`):

```
DATABASE_URL=                        # SAME Docker Postgres as backend, not Neon
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
EMBEDDING_MODEL=                     # Gemini Embedding 2 model id — confirm exact id/version from
                                      # https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/embedding-2
EMBEDDING_DIM=                       # must match Gemini Embedding 2's output dim, confirm from docs
GOOGLE_APPLICATION_CREDENTIALS=      # service-account key path, if the embedding client needs Vertex-style auth
                                      # (same credential pattern as ChatGoogleGenerativeAI in agents/diagram/llm.py)
GEMINI_API_KEY=                      # only if the embedding client authenticates via API key instead
SUMMARY_MODEL=                       # provider-prefixed chat model string for hierarchical summaries,
                                      # e.g. anthropic/claude-opus-4-8 | openai/gpt-4o | gemini/gemini-2.5-flash
                                      # resolved via the same LangChain provider-selection helper as the
                                      # rest of Axion's agents (see agents/diagram/llm.py::_model_from_env)
OPENAI_API_KEY=                      # as needed by SUMMARY_MODEL's provider
ANTHROPIC_API_KEY=
WORKER_CONCURRENCY=                  # concurrent jobs per process, default 2
WORKER_POLL_INTERVAL_SECONDS=        # default 3
WORKER_MAX_ATTEMPTS=                 # default 3
WORKER_JOB_TIMEOUT_SECONDS=          # default 600, whole-job wall clock cap
WORKER_HEARTBEAT_INTERVAL_SECONDS=   # default 15
WORKER_STUCK_JOB_THRESHOLD_SECONDS=  # default 120
MAX_DOCUMENT_BYTES=                  # default 50MB, upload guard
MAX_DOCUMENT_PAGES=                  # default 500
CHUNK_TARGET_TOKENS=                 # default 600
CHUNK_OVERLAP_TOKENS=                # default 100
LOG_LEVEL=                           # DEBUG | INFO, default INFO
```

Never log an API key or DB credential; if you detect one being passed around
in a place it shouldn't be (e.g. accidentally included in a log line or error
message), redact it.

## 8. Module layout

Mirror the existing backend's conventions (FastAPI-adjacent, `uv`, `ruff`,
plain SQLAlchemy — see `backend/pyproject.toml`, `backend/Dockerfile`,
`backend/Makefile`, `backend/app/core/database.py`, `backend/app/core/logger.py`
for the exact style to match):

```
document-worker/
  pyproject.toml
  uv.lock
  Dockerfile
  docker-compose.yml        # standalone; or a service snippet to add to backend/docker-compose.yml
  Makefile                  # up/upd/down/lint/test targets, same shape as backend/Makefile
  .env.example
  app/
    main.py                 # minimal ASGI app: GET /health, optional GET /metrics; runs schema
                             # sanity check + starts the worker loop as a background task on startup
    core/
      config.py             # env loading (pydantic-settings), fail fast on missing/invalid EMBEDDING_DIM etc.
      database.py           # engine/session, same pattern as backend/app/core/database.py
      logger.py             # named logger, same pattern as backend/app/core/logger.py
    models/                 # SQLAlchemy models mirroring the shared tables in Section 3
      document_asset.py
      ingestion_job.py
      document_chunk.py
      document_summary.py
    worker/
      loop.py               # claim loop (SKIP LOCKED), dispatches to pipeline, heartbeats
      pipeline.py           # orchestrates the 6 stages per job, stage-level try/except + retry logic
      reaper.py             # requeues stuck claimed/running jobs
    ingestion/
      download.py           # fetch + hash verification
      parser.py              # LiteParse adapter behind a Parser protocol
      chunker.py              # heading-aware + token-bounded splitting, content_hash computation
      embedder.py              # LangChain Gemini Embedding 2 client, batching/retry
      summarizer.py             # hierarchical map-reduce summaries
    schemas/                   # plain dataclasses/pydantic models: ParsedDocument, ParsedPage, Chunk
  tests/
    test_chunker.py           # heading-path assignment, overlap, page mapping
    test_dedup.py             # content_hash resume skips already-embedded chunks
    test_claim_concurrency.py # two concurrent claimers never grab the same row (needs a real test DB)
    test_summarizer_reduce.py # recursive reduce triggers correctly when section count is large
    fixtures/                 # small sample pdf/md/txt files, checked in
```

## 9. Deployment

- Same Docker/`uv` conventions as `backend/Dockerfile` (multi-stage, `uv sync
  --frozen --no-dev --no-install-project`, code bind-mounted for dev).
- `docker-compose.yml` service should point `DATABASE_URL` at the **same**
  Postgres the backend uses (confirm networking — if backend's Postgres is
  reached via `host.docker.internal` in dev, this service needs the same).
- Health check: `GET /health` returns DB connectivity + last successful poll
  timestamp, suitable for a Docker healthcheck/orchestrator liveness probe.
- This service must be horizontally scalable: running N replicas should be
  safe by construction (`SKIP LOCKED`), not by convention — don't rely on
  "only run one instance" as an implicit invariant.

## 10. Security & observability

- Never log raw document content, chunk text, or summaries — only ids,
  hashes, byte sizes, page counts, stage names, durations. This applies even
  at DEBUG level.
- Validate actual file content (magic bytes), not just the claimed
  `mime_type`, before handing bytes to the parser.
- Enforce all the guards in Section 7 (size, pages, timeout) as real
  rejections, not soft warnings — these exist specifically to contain
  hostile or malformed uploads (decompression bombs, pathological PDFs).
- Run the parser out-of-process with a hard timeout and treat any crash as a
  normal pipeline failure (retry/backoff/fail), not a service crash.
- Least-privilege DB role for this service if your infra supports per-service
  roles: needs read/write on `document_ingestion_jobs`, `document_chunks`,
  `document_summaries`, and read/write only on the specific `document_assets`
  columns you own (status/content), not superuser.
- Structured logs correlated by `job_id`/`document_asset_id`. Metrics:
  jobs processed/sec, failure rate, queue depth, per-stage duration
  histograms — enough to alert on a stuck or backed-up queue.
- Handoff note for whoever builds the backend's retrieval path: retrieved
  chunk content is untrusted user-supplied text that will be interpolated
  into an LLM prompt at query time — that's a prompt-injection surface. This
  service doesn't need to defend against it (it doesn't call any answer-model
  with retrieved content), but flag it so retrieval-prompt construction
  clearly delimits document content from instructions.

## 11. Testing expectations

- Unit tests for chunker (heading extraction, overlap, page-range mapping),
  hashing/dedup logic, and the summarizer's map-reduce branching — all
  mockable without real LLM/embedding calls.
- An integration test against a real (test) Postgres proving two concurrent
  claim attempts never process the same job (the actual point of
  `SKIP LOCKED` — don't just unit-test the SQL string).
- A resume test: run the pipeline, kill it after chunking but before
  embedding completes for all chunks, rerun, and assert already-embedded
  chunks aren't recomputed and no duplicate rows are created.
- No test should hit a real external embedding/LLM provider — stub the
  LangChain embedding client and chat model calls.

## 12. Definition of done

- [ ] SQLAlchemy models mirror Section 3 exactly; startup schema check fails
      loudly (not silently) if a table/column is missing.
- [ ] Claim loop uses `FOR UPDATE SKIP LOCKED`; proven safe under concurrent
      claimers by a test, not just by inspection.
- [ ] Full pipeline (download → parse → chunk → embed → summarize → finalize)
      runs end-to-end against fixture files (pdf, md, txt) and produces
      `document_chunks` with non-null embeddings and at least a
      document-level `document_summaries` row.
- [ ] Retry/backoff and the stuck-job reaper are implemented and tested.
- [ ] Per-user dedup is enforced at the `document_assets` unique constraint
      level (not just app-side best-effort).
- [ ] Chunk-level idempotent resume verified by a kill-and-rerun test.
- [ ] All guard rails (max bytes, max pages, timeouts) are enforced and
      tested with an oversized/malformed fixture.
- [ ] No document content appears in logs at any level.
- [ ] `GET /health` reflects real DB connectivity and poll-loop liveness.
- [ ] README documents required env vars, how to run locally against the
      Axion backend's Postgres, and how to run the test suite.
