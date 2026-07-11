# Backend Reference

FastAPI + SQLAlchemy 2.0 + Alembic. Runs via Docker Compose. Local Postgres (not Neon).

## REST API

All endpoints require `Authorization: Bearer <jwt>`.

| Method | Path | Status |
|--------|------|--------|
| GET | `/canvases` | 200 |
| POST | `/canvases` | 201 |
| GET | `/canvases/{id}` | 200 |
| PATCH | `/canvases/{id}` | 200 |
| DELETE | `/canvases/{id}` | 204 |
| GET | `/canvases/{id}/blocks` | 200 |
| POST | `/canvases/{id}/blocks` | 201 |
| PATCH | `/blocks/{id}` | 200 |
| DELETE | `/blocks/{id}` | 204 |
| POST | `/upload` | 200 |
| POST | `/canvases/{id}/agent/prompt` | 200 (SSE) |

## Data Model

**Canvas** — `id` UUID PK, `user_id` String (JWT `sub`, no FK), `name`, timestamps.  
`block_count` is computed at query time via aggregate, not a DB column.

**Block** — `id` UUID PK, `canvas_id` FK → canvases (CASCADE), `user_id` String (denormalised), `type` String, `source` (`user`|`ai_generated`), `content` JSONB, flat geometry columns (`position_x`, `position_y`, `width`, `height`), timestamps.  
`BlockRead.from_orm_block()` re-assembles flat columns into `position: {x,y}` / `size: {width,height}`.

**`BlockPatch.content`** is `dict[str, Any] | None` — raw dict, not re-validated against the union on patch, to allow partial updates without re-sending the whole content.

## Storage (`core/storage.py`)

