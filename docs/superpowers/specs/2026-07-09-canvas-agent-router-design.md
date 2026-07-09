# Canvas Agent Router Design

## Goal

The chat assistant should create the right kind of learning content directly on the canvas. Diagram requests should keep using the existing diagram agent. Quiz and flashcard requests should create first-class `quiz` and `flashcard_set` blocks instead of being forced through diagram-shape tools.

This design keeps `/canvases/{canvas_id}/agent/prompt` as the public endpoint, but changes the backend implementation from "always diagram agent" to a router that delegates to focused agents.

## Current State

- The frontend sends chat prompts through `useDiagramAgent` to `/canvases/{canvas_id}/agent/prompt`.
- The backend route always instantiates `DiagramAgent`.
- `DiagramAgent` streams named SSE events, mostly `action` events that mutate tldraw shapes in the live editor.
- Diagram changes persist through existing `registerShapePersist` side effects.
- Quiz and flashcard blocks already exist as custom block types:
  - `quiz` content: `{ type: "quiz", questions: [{ question, options, correct_index }] }`
  - `flashcard_set` content: `{ type: "flashcard_set", cards: [{ front, back }] }`
- Manual quiz/flashcard creation already goes through `createBlock(...)`, then `blockToShape(...)`.

## Design

Introduce a backend `CanvasAgentRouter` behind the existing agent route.

The router classifies each request into one of these intents:

- `diagram`: visual diagram creation or editing.
- `quiz`: quiz generation.
- `flashcard_set`: flashcard generation.
- `mixed`: requests that need more than one specialized agent.
- `clarify`: ambiguous requests where the assistant should ask one short follow-up.

The route remains:

```http
POST /canvases/{canvas_id}/agent/prompt
```

The route still performs the same canvas ownership check before streaming.

## Agent Boundaries

### Diagram Agent

The existing `DiagramAgent` remains focused on visual tldraw diagram work.

It continues to emit:

- `status`
- `todo`
- `action`
- `review_request`
- `review_done`
- `error`
- `done`

Diagram review behavior, screenshot context, `editable_shape_ids`, duplicate/no-op filtering, and delete-intent gating stay inside the diagram agent.

### Quiz Agent

The quiz agent generates validated `QuizBlockContent`.

It should emit one or more `block` events with:

```json
{
  "type": "quiz",
  "source": "ai_generated",
  "content": {
    "type": "quiz",
    "questions": [
      {
        "question": "...",
        "options": ["...", "...", "...", "..."],
        "correct_index": 0
      }
    ]
  },
  "position": { "x": 0, "y": 0 },
  "size": { "width": 340, "height": 280 }
}
```

Validation rules:

- At least one question.
- Each question has 2-6 answer options.
- `correct_index` must be within the options array.
- Empty question or option strings are invalid.

### Flashcard Agent

The flashcard agent generates validated `FlashcardSetBlockContent`.

It should emit one or more `block` events with:

```json
{
  "type": "flashcard_set",
  "source": "ai_generated",
  "content": {
    "type": "flashcard_set",
    "cards": [
      { "front": "...", "back": "..." }
    ]
  },
  "position": { "x": 0, "y": 0 },
  "size": { "width": 320, "height": 220 }
}
```

Validation rules:

- At least one card.
- `front` and `back` are non-empty.
- Cards should be concise enough to fit the current flashcard UI.

## SSE Contract

Add a new stream event type:

```ts
type AgentBlockEvent = {
  event: "block";
  data: CreateBlockInput;
};
```

Existing diagram `action` events are unchanged.

The frontend handles `block` events by:

1. Calling `createBlock(canvasId, event.data)`.
2. Converting the returned block with `blockToShape(block)`.
3. Creating the shape in the live editor.
4. Selecting the created shape or leaving selection unchanged if multiple blocks are created.

This keeps block persistence explicit for structured learning content and avoids relying on tldraw side effects for quiz/flashcard creation.

## Positioning

For quiz and flashcard blocks, default placement should use the current viewport.

- If a viewport exists, place the first generated block near the viewport center.
- If no viewport exists, fall back to a safe default such as `{ x: 300, y: 240 }`.
- If multiple blocks are emitted, offset each one diagonally or vertically so they do not overlap.

The backend can compute these positions from `AgentPromptRequest.viewport`. The frontend should still tolerate missing or invalid coordinates by clamping through existing editor behavior where possible.

## Mixed Requests

For mixed requests, the router streams delegated agents in sequence.

Example: "Draw OAuth flow and make a quiz about it."

1. Route to `DiagramAgent` first.
2. Stream diagram `action` events as they are produced.
3. Route to `QuizAgent` using the same prompt and the original canvas context.
4. Stream a `block` event for the quiz.
5. Stream a final assistant `message` summary.

The first implementation does not need generated diagram shapes to be fed back into the quiz agent within the same request. A future improvement can pass an updated shape summary after frontend application.

## Clarification Behavior

If the router cannot confidently determine intent, it should emit a `message` action asking one concise follow-up. It should not create speculative blocks.

Example:

```json
{
  "event": "action",
  "data": {
    "action": "message",
    "text": "Do you want a quiz, flashcards, or a visual diagram for this topic?"
  }
}
```

## Frontend Changes

Rename the frontend hook conceptually from diagram-specific to canvas-wide:

- `useDiagramAgent` becomes `useCanvasAgent`.
- Existing diagram action handling remains intact.
- Add `block` event handling.
- `CanvasWorkspace` imports the new hook but keeps the same chat UI flow.
- Update welcome copy from "ask me to generate diagrams" to include quizzes and flashcards.

The event parser can continue using named SSE events.

## Backend Changes

Add a new package boundary under `backend/app/agents`:

```text
agents/
  canvas/
    router.py
    intent.py
    events.py
  diagram/
    ...existing files...
  quiz/
    graph.py
    llm.py
    prompts.py
  flashcards/
    graph.py
    llm.py
    prompts.py
```

The exact file layout can stay smaller during implementation if the interfaces remain clear.

The route should depend on `CanvasAgentRouter` rather than `DiagramAgent` directly.

## Error Handling

- Invalid generated block content emits `error` and does not create that block.
- If one part of a mixed request succeeds and a later part fails, keep the successful streamed changes and report the failed part.
- If the LLM emits no valid content, return an `error` with a user-facing message.
- The frontend should surface `error` events through the existing assistant error message path.

## Non-Goals

- No draft-and-confirm UI for generated quizzes or flashcards.
- No quiz-answer persistence changes.
- No flashcard progress persistence changes.
- No changes to manual toolbar creation.
- No official cloud-provider icon imports.
- No migration of existing diagram review logic into the router.

## Manual Verification

Use these prompts after implementation:

- "Make 8 flashcards about TCP vs UDP."
- "Create a 5-question quiz about DNS caching."
- "Draw the OAuth authorization-code flow and make a quiz about it."
- "Make this bigger" after a diagram request, to confirm existing diagram follow-up behavior still works.
- "Quiz me" with no topic, to confirm the router asks a clarification instead of guessing.

## Open Risk

`TldrawShapeContent` currently includes arrow `bindings` on the frontend type, but the backend schema does not show the same field. That mismatch is adjacent to this design and should be fixed separately or during implementation if it blocks validation.
