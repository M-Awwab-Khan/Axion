# CLAUDE.md

## Commands

```bash
# Frontend (run from frontend/)
pnpm dev:web          # Next.js dev on :3001
pnpm check-types      # type-check monorepo
cd apps/web && npx tsc --noEmit  # single-package check

# Backend (run from backend/)
make up               # start Docker API + DB
make upd              # start + follow logs
make migrate msg="…"  # generate Alembic migration
make exec-migration   # apply migrations
make lint             # ruff check --fix
make test             # pytest inside container
```

## Env vars

**`frontend/apps/web/.env`**
```
DATABASE_URL=             # Neon Postgres (Drizzle — auth tables only)
BETTER_AUTH_SECRET=       # ≥32-char; must match backend exactly
BETTER_AUTH_URL=          # http://localhost:3001
CORS_ORIGIN=              # http://localhost:3001
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
NEXT_PUBLIC_BACKEND_URL=  # http://localhost:8000
NEXT_PUBLIC_TLDRAW_LICENSE_KEY=
NEXT_PUBLIC_WIDGET_ORIGIN= # http://widgets.localhost:3001
WIDGET_ORIGIN=             # http://widgets.localhost:3001
WIDGET_PARENT_ORIGIN=      # http://localhost:3001
```

**`backend/.env`**
```
DATABASE_URL=               # Docker Postgres (separate from Neon)
BETTER_AUTH_URL=            # http://host.docker.internal:3001
BETTER_AUTH_SECRET=         # must match frontend
CORS_ORIGIN=                # http://localhost:3001
LOG_LEVEL=                  # DEBUG | INFO (default INFO)
AGENT_TOOL_LOGS=            # true to log diagram agent tool calls/actions
AGENT_TOOL_LOG_COLORS=      # false to disable ANSI colors in agent tool logs
MANIM_SERVICE_URL=          # external Manim service, e.g. http://host.docker.internal:8000
AXION_BACKEND_PUBLIC_URL=   # URL Manim service can call for webhooks, e.g. http://localhost:8000
MANIM_WEBHOOK_SECRET=       # shared secret for Manim -> Axion webhook POSTs
MANIM_SERVICE_START_TIMEOUT= # seconds to wait for Manim /jobs accept response (default 10)
CLOUDINARY_CLOUD_NAME=      # Cloudinary dashboard
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
LLM_MODEL=                  # LangChain provider-prefixed model, e.g. "anthropic/claude-opus-4-8" | "openai/gpt-4o" | "gemini/gemini-2.5-flash" (default: anthropic/claude-opus-4-8)
ANTHROPIC_API_KEY=          # required if LLM_MODEL uses the anthropic/ prefix
OPENAI_API_KEY=             # required if LLM_MODEL uses the openai/ prefix
OPENAI_BASE_URL=            # optional OpenAI-compatible endpoint, e.g. http://host.docker.internal:10531/v1
GEMINI_API_KEY=             # required if LLM_MODEL uses the gemini/ prefix
VISUALIZER_ENABLED=         # true to enable generated widgets
CANVAS_INTENT_CLASSIFIER_MODEL= # optional cheap model for all canvas-agent routing
VISUALIZER_CLASSIFIER_MODEL= # optional cheap classifier model
VISUALIZER_GENERATOR_MODEL= # optional coding model override
WIDGET_DOCUMENT_SECRET=     # secret used to issue 5-minute iframe document URLs
GOOGLE_CLOUD_PROJECT=       # Vertex AI project — used by gemini/ LLM_MODEL and by EMBEDDING_MODEL when set
GOOGLE_CLOUD_LOCATION=      # Vertex AI region, e.g. us-central1 (default when GOOGLE_CLOUD_PROJECT is set)
GOOGLE_APPLICATION_CREDENTIALS= # service-account key path for Vertex-backed Gemini/embeddings auth
EMBEDDING_MODEL=            # e.g. gemini-embedding-2 — must match document-worker's EMBEDDING_MODEL exactly
EMBEDDING_DIM=              # must equal document-worker's EMBEDDING_DIM and the migrated pgvector column width
RAG_ROUTER_MODEL=           # optional cheap model for the retrieval-routing classifier (falls back to CANVAS_INTENT_CLASSIFIER_MODEL)
```

## Local widget origin

Run the web app normally on `http://localhost:3001`. Generated widgets load
from `http://widgets.localhost:3001`, served by the same Next.js app but on a
separate browser origin. Modern browsers resolve `*.localhost` automatically;
if yours does not, add `127.0.0.1 widgets.localhost` to `/etc/hosts`.

## Critical non-obvious rules

**Two separate databases** — Neon (Drizzle, auth tables) ≠ Docker Postgres (SQLAlchemy, `canvases`/`blocks`). Alembic `env.py` filters to only those two tables; Drizzle `drizzle.config.ts` excludes them via `tablesFilter`. **Known drift in this sandbox:** `backend/.env`'s `DATABASE_URL` currently points at the same Neon instance the frontend uses, not a separate Docker Postgres — confirmed by querying it directly (better-auth tables and `canvases`/`blocks`/etc. coexist there today). Alembic's `include_name` filter still only protects autogenerate diffs from touching the better-auth tables; it doesn't change where migrations actually run. Don't assume a second Postgres exists just because this note says it should.

