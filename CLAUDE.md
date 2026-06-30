# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Repository Layout

```
axion/
├── frontend/          # pnpm + Turborepo monorepo
│   ├── apps/web/      # Next.js 16 app (port 3001)
│   └── packages/
│       ├── auth/      # better-auth server instance (@axion/auth)
│       ├── db/        # Drizzle ORM + Neon Postgres (@axion/db)
│       ├── env/       # t3-oss validated env vars (@axion/env)
│       ├── ui/        # Shared component library (@axion/ui)
│       └── config/    # Shared TS/lint configs (@axion/config)
└── backend/           # FastAPI + SQLAlchemy — live, integrated with frontend
    └── app/
        ├── core/      # auth.py, jwks.py, jwt.py, logger.py, database.py
        ├── models/    # SQLAlchemy ORM: Canvas, Block
        ├── schemas/   # Pydantic request/response schemas
        ├── services/  # Business logic: CanvasService, BlockService
        ├── routers/   # canvas.py — all 9 REST endpoints
        └── migrations/# Alembic migrations
```

---

## Commands

All frontend commands run from `frontend/`.

```bash
# Dev server (Next.js on :3001)
pnpm dev:web

# Type-check entire monorepo
pnpm check-types

# Build all packages + app
pnpm build

# Database (Neon / Drizzle — frontend auth tables only)
pnpm db:push        # push schema to Neon (no migration file)
pnpm db:generate    # generate Drizzle migration files
pnpm db:migrate     # run pending migrations
pnpm db:studio      # open Drizzle Studio
```

Type-check a single package directly:
```bash
cd frontend/apps/web && npx tsc --noEmit
```

Backend (Docker-based, from `backend/`):
```bash
make up              # start API + DB containers (detached)
make upd             # start and follow logs
make test            # run pytest inside container
make lint            # ruff check --fix
make migrate msg="description"   # generate Alembic migration
make exec-migration              # apply pending migrations
```

---

## Environment Variables

### Frontend (`frontend/apps/web/.env`)

```
DATABASE_URL=                 # Neon Postgres — used by Drizzle for auth tables
BETTER_AUTH_SECRET=           # ≥32-char secret (must match backend)
BETTER_AUTH_URL=              # e.g. http://localhost:3001
CORS_ORIGIN=                  # e.g. http://localhost:3001
GOOGLE_OAUTH_CLIENT_ID=       # from Google Cloud Console
GOOGLE_OAUTH_CLIENT_SECRET=   # from Google Cloud Console
NEXT_PUBLIC_BACKEND_URL=      # e.g. http://localhost:8000
NEXT_PUBLIC_TLDRAW_LICENSE_KEY= # tldraw commercial license key
```

Google OAuth redirect URI: `http://localhost:3001/api/auth/callback/google`

### Backend (`backend/.env`)

```
DATABASE_URL=           # Docker Postgres (separate from Neon)
BETTER_AUTH_URL=        # http://host.docker.internal:3001 (Docker→host)
BETTER_AUTH_SECRET=     # must match frontend value exactly
CORS_ORIGIN=            # http://localhost:3001
LOG_LEVEL=              # DEBUG | INFO (default INFO)
```

`extra_hosts: host.docker.internal:host-gateway` is set in `docker-compose.yml` so the backend container can reach the Next.js server running on the host.

---

## Frontend Architecture

### Next.js App (`apps/web/src/`)

- **`app/`** — file-system routing. Server Components fetch session via `@axion/auth`; client components handle interactivity.
- **`components/canvas/`** — all tldraw canvas logic: shape utils, toolbar, modals.
- **`components/dashboard/`** — dashboard page components (canvas grid, cards, modals).
- **`components/chat/`** — chat panel and message components.
- **`lib/`** — data and utility modules.
- **`hooks/`** — React hooks.
- **`types/blocks.ts`** — canonical discriminated union for all canvas block content types.

### API Layer (`lib/api/`)

The frontend communicates with the FastAPI backend through a thin fetch wrapper:

- **`lib/api/client.ts`** — `apiFetch<T>(path, init?)`: obtains a JWT from `/api/auth/token`, caches it for 14 minutes, and attaches it as `Authorization: Bearer` on every request to `NEXT_PUBLIC_BACKEND_URL`.
- **`lib/api/canvases.ts`** — `listCanvasesApi`, `createCanvasApi`, `renameCanvasApi`, `deleteCanvasApi`.
- **`lib/api/blocks.ts`** — `loadBlocksApi`, `createBlockApi`, `patchBlockApi`, `deleteBlockApi`.

