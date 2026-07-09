# Canvas Agent Router Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Route chat prompts to specialized diagram, quiz, and flashcard agents so generated quizzes and flashcards appear directly on the canvas as first-class blocks.

**Architecture:** Keep `POST /canvases/{canvas_id}/agent/prompt` stable and replace its direct `DiagramAgent` dependency with a `CanvasAgentRouter`. The router classifies each prompt, delegates diagram work to the existing diagram agent, and delegates structured learning content to focused quiz/flashcard agents that stream new `block` SSE events consumed by the frontend through the existing block API.

**Tech Stack:** FastAPI, Pydantic, LangChain chat models, SSE, Next.js, React, TypeScript, tldraw.

## Global Constraints

- Keep `POST /canvases/{canvas_id}/agent/prompt` stable.
- Diagram requests continue using the existing `DiagramAgent` and existing `action` SSE behavior.
- Quiz and flashcard requests create blocks directly on the canvas with `source: "ai_generated"`.
- Structured generated blocks use the existing block REST API on the frontend: `createBlock(...)`, then `blockToShape(...)`.
- Do not add a draft-and-confirm UI for generated quizzes or flashcards.
- Do not change quiz answer persistence or flashcard progress persistence.
- Do not migrate diagram review logic into the router.
- Backend verification commands run from `backend/`; frontend verification commands run from `frontend/`.
- User prefers manual verification and not TDD-heavy execution; add small validation helpers where useful, but do not build a large test suite for this change.

---

## File Structure

Create or modify these files:

- `backend/app/schemas/agent.py`: add `block` stream event support and shared generated-block event typing.
- `backend/app/schemas/block.py`: add missing arrow `bindings` field to keep backend/frontend schemas aligned while touching agent schemas.
- `backend/app/agents/canvas/__init__.py`: package marker for canvas-wide routing.
- `backend/app/agents/canvas/intent.py`: lightweight deterministic prompt classifier.
- `backend/app/agents/canvas/placement.py`: viewport-based generated block positioning helper.
- `backend/app/agents/canvas/router.py`: orchestration layer that delegates to specialized agents.
- `backend/app/agents/quiz/__init__.py`: package marker.
- `backend/app/agents/quiz/prompts.py`: quiz-generation prompt.
- `backend/app/agents/quiz/llm.py`: quiz LLM wrapper and validation.
- `backend/app/agents/quiz/graph.py`: quiz agent stream adapter that emits `block` and `action` message events.
- `backend/app/agents/flashcards/__init__.py`: package marker.
- `backend/app/agents/flashcards/prompts.py`: flashcard-generation prompt.
- `backend/app/agents/flashcards/llm.py`: flashcard LLM wrapper and validation.
- `backend/app/agents/flashcards/graph.py`: flashcard agent stream adapter that emits `block` and `action` message events.
- `backend/app/routers/agent.py`: depend on `CanvasAgentRouter` instead of `DiagramAgent`.
- `frontend/apps/web/src/types/agent.ts`: rename comments to canvas agent and add `block` event type.
- `frontend/apps/web/src/hooks/useCanvasAgent.ts`: replace diagram-specific hook with canvas-wide event handling.
- `frontend/apps/web/src/hooks/useDiagramAgent.ts`: remove after `useCanvasAgent` is wired.
- `frontend/apps/web/src/components/canvas-workspace.tsx`: import `useCanvasAgent`, update welcome copy.
- `docs/backend.md`: document `block` SSE events and routing behavior.
- `docs/canvas.md`: document AI-created quiz/flashcard blocks.
- `CLAUDE.md`: update the non-obvious agent rule summary.

---

### Task 1: Backend Event Schemas And Placement Helpers

**Files:**
- Modify: `backend/app/schemas/agent.py`
- Modify: `backend/app/schemas/block.py`
- Create: `backend/app/agents/canvas/__init__.py`
- Create: `backend/app/agents/canvas/intent.py`
- Create: `backend/app/agents/canvas/placement.py`

**Interfaces:**
- Consumes: `schemas.block.BlockCreate`, `schemas.agent.AgentPromptRequest`, `schemas.agent.AgentViewport`.
- Produces: `AgentStreamEvent.event` supporting `"block"`; `classify_agent_intents(message: str) -> list[CanvasAgentIntent]`; `block_position(viewport: AgentViewport | None, index: int, width: float, height: float) -> dict[str, float]`.

