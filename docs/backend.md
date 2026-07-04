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

## Schemas (`schemas/block.py`)

`BlockContent` is a discriminated union on `"type"`:  
`TextBlockContent | PdfBlockContent | ImageBlockContent | VideoBlockContent | DiagramBlockContent | QuizBlockContent | FlashcardSetBlockContent | EmbedBlockContent | TldrawShapeContent`

`TldrawShapeContent` — `{ type: "tldraw_shape", tldraw_type: str, props: dict, rotation: float, opacity: float, is_locked: bool, asset: TldrawAsset | None }`.  
`TldrawAsset` — `{ id: str, type: str, props: dict }`. Present only for tldraw `image` / `video` shapes; carries the Cloudinary URL in `props.src` so the asset can be re-registered on restore.

## Diagram agent (`core/llm.py`, `core/agent_prompt.py`, `schemas/agent.py`, `routers/agent.py`)

`POST /canvases/{canvas_id}/agent/prompt` — turns a natural-language chat message into a batch of canvas actions, streamed back over SSE (`text/event-stream`, one `data: {...}` line per action, terminated by `event: done`). Modeled on tldraw's own `templates/agent`, adapted to be provider-agnostic and to run as a single request/response rather than a recursive agent loop.

**Request** (`AgentPromptRequest`): `{ message: str, shapes: AgentShapeSummary[], history: AgentHistoryItem[] }`. `shapes` is the *full current canvas state* (built client-side by the frontend, not queried from the DB) — this is what lets the model reference existing shapes by id. `history` is a trimmed slice of the client's local chat log (`{role, text}[]`), used to build a proper multi-turn message list so follow-up revisions ("make those bigger") have conversational context. Neither is persisted server-side; there is no `chat_messages` table.

**Model call** (`core/llm.py`): uses [`litellm`](https://github.com/BerriAI/litellm)`.completion()` instead of a provider-specific SDK, so the backend is provider-agnostic — `LLM_MODEL` (e.g. `anthropic/claude-opus-4-8`, `openai/gpt-4o`, `gemini/gemini-2.5-flash`) selects the provider, and litellm normalizes OpenAI-style `tools`/`tool_choice` function-calling into each provider's native tool-calling format and normalizes the response back to `response.choices[0].message.tool_calls[0].function.arguments` regardless of provider. The tool is forced (`tool_choice`) so the model always returns a structured action batch rather than free text.

**Action schema** (`schemas/agent.py`): a Pydantic discriminated union on `action`, mirroring `BlockContent`'s pattern. Single-shape actions: `create` (restricted to `geo`/`arrow`/`text`/`note`), `update`, `move`, `delete`, `message` (conversational reply, no shape mutation). Batch actions — operate on `shape_ids: list[str]` at once, one call each to a corresponding tldraw `Editor` built-in on the frontend: `rotate` → `rotateShapesBy`, `resize` → `resizeShape` (looped), `align` → `alignShapes`, `distribute` → `distributeShapes`, `stack` → `stackShapes`, `reorder` → `sendToBack`/`sendBackward`/`bringForward`/`bringToFront`. `AGENT_ACTION_TOOL_SCHEMA` is a hand-written JSON Schema (not derived from the Pydantic model) passed as the tool's `parameters`. It is deliberately a **single flat object schema** — every field from every action type as an optional property, discriminated by a plain `action` enum — rather than a `oneOf` of per-action object schemas. A `oneOf`/`const`-based schema was tried first (the natural mapping from the Pydantic discriminated union) and silently broke on Gemini/Vertex: their function-calling schema support is a subset of OpenAPI 3.0 that has no `oneOf`/`anyOf`/`const`, so litellm's schema translation dropped what it couldn't map and the model received a near-empty items schema — it responded with bare integers (`{"actions": [1, 2, 3, ...]}`) instead of action objects. The flat-schema form is within every major provider's supported subset. Pydantic's discriminated union still enforces the real per-action required fields server-side (a `create` action missing `x`/`y` still fails validation and surfaces as a 502) — only the *wire* schema shown to the model is flattened; a prose field guide (`_ACTION_FIELD_GUIDE`) tells the model which fields apply to which `action` value.

**No new block-writing code** — the endpoint never touches `BlockService`/the DB. The frontend applies each streamed action directly to the live tldraw `Editor` (`lib/agent/apply-agent-action.ts`), and the pre-existing `registerShapePersist` side-effect handlers (see `docs/canvas.md`) pick up the resulting `editor.createShape`/`updateShape`/`deleteShape` calls and persist them as ordinary `tldraw_shape` blocks — including for shapes moved/resized/rotated via a batch action.
