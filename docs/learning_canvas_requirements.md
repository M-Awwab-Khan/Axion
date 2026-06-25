# AI-Powered Interactive Learning Canvas
## Technical Requirements Document (TRD)

**Version:** 1.0
**Status:** Ready for implementation
**Audience:** Engineering team / coding agent building this system

---

## 1. Product Summary

An AI-driven interactive canvas where students learn mathematical and conceptual topics through a unified workspace combining text, embedded files, AI-generated animations with narration, diagrams, quizzes, and a context-aware chat assistant. Unlike a generic chatbot, the AI has access to the entire canvas state — every note, file, and prior AI output — and answers/generates content with full awareness of that context.

This system generalizes and extends an existing, already-working subsystem: a multi-agent pipeline that converts natural language prompts into 30–60 second Manim animations with synchronized Deepgram narration. That subsystem becomes one of several agent pipelines inside a larger orchestration layer.

### 1.1 Target Users
- High school and college students
- Self-learners studying mathematics
- Visual learners who struggle with abstract concepts

### 1.2 Problem Being Solved
Learners currently switch between disconnected tools — notes apps, video platforms, PDF readers, chatbots — with no shared context between them. This product unifies all of it into one workspace where the AI understands everything the user has put in front of it.

### 1.3 Key Differentiator
The AI operates on the **entire workspace as context**, not isolated prompts. This turns a chatbot into a context-aware learning environment.

---

## 2. Corrections and Additions to Original PRD

The original PRD is directionally correct but has gaps that must be addressed in this build:

| Gap in original PRD | Resolution |
|---|---|
| No authentication system specified | Auth is required from Phase 1 — multi-canvas persistence per user implies sessions/JWT from day one |
| Vision model listed as "future phase" only | Passive PDF/image text extraction must exist in Phase 1; only *active* visual reasoning (e.g. "explain this diagram I uploaded") is deferred to Phase 2 |
| No mention of real-time progress streaming | Required in Phase 1 — animation generation takes 30–90s; users need live status, not a blank loading screen |
| No object storage layer specified | Required from Phase 1 — generated videos/audio/images must live in S3-compatible storage with CDN URLs, never served directly from the API process |
| Agent orchestration described vaguely as "backend" | Formalized as a LangGraph-based orchestrator with an intent classifier routing to one of four specialized agent pipelines |
| No vector search / retrieval strategy mentioned | Required for context-aware Q&A — pgvector or dedicated vector store needed for semantic retrieval over canvas blocks |
| STT marked fully optional | Defer STT *processing*, but design the WebSocket protocol in Phase 1 to accept audio chunks so the frontend doesn't need protocol changes later |

---

## 3. System Architecture

### 3.1 High-Level Tiers

