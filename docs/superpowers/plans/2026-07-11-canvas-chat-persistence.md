# Canvas Chat Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist canvas-scoped chat sessions and messages across reloads.

**Architecture:** Normalized SQLAlchemy session/message tables provide ownership-checked REST APIs. The canvas workspace loads persisted sessions, writes user and assistant messages through the API, and keeps local file context ephemeral.

**Tech Stack:** FastAPI, SQLAlchemy, Alembic, PostgreSQL JSONB, Pydantic, Next.js, React, TypeScript.

## Global Constraints

- Sessions and messages belong to both a canvas and its owner.
- Canvas deletion cascades to all chat data.
- Local composer files remain browser-only.
- Existing agent history remains trimmed before model requests.
- Do not add automated tests; verify with lint, type checks, migrations, build, and manual flows.

---

### Task 1: Add Chat Persistence Models And Migration

**Files:**
- Create: `backend/app/models/chat_session.py`
- Modify: `backend/app/models/canvas.py`
- Modify: `backend/app/models/__init__.py`
- Create: `backend/app/migrations/versions/f4a5b6c7d8e9_add_canvas_chat_tables.py`

- [ ] Add `ChatSession` and `ChatMessage` models with UUID IDs, ownership fields, cascade FKs, timestamps, role, Markdown content, and JSONB follow-ups.
- [ ] Register relationships on `Canvas` and model imports.
- [ ] Add an Alembic migration chained from `e3c4d5f6a7b8`.
- [ ] Apply migration and run backend lint.

### Task 2: Add Schemas, Service, And REST APIs

**Files:**
- Create: `backend/app/schemas/chat.py`
- Create: `backend/app/services/chat.py`
- Create: `backend/app/routers/chat.py`
- Modify: `backend/app/routers/__init__.py`
- Modify: `backend/app/main.py`

- [ ] Add create/read/patch schemas for sessions and messages.
- [ ] Enforce canvas, session, and user ownership in one focused service.
- [ ] Expose session listing/creation and session message listing/creation routes.
- [ ] Return recent messages with a cursor-compatible limit parameter.
- [ ] Run backend Ruff and compile checks.

### Task 3: Add Frontend API Client And Persistent Session Loading

**Files:**
- Create: `frontend/apps/web/src/lib/api/chat.ts`
- Modify: `frontend/apps/web/src/components/canvas-workspace.tsx`
- Modify: `frontend/apps/web/src/components/canvas/types.ts`

- [ ] Mirror chat API schemas in TypeScript.
- [ ] Load session metadata and active-session messages on canvas mount.
- [ ] Create the first persisted session only on the first send.
- [ ] Persist user messages before agent requests and assistant messages after SSE delivery.
- [ ] Persist title from first user prompt and retain retryable UI errors.
- [ ] Run web TypeScript checks.

### Task 4: Wire Chat Tray Session Operations And Documentation

**Files:**
- Modify: `frontend/apps/web/src/components/chat/chat-panel.tsx`
- Modify: `docs/canvas.md`
- Modify: `docs/backend.md`

- [ ] Wire new, switch, rename, and delete actions to APIs with optimistic state.
- [ ] Preserve local file state only in the current browser session.
- [ ] Document storage boundaries and API ownership rules.
- [ ] Run backend lint, web build, and `git diff --check`.

## Plan Self-Review

- Covers relational data, migrations, APIs, ownership, frontend sync, agent-message persistence, and explicit local-file exclusion.
- No block schema or model context behavior changes are required.