`lib/canvas-store.ts` and `lib/canvas-list-store.ts` are now thin re-export shims that forward to the API layer. The old mock implementations are gone.

### Canvas Architecture (tldraw)

The canvas is built on **tldraw 5**. Block content falls into two categories:

**Custom block shapes** — `BaseBoxShapeUtil` subclasses in `components/canvas/shapes/`:

| Shape type | File | Notes |
|---|---|---|
| `text-block` | `text-block-shape.tsx` | Edit/preview modes; renders markdown via `MarkdownContent` |
| `image-block` | `image-block-shape.tsx` | |
| `video-block` | `video-block-shape.tsx` | |
| `pdf-block` | `pdf-block-shape.tsx` | |
| `diagram-block` | `diagram-block-shape.tsx` | Mermaid / SVG |
| `quiz-block` | `quiz-block-shape.tsx` | Interactive MCQ |
| `flashcard-set-block` | `flashcard-set-block-shape.tsx` | Flippable cards |

**Native tldraw shapes** — `geo`, `draw`, `arrow`, `text`, `note`, `line`, `highlight`, `frame` — no custom ShapeUtil; persisted to the backend as `tldraw_shape` blocks that carry the full serialised shape props.

Key rules for custom shapes:
- `getIndicatorPath` must use `(0, 0, w, h)` as origin — **not** `(-w/2, -h/2, w/2, h/2)`.
- Interactive elements inside `HTMLContainer` must call `onPointerDown={(e) => e.stopPropagation()}`.
- Shape `meta` carries envelope fields: `blockId`, `canvasId`, `source`, `kind`.

**`tldraw-canvas.tsx` component overrides:**
- `MenuPanel: null`, `MainMenu: null (removed from top-left)`, `PageMenu: null`, `Minimap: null` — removes top-left chrome so it doesn't overlap the back/save overlay buttons.
- `NavigationPanel: BottomMainMenu` — replaces the zoom-percentage widget at the bottom-left with just the `DefaultMainMenu` hamburger.
- `HelpMenu: null` — clears the bottom-right corner for the chat-toggle button.
- `Toolbar` and `StylePanel` are **not** overridden — tldraw's native drawing toolbar (bottom-center) and style panel (top-right) are both active.
- **No `persistenceKey`** — all shape state is persisted exclusively to the backend; each canvas loads only its own data and new canvases start blank.

### Shape Persistence (`lib/shape-persist.ts`)

`registerShapePersist(editor, canvasId)` registers three side-effect handlers and returns a cleanup function:

1. **Change handler** — custom block shapes: geometry debounced 500 ms, content debounced 800 ms. Native tldraw shapes: any change debounced 800 ms (saves position + full props together).
2. **Create handler** — for `embed` and all native tldraw shape types: if the shape has no `meta.blockId`, creates a backend block and writes the returned `blockId` back into `shape.meta`. After `createBlock` resolves, immediately patches with the latest shape state to capture changes that arrived while the API call was in-flight.
3. **Delete handler** — calls `deleteBlock(blockId)` immediately for any managed shape removal.

`saveAll(editor)` — force-flushes all managed shapes without debounce; used by the explicit Save button.

### `lib/block-to-shape.ts`

- `blockToShape(block)` — converts a `CanvasBlock` from the backend into a `TLShapePartial`. Handles `tldraw_shape` blocks specially: the real tldraw shape type comes from `content.tldraw_type` and props are restored verbatim.
- `shapeToTldrawContent(shape)` — inverse for native tldraw shapes; captures `props`, `rotation`, `opacity`, `is_locked`.
- `shapePropsToContent(shapeType, props)` — inverse for custom block shapes.

### `CanvasWorkspace` (`components/canvas-workspace.tsx`)

Orchestrates the canvas page:
1. Loads blocks from the backend on editor mount (calls `loadBlocks`, creates shapes, calls `zoomToFit`).
2. Registers `registerShapePersist` for all shape sync.
3. Listens to the mock socket for AI-generated blocks.
4. Renders a top-left overlay with a **back button** (→ `/dashboard`) and an explicit **Save button** (`saveAll`).
5. Renders a **chat-toggle button** at the bottom-right.