```
┌─────────────────────────────────────────────────────────┐
│ FRONTEND (React)                                         │
│  Canvas workspace · Chat interface · Media renderer       │
│  Auth · Multi-canvas manager · WebSocket real-time sync   │
└───────────────────────┬───────────────────────────────────┘
                         │ REST + WebSocket
┌───────────────────────▼───────────────────────────────────┐
│ BACKEND (FastAPI)                                         │
│  API gateway → Context builder → Agent orchestrator       │
│  (LangGraph)                                               │
│       ├── Animation pipeline (Manim + Deepgram)            │
│       ├── Diagram generation pipeline                      │
│       ├── Q&A / explain pipeline                            │
│       └── Quiz / flashcard pipeline                         │
└───────────────────────┬───────────────────────────────────┘
                         │
┌───────────────────────▼───────────────────────────────────┐
│ STORAGE & INFRA                                            │
│  PostgreSQL (+ pgvector) · S3-compatible object store       │
│  Redis (jobs, cache, session state)                        │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 Request Flow (End-to-End)

1. User types or speaks a prompt inside a canvas
2. Frontend sends the prompt + canvas_id over WebSocket to the API gateway
3. API gateway authenticates the request and forwards to the **context builder**
4. Context builder assembles a structured context window from canvas blocks, conversation history, and metadata (see Section 6)
5. **Intent classifier** (first LLM call) reads the prompt + context and classifies it into one of: `animation`, `diagram`, `qa`, `quiz`
6. **Agent orchestrator** (LangGraph) dispatches to the matching pipeline, streaming intermediate status events back over the WebSocket
7. Pipeline produces output (video, SVG/Mermaid code, text answer, or quiz/flashcard set)
8. Generated assets are uploaded to object storage; database is updated with the new canvas block
9. Final result streamed to frontend and rendered inline in the canvas
10. Canvas state auto-persists to PostgreSQL

---

## 4. Frontend Specification

### 4.1 Tech Stack
- **Framework:** React 18+ with TypeScript
- **Canvas engine:** `react-konva` or `tldraw` SDK (recommended: tldraw for built-in infinite canvas, multi-select, and block primitives — avoids building canvas interaction logic from scratch)
- **State management:** Zustand (lightweight, avoids Redux boilerplate) or React Query for server state
- **Real-time:** native WebSocket client with reconnect/backoff logic
- **Styling:** Tailwind CSS
- **Media playback:** native `<video>`/`<audio>` elements; avoid heavy player libraries for MVP
- **Auth UI:** standard email/password + OAuth (Google) via the backend's auth endpoints

### 4.2 Core Components

| Component | Responsibility |
|---|---|
| `CanvasWorkspace` | Renders the infinite canvas, manages block positions, drag/drop, zoom/pan |
| `ChatPanel` | Embedded chat UI, text input, (later) voice input button, message history |
| `MediaRenderer` | Renders video blocks, diagram (SVG/Mermaid) blocks, PDF viewer blocks, image blocks |
| `BlockToolbar` | Add text block, upload file, trigger AI generation actions |
| `CanvasManager` | List/create/switch/delete canvases, per-user |
| `AuthGate` | Login/signup flow, session persistence |
| `ProgressStream` | Listens to WebSocket status events, renders live pipeline progress (e.g. "Understanding your question → Writing animation code → Rendering → Adding narration") |

### 4.3 Canvas Block Data Model (frontend-facing)

```typescript
interface CanvasBlock {
  id: string;
  canvas_id: string;
  type: "text" | "pdf" | "image" | "video" | "diagram" | "quiz" | "flashcard_set";
  position: { x: number; y: number };
  size: { width: number; height: number };
  content: BlockContent; // discriminated union by type
  created_at: string;
  updated_at: string;
  source: "user" | "ai_generated";
}
```

### 4.4 Real-Time Protocol (WebSocket)

Connection: `wss://api.<domain>/ws/canvas/{canvas_id}`

**Client → Server messages:**
```json
{ "type": "prompt", "text": "Explain the Pythagorean theorem", "audio_chunk": null }
{ "type": "block_update", "block_id": "...", "changes": {...} }
{ "type": "ping" }
```

**Server → Client messages:**
```json
{ "type": "status", "stage": "math_understanding", "message": "Planning the animation..." }
{ "type": "status", "stage": "sandbox_executor", "message": "Rendering video (attempt 1/3)..." }
{ "type": "block_created", "block": { ...CanvasBlock } }
{ "type": "error", "message": "...", "recoverable": true }
```

This status-streaming protocol is mandatory for Phase 1 — it is the single most important UX requirement given that animation generation can take up to 90 seconds.

---

## 5. Backend Specification

### 5.1 Tech Stack
- **API framework:** FastAPI (Python 3.11+)
- **Agent orchestration:** LangGraph
- **LLM providers:** Anthropic Claude (reasoning, math understanding, Q&A, narration writing) and OpenAI GPT-4o (code generation) — task-routed, both available, fallback to whichever is configured if one is missing
- **TTS:** Deepgram (`aura-asteria-en` or similar natural voice model)
- **Animation engine:** ManimCE (Community Edition), executed via subprocess sandboxing
- **Diagram generation:** Mermaid.js syntax (rendered client-side) for structured diagrams (ERDs, flowcharts); raw SVG generation via LLM for illustrative/intuition diagrams
- **Package management:** `uv`
- **Async task execution:** Redis-backed job queue (e.g. `arq` or `Celery` with Redis broker) for long-running pipeline jobs decoupled from the request/response cycle
- **WebSocket layer:** FastAPI native WebSocket support, with Redis pub/sub for multi-instance horizontal scaling
- **Authentication:** JWT-based sessions, OAuth2 (Google) support
- **File parsing:** `pypdf` or `pdfplumber` for PDF text extraction; Pillow for basic image metadata (full vision reasoning deferred to Phase 2)
- **Embeddings:** OpenAI `text-embedding-3-small` or equivalent, stored via pgvector

