# Chat Tray Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the docked chat sidebar with a floating study tray supporting frontend-only conversation sessions, local files, voice input, follow-ups, and markdown export.

**Architecture:** `CanvasWorkspace` owns frontend-only chat sessions and active-session state. Focused chat components render the floating tray, session switcher, message actions, and composer. Existing canvas block APIs create the exported markdown block; the agent SSE contract gains optional structured follow-ups.

**Tech Stack:** Next.js, React, TypeScript, Framer Motion, tldraw, Lucide, FastAPI, Pydantic.

## Global Constraints

- Desktop chat overlays the canvas and does not reduce its width.
- Sessions and local files remain frontend-only and reset on page refresh.
- Reuse the existing markdown/text block route for assistant-message export.
- Preserve existing canvas selection attachments and agent transport behavior.
- Do not add automated tests; validate with type checks, build, lint, and manual flows.

---

### Task 1: Define Chat Session And Follow-up Contracts

**Files:**
- Modify: `frontend/apps/web/src/components/canvas/types.ts`
- Modify: `frontend/apps/web/src/types/agent.ts`
- Modify: `frontend/apps/web/src/hooks/useCanvasAgent.ts`
- Modify: `backend/app/schemas/agent.py`
- Modify: `backend/app/agents/chat/graph.py`

- [ ] Add `ChatSession`, `LocalChatFile`, and optional `followUps` to frontend chat types.
- [ ] Add optional `follow_ups: list[str]` to assistant message SSE payloads.
- [ ] Have the chat agent request two to four next-step questions with its answer and emit them in the message action.
- [ ] Preserve agents that emit plain message actions by treating follow-ups as optional.
- [ ] Run backend Ruff and frontend type checks.

### Task 2: Move Chat State Into Frontend-only Sessions

**Files:**
- Modify: `frontend/apps/web/src/components/canvas-workspace.tsx`
- Create: `frontend/apps/web/src/components/chat/chat-session-switcher.tsx`

- [ ] Replace a single message array with active `ChatSession` state.
- [ ] Add new, switch, rename, and delete session operations; derive titles locally from the first prompt.
- [ ] Build a compact history sheet inside the tray header.
- [ ] Keep histories, local file context, and follow-ups separate per session.
- [ ] Run frontend type checks.

### Task 3: Rebuild The Chat As A Floating Study Tray

**Files:**
- Modify: `frontend/apps/web/src/components/canvas-workspace.tsx`
- Modify: `frontend/apps/web/src/components/chat/chat-panel.tsx`
- Create: `frontend/apps/web/src/components/chat/chat-message-actions.tsx`
- Modify: `frontend/apps/web/src/components/chat/chat-message.tsx`

- [ ] Replace the flex sidebar with a lower-right overlay tray and collapsed `Ask Axion` pill.
- [ ] Add a focus-mode dialog and mobile bottom-sheet layout.
- [ ] Widen assistant message reading width and add copy plus `Add to canvas` actions.
- [ ] Export the exact assistant Markdown as an existing text block at the viewport center.
- [ ] Render follow-up chips below the latest assistant response and send a chip on click.
- [ ] Run frontend build and manually verify drag, resize, export, focus mode, and mobile layout.

### Task 4: Implement Local File And Voice Composer Interactions

**Files:**
- Modify: `frontend/apps/web/src/components/chat/chat-composer.tsx`
- Create: `frontend/apps/web/src/components/chat/local-file-chips.tsx`

- [ ] Add hidden file picker, drag/drop events, file validation, and removable local file chips.
- [ ] Keep selection attachments and local files visibly distinct.
- [ ] Add browser Speech Recognition with idle, listening, error, and unsupported states.
- [ ] Keep local files out of backend requests for this release.
- [ ] Run frontend type checks and manually test picker, drop, removal, voice input, and unsupported-browser handling.

### Task 5: Final Documentation And Verification

**Files:**
- Modify: `docs/canvas.md`
- Modify: `docs/backend.md`

- [ ] Document session ephemerality, follow-up fields, local file limits, voice behavior, and markdown export.
- [ ] Run `pnpm check-types`, `pnpm --filter web build`, backend Ruff, and `git diff --check`.
- [ ] Manually verify session switching, canvas-wide tray behavior, follow-ups, export, local context, and normal chat responses.

## Plan Self-Review

- The tasks cover the approved placement, visual design, sessions, message export, structured follow-ups, local-only files, and voice input.
- The frontend owns all session/local-file state; the backend changes only the optional follow-up response contract.
- No backend persistence or new canvas block type is introduced.