- [ ] **Step 1: Add `block` to backend stream events**

Modify `backend/app/schemas/agent.py` so `AgentStreamEvent` accepts the new event:

```python
class AgentStreamEvent(BaseModel):
    event: Literal[
        "action",
        "todo",
        "status",
        "review_request",
        "review_done",
        "block",
        "error",
        "done",
    ]
    data: dict
```

- [ ] **Step 2: Align backend tldraw shape schema with frontend bindings**

Modify `backend/app/schemas/block.py` near `TldrawAsset` and `TldrawShapeContent`:

```python
class TldrawArrowBinding(BaseModel):
    terminal: Literal["start", "end"]
    target_block_id: str | None = None
    target_shape_id: str | None = None
    normalized_anchor: dict[str, float]
    is_exact: bool
    is_precise: bool
    snap: Literal["none", "edge", "center", "edge-point"]


class TldrawShapeContent(BaseModel):
    type: Literal["tldraw_shape"]
    tldraw_type: str
    props: dict[str, Any]
    rotation: float = 0.0
    opacity: float = 1.0
    is_locked: bool = False
    asset: TldrawAsset | None = None
    bindings: list[TldrawArrowBinding] | None = None
```

- [ ] **Step 3: Add canvas package marker**

Create `backend/app/agents/canvas/__init__.py`:

```python
"""Canvas-wide agent routing."""
```

- [ ] **Step 4: Add deterministic intent classifier**

Create `backend/app/agents/canvas/intent.py`:

```python
from typing import Literal

CanvasAgentIntent = Literal["diagram", "quiz", "flashcard_set", "clarify"]

_QUIZ_TERMS = ("quiz", "question", "questions", "mcq", "multiple choice", "test me")
_FLASHCARD_TERMS = ("flashcard", "flash card", "cards", "memorize", "study cards")
_DIAGRAM_TERMS = (
    "diagram",
    "draw",
    "flow",
    "flowchart",
    "architecture",
    "map",
    "visualize",
    "sequence",
    "chart",
)
_EDIT_TERMS = (
    "make this",
    "make it",
    "move",
    "resize",
    "bigger",
    "smaller",
    "align",
    "space",
    "delete",
    "remove",
    "change",
)


def classify_agent_intents(message: str) -> list[CanvasAgentIntent]:
    text = message.lower().strip()
    intents: list[CanvasAgentIntent] = []
    if any(term in text for term in _DIAGRAM_TERMS) or any(term in text for term in _EDIT_TERMS):
        intents.append("diagram")
    if any(term in text for term in _QUIZ_TERMS):
        intents.append("quiz")
    if any(term in text for term in _FLASHCARD_TERMS):
        intents.append("flashcard_set")
    if intents:
        return intents
    return ["clarify"]
```

- [ ] **Step 5: Add viewport placement helper**

Create `backend/app/agents/canvas/placement.py`:

```python
from schemas.agent import AgentViewport

DEFAULT_X = 300.0
DEFAULT_Y = 240.0
OFFSET = 36.0


def block_position(
    viewport: AgentViewport | None,
    index: int,
    width: float,
    height: float,
) -> dict[str, float]:
    if viewport:
        x = viewport.x + viewport.w / 2 - width / 2
        y = viewport.y + viewport.h / 2 - height / 2
    else:
        x = DEFAULT_X
        y = DEFAULT_Y
    return {"x": x + index * OFFSET, "y": y + index * OFFSET}
```

- [ ] **Step 6: Verify backend syntax**

Run from `backend/`:

```bash
uv run ruff check app/schemas/agent.py app/schemas/block.py app/agents/canvas/intent.py app/agents/canvas/placement.py
```

Expected: ruff reports no errors for these files.

---

### Task 2: Quiz And Flashcard Agents

**Files:**
- Create: `backend/app/agents/quiz/__init__.py`
- Create: `backend/app/agents/quiz/prompts.py`
- Create: `backend/app/agents/quiz/llm.py`
- Create: `backend/app/agents/quiz/graph.py`
- Create: `backend/app/agents/flashcards/__init__.py`
- Create: `backend/app/agents/flashcards/prompts.py`
- Create: `backend/app/agents/flashcards/llm.py`
- Create: `backend/app/agents/flashcards/graph.py`

