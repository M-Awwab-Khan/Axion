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
```

**`backend/.env`**
```
DATABASE_URL=               # Docker Postgres (separate from Neon)
BETTER_AUTH_URL=            # http://host.docker.internal:3001
BETTER_AUTH_SECRET=         # must match frontend
CORS_ORIGIN=                # http://localhost:3001
LOG_LEVEL=                  # DEBUG | INFO (default INFO)
CLOUDINARY_CLOUD_NAME=      # Cloudinary dashboard
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
LLM_MODEL=                  # litellm model string, e.g. "anthropic/claude-opus-4-8" | "openai/gpt-4o" | "gemini/gemini-2.5-flash" (default: anthropic/claude-opus-4-8)
ANTHROPIC_API_KEY=          # required if LLM_MODEL uses the anthropic/ prefix
OPENAI_API_KEY=             # required if LLM_MODEL uses the openai/ prefix
GEMINI_API_KEY=             # required if LLM_MODEL uses the gemini/ prefix
```

## Critical non-obvious rules

**Two separate databases** — Neon (Drizzle, auth tables) ≠ Docker Postgres (SQLAlchemy, `canvases`/`blocks`). Alembic `env.py` filters to only those two tables; Drizzle `drizzle.config.ts` excludes them via `tablesFilter`.

**Docker → host networking** — `BETTER_AUTH_URL` must be `http://host.docker.internal:3001` inside Docker, not `localhost`. `docker-compose.yml` has `extra_hosts: host.docker.internal:host-gateway`.

**better-auth uses EdDSA / Ed25519**, not ES256. `python-jose` can't verify EdDSA — `core/jwt.py` uses the `cryptography` lib directly (`Ed25519PublicKey.from_public_bytes`). Do not switch to `jose.jwt.decode` for this path.

**tldraw `getIndicatorPath` origin** — must be `(0, 0, w, h)`, never `(-w/2, -h/2, w/2, h/2)`. The centered form breaks the selection box alignment.

**tldraw `HTMLContainer` interaction** — any button/input inside a custom shape must call `onPointerDown={(e) => e.stopPropagation()}` or tldraw's select tool swallows the event.

**tldraw `MenuPanel: null` vs `MainMenu: null`** — nulling only `MainMenu` still leaves an empty container at top-left. Must null `MenuPanel` to fully remove the top-left chrome.

**No `persistenceKey` on tldraw** — all shapes (custom blocks + native tldraw) are saved to the backend. Removing the key prevents cross-canvas contamination and ensures new canvases start blank.

**Native tldraw shape persistence** — `geo`, `draw`, `arrow`, `text`, `note`, `line`, `highlight`, `frame`, `image`, `video` are saved to the DB as `type: "tldraw_shape"` blocks. Content JSONB: `{ tldraw_type, props, rotation, opacity, is_locked, asset? }`. `shapeToTldrawContent(shape, asset?)` serialises them; `blockToShape()` restores them. For `image`/`video` shapes the `asset` field carries `{ id, type, props }` with `props.src` being a permanent Cloudinary URL — on restore, `extractBlockAsset()` + `editor.store.put()` must be called **before** `createShape()` or the image renders blank. `uploadAssetIfNeeded()` in `shape-persist.ts` converts `data:` URLs to Cloudinary URLs at creation time.

**JWT token flow** — `lib/api/client.ts` calls `/api/auth/token` (better-auth jwt plugin), caches for 14 min, attaches as `Authorization: Bearer` on all FastAPI requests.

**Diagram agent (`POST /canvases/{id}/agent/prompt`)** — natural-language → native tldraw shapes, modeled on tldraw's own `templates/agent`. Provider-agnostic via `litellm` (`core/llm.py`) — swapping `LLM_MODEL` between `anthropic/...`, `openai/...`, `gemini/...` is a config change, not a code change. The model is forced (via tool-calling) to emit a JSON batch of typed actions (`schemas/agent.py`): single-shape (`create`/`update`/`move`/`delete`/`message`) and batch (`rotate`/`resize`/`align`/`distribute`/`stack`/`reorder`, applied to multiple shape ids at once via tldraw's built-in `Editor.alignShapes`/`distributeShapes`/`stackShapes`/etc). The backend never writes a block itself — the frontend applies each action directly to the live `Editor` (`lib/agent/apply-agent-action.ts`), and the existing `registerShapePersist` side-effect handlers persist the resulting shapes automatically. Follow-up revisions ("make them bigger") work by the frontend sending a trimmed slice of local chat history plus the full current shape list with every request — there is no server-side chat history persistence.

## Docs

- [`docs/backend.md`](docs/backend.md) — REST API table, data model, Cloudinary storage, auth deep-dive
- [`docs/canvas.md`](docs/canvas.md) — block types, shape persist logic, asset handling, tldraw component overrides
