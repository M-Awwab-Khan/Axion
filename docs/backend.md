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