Cloudinary-backed object storage. Configured from three env vars (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`). Module-level singleton via `get_storage()` FastAPI dependency (lazy `lru_cache`).

```python
result = storage.upload(data: bytes, *, filename: str, folder: str = "axion") -> UploadResult
storage.delete(public_id: str, *, resource_type: str = "image") -> None
```

`UploadResult` — `{ url: str, public_id: str, resource_type: str }`. `resource_type="auto"` on upload, so images, PDFs, and videos are all handled. 20 MB per-file limit.

**`POST /upload`** — accepts `multipart/form-data` with a `file` field. Auth-protected. Returns `UploadResponse { url, public_id, resource_type }`. Response schema in `schemas/upload.py`.

**Frontend side** — `lib/api/client.ts` exports `apiFetchMultipart<T>(path, body: FormData)` (no `Content-Type` header so the browser sets the multipart boundary). `lib/api/upload.ts` exports `uploadFileApi(file: File)` which wraps `POST /upload`.

## Auth (`core/auth.py`, `core/jwks.py`, `core/jwt.py`)

1. JWKS fetched from `BETTER_AUTH_URL/api/auth/jwks`, cached in-process with one-refresh fallback on cache miss.
2. better-auth signs with **EdDSA / Ed25519** (OKP key, `alg: "EdDSA"`). `python-jose` does not support EdDSA — `_verify_eddsa` uses `cryptography.hazmat.primitives.asymmetric.ed25519.Ed25519PublicKey.from_public_bytes(base64url_decode(jwk["x"]))` then `public_key.verify(sig, signing_input)`.
3. ES256 / P-256 fallback: `_verify_es256` converts the JWK dict to PEM via `cryptography` (`EllipticCurvePublicNumbers` + `SECP256R1`) because `python-jose` cannot parse raw EC JWK dicts either.
4. `get_current_user` dependency: decodes header → selects verify fn → raises HTTP 401 on any error → returns `CurrentUser(id=sub, email, name)`.

## Logging

Named logger `axion` (`core/logger.py`). `LOG_LEVEL` env var controls level (default `INFO`). `httpx` and `uvicorn.access` silenced to `WARNING`.

Diagram agent tool-call debugging can be enabled with `AGENT_TOOL_LOGS=true`. Logs include streamed tool calls, expanded actions, accepted actions, dropped duplicate/no-op/out-of-scope actions, and stream circuit-breaker stops. Set `AGENT_TOOL_LOG_COLORS=false` to disable ANSI colors.

## Schemas (`schemas/block.py`)

`BlockContent` is a discriminated union on `"type"`:  
`TextBlockContent | PdfBlockContent | ImageBlockContent | VideoBlockContent | DiagramBlockContent | QuizBlockContent | FlashcardSetBlockContent | EmbedBlockContent | IconBlockContent | TldrawShapeContent`

`IconBlockContent` — `{ type: "icon", icon_id: str, label: str | None, color: str | None, background: str | None }`. Icons are first-class custom blocks rendered from the frontend's built-in open/generic icon catalog. They are not uploaded to Cloudinary.

`TldrawShapeContent` — `{ type: "tldraw_shape", tldraw_type: str, props: dict, rotation: float, opacity: float, is_locked: bool, asset: TldrawAsset | None, bindings: TldrawArrowBinding[] | None }`.  
`TldrawAsset` — `{ id: str, type: str, props: dict }`. Present only for tldraw `image` / `video` shapes; carries the Cloudinary URL in `props.src` so the asset can be re-registered on restore.

`VisualizerBlockContent` — `{ type: "visualizer", widget_id, html, category, title, accessibility_summary, generation }`. `html` is a validated fragment only. `generation` records prompt version, models, validation outcome, retry count, latency, and an optional failure reason.

## Visualizer agent

The visualizer agent classifies non-edit visual requests, retrieves no more than
two checksum-verified approved examples, generates an HTML fragment, and applies
deterministic lint before emitting a normal `block` SSE event. Editable diagram
requests remain with the tldraw diagram agent. `VISUALIZER_ENABLED=true` enables
the feature; chart and interactive simulation categories are enabled by default,
while the remaining categories require `VISUALIZER_<CATEGORY>_ENABLED=true`.

All non-edit canvas prompts first use a structured LLM intent classifier. Set
`CANVAS_INTENT_CLASSIFIER_MODEL` to use a cheap routing model; it otherwise uses
`VISUALIZER_CLASSIFIER_MODEL` or `LLM_MODEL`. The classifier routes editable
diagrams, visualizer widgets, quizzes, flashcards, videos, and mixed requests.

`POST /widgets/{widget_id}/document-url` requires the normal canvas JWT and
returns a five-minute HMAC-signed iframe URL. `GET /widgets/{widget_id}/payload`
accepts only that signed URL token, verifies user ownership of the visualizer
block, and returns the stored fragment to the widget-origin Next.js route. The
route owns the document shell, CSP, design tokens, and referrer policy; it never
renders a generated document wrapper from storage.

## Canvas agent (`agents/canvas/*`, `agents/diagram/*`, `agents/quiz/*`, `agents/flashcards/*`, `schemas/agent.py`, `routers/agent.py`)

`POST /canvases/{canvas_id}/agent/prompt` — streams named SSE events from a canvas-wide backend router. The router classifies prompts and delegates to focused agents: diagram prompts use the existing LangGraph diagram agent, quiz prompts stream generated `quiz` blocks, flashcard prompts stream generated `flashcard_set` blocks, video prompts create a placeholder `video` block plus a `video_generation_jobs` row and start the external Manim service, and mixed prompts may stream diagram actions followed by generated block/job events. The frontend sends the current canvas context (`shapes`, `viewport`, `selection`, `editable_shape_ids`, `lints`, optional `screenshot`, `todos`, and chat `history`) with each request.

SSE events:

- `action`: a validated shape or message action; frontend applies shape actions immediately through `applyAgentAction`.
- `block`: a `BlockCreate` payload for structured learning content. The frontend persists it with `POST /canvases/{id}/blocks`, then renders the returned block with `blockToShape()`.
- `video_job`: a backend-created placeholder block and job payload. The frontend renders the block immediately and polls `GET /video-jobs/{job_id}` until completion/failure.
- `todo`: `{ id, text, status }` update for the agent task list.
- `status`: short progress text.
- `review_request`: asks the frontend to capture updated canvas context and call the same endpoint with `review: true`.
- `review_done`: tells the frontend to stop the review loop because the model thinks the diagram looks good or because the backend stopped repeated duplicate/no-op actions.
- `error`: recoverable model/validation error.
- `done`: stream terminator.

The backend still does not write blocks for diagram `action` events. Shape persistence remains the responsibility of tldraw editor side effects in `registerShapePersist`. Structured `block` events are persisted by the frontend through the existing block API.

**Request** (`AgentPromptRequest`): `{ message, shapes, history, todos, viewport, selection, editable_shape_ids, lints, screenshot, review }`. `shapes` is the current canvas state built client-side by the frontend, not queried from the DB. `history` is a trimmed slice of the client's local chat log. `todos`, `viewport`, `selection`, `editable_shape_ids`, `lints`, and `screenshot` are optional visual/task context. Neither chat history nor todos are persisted server-side.

**Model call** (`agents/diagram/llm.py`): uses LangChain chat models selected by `LLM_MODEL` (`anthropic/...`, `openai/...`, or `gemini/...`) and binds the small action tools plus review/todo control tools. The graph emits each complete validated tool call as an SSE event. Review requests include the browser-captured screenshot when available; the frontend repeats review requests until the model emits `review_done`, stops requesting review, or reaches its safety cap.

**Action schema** (`schemas/agent.py`): a Pydantic discriminated union on `action`, mirroring `BlockContent`'s pattern. Single-shape actions: `create` (supports `geo`/`arrow`/`text`/`note`/`icon`), `update`, `move`, `delete`, `message` (conversational reply, no shape mutation). Batch actions operate on `shape_ids: list[str]` at once through tldraw editor built-ins on the frontend. The model-facing tool schema remains split into small tools for provider reliability; `expand_tool_call()` translates tool calls such as `create_icons` into flat action dicts.

**Review scoping and loop guards** — review requests include `editable_shape_ids`, normally the shapes touched by the current agent run. In review mode the backend drops edits outside that scope. The graph also drops duplicate actions and no-op updates/moves against the request's canvas snapshot; after a consecutive dropped-action streak it stops the stream and emits `review_done` instead of letting repeated model tool calls continue indefinitely.

**No direct backend block-writing code** — the endpoint never touches `BlockService`/the DB. The frontend applies each streamed diagram action directly to the live tldraw `Editor` (`lib/agent/apply-agent-action.ts`), and the pre-existing `registerShapePersist` side-effect handlers (see `docs/canvas.md`) pick up the resulting `editor.createShape`/`updateShape`/`deleteShape` calls. Native tldraw shapes persist as `tldraw_shape` blocks. Agent-created icons persist as first-class `icon` blocks through the custom `icon-block` shape path. Quiz and flashcard agents emit `block` events whose payloads match the existing `BlockCreate` schema; the frontend persists those with the block REST API and then creates the returned shape.

**Video jobs** — animated video prompts are delegated to an external Manim FastAPI service configured by `MANIM_SERVICE_URL`. Axion creates a placeholder `video` block and `video_generation_jobs` row, calls Manim `POST /jobs`, and exposes `GET /video-jobs/{job_id}` for polling. Manim sends milestone/final webhooks to `/internal/video-jobs/{job_id}/events` with `X-Axion-Webhook-Secret`; final completion includes a Cloudinary URL and Axion patches the linked block content.