### Block Content Types (`types/blocks.ts`)

```
BlockType = "text" | "pdf" | "image" | "video" | "diagram" | "quiz"
          | "flashcard_set" | "embed" | "tldraw_shape"
```

`TldrawShapeContent` carries `{ tldraw_type, props, rotation, opacity, is_locked }` — the complete serialised state of a native tldraw shape.

### Markdown Rendering

`components/canvas/shapes/markdown-content.tsx` wires together `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` + `rehype-highlight`. KaTeX CSS is imported in `app/layout.tsx`; the highlight.js palette is in `packages/ui/src/styles/globals.css`.

### CSS / Theming

- **Tailwind v4** — configured via `@import "tailwindcss"` in `packages/ui/src/styles/globals.css`.
- Custom fonts (Baloo 2, Nunito, Geist Mono) loaded by Next.js font optimization in `app/layout.tsx`.
- Design tokens: `bg-[#fff7df]` cream, `#25211b` dark ink, `#7c5cff` purple accent, plus pastels (`#ffe38a`, `#ffc4df`, `#b8f7d4`, `#8ce8ff`).
- Card style: `rounded-[2rem] ring-2 ring-[#25211b] shadow-[0_N px_0_#25211b]`.

### Authentication

`@axion/auth` wraps `better-auth` with the Drizzle adapter **and** the `jwt()` plugin. The jwt plugin exposes `GET /api/auth/token` which returns a short-lived **EdDSA (Ed25519)** JWT. The Next.js catch-all at `app/api/auth/[...all]/route.ts` handles all auth endpoints. Client Components use `authClient` from `lib/auth-client.ts`.

---

## Backend (FastAPI)

The backend is **live and integrated** with the frontend. It runs via Docker Compose against a local Postgres instance (separate from Neon).

### Auth (`core/auth.py`, `core/jwks.py`, `core/jwt.py`)

- Fetches the JWKS from `BETTER_AUTH_URL/api/auth/jwks` (cached, one-refresh fallback).
- better-auth uses **EdDSA / Ed25519** (OKP key type). `python-jose` does not support EdDSA, so `_verify_eddsa` in `core/jwt.py` uses the `cryptography` library directly (`Ed25519PublicKey.from_public_bytes`).
- Falls back to ES256 / P-256 via `_verify_es256` (converts JWK to PEM because python-jose can't parse raw EC JWK dicts).
- `get_current_user` FastAPI dependency extracts `sub`, `email`, `name` from the verified payload.

### REST API (`routers/canvas.py`)

All endpoints require `Authorization: Bearer <jwt>`.

```
GET    /canvases                      → list[CanvasRead]   200
POST   /canvases                      → CanvasRead          201
GET    /canvases/{canvas_id}          → CanvasRead          200
PATCH  /canvases/{canvas_id}          → CanvasRead          200
DELETE /canvases/{canvas_id}          →                     204

GET    /canvases/{canvas_id}/blocks   → list[BlockRead]     200
POST   /canvases/{canvas_id}/blocks   → BlockRead           201
PATCH  /blocks/{block_id}             → BlockRead           200
DELETE /blocks/{block_id}             →                     204
```

### Data Model

**Canvas** — `id` (UUID PK), `user_id` (String, JWT sub), `name`, `created_at`, `updated_at`. `block_count` is computed at query time (no DB column).

**Block** — `id` (UUID PK), `canvas_id` (FK → canvases, CASCADE), `user_id` (String, denormalised), `type` (String), `source` (`"user"` | `"ai_generated"`), `content` (JSONB — polymorphic, matches `BlockContent` union), `position_x`, `position_y`, `width`, `height`, `created_at`, `updated_at`.

`BlockRead.from_orm_block()` re-assembles flat geometry columns into `position: {x, y}` and `size: {width, height}` to match the frontend contract.

### Logging (`core/logger.py`)

Named logger `axion`. Level controlled by `LOG_LEVEL` env var (default `INFO`). `httpx` and `uvicorn.access` loggers are quieted to `WARNING`.

### Shared DB Note

The frontend (Drizzle / Neon) and backend (SQLAlchemy / local Docker Postgres) use **separate databases**. Alembic's `env.py` uses `_include_name` to filter only `canvases` and `blocks` tables; Drizzle's `drizzle.config.ts` uses `tablesFilter` to exclude them.