**Document library / document-worker integration** — `document_assets`, `document_ingestion_jobs`, `document_chunks` (pgvector `vector(1536)` + generated `tsv` tsvector), `document_summaries`, and `chat_document_attachments` are shared with a separate `document-worker` service (see `docs/document-worker-service-spec.md`). The backend owns migrations for all five tables and all of `chat_document_attachments`; the worker owns writes to `document_chunks`/`document_summaries` and most of `document_assets` after enqueue (status/parsed content) — the backend never writes those columns once a job exists. `EMBEDDING_DIM` is fixed at migration time and must exactly match both services' `EMBEDDING_DIM` env var and the document-worker's actual embedding model output width — a mismatch fails loudly at the worker's own startup schema check, not silently. Retrieval-time query embedding (`core/embeddings.py`) intentionally duplicates the worker's embedding-client construction logic rather than sharing code across the two independently-deployable services.

**Docker → host networking** — `BETTER_AUTH_URL` must be `http://host.docker.internal:3001` inside Docker, not `localhost`. `docker-compose.yml` has `extra_hosts: host.docker.internal:host-gateway`.

**better-auth uses EdDSA / Ed25519**, not ES256. `python-jose` can't verify EdDSA — `core/jwt.py` uses the `cryptography` lib directly (`Ed25519PublicKey.from_public_bytes`). Do not switch to `jose.jwt.decode` for this path.

**tldraw `getIndicatorPath` origin** — must be `(0, 0, w, h)`, never `(-w/2, -h/2, w/2, h/2)`. The centered form breaks the selection box alignment.

**tldraw `HTMLContainer` interaction** — any button/input inside a custom shape must call `onPointerDown={(e) => e.stopPropagation()}` or tldraw's select tool swallows the event.

**tldraw `MenuPanel: null` vs `MainMenu: null`** — nulling only `MainMenu` still leaves an empty container at top-left. Must null `MenuPanel` to fully remove the top-left chrome.

**No `persistenceKey` on tldraw** — all shapes (custom blocks + native tldraw) are saved to the backend. Removing the key prevents cross-canvas contamination and ensures new canvases start blank.

**Native tldraw shape persistence** — `geo`, `draw`, `arrow`, `text`, `note`, `line`, `highlight`, `frame`, `image`, `video` are saved to the DB as `type: "tldraw_shape"` blocks. Content JSONB: `{ tldraw_type, props, rotation, opacity, is_locked, asset?, bindings? }`. `shapeToTldrawContent(shape, asset?, bindings?)` serialises them; `blockToShape()` restores shapes. Arrow `bindings` are restored only after all shapes are created. For `image`/`video` shapes the `asset` field carries `{ id, type, props }` with `props.src` being a permanent Cloudinary URL — on restore, `extractBlockAsset()` + `editor.store.put()` must be called **before** `createShape()` or the image renders blank. `uploadAssetIfNeeded()` in `shape-persist.ts` converts `data:` URLs to Cloudinary URLs at creation time.

**Icon blocks** — built-in icons are first-class custom blocks, not Cloudinary image assets. Persist as `type: "icon"`, content `{ icon_id, label?, color?, background? }`, rendered by `icon-block-shape.tsx` from `lib/icons/icon-catalog.ts`. MVP icon catalog is open/generic only; do not add official AWS/Azure/GCP service icons without explicit licensing review.

**JWT token flow** — `lib/api/client.ts` calls `/api/auth/token` (better-auth jwt plugin), caches for 14 min, attaches as `Authorization: Bearer` on all FastAPI requests.

**Canvas agent (`POST /canvases/{id}/agent/prompt`)** — backend router that delegates diagram work to `agents.diagram`, quiz generation to `agents.quiz`, flashcard generation to `agents.flashcards`, and animated video jobs to an external Manim service through `agents.video`. Do not add quiz/flashcard/video behavior to the diagram prompt/tools; structured learning content should be emitted as `block` SSE events and persisted through the frontend block API. Video prompts create a placeholder `video` block and `video_generation_jobs` row immediately; Manim uploads the final mp4 to Cloudinary and calls `/internal/video-jobs/{id}/events`, then Axion patches the linked video block. Diagram work remains a backend-owned LangGraph agent that streams named SSE events. The model uses tool calls; when LangChain exposes streamed `tool_call_chunks`, each complete tool call is applied immediately by the frontend to the live tldraw `Editor`; existing `registerShapePersist` side effects persist resulting shapes. The frontend sends full canvas context on each request: shapes, chat history, viewport, selection, `editable_shape_ids`, lints, todos, and optional screenshot. Visual self-review uses repeated same-route requests with `review: true`; the screenshot is sent when viewport capture succeeds. Review edits are scoped to `editable_shape_ids`, and the backend drops duplicate/no-op actions and stops repeated dropped-action streams. The backend never writes blocks directly for diagram actions.

## Docs

- [`docs/backend.md`](docs/backend.md) — REST API table, data model, Cloudinary storage, auth deep-dive
- [`docs/canvas.md`](docs/canvas.md) — block types, shape persist logic, asset handling, tldraw component overrides
- [`docs/agent-testing-prompts.md`](docs/agent-testing-prompts.md) — manual prompt suite for diagram agent testing
- [`docs/document-worker-service-spec.md`](docs/document-worker-service-spec.md) — shared schema contract and build spec for the standalone document-worker service