**Interfaces:**
- Consumes: `AgentPromptRequest`, `AgentStreamEvent`, `BlockCreate`, `QuizBlockContent`, `FlashcardSetBlockContent`, `block_position(...)`.
- Produces: `QuizAgent.stream(body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]`; `FlashcardAgent.stream(body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]`.

- [ ] **Step 1: Create quiz package marker**

Create `backend/app/agents/quiz/__init__.py`:

```python
"""Quiz generation agent."""
```

- [ ] **Step 2: Create quiz prompt builder**

Create `backend/app/agents/quiz/prompts.py`:

```python
import json

from schemas.agent import AgentPromptRequest


def build_quiz_prompt(body: AgentPromptRequest) -> str:
    context = {
        "message": body.message,
        "history": [item.model_dump() for item in body.history[-6:]],
        "selection": body.selection,
        "shapes": [shape.model_dump(exclude_none=True) for shape in body.shapes[-40:]],
    }
    return "\n".join(
        [
            "Create a concise multiple-choice quiz for a learning canvas.",
            "Return only valid JSON with this shape:",
            '{"questions":[{"question":"...","options":["..."],"correct_index":0}]}',
            "Use 4 options unless the user asks for a different count.",
            "Keep questions and options short enough to fit a canvas card.",
            "Current context:",
            json.dumps(context, indent=2),
        ]
    )
```

- [ ] **Step 3: Create quiz LLM and validation wrapper**

Create `backend/app/agents/quiz/llm.py`:

```python
import json
from functools import lru_cache

from agents.diagram.llm import _model_from_env
from agents.quiz.prompts import build_quiz_prompt
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, ValidationError, field_validator
from schemas.agent import AgentPromptRequest
from schemas.block import QuizBlockContent, QuizQuestion


class QuizGeneration(BaseModel):
    questions: list[QuizQuestion]

    @field_validator("questions")
    @classmethod
    def _validate_questions(cls, questions: list[QuizQuestion]) -> list[QuizQuestion]:
        if not questions:
            raise ValueError("at least one question is required")
        for question in questions:
            if not question.question.strip():
                raise ValueError("question text cannot be empty")
            if not 2 <= len(question.options) <= 6:
                raise ValueError("each question must have 2-6 options")
            if question.correct_index < 0 or question.correct_index >= len(question.options):
                raise ValueError("correct_index is outside options")
            if any(not option.strip() for option in question.options):
                raise ValueError("options cannot be empty")
        return questions


class QuizModel:
    def __init__(self) -> None:
        self.model = _model_from_env()

    def generate(self, body: AgentPromptRequest) -> QuizBlockContent:
        response = self.model.invoke(
            [
                SystemMessage(content=build_quiz_prompt(body)),
                HumanMessage(content=body.message),
            ]
        )
        text = str(response.content).strip()
        try:
            parsed = QuizGeneration.model_validate_json(text)
        except ValidationError:
            parsed = QuizGeneration.model_validate(json.loads(_extract_json_object(text)))
        return QuizBlockContent(type="quiz", questions=parsed.questions)


def _extract_json_object(text: str) -> str:
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError("model response did not contain a JSON object")
    return text[start : end + 1]


@lru_cache(maxsize=1)
def get_quiz_model() -> QuizModel:
    return QuizModel()
```

- [ ] **Step 4: Create quiz stream adapter**

Create `backend/app/agents/quiz/graph.py`:

```python
from collections.abc import Iterator
from typing import Protocol

from agents.canvas.placement import block_position
from agents.quiz.llm import get_quiz_model
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from schemas.block import QuizBlockContent

QUIZ_WIDTH = 340.0
QUIZ_HEIGHT = 280.0


class QuizContentModel(Protocol):
    def generate(self, body: AgentPromptRequest) -> QuizBlockContent: ...


class QuizAgent:
    def __init__(self, model: QuizContentModel | None = None) -> None:
        self.model = model or get_quiz_model()

    def stream(self, body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Generating quiz"})
        try:
            content = self.model.generate(body)
        except Exception as exc:
            yield AgentStreamEvent(event="error", data={"message": f"Quiz generation failed: {exc}"})
            return
        yield AgentStreamEvent(
            event="block",
            data={
                "type": "quiz",
                "source": "ai_generated",
                "content": content.model_dump(),
                "position": block_position(body.viewport, offset, QUIZ_WIDTH, QUIZ_HEIGHT),
                "size": {"width": QUIZ_WIDTH, "height": QUIZ_HEIGHT},
            },
        )
        yield AgentStreamEvent(
            event="action",
            data={"action": "message", "text": f"Created a {len(content.questions)}-question quiz."},
        )
```

- [ ] **Step 5: Create flashcard package marker**

Create `backend/app/agents/flashcards/__init__.py`:

```python
"""Flashcard generation agent."""
```

- [ ] **Step 6: Create flashcard prompt builder**

Create `backend/app/agents/flashcards/prompts.py`:

```python
import json

from schemas.agent import AgentPromptRequest


def build_flashcard_prompt(body: AgentPromptRequest) -> str:
    context = {
        "message": body.message,
        "history": [item.model_dump() for item in body.history[-6:]],
        "selection": body.selection,
        "shapes": [shape.model_dump(exclude_none=True) for shape in body.shapes[-40:]],
    }
    return "\n".join(
        [
            "Create concise study flashcards for a learning canvas.",
            "Return only valid JSON with this shape:",
            '{"cards":[{"front":"...","back":"..."}]}',
            "Keep each front and back short enough to fit a flashcard UI.",
            "Current context:",
            json.dumps(context, indent=2),
        ]
    )
```

- [ ] **Step 7: Create flashcard LLM and validation wrapper**

Create `backend/app/agents/flashcards/llm.py`:

```python
import json
from functools import lru_cache

from agents.diagram.llm import _model_from_env
from agents.flashcards.prompts import build_flashcard_prompt
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, ValidationError, field_validator
from schemas.agent import AgentPromptRequest
from schemas.block import Flashcard, FlashcardSetBlockContent


class FlashcardGeneration(BaseModel):
    cards: list[Flashcard]

    @field_validator("cards")
    @classmethod
    def _validate_cards(cls, cards: list[Flashcard]) -> list[Flashcard]:
        if not cards:
            raise ValueError("at least one flashcard is required")
        for card in cards:
            if not card.front.strip() or not card.back.strip():
                raise ValueError("flashcard front and back cannot be empty")
        return cards


class FlashcardModel:
    def __init__(self) -> None:
        self.model = _model_from_env()

    def generate(self, body: AgentPromptRequest) -> FlashcardSetBlockContent:
        response = self.model.invoke(
            [
                SystemMessage(content=build_flashcard_prompt(body)),
                HumanMessage(content=body.message),
            ]
        )
        text = str(response.content).strip()
        try:
            parsed = FlashcardGeneration.model_validate_json(text)
        except ValidationError:
            parsed = FlashcardGeneration.model_validate(json.loads(_extract_json_object(text)))
        return FlashcardSetBlockContent(type="flashcard_set", cards=parsed.cards)


def _extract_json_object(text: str) -> str:
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError("model response did not contain a JSON object")
    return text[start : end + 1]


@lru_cache(maxsize=1)
def get_flashcard_model() -> FlashcardModel:
    return FlashcardModel()
```

- [ ] **Step 8: Create flashcard stream adapter**

Create `backend/app/agents/flashcards/graph.py`:

```python
from collections.abc import Iterator
from typing import Protocol

from agents.canvas.placement import block_position
from agents.flashcards.llm import get_flashcard_model
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from schemas.block import FlashcardSetBlockContent

FLASHCARD_WIDTH = 320.0
FLASHCARD_HEIGHT = 220.0


class FlashcardContentModel(Protocol):
    def generate(self, body: AgentPromptRequest) -> FlashcardSetBlockContent: ...


class FlashcardAgent:
    def __init__(self, model: FlashcardContentModel | None = None) -> None:
        self.model = model or get_flashcard_model()

    def stream(self, body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Generating flashcards"})
        try:
            content = self.model.generate(body)
        except Exception as exc:
            yield AgentStreamEvent(event="error", data={"message": f"Flashcard generation failed: {exc}"})
            return
        yield AgentStreamEvent(
            event="block",
            data={
                "type": "flashcard_set",
                "source": "ai_generated",
                "content": content.model_dump(),
                "position": block_position(body.viewport, offset, FLASHCARD_WIDTH, FLASHCARD_HEIGHT),
                "size": {"width": FLASHCARD_WIDTH, "height": FLASHCARD_HEIGHT},
            },
        )
        yield AgentStreamEvent(
            event="action",
            data={"action": "message", "text": f"Created {len(content.cards)} flashcards."},
        )
```

- [ ] **Step 9: Verify backend syntax**

Run from `backend/`:

```bash
uv run ruff check app/agents/quiz app/agents/flashcards
```

Expected: ruff reports no errors for these packages.

---

### Task 3: Canvas Router And FastAPI Wiring

**Files:**
- Create: `backend/app/agents/canvas/router.py`
- Modify: `backend/app/routers/agent.py`

**Interfaces:**
- Consumes: `classify_agent_intents`, `DiagramAgent.stream`, `QuizAgent.stream`, `FlashcardAgent.stream`.
- Produces: `CanvasAgentRouter.stream(body: AgentPromptRequest) -> Iterator[AgentStreamEvent]`; route dependency `get_canvas_agent_router() -> CanvasAgentRouter`.

- [ ] **Step 1: Create router orchestrator**

Create `backend/app/agents/canvas/router.py`:

```python
from collections.abc import Iterator

from agents.canvas.intent import classify_agent_intents
from agents.diagram.graph import DiagramAgent
from agents.diagram.llm import get_action_model
from agents.flashcards.graph import FlashcardAgent
from agents.quiz.graph import QuizAgent
from schemas.agent import AgentPromptRequest, AgentStreamEvent


def _without_done(events: Iterator[AgentStreamEvent]) -> Iterator[AgentStreamEvent]:
    for event in events:
        if event.event == "done":
            continue
        yield event


class CanvasAgentRouter:
    def __init__(
        self,
        diagram_agent: DiagramAgent | None = None,
        quiz_agent: QuizAgent | None = None,
        flashcard_agent: FlashcardAgent | None = None,
    ) -> None:
        self.diagram_agent = diagram_agent or DiagramAgent(model=get_action_model())
        self.quiz_agent = quiz_agent or QuizAgent()
        self.flashcard_agent = flashcard_agent or FlashcardAgent()

    def stream(self, body: AgentPromptRequest) -> Iterator[AgentStreamEvent]:
        intents = classify_agent_intents(body.message)
        if intents == ["clarify"]:
            yield AgentStreamEvent(
                event="action",
                data={
                    "action": "message",
                    "text": "Do you want a quiz, flashcards, or a visual diagram for this topic?",
                },
            )
            yield AgentStreamEvent(event="done", data={})
            return

        block_offset = 0
        for intent in intents:
            if intent == "diagram":
                yield from _without_done(self.diagram_agent.stream(body))
            elif intent == "quiz":
                yield from _without_done(self.quiz_agent.stream(body, offset=block_offset))
                block_offset += 1
            elif intent == "flashcard_set":
                yield from _without_done(self.flashcard_agent.stream(body, offset=block_offset))
                block_offset += 1

        yield AgentStreamEvent(event="done", data={})
```

- [ ] **Step 2: Wire route to canvas router**

Modify `backend/app/routers/agent.py`:

```python
import uuid
from collections.abc import Generator

from agents.canvas.router import CanvasAgentRouter
from agents.diagram.events import format_sse
from core.auth import CurrentUser, get_current_user
from core.database import get_db
from core.logger import logger
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from schemas.agent import AgentPromptRequest
from services.canvas import CanvasService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/canvases/{canvas_id}/agent", tags=["agent"])


def get_canvas_agent_router() -> CanvasAgentRouter:
    return CanvasAgentRouter()


def _stream_agent_events(
    agent: CanvasAgentRouter, body: AgentPromptRequest, canvas_id: uuid.UUID
) -> Generator[str, None, None]:
    for event in agent.stream(body):
        logger.info(
            "── agent SSE out ── canvas=%s event=%s data=%s",
            canvas_id,
            event.event,
            event.data,
        )
        yield format_sse(event)


@router.post("/prompt")
def prompt_agent(
    canvas_id: uuid.UUID,
    body: AgentPromptRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    agent: CanvasAgentRouter = Depends(get_canvas_agent_router),
) -> StreamingResponse:
    CanvasService(db).get_canvas(canvas_id, current_user.id)

    logger.info(
        "── agent request ── canvas=%s user=%s message=%r shapes=%d history=%d review=%s",
        canvas_id,
        current_user.id,
        body.message,
        len(body.shapes),
        len(body.history),
        body.review,
    )

    return StreamingResponse(
        _stream_agent_events(agent, body, canvas_id), media_type="text/event-stream"
    )
```

- [ ] **Step 3: Verify route syntax**

Run from `backend/`:

```bash
uv run ruff check app/agents/canvas/router.py app/routers/agent.py
```

Expected: ruff reports no errors for these files.

---

### Task 4: Frontend Canvas Agent Hook And Block Event Handling

**Files:**
- Modify: `frontend/apps/web/src/types/agent.ts`
- Create: `frontend/apps/web/src/hooks/useCanvasAgent.ts`
- Delete: `frontend/apps/web/src/hooks/useDiagramAgent.ts`
- Modify: `frontend/apps/web/src/components/canvas-workspace.tsx`

**Interfaces:**
- Consumes: existing `createBlock(canvasId, input)`, `blockToShape(block)`, `applyAgentAction(...)`, `buildAgentPromptRequest(...)`.
- Produces: `useCanvasAgent(editor: Editor | null, canvasId: string): UseCanvasAgentResult` with the same public shape as the old hook.

- [ ] **Step 1: Add block event TypeScript type**

Modify `frontend/apps/web/src/types/agent.ts` imports and stream event union:

```ts
import type { CreateBlockInput } from "@/lib/canvas-store";
```

```ts
export type AgentBlockEvent = { event: "block"; data: CreateBlockInput };
```

```ts
export type AgentStreamEvent =
  | AgentStatusEvent
  | AgentTodoEvent
  | AgentActionEvent
  | AgentBlockEvent
  | AgentReviewRequestEvent
  | AgentReviewDoneEvent
  | AgentErrorEvent
  | AgentDoneEvent;
```

Update the file header comment to say `canvas agent` rather than `diagram agent`.

- [ ] **Step 2: Create canvas-wide hook from existing diagram hook**

Copy `frontend/apps/web/src/hooks/useDiagramAgent.ts` to `frontend/apps/web/src/hooks/useCanvasAgent.ts`, then make these targeted edits:

```ts
import { createBlock } from "@/lib/canvas-store";
import { blockToShape } from "@/lib/block-to-shape";
```

Rename exported types:

```ts
export type CanvasAgentCallbacks = {
  onAssistantMessage: (text: string) => void;
  onTodo: (todo: AgentTodoItem) => void;
  onStatus: (text: string | null) => void;
};

export type UseCanvasAgentResult = {
  sendPrompt: (
    message: string,
    history: AgentHistoryItem[],
    todos: AgentTodoItem[],
    callbacks: CanvasAgentCallbacks,
  ) => Promise<void>;
  sending: boolean;
  lastError: string | null;
};
```

Rename the hook:

```ts
export function useCanvasAgent(editor: Editor | null, canvasId: string): UseCanvasAgentResult {
```

Inside the SSE loop, handle `block` before `action`:

```ts
if (action.event === "block") {
  try {
    const block = await createBlock(canvasId, action.data);
    const shape = blockToShape(block);
    editor.createShape(shape);
    editor.select(shape.id as TLShapeId);
  } catch (err) {
    console.error("Agent block creation failed:", action.data, err);
    throw new Error("Failed to create generated canvas block.");
  }
  continue;
}
```

Update fallback error text:

```ts
const message = err instanceof Error ? err.message : "Canvas agent request failed.";
```

- [ ] **Step 3: Remove old hook file**

Delete `frontend/apps/web/src/hooks/useDiagramAgent.ts` after `useCanvasAgent.ts` compiles.

