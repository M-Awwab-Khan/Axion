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

## Data Model

**Canvas** — `id` UUID PK, `user_id` String (JWT `sub`, no FK), `name`, timestamps.  
`block_count` is computed at query time via aggregate, not a DB column.

**Block** — `id` UUID PK, `canvas_id` FK → canvases (CASCADE), `user_id` String (denormalised), `type` String, `source` (`user`|`ai_generated`), `content` JSONB, flat geometry columns (`position_x`, `position_y`, `width`, `height`), timestamps.  
`BlockRead.from_orm_block()` re-assembles flat columns into `position: {x,y}` / `size: {width,height}`.

**`BlockPatch.content`** is `dict[str, Any] | None` — raw dict, not re-validated against the union on patch, to allow partial updates without re-sending the whole content.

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

`TldrawShapeContent` — `{ type: "tldraw_shape", tldraw_type: str, props: dict, rotation: float, opacity: float, is_locked: bool }`.
