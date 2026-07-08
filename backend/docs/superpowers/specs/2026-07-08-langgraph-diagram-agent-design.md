# LangGraph Diagram Agent Design

## Goal

Migrate the existing diagram agent from a single LLM tool-call pass to a backend-owned LangGraph agent while preserving the current tldraw editing model: the frontend applies streamed actions to the live `Editor`, and existing shape persistence side effects save those edits to the backend.

The agent should behave closer to tldraw's `templates/agent` while fitting this app's FastAPI architecture:

- stream shape actions as soon as they are available, not after the whole diagram is complete
- keep an agent todo list during a prompt
- receive richer canvas context, including viewport, selection, simple lints, and optionally a screenshot
- review its own generated result and schedule corrections when visual issues are detected

## Current State

The current endpoint is `POST /canvases/{canvas_id}/agent/prompt` in `backend/app/routers/agent.py`.

It currently:

- authenticates the user and verifies canvas ownership
- receives `{ message, shapes, history }`
- builds a system prompt with `core/agent_prompt.py`
- calls `LLMClient.generate_actions(...)` once
- validates the returned batch with `AgentActionBatch`
- streams each completed action over SSE

The frontend hook `frontend/apps/web/src/hooks/useDiagramAgent.ts` already reads the SSE stream and applies each action immediately through `applyAgentAction`. Persistence is intentionally indirect: `registerShapePersist` observes the editor changes and writes the resulting tldraw shapes as blocks.

This means the migration should not introduce direct backend block writes from the agent.

## Architecture

Use a backend-owned LangGraph graph in Python. The graph controls planning, action generation, todo updates, review requests, and completion. The frontend remains responsible for rendering and applying tldraw actions because only the browser has the live `Editor` and can accurately capture screenshots.

Proposed backend modules:

- `backend/app/agents/diagram/state.py`: graph state models and event types
- `backend/app/agents/diagram/graph.py`: LangGraph construction and node wiring
- `backend/app/agents/diagram/nodes.py`: node implementations
- `backend/app/agents/diagram/prompts.py`: prompt sections for planning, actions, review, and rules
- `backend/app/agents/diagram/streaming.py`: SSE event serialization helpers

The existing `schemas/agent.py` action schema remains the base contract for shape edits. It will be extended with non-shape event/action types for todo and status updates.

## Request Context

Extend `AgentPromptRequest` to include richer canvas context:

```json
{
  "message": "Draw a signup funnel",
  "history": [{ "role": "user", "text": "..." }],
  "shapes": [{ "id": "shape:...", "type": "geo", "x": 0, "y": 0, "w": 150, "h": 80, "text": "..." }],
  "todos": [{ "id": "t1", "text": "Create main steps", "status": "done" }],
  "viewport": { "x": 0, "y": 0, "w": 1200, "h": 800 },
  "selection": ["shape:..."],
  "lints": [{ "type": "overlap", "shape_ids": ["shape:a", "shape:b"], "message": "Text boxes overlap" }],
  "screenshot": "data:image/jpeg;base64,..."
}
```

Fields besides `message`, `history`, and `shapes` are optional. This keeps the endpoint usable even if screenshot capture fails or the canvas has no selection.

The screenshot is produced by the frontend using tldraw's export APIs over the current agent viewport. The backend does not attempt to render tldraw.

## LangGraph State

The graph state should include:

- `canvas_id`
- `user_id`
- `message`
- `history`
- `shapes`
- `todos`
- `viewport`
- `selection`
- `lints`
- `screenshot`
- `iteration`
- `emitted_actions`
- `needs_review`
- `done`

The todo list is ephemeral for the request unless the frontend chooses to retain and resend it in future requests. No new database table is required for the first implementation.

## Graph Flow

Initial graph:

1. `prepare_context`
2. `plan_todos`
3. `generate_actions`
4. `review_or_finish`
5. Optional second `generate_actions` pass for fixes
6. `finish`

`prepare_context` normalizes request data and trims oversized context.

`plan_todos` creates or updates a small task list for the current prompt. It emits todo events immediately so the UI can show progress.

`generate_actions` calls the model with structured output/tool calling and streams valid shape actions as soon as each action is complete. It should not wait for an entire action batch. This is the most important behavioral change.

`review_or_finish` checks current known lints, action results, and the latest visual context. If the graph needs a fresh browser screenshot after applying actions, it emits a `review_request` SSE event. Because SSE is one-way, the first implementation does not pause an in-memory graph waiting for browser input. The frontend captures updated canvas context and starts a second same-route review request with that context.

`finish` emits a final assistant message and the SSE `done` event. If a `review_request` was emitted, `done` means the current stream is complete and the frontend may start the review request.

## Streaming Protocol

Keep SSE as the transport for now. It already exists and works with the current hook.

Each event should be explicit:

```text
event: action
data: {"action":"create", ...}

event: todo
data: {"id":"t1","text":"Create funnel steps","status":"in-progress"}

event: status
data: {"text":"Reviewing spacing"}

event: review_request
data: {"reason":"Check the newly created funnel layout","message":"Review the newly applied canvas and fix visual issues.","viewport":{"x":0,"y":0,"w":1200,"h":800}}

event: done
data: {}
```

For backward compatibility with the current frontend parser, action events may still include a plain `data: {...}` payload. The frontend parser should be updated to read `event:` names so it can route todo, status, and review events without trying to apply them as shape actions.

Shape actions must be emitted as soon as they validate. If a model streams partial JSON, the backend should parse incrementally and emit only complete valid action objects. Partial/incomplete shape actions are not required in the first implementation.

## Model Integration

Use LangChain chat models through LangGraph. Keep provider selection config-driven through `LLM_MODEL` and the existing provider API key environment variables.

The current `litellm` wrapper can be retired for diagram-agent execution if LangChain provider packages are used directly. If minimizing provider churn is more important, a custom LangChain-compatible wrapper around `litellm` is acceptable, but the graph itself should be LangGraph-native.

Structured shape output should preserve the existing small-tool approach where practical because previous commits found it more reliable across Gemini, Anthropic, and OpenAI than a large polymorphic schema.

## Todo List

Add a `todo` event type and schema:

- `id`: stable id for the current request, such as `t1`
- `text`: task description
- `status`: `todo`, `in-progress`, or `done`

The agent can emit todos during planning and update statuses during action generation and review. The frontend displays them in the chat panel or progress area. Persistence is not required initially; the frontend can keep the latest todo list in component state and include it in the next prompt if desired.

## Self-Review

Self-review has two levels:

1. Textual/geometric review using shape summaries and lints.
2. Visual review using a screenshot captured by the frontend.

Frontend lints should be simple and deterministic for the first pass:

- overlapping shape bounds
- text overflow where tldraw exposes `growY`
- arrows without start or end bindings

The backend graph can request a fresh review after applying actions by emitting `review_request`. The frontend responds by sending updated shapes, lints, viewport, screenshot, current todos, and the review message back to the same prompt endpoint as an internal review request. This avoids pretending the backend can see the rendered canvas before the browser applies streamed edits.

To keep scope controlled, the first implementation should support at most one automatic review/fix iteration per user prompt.

## Frontend Changes

Update `useDiagramAgent` and related types to:

- send viewport bounds, selection ids, todo list, lints, and optional screenshot
- parse named SSE events
- apply `action` events immediately
- update todo UI from `todo` events
- show transient progress from `status` events
- handle `review_request` by capturing updated canvas context and calling the same backend prompt endpoint with the supplied review message

The existing `applyAgentAction` and `sanitizeAgentAction` functions should remain the main action application layer.

## Backend Endpoint Shape

Keep the public route stable:

- `POST /canvases/{canvas_id}/agent/prompt`

Do not add a continuation route in the first implementation. Visual review is modeled as a second internal call to the same prompt endpoint with `review: true`, updated canvas context, and a hidden agent-facing message such as `Review the newly applied canvas and fix visual issues.`

This keeps deployment simple and avoids in-memory graph run persistence. A future WebSocket or resumable graph checkpoint can replace this if multi-step agent loops need stronger server-side continuity.

## Error Handling

- Invalid model actions are logged and skipped when possible.
- If all generated actions are invalid, emit an `error` SSE event and end the stream.
- If screenshot capture is unavailable, continue with shape summaries and lints.
- If the model provider does not support reliable streaming structured output, emit actions as they become available from completed tool calls, but do not wait until final post-processing to send the whole diagram.

## Testing

Backend tests:

- validates extended request schema
- verifies SSE serialization for action, todo, status, review, error, and done events
- verifies graph emits an action before completion for a fake streaming model
- verifies malformed model output does not crash the stream

Frontend tests or type checks:

- verifies named SSE events route correctly
- verifies action events still call `applyAgentAction`
- verifies todo/status events update UI state without touching the canvas
- verifies request context serialization includes viewport, selection, and lints

Manual verification:

- prompt for a multi-shape diagram and confirm shapes appear incrementally
- prompt for a follow-up edit and confirm existing shape ids are used
- create overlapping shapes, prompt the agent to clean up, and confirm review/lints guide the fix

## Non-Goals

- Do not add a database table for agent memory or todos in this migration.
- Do not rewrite shape persistence.
- Do not port the full tldraw template manager/mode system to the frontend.
- Do not support unlimited autonomous loops in the first implementation.
- Do not make the backend directly write canvas blocks for agent actions.

## Open Decisions Resolved

- Ownership: backend-owned LangGraph.
- Transport: keep SSE.
- Streaming behavior: stream shape actions as soon as complete and valid.
- Visual self-review: frontend captures visual context; backend orchestrates review.
- Persistence: keep existing editor side-effect persistence.