- [ ] **Step 4: Wire workspace to new hook and copy**

Modify `frontend/apps/web/src/components/canvas-workspace.tsx` import:

```ts
import { useCanvasAgent } from "@/hooks/useCanvasAgent";
```

Modify the welcome message:

```ts
content:
  "Hey! This is your learning canvas. Add text/notes, drop files, or ask me to generate diagrams, quizzes, and flashcards.",
```

Modify hook usage:

```ts
const { sendPrompt, sending, lastError } = useCanvasAgent(editor, canvasId);
```

- [ ] **Step 5: Verify frontend types**

Run from `frontend/apps/web/`:

```bash
npx tsc --noEmit
```

Expected: TypeScript reports no errors for the changed hook, types, and workspace imports.

---

### Task 5: Documentation And Manual Verification

**Files:**
- Modify: `docs/backend.md`
- Modify: `docs/canvas.md`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: implemented SSE `block` event and router behavior.
- Produces: docs that describe how future agents should integrate without overloading the diagram agent.

- [ ] **Step 1: Update backend docs**

In `docs/backend.md`, update the agent route section to include:

```md
`POST /canvases/{id}/agent/prompt` is a canvas agent endpoint. The backend router classifies the prompt and delegates to focused agents:

- Diagram prompts stream tldraw `action` events through the existing diagram agent.
- Quiz prompts stream `block` events with `type: "quiz"`.
- Flashcard prompts stream `block` events with `type: "flashcard_set"`.
- Mixed prompts may stream diagram actions followed by generated block events.

`block` event payloads match the existing `BlockCreate` request schema. The frontend persists them by calling `POST /canvases/{id}/blocks`, then renders the returned block with `blockToShape()`.
```

- [ ] **Step 2: Update canvas docs**

In `docs/canvas.md`, add:

```md
AI-generated quizzes and flashcards are first-class custom blocks, not tldraw-native shapes. The canvas agent emits `block` SSE events and the frontend creates them through the existing block API with `source: "ai_generated"`.
```

- [ ] **Step 3: Update CLAUDE.md**

In `CLAUDE.md`, update the diagram agent rule to mention:

```md
The chat endpoint is canvas-wide: a backend router delegates diagram work to `agents.diagram`, quiz generation to `agents.quiz`, and flashcard generation to `agents.flashcards`. Do not add quiz/flashcard behavior to the diagram prompt/tools; structured learning content should be emitted as `block` SSE events and persisted through the frontend block API.
```

- [ ] **Step 4: Run targeted verification**

Run backend checks from `backend/`:

```bash
uv run ruff check app/schemas/agent.py app/schemas/block.py app/agents/canvas app/agents/quiz app/agents/flashcards app/routers/agent.py
```

Expected: ruff reports no errors.

Run frontend type check from `frontend/apps/web/`:

```bash
npx tsc --noEmit
```

Expected: TypeScript reports no errors.

- [ ] **Step 5: Manual app verification**

Start the app using the normal local commands for this repo, then verify these prompts in the chat panel:

```text
Make 8 flashcards about TCP vs UDP.
```

Expected: one flashcard block appears near the viewport center; assistant says it created flashcards.

```text
Create a 5-question quiz about DNS caching.
```

Expected: one quiz block appears near the viewport center; assistant says it created a 5-question quiz.

```text
Draw the OAuth authorization-code flow and make a quiz about it.
```

Expected: diagram shapes stream first; a quiz block is then created directly on the canvas.

```text
Make this bigger.
```

Expected: existing diagram follow-up behavior still uses diagram `action` events.

```text
Quiz me.
```

Expected: if no topic/context is available, the assistant asks a clarification instead of creating speculative content.

---

## Self-Review Notes

- Spec coverage: endpoint stability, backend router, specialized agents, `block` SSE events, direct canvas creation, mixed requests, clarification behavior, frontend hook rename, docs, and manual verification are covered.
- Placeholder scan: no placeholder task names or deferred implementation markers remain.
- Type consistency: backend emits `BlockCreate`-shaped `block` event data; frontend consumes it as `CreateBlockInput`; quiz and flashcard content shapes match `schemas.block.py` and `frontend/apps/web/src/types/blocks.ts`.