### 5.2 API Gateway Responsibilities
- JWT validation on every request
- Rate limiting (per-user, per-IP) — recommend `slowapi` or Redis-backed token bucket
- Request routing to REST endpoints or WebSocket upgrade
- CORS configuration for the frontend origin

### 5.3 Context Builder

**Purpose:** Assemble a token-budgeted, relevance-ranked context window for every AI request (not just Q&A — all four pipelines consume this).

**Inputs:**
- `canvas_id`
- `user_prompt`
- `conversation_history` (last N turns from the canvas's chat log)

**Process:**
1. Fetch all blocks belonging to the canvas from PostgreSQL
2. Embed the user prompt using the embedding model
3. Score each block:
   ```
   score = (semantic_similarity × 0.5)
          + (recency_score × 0.2)
          + (spatial_proximity_score × 0.2)
          + (type_weight × 0.1)
   ```
   - `semantic_similarity`: cosine similarity between prompt embedding and block embedding (pgvector ANN search)
   - `recency_score`: normalized recency, newer blocks score higher
   - `spatial_proximity_score`: distance between block position and user's current viewport center, inverse-normalized
   - `type_weight`: configurable per block type (e.g. text notes weighted higher than tangential PDFs by default)
4. Select top-K blocks until ~60% of the token budget is filled
5. Reserve ~25% of budget for conversation history (last 4–6 turns)
6. Reserve ~15% for system prompt + canvas metadata + the prompt itself
7. Serialize into a structured prompt block:
   ```
   [BLOCK: text_note | added: 2h ago]
   <content>

   [BLOCK: pdf_excerpt | source: filename.pdf | page N]
   <extracted text>
   ```
8. Always include lightweight canvas metadata regardless of token budget:
   ```
   Canvas: "<title>"
   Blocks present: N text notes, N PDFs, N animations, N AI responses
   Active topic: <inferred topic>
   ```

**Output:** a single structured context string passed to whichever pipeline the intent classifier selects.

### 5.4 Intent Classifier

A single LLM call (Claude, low temperature) that receives the user prompt + lightweight canvas metadata and returns one of:
- `animation` — user wants a visual+narrated explanation generated
- `diagram` — user wants a static diagram, mind map, or flowchart
- `qa` — user is asking a question or wants something explained in text
- `quiz` — user wants a quiz or flashcards generated from canvas content

This must be a structured JSON output call, not free text, to avoid downstream parsing ambiguity.

### 5.5 Agent Orchestrator (LangGraph)

Central LangGraph `StateGraph` that:
- Holds a shared `AgentState` (job_id, user_prompt, context, intent, pipeline-specific fields)
- Routes to one of four pipeline subgraphs based on intent classifier output
- Emits status events at each node transition (consumed by the WebSocket layer and forwarded to frontend)
- Tracks token/cost usage per job for later cost analysis

#### 5.5.1 Animation Pipeline (existing, already built — integrate as-is)

This is the previously built and validated subsystem. Reuse its existing architecture:

```
math_understanding → tts_narration → beat_aligner → code_writer
  → sandbox_executor (retry ≤3×) → assembler → END
```

- **math_understanding** (Claude): decomposes prompt into a structured scene plan with beats
- **tts_narration** (Claude + Deepgram): writes per-beat narration scripts, synthesizes per-beat audio
- **beat_aligner**: reconciles audio duration vs. planned video duration per beat, computes `atempo` correction factors or extends video duration as needed
- **code_writer** (GPT-4o + Manim skill files): generates ManimCE Python code using exact per-beat durations from the beat aligner
- **sandbox_executor**: runs generated code in an isolated subprocess, captures stdout/stderr, retries with error context fed back to code_writer (max 3 attempts)
- **assembler**: stitches per-beat audio clips, mux with rendered video via FFmpeg, uploads final MP4 to object storage

Reference the existing Manim skill files for code generation guidance — these live in `skills/manimce-best-practices/` and include `SKILL.md`, `rules/*.md`, `examples/*.py`, and `templates/*.py`. The code writer agent must select relevant skill/rule/example files via keyword scoring against the scene plan before generating code (already implemented — do not rebuild from scratch).

#### 5.5.2 Diagram Generation Pipeline (new)

```
format_planner → code_generator → validator → renderer/embed → END
```

- **format_planner** (Claude): decides whether the request needs a flowchart, structural diagram, mind map, or illustrative diagram, and whether Mermaid.js or raw SVG is the right output format
- **code_generator** (Claude): generates Mermaid syntax (for ERDs/flowcharts/mind maps) or SVG markup (for illustrative diagrams)
- **validator**: syntax-checks Mermaid output (via a headless mermaid render check) or validates SVG well-formedness; on failure, retry with error context (max 2 retries)
- **renderer/embed**: stores the diagram source as a new canvas block; frontend renders Mermaid/SVG client-side

#### 5.5.3 Q&A / Explain Pipeline (new)

```
context_assembler → llm_answer (streamed) → embed_response → END
```

- **context_assembler**: reuses the context builder output (Section 5.3)
- **llm_answer** (Claude): generates a streamed response, referencing specific canvas blocks by name where relevant
- **embed_response**: saves the answer as a new text block on the canvas, linked to the source blocks it referenced

#### 5.5.4 Quiz / Flashcard Pipeline (new)

```
concept_extractor → question_generator → store → END
```

- **concept_extractor** (Claude): pulls key concepts and facts from canvas content (using the same context builder retrieval)
- **question_generator** (Claude): generates structured JSON output — either MCQ quiz questions or flashcard front/back pairs — tagged with difficulty level
- **store**: persists generated quiz/flashcard sets to PostgreSQL, linked to the canvas and source concepts

### 5.6 Error Handling Requirements

- Every pipeline must emit a `status: "error"` WebSocket event with a human-readable message and a `recoverable: boolean` flag
- The animation pipeline's retry loop (sandbox_executor ↔ code_writer) must cap at 3 attempts; on exhaustion, surface the last error summary to the user rather than failing silently
- All subprocess executions (Manim, ffmpeg) must have explicit timeouts (recommended: 120s for Manim render, 60s for ffmpeg muxing) to prevent hung jobs from blocking worker capacity
- Object storage upload failures must not lose generated content — fall back to local temp storage with a retry queue rather than discarding the asset

---

## 6. Data Model

### 6.1 PostgreSQL Schema (core tables)

```sql
-- Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),       -- nullable if OAuth-only
    oauth_provider VARCHAR(50),
    display_name VARCHAR(255),
    created_at TIMESTAMP DEFAULT now()
);

-- Canvases
CREATE TABLE canvases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    active_topic VARCHAR(255),
    created_at TIMESTAMP DEFAULT now(),
    updated_at TIMESTAMP DEFAULT now()
);

-- Canvas blocks
CREATE TABLE canvas_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id UUID REFERENCES canvases(id) ON DELETE CASCADE,
    block_type VARCHAR(50) NOT NULL,   -- text | pdf | image | video | diagram | quiz | flashcard_set
    source VARCHAR(20) NOT NULL,       -- user | ai_generated
    content JSONB NOT NULL,            -- type-specific payload
    position_x FLOAT,
    position_y FLOAT,
    width FLOAT,
    height FLOAT,
    embedding VECTOR(1536),            -- pgvector column, nullable until embedded
    created_at TIMESTAMP DEFAULT now(),
    updated_at TIMESTAMP DEFAULT now()
);

CREATE INDEX ON canvas_blocks USING ivfflat (embedding vector_cosine_ops);

-- Chat history (per canvas)
CREATE TABLE chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id UUID REFERENCES canvases(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL,         -- user | assistant
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT now()
);

-- Generated jobs (for tracking async pipeline runs)
CREATE TABLE generation_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id UUID REFERENCES canvases(id) ON DELETE CASCADE,
    intent VARCHAR(20) NOT NULL,       -- animation | diagram | qa | quiz
    status VARCHAR(20) NOT NULL,       -- pending | running | done | failed
    error TEXT,
    result_block_id UUID REFERENCES canvas_blocks(id),
    created_at TIMESTAMP DEFAULT now(),
    completed_at TIMESTAMP
);

-- Quiz questions
CREATE TABLE quiz_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id UUID REFERENCES canvases(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    options JSONB,                     -- for MCQ
    correct_answer TEXT NOT NULL,
    difficulty VARCHAR(20),
    created_at TIMESTAMP DEFAULT now()
);

-- Flashcards
CREATE TABLE flashcards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id UUID REFERENCES canvases(id) ON DELETE CASCADE,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT now()
);
```

### 6.2 Object Storage Layout (S3-compatible)

```
/canvases/{canvas_id}/
    /videos/{job_id}_final.mp4
    /audio/{job_id}_beat_{n}.wav
    /uploads/{block_id}.{ext}        # user-uploaded PDFs/images
    /diagrams/{block_id}.svg
```

All objects served via CDN-fronted signed URLs (or public bucket policy with cache headers for non-sensitive assets).

### 6.3 Redis Usage
- Job status pub/sub channel: `job:{job_id}:status` — agent orchestrator publishes status events here, WebSocket handler subscribes and forwards to connected client
- Session cache for JWT blacklisting / refresh token rotation
- Rate limiting counters

---

## 7. Non-Functional Requirements

### 7.1 Performance
- Animation pipeline end-to-end: target under 90 seconds for a 30–60s video at medium quality
- Q&A pipeline: first token streamed to frontend within 2 seconds of request
- Diagram pipeline: under 15 seconds for typical requests
- WebSocket status events must be emitted at every major pipeline node transition — no silent gaps longer than ~5 seconds during generation

### 7.2 Scalability
- Backend must run as multiple stateless API instances behind a load balancer; WebSocket session state and job status must be coordinated via Redis pub/sub, not in-process memory
- Long-running pipeline jobs (especially animation generation) must run in background workers (separate process pool from the API server) so a slow Manim render does not block other requests
- Object storage and database are the only required stateful dependencies; application servers must be horizontally scalable

### 7.3 Security
- All API endpoints require JWT auth except `/auth/login`, `/auth/signup`, `/auth/oauth/*`
- File uploads (PDFs, images) must be size-limited (recommend 25MB per file) and content-type validated server-side, not just by extension
- Generated Manim code execution must run in a sandboxed subprocess with a strict timeout and no network access from within the sandbox, given that code is LLM-generated and could theoretically contain unexpected behavior
- All LLM API keys and Deepgram keys stored as environment secrets, never exposed to frontend
- Signed, expiring URLs for any private object storage assets

### 7.4 Reliability
- Pipeline retry logic (animation code generation) must not retry indefinitely — hard cap at 3 attempts with clear failure surfaced to the user
- Database writes for canvas blocks must be transactional — a partially-written block (e.g. video generation succeeded but DB write failed) must not leave orphaned storage objects without a cleanup path

### 7.5 Cost Management
- Track token usage per job in `generation_jobs` or a dedicated `usage_logs` table, broken down by LLM provider and pipeline stage, to enable later cost-per-generation analysis
- Consider caching identical or near-identical prompts (e.g. via prompt hash + canvas context hash) to avoid redundant LLM calls, especially for diagram/Q&A pipelines

---

## 8. Development Phases

### 8.1 Phase 1 — MVP (Build First)

**Goal:** Deliver a working intelligent canvas with core AI capabilities.

Scope:
1. **Basic canvas** — text blocks, simple layout/positioning, drag and drop
2. **Auth + multi-canvas** — signup/login, create/switch/delete canvases, persistence
3. **Chat interface** — text-based interaction, context-aware responses pulling from canvas blocks
4. **Math explanation via animation** — full integration of the existing Manim + Deepgram pipeline, routed through the new intent classifier and orchestrator
5. **Basic diagram generation** — simple flowcharts and mind maps via Mermaid.js
6. **Context builder** — semantic retrieval over canvas blocks (pgvector), recency/proximity scoring
7. **Real-time status streaming** — WebSocket progress events during generation
8. **PDF/image passive ingestion** — text extraction and embedding on upload, no active vision reasoning yet
9. **Object storage integration** — all generated assets stored in S3-compatible storage from day one

Explicitly out of scope for Phase 1: voice input/output, flashcard/quiz generation, active vision reasoning, difficulty personalization.

### 8.2 Phase 2 — Enhanced Learning Features

**Goal:** Make the system more interactive and engaging.

Scope:
1. Voice input/output (STT + TTS for chat, not just animation narration)
2. Flashcard generation and spaced-repetition storage
3. Visual-based quiz generation
4. Improved/more diverse diagram types (illustrative diagrams, not just structural)
5. Personalization — difficulty level adaptation based on user history
6. Full PDF understanding (beyond text extraction — structural understanding of figures/equations)
7. Active image understanding (vision model integration — "explain this diagram I uploaded")
8. Context awareness expanded to all embedded element types uniformly

---

## 9. Success Metrics

### 9.1 MVP Metrics
- Users can successfully create a canvas, ask a question, and receive a relevant answer
- Qualitative response relevance (manual review sampling)
- System stability — error rate on generation jobs, p95 latency per pipeline
- Animation pipeline success rate (jobs completing within 3 retries)

### 9.2 Post-MVP Metrics
- Engagement time per canvas session
- Quiz completion rate
- Flashcard usage/review frequency
- Self-reported or measured learning improvement (optional, longer-term)

---

## 10. Open Questions for Implementation Team

These should be resolved before or during early implementation, not left ambiguous:

1. **Canvas SDK choice** — confirm `tldraw` vs. building custom canvas interaction logic vs. `react-konva`. Recommendation is `tldraw` for speed, but verify license terms (tldraw uses a custom/non-OSI license above certain usage thresholds — confirm this fits the project's commercial plans).
2. **Background job runner** — confirm `arq` vs `Celery` vs a simpler asyncio task queue for Phase 1 job concurrency needs.
3. **Vector store** — confirm pgvector (simpler ops, one database) is sufficient at expected scale, or whether a dedicated vector store (Qdrant, Pinecone) is needed if canvas content volume grows large.
4. **Manim sandboxing** — Phase 1 uses subprocess-based execution (already implemented in the existing animation subsystem). Revisit Docker-based sandboxing if/when this product handles untrusted multi-tenant load at scale, since subprocess isolation alone does not fully contain a misbehaving or maliciously-prompted code generation.
5. **OAuth providers** — confirm Google-only for Phase 1, or whether additional providers (Microsoft, Apple) are needed at launch.

---

## 11. Repository Structure (Suggested)

```
learning-canvas/
├── frontend/           # a monorepo containing the web app and shared packages
│   ├── apps/web/
│   │   ├── src/        # Entire frontend codebase
│   │── packages/        # Shared packages across apps
│   │   ├── auth/        # Authentication utilities
│   │   ├── config/
│   │   └── db/
│   │   └── env/
│   │   └── ui/
│   
├── backend/            # see the actual backend folder structure.
│   ├── api/
│   │   ├── routes/             # auth.py, canvas.py, blocks.py, websocket.py
│   │   └── middleware/         # auth, rate limiting
│   ├── agents/
│   │   ├── animation/          # existing Manim+Deepgram pipeline (math_understanding.py, code_writer.py, etc.)
│   │   ├── diagram/            # format_planner.py, code_generator.py, validator.py
│   │   ├── qa/                 # context_assembler.py, llm_answer.py
│   │   └── quiz/                # concept_extractor.py, question_generator.py
│   ├── core/
│   │   ├── orchestrator.py     # LangGraph StateGraph wiring all pipelines
│   │   ├── intent_classifier.py
│   │   ├── context_builder.py
│   │   ├── config.py
│   │   └── llm.py               # provider routing (Claude / GPT-4o)
│   ├── skills/
│   │   └── manimce-best-practices/   # existing skill files, reused as-is
│   ├── models/                  # SQLAlchemy models matching Section 6 schema
│   ├── storage/                 # S3 client wrapper
│   ├── workers/                  # background job runner entrypoint
│   └── pyproject.toml           # uv-managed dependencies
└── docs/
    └── learning_canvas_requirements.md   # this document
```

---

## 12. Summary for the Coding Agent

Build this as two coordinated codebases (frontend React app, backend FastAPI app) connected via REST + WebSocket. The backend's core complexity is the LangGraph orchestrator routing to four agent pipelines, one of which (animation) is already built and should be integrated rather than rewritten. The context builder and intent classifier are new, shared infrastructure that all four pipelines depend on. Prioritize Phase 1 scope exactly as defined in Section 8.1 — do not build Phase 2 features early, as the MVP success metrics depend on a focused, stable Phase 1 release.
