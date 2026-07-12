# Canvas Chat Persistence

## Goal

Persist multiple educational chat conversations for each canvas so they survive
reloads and can be selected, renamed, created, and deleted from the chat tray.

## Data Model

Use normalized relational tables.

`chat_sessions` has a UUID ID, `canvas_id`, `user_id`, title, and timestamps.
It belongs to a canvas and cascades when its canvas is deleted.

`chat_messages` has a UUID ID, `session_id`, role (`user` or `assistant`),
Markdown content, optional JSONB `follow_ups`, and timestamp. It cascades when
its session is deleted. Messages order by creation time.

Local composer file state is not persisted. It is omitted from these tables and
from request payloads until the application supports uploads and prompt ingestion.

## APIs

- `GET /canvases/{canvas_id}/chat-sessions`
- `POST /canvases/{canvas_id}/chat-sessions`
- `PATCH /chat-sessions/{session_id}`
- `DELETE /chat-sessions/{session_id}`
- `GET /chat-sessions/{session_id}/messages`
- `POST /chat-sessions/{session_id}/messages`

Every API verifies the authenticated user owns the canvas and that each child
record belongs to its requested parent. Session lists return session metadata,
not full transcripts. Messages support a bounded recent initial page and an
older-history cursor shape.

## Frontend Sync

The workspace loads session metadata and the latest session's recent messages.
If a canvas has no persisted chats, it displays the existing welcome message in
memory and creates a session only when the user sends their first prompt.

The user message is persisted before the agent request. Assistant messages are
persisted when their SSE `message` action arrives, including optional follow-ups.
The UI renders optimistically. A failed persistence operation retains visible
content and exposes a retryable error rather than silently dropping history.

Session titles start as `New chat` and patch from the first user prompt. The
current chat tray switcher uses persisted sessions rather than ephemeral state.

## Agent Context

Persistence does not increase model context automatically. The existing trimmed
history window remains the source of each agent request. Older messages are
available in the UI but not implicitly supplied to models.
