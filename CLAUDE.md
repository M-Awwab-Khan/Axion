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
└── backend/           # FastAPI + SQLAlchemy (placeholder, not yet integrated)
    └── app/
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

# Database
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
make up          # start API + DB containers
make test        # run pytest inside container
make lint        # ruff check --fix
make migrate msg="description"   # generate Alembic migration
make exec-migration              # apply migrations
```

---

## Environment Variables

Required in `frontend/apps/web/.env` (see `packages/env/src/server.ts` for the full schema):

```
DATABASE_URL=                 # Neon Postgres connection string
BETTER_AUTH_SECRET=           # ≥32-char secret
BETTER_AUTH_URL=              # e.g. http://localhost:3001
CORS_ORIGIN=                  # e.g. http://localhost:3001
GOOGLE_OAUTH_CLIENT_ID=       # from Google Cloud Console
GOOGLE_OAUTH_CLIENT_SECRET=   # from Google Cloud Console
```

Google OAuth requires an authorised redirect URI in the Google Cloud Console:
`http://localhost:3001/api/auth/callback/google` (dev) — update to the production domain before deploying.

Drizzle reads env from `apps/web/.env` via `packages/db/drizzle.config.ts`.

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

### The Mock Data Seam

The frontend has **no real backend integration yet**. Two mock stores in `lib/` mirror the shape of future REST endpoints:

- **`canvas-store.ts`** — block CRUD (`loadBlocks`, `createBlock`, `patchBlock`) → replaces with `/canvases/:id/blocks`
- **`canvas-list-store.ts`** — canvas CRUD (`listCanvases`, `createCanvas`, `renameCanvas`, `deleteCanvas`) → replaces with `/canvases`

`useCanvasSocket` in `hooks/useCanvasSocket.ts` mocks the WebSocket pipeline that the AI backend will eventually emit real-time status and `block_created` events over.

### Canvas Architecture (tldraw)

The canvas is built on **tldraw 5**. Every piece of content is a custom `BaseBoxShapeUtil` subclass in `components/canvas/shapes/`:

| Shape type | File | Notes |
|---|---|---|
| `text-block` | `text-block-shape.tsx` | Edit/preview modes; renders markdown via `MarkdownContent` |
| `image-block` | `image-block-shape.tsx` | |
| `video-block` | `video-block-shape.tsx` | |
| `pdf-block` | `pdf-block-shape.tsx` | |
| `diagram-block` | `diagram-block-shape.tsx` | Mermaid / SVG |
| `quiz-block` | `quiz-block-shape.tsx` | Interactive MCQ |
| `flashcard-set-block` | `flashcard-set-block-shape.tsx` | Flippable cards |

Key rules for custom shapes:
- `getIndicatorPath` must use `(0, 0, w, h)` as origin — **not** `(-w/2, -h/2, w/2, h/2)`. The centered form misaligns the selection box.
- Interactive elements (buttons, inputs) inside `HTMLContainer` must call `onPointerDown={(e) => e.stopPropagation()}` or tldraw's select tool intercepts the event before it reaches the element.
- Shape `meta` (set at creation via `block-to-shape.ts`) carries envelope fields: `blockId`, `canvasId`, `source`, `kind`.

`CanvasWorkspace` (`components/canvas-workspace.tsx`) orchestrates:
1. Loading blocks from the mock store on mount
2. Listening to the mock socket for AI-generated blocks
3. Debounced shape-geometry persistence on drag/resize

### Markdown Rendering

`components/canvas/shapes/markdown-content.tsx` is a standalone component used by `text-block-shape.tsx` (and intended for chat messages). It wires together `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` + `rehype-highlight`. KaTeX CSS is imported in `app/layout.tsx`; the highlight.js token palette is defined directly in `packages/ui/src/styles/globals.css`.

### CSS / Theming

- **Tailwind v4** — configured via `@import "tailwindcss"` in `packages/ui/src/styles/globals.css`.
- Custom fonts (Baloo 2, Nunito, Geist Mono) are loaded by Next.js font optimization in `app/layout.tsx` and exposed as CSS variables (`--font-baloo`, `--font-nunito`, `--font-geist-mono`). They are wired into Tailwind's theme as `font-display`, `font-sans`, `font-mono` in the `@theme inline` block of `globals.css`.
- Design tokens: `bg-[#fff7df]` cream background, `#25211b` dark ink, `#7c5cff` purple accent, plus pastel accent colors (`#ffe38a`, `#ffc4df`, `#b8f7d4`, `#8ce8ff`).
- Card style: `rounded-[2rem] ring-2 ring-[#25211b] shadow-[0_N px_0_#25211b]` — all cards use this heavy bottom-shadow + dark ring pattern.

### Authentication

`@axion/auth` wraps `better-auth` with Drizzle adapter. The Next.js catch-all at `app/api/auth/[...all]/route.ts` handles all auth endpoints. Server Components call `auth.api.getSession({ headers })` to read the session. Client Components use `authClient` from `lib/auth-client.ts` (which exposes `useSession`, `signIn`, `signOut`).

---

## Backend (FastAPI)

The backend is a **starter scaffold** — not yet integrated with the frontend. It runs via Docker Compose. The intended architecture (documented in `docs/learning_canvas_requirements.md`) is:

- FastAPI gateway → LangGraph agent orchestrator
- Four pipelines: animation (Manim + Deepgram), diagram, Q&A, quiz/flashcard generation
- WebSocket for real-time status streaming back to the frontend
- pgvector for semantic retrieval over canvas blocks

The production contract for the WebSocket protocol is defined as types in `hooks/useCanvasSocket.ts`.
