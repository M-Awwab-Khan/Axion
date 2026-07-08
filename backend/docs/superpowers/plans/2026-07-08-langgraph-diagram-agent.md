# LangGraph Diagram Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the diagram agent's single-pass LLM call with a backend-owned LangGraph workflow that streams shape actions immediately, tracks todos, and uses frontend-provided visual canvas context for review.

**Architecture:** FastAPI keeps `POST /canvases/{canvas_id}/agent/prompt` as the public interface. A Python LangGraph service emits typed SSE events (`action`, `todo`, `status`, `review_request`, `error`, `done`) while the frontend continues applying shape actions directly to tldraw. Visual self-review is implemented as one optional second internal call to the same endpoint after the frontend captures updated shapes, lints, viewport, and screenshot.

**Tech Stack:** FastAPI, Pydantic, SQLAlchemy, LangGraph, LangChain chat models, SSE, Next.js, React, tldraw, TypeScript.

## Global Constraints

- Keep `POST /canvases/{canvas_id}/agent/prompt` stable.
- Do not make the backend directly write canvas blocks for agent actions.
- Stream shape actions as soon as each action is complete and valid.
- Keep visual rendering and screenshot capture in the browser.
- Support at most one automatic visual review/fix iteration per user prompt.
- Do not add a database table for agent memory or todos in this migration.
- Preserve existing `applyAgentAction` and `sanitizeAgentAction` as the frontend shape application layer.
- Backend verification commands run from `backend/`; frontend verification commands run from `frontend/`.

---

## File Structure

Create or modify these files:

- `backend/pyproject.toml`: add `langgraph` and LangChain provider dependencies.
- `backend/app/schemas/agent.py`: extend request context, add todo/status/review/error event schemas.
- `backend/app/agents/__init__.py`: package marker.
- `backend/app/agents/diagram/__init__.py`: package exports.
- `backend/app/agents/diagram/events.py`: SSE event formatting and event model helpers.
- `backend/app/agents/diagram/prompts.py`: system prompt and review prompt construction.
- `backend/app/agents/diagram/llm.py`: LangChain chat model factory and streaming action extraction.
- `backend/app/agents/diagram/graph.py`: LangGraph workflow that yields typed agent events.
- `backend/app/routers/agent.py`: route adapter from FastAPI request to graph event stream.
- `backend/app/tests/agents/test_diagram_events.py`: event serialization tests.
- `backend/app/tests/agents/test_diagram_graph.py`: graph streaming behavior tests with fake model.
- `backend/app/tests/schemas/test_agent_schema.py`: request/event schema tests.
- `frontend/apps/web/src/types/agent.ts`: mirror backend request/event types.
- `frontend/apps/web/src/lib/agent/canvas-context.ts`: serialize viewport, selection, lints, screenshot, and full request context.
- `frontend/apps/web/src/hooks/useDiagramAgent.ts`: parse named SSE events, apply actions incrementally, handle review requests.
- `frontend/apps/web/src/components/chat/agent-progress.tsx`: todo/status progress display.
- `frontend/apps/web/src/components/chat/chat-panel.tsx`: accept new progress component props if needed.
- `frontend/apps/web/src/components/canvas-workspace.tsx`: hold todos/status, pass callbacks to `useDiagramAgent`, and render progress.
- `docs/backend.md`: update the diagram agent protocol docs.
- `CLAUDE.md`: update the non-obvious agent rule summary after implementation.

---

### Task 1: Backend Schemas And SSE Events

**Files:**
- Modify: `backend/app/schemas/agent.py`
- Create: `backend/app/agents/__init__.py`
- Create: `backend/app/agents/diagram/__init__.py`
- Create: `backend/app/agents/diagram/events.py`
- Create: `backend/app/tests/schemas/test_agent_schema.py`
- Create: `backend/app/tests/agents/test_diagram_events.py`

**Interfaces:**
- Consumes: existing `AgentAction`, `AgentActionBatch`, `AgentPromptRequest` in `schemas.agent`.
- Produces: `AgentTodoItem`, `AgentViewport`, `AgentLint`, extended `AgentPromptRequest`, `AgentStreamEvent`, `format_sse(event: AgentStreamEvent) -> str`.

- [ ] **Step 1: Write failing schema tests**

Create `backend/app/tests/schemas/test_agent_schema.py`:

```python
from schemas.agent import AgentPromptRequest


def test_agent_prompt_request_accepts_richer_canvas_context():
    body = AgentPromptRequest.model_validate(
        {
            "message": "Draw a signup funnel",
            "history": [{"role": "user", "text": "Previous request"}],
            "shapes": [
                {"id": "shape:a", "type": "geo", "x": 0, "y": 0, "w": 150, "h": 80}
            ],
            "todos": [{"id": "t1", "text": "Create steps", "status": "done"}],
            "viewport": {"x": 0, "y": 0, "w": 1200, "h": 800},
            "selection": ["shape:a"],
            "lints": [
                {
                    "type": "overlap",
                    "shape_ids": ["shape:a", "shape:b"],
                    "message": "Shapes overlap",
                }
            ],
            "screenshot": "data:image/jpeg;base64,abc",
        }
    )

    assert body.todos[0].status == "done"
    assert body.viewport is not None
    assert body.viewport.w == 1200
    assert body.selection == ["shape:a"]
    assert body.lints[0].shape_ids == ["shape:a", "shape:b"]
    assert body.screenshot == "data:image/jpeg;base64,abc"


def test_agent_prompt_request_keeps_existing_minimal_shape():
    body = AgentPromptRequest.model_validate(
        {"message": "Draw boxes", "shapes": [], "history": []}
    )

    assert body.message == "Draw boxes"
    assert body.todos == []
    assert body.viewport is None
    assert body.review is False
```

- [ ] **Step 2: Write failing SSE event tests**

Create `backend/app/tests/agents/test_diagram_events.py`:

```python
from agents.diagram.events import format_sse
from schemas.agent import AgentStreamEvent


def test_format_sse_action_event():
    event = AgentStreamEvent(
        event="action",
        data={
            "action": "create",
            "shape_id": "n1",
            "shape_type": "geo",
            "x": 0,
            "y": 0,
        },
    )

    assert format_sse(event) == (
        'event: action\n'
        'data: {"action":"create","shape_id":"n1","shape_type":"geo","x":0,"y":0}\n\n'
    )


def test_format_sse_done_event():
    assert format_sse(AgentStreamEvent(event="done", data={})) == "event: done\ndata: {}\n\n"
```

- [ ] **Step 3: Run tests to verify they fail**

Run from `backend/`:

```bash
make test
```

Expected: FAIL because `AgentTodoItem`, extended request fields, `AgentStreamEvent`, and `agents.diagram.events` do not exist.

- [ ] **Step 4: Implement schemas**

Modify `backend/app/schemas/agent.py` below `AgentHistoryItem`:

```python
class AgentTodoItem(BaseModel):
    id: str
    text: str
    status: Literal["todo", "in-progress", "done"]


class AgentViewport(BaseModel):
    x: float
    y: float
    w: float
    h: float


class AgentLint(BaseModel):
    type: str
    shape_ids: list[str] = Field(default_factory=list)
    message: str | None = None


class AgentPromptRequest(BaseModel):
    message: str
    shapes: list[AgentShapeSummary] = Field(default_factory=list)
    history: list[AgentHistoryItem] = Field(default_factory=list)
    todos: list[AgentTodoItem] = Field(default_factory=list)
    viewport: AgentViewport | None = None
    selection: list[str] = Field(default_factory=list)
    lints: list[AgentLint] = Field(default_factory=list)
    screenshot: str | None = None
    review: bool = False
```

Add near the request types:

```python
class AgentStreamEvent(BaseModel):
    event: Literal["action", "todo", "status", "review_request", "error", "done"]
    data: dict
```

Remove the old duplicate `AgentPromptRequest` definition if present.

- [ ] **Step 5: Implement SSE formatter**

Create `backend/app/agents/__init__.py`:

```python
"""Agent orchestration packages."""
```

Create `backend/app/agents/diagram/__init__.py`:

```python
"""LangGraph diagram agent."""
```

Create `backend/app/agents/diagram/events.py`:

```python
import json

from schemas.agent import AgentStreamEvent


def format_sse(event: AgentStreamEvent) -> str:
    payload = json.dumps(event.data, separators=(",", ":"))
    return f"event: {event.event}\ndata: {payload}\n\n"
```

- [ ] **Step 6: Run tests to verify they pass**

Run from `backend/`:

```bash
make test
```

Expected: PASS for the new schema and event tests; any existing unrelated failures must be investigated before continuing.

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/agent.py backend/app/agents backend/app/tests/schemas/test_agent_schema.py backend/app/tests/agents/test_diagram_events.py
git commit -m "feat: add diagram agent stream event schemas"
```

---

### Task 2: LangGraph Agent Skeleton With Streaming Events

**Files:**
- Modify: `backend/pyproject.toml`
- Create: `backend/app/agents/diagram/graph.py`
- Create: `backend/app/agents/diagram/prompts.py`
- Create: `backend/app/tests/agents/test_diagram_graph.py`

**Interfaces:**
- Consumes: `AgentPromptRequest`, `AgentActionBatch`, `AgentStreamEvent`.
- Produces: `DiagramAgent.stream(body: AgentPromptRequest) -> Iterator[AgentStreamEvent]`.

- [ ] **Step 1: Write failing graph streaming test**

Create `backend/app/tests/agents/test_diagram_graph.py`:

```python
from agents.diagram.graph import DiagramAgent
from schemas.agent import AgentPromptRequest


class FakeActionModel:
    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest):
        yield {"action": "message", "text": "Starting"}
        yield {
            "action": "create",
            "shape_id": "n1",
            "shape_type": "geo",
            "x": 0,
            "y": 0,
            "text": "Start",
        }


def test_diagram_agent_streams_todo_before_action_and_done_after_action():
    agent = DiagramAgent(model=FakeActionModel())
    events = list(agent.stream(AgentPromptRequest(message="Draw a start box")))

    assert [event.event for event in events] == ["status", "todo", "action", "action", "todo", "done"]
    assert events[1].data == {"id": "t1", "text": "Plan diagram changes", "status": "in-progress"}
    assert events[2].data["action"] == "message"
    assert events[3].data["action"] == "create"
    assert events[-2].data == {"id": "t1", "text": "Plan diagram changes", "status": "done"}


class FakeBadModel:
    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest):
        yield {"action": "create", "shape_id": "missing-position", "shape_type": "geo"}


def test_diagram_agent_emits_error_when_no_valid_actions_are_generated():
    agent = DiagramAgent(model=FakeBadModel())
    events = list(agent.stream(AgentPromptRequest(message="Draw")))

    assert events[-2].event == "error"
    assert events[-2].data == {"message": "Model returned no valid diagram actions."}
    assert events[-1].event == "done"
```

- [ ] **Step 2: Run test to verify it fails**

Run from `backend/`:

```bash
make test
```

Expected: FAIL because `agents.diagram.graph.DiagramAgent` does not exist.

- [ ] **Step 3: Add dependencies**

Modify `backend/pyproject.toml` dependencies:

```toml
    "litellm[google]>=1.52.0",
    "langgraph>=1.2.8",
    "langchain-core>=1.4.8",
    "langchain-openai>=1.3.3",
    "langchain-anthropic>=1.4.8",
    "langchain-google-genai>=4.2.7",
```

Run from `backend/` if the project uses a lock file workflow:

```bash
uv lock
```

Expected: lock file updates successfully. If no lock file exists, continue.

- [ ] **Step 4: Add prompt helper**

Create `backend/app/agents/diagram/prompts.py`:

```python
import json

from schemas.agent import AgentPromptRequest


def build_diagram_system_prompt(body: AgentPromptRequest) -> str:
    shapes = [shape.model_dump(exclude_none=True) for shape in body.shapes]
    todos = [todo.model_dump() for todo in body.todos]
    lints = [lint.model_dump(exclude_none=True) for lint in body.lints]
    viewport = body.viewport.model_dump() if body.viewport else None
    selection = body.selection

    return "\n".join(
        [
            "You are a diagramming assistant embedded in a tldraw canvas.",
            "Return diagram actions one at a time as soon as they are ready.",
            "Use exact ids for existing shapes and short placeholder ids for new shapes.",
            "Prefer align/distribute/stack/resize/reorder actions for group layout edits.",
            "Current canvas context:",
            json.dumps(
                {
                    "shapes": shapes,
                    "todos": todos,
                    "viewport": viewport,
                    "selection": selection,
                    "lints": lints,
                    "has_screenshot": bool(body.screenshot),
                    "review": body.review,
                },
                indent=2,
            ),
        ]
    )
```

- [ ] **Step 5: Implement graph skeleton**

Create `backend/app/agents/diagram/graph.py`:

```python
from collections.abc import Iterator, Protocol

from langgraph.graph import END, StateGraph
from pydantic import ValidationError
from typing_extensions import TypedDict

from agents.diagram.prompts import build_diagram_system_prompt
from schemas.agent import AgentActionBatch, AgentPromptRequest, AgentStreamEvent


class ActionModel(Protocol):
    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest) -> Iterator[dict]: ...


class DiagramGraphState(TypedDict):
    body: AgentPromptRequest
    valid_count: int


class DiagramAgent:
    def __init__(self, model: ActionModel):
        self.model = model
        self.graph = self._build_graph()

    def _build_graph(self):
        graph = StateGraph(DiagramGraphState)
        graph.add_node("prepare", self._prepare)
        graph.add_node("generate", self._generate_noop)
        graph.set_entry_point("prepare")
        graph.add_edge("prepare", "generate")
        graph.add_edge("generate", END)
        return graph.compile()

    def _prepare(self, state: DiagramGraphState) -> DiagramGraphState:
        return state

    def _generate_noop(self, state: DiagramGraphState) -> DiagramGraphState:
        return state

    def stream(self, body: AgentPromptRequest) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Planning diagram changes"})
        yield AgentStreamEvent(
            event="todo",
            data={"id": "t1", "text": "Plan diagram changes", "status": "in-progress"},
        )

        system_prompt = build_diagram_system_prompt(body)
        valid_count = 0
        for raw_action in self.model.stream_actions(system_prompt=system_prompt, body=body):
            try:
                batch = AgentActionBatch.model_validate({"actions": [raw_action]})
            except ValidationError:
                continue
            action = batch.actions[0].model_dump(exclude_none=True)
            valid_count += 1
            yield AgentStreamEvent(event="action", data=action)

        if valid_count == 0:
            yield AgentStreamEvent(
                event="error", data={"message": "Model returned no valid diagram actions."}
            )
        else:
            yield AgentStreamEvent(
                event="todo",
                data={"id": "t1", "text": "Plan diagram changes", "status": "done"},
            )
        yield AgentStreamEvent(event="done", data={})
```

- [ ] **Step 6: Run tests to verify they pass**

Run from `backend/`:

```bash
make test
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/pyproject.toml backend/uv.lock backend/app/agents/diagram/graph.py backend/app/agents/diagram/prompts.py backend/app/tests/agents/test_diagram_graph.py
git commit -m "feat: add LangGraph diagram agent skeleton"
```

If `backend/uv.lock` does not exist, omit it from `git add`.

---

### Task 3: LangChain Model Adapter And Route Integration

**Files:**
- Create: `backend/app/agents/diagram/llm.py`
- Modify: `backend/app/routers/agent.py`
- Create: `backend/app/tests/routers/test_agent_router.py`

**Interfaces:**
- Consumes: `DiagramAgent.stream(body)` and `format_sse(event)`.
- Produces: `get_diagram_agent() -> DiagramAgent`, route streams named SSE events.

- [ ] **Step 1: Write failing router test**

Create `backend/app/tests/routers/test_agent_router.py`:

```python
import uuid

from agents.diagram.graph import DiagramAgent
from core.auth import get_current_user
from main import app
from models.canvas import Canvas
from routers.agent import get_diagram_agent
from schemas.agent import AgentPromptRequest, AgentStreamEvent


class FakeRouteAgent:
    def stream(self, body: AgentPromptRequest):
        yield AgentStreamEvent(event="status", data={"text": "Planning"})
        yield AgentStreamEvent(event="action", data={"action": "message", "text": "Hello"})
        yield AgentStreamEvent(event="done", data={})


def test_agent_prompt_streams_named_sse_events(client, db_session):
    user_id = "user-1"
    canvas_id = uuid.uuid4()
    db_session.add(Canvas(id=canvas_id, user_id=user_id, title="Test canvas"))
    db_session.commit()

    app.dependency_overrides[get_current_user] = lambda: type(
        "User", (), {"id": user_id, "email": "test@example.com"}
    )()
    app.dependency_overrides[get_diagram_agent] = lambda: FakeRouteAgent()

    with client.stream(
        "POST",
        f"/canvases/{canvas_id}/agent/prompt",
        json={"message": "Say hi", "shapes": [], "history": []},
    ) as response:
        text = response.read().decode()

    assert response.status_code == 200
    assert "event: status" in text
    assert 'data: {"text":"Planning"}' in text
    assert "event: action" in text
    assert 'data: {"action":"message","text":"Hello"}' in text
    assert "event: done" in text

    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_diagram_agent, None)
```

- [ ] **Step 2: Run test to verify it fails**

Run from `backend/`:

```bash
make test
```

Expected: FAIL because `get_diagram_agent` is not defined and the route still uses `LLMClient`.

- [ ] **Step 3: Implement LangChain adapter**

Create `backend/app/agents/diagram/llm.py`:

```python
import json
import os
from collections.abc import Iterator
from functools import lru_cache

from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

from schemas.agent import AGENT_TOOLS, AgentPromptRequest, expand_tool_call

DEFAULT_MODEL = "anthropic/claude-opus-4-8"


def _model_from_env():
    model = os.getenv("LLM_MODEL", DEFAULT_MODEL)
    provider, _, model_name = model.partition("/")
    if provider == "anthropic":
        return ChatAnthropic(model=model_name, temperature=0, max_tokens=16000)
    if provider == "openai":
        return ChatOpenAI(model=model_name, temperature=0, max_tokens=16000)
    if provider == "gemini":
        return ChatGoogleGenerativeAI(model=model_name, temperature=0, max_output_tokens=16000)
    raise RuntimeError(f"Unsupported LLM_MODEL provider for LangChain: {model}")


class LangChainActionModel:
    def __init__(self) -> None:
        self.model = _model_from_env().bind_tools(AGENT_TOOLS, tool_choice="required")

    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest) -> Iterator[dict]:
        messages = [SystemMessage(content=system_prompt)]
        for item in body.history:
            messages.append(HumanMessage(content=item.text) if item.role == "user" else HumanMessage(content=item.text))
        messages.append(HumanMessage(content=body.message))

        response = self.model.invoke(messages)
        for call in getattr(response, "tool_calls", []) or []:
            name = call.get("name")
            args = call.get("args")
            if isinstance(args, str):
                args = json.loads(args)
            if not name or not isinstance(args, dict):
                continue
            yield from expand_tool_call(name, args)


@lru_cache(maxsize=1)
def get_action_model() -> LangChainActionModel:
    return LangChainActionModel()
```

Note: this first adapter streams graph events immediately after the model returns tool calls. Task 4 replaces this with incremental JSON action streaming for providers that support token streaming.

- [ ] **Step 4: Integrate route**

Modify `backend/app/routers/agent.py` to remove `LLMClient`, `AGENT_TOOLS`, `AgentActionBatch`, `_build_messages`, and `_stream_actions`. Use this structure:

```python
import uuid
from collections.abc import Generator

from agents.diagram.events import format_sse
from agents.diagram.graph import DiagramAgent
from agents.diagram.llm import get_action_model
from core.auth import CurrentUser, get_current_user
from core.database import get_db
from core.logger import logger
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from schemas.agent import AgentPromptRequest
from services.canvas import CanvasService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/canvases/{canvas_id}/agent", tags=["agent"])


def get_diagram_agent() -> DiagramAgent:
    return DiagramAgent(model=get_action_model())


def _stream_agent_events(
    agent: DiagramAgent, body: AgentPromptRequest, canvas_id: uuid.UUID
) -> Generator[str, None, None]:
    for event in agent.stream(body):
        logger.info("── agent SSE out ── canvas=%s event=%s data=%s", canvas_id, event.event, event.data)
        yield format_sse(event)


@router.post("/prompt")
def prompt_agent(
    canvas_id: uuid.UUID,
    body: AgentPromptRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    agent: DiagramAgent = Depends(get_diagram_agent),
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

- [ ] **Step 5: Run backend tests**

Run from `backend/`:

```bash
make test
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/app/agents/diagram/llm.py backend/app/routers/agent.py backend/app/tests/routers/test_agent_router.py
git commit -m "feat: route diagram agent through LangGraph"
```

---

### Task 4: Incremental Action Streaming And Review Request

**Files:**
- Modify: `backend/app/agents/diagram/llm.py`
- Modify: `backend/app/agents/diagram/graph.py`
- Modify: `backend/app/tests/agents/test_diagram_graph.py`

**Interfaces:**
- Consumes: model action stream from Task 3.
- Produces: valid actions emitted as soon as complete; `review_request` emitted once for non-review prompts that created or changed shapes.

- [ ] **Step 1: Add failing review request test**

Append to `backend/app/tests/agents/test_diagram_graph.py`:

```python
class FakeCreateModel:
    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest):
        yield {
            "action": "create",
            "shape_id": "n1",
            "shape_type": "geo",
            "x": 0,
            "y": 0,
        }


def test_diagram_agent_requests_one_visual_review_after_shape_changes():
    agent = DiagramAgent(model=FakeCreateModel())
    events = list(agent.stream(AgentPromptRequest(message="Draw")))

    review_events = [event for event in events if event.event == "review_request"]
    assert len(review_events) == 1
    assert review_events[0].data["message"] == "Review the newly applied canvas and fix visual issues."


def test_diagram_agent_does_not_request_review_for_review_request():
    agent = DiagramAgent(model=FakeCreateModel())
    events = list(agent.stream(AgentPromptRequest(message="Review", review=True)))

    assert "review_request" not in [event.event for event in events]
```

- [ ] **Step 2: Run test to verify it fails**

Run from `backend/`:

```bash
make test
```

Expected: FAIL because no `review_request` event is emitted.

- [ ] **Step 3: Emit review request after shape changes**

Modify `DiagramAgent.stream` in `backend/app/agents/diagram/graph.py`:

```python
        changed_canvas = False
        for raw_action in self.model.stream_actions(system_prompt=system_prompt, body=body):
            try:
                batch = AgentActionBatch.model_validate({"actions": [raw_action]})
            except ValidationError:
                continue
            action = batch.actions[0].model_dump(exclude_none=True)
            valid_count += 1
            if action.get("action") != "message":
                changed_canvas = True
            yield AgentStreamEvent(event="action", data=action)

        if valid_count == 0:
            yield AgentStreamEvent(
                event="error", data={"message": "Model returned no valid diagram actions."}
            )
        else:
            yield AgentStreamEvent(
                event="todo",
                data={"id": "t1", "text": "Plan diagram changes", "status": "done"},
            )
            if changed_canvas and not body.review:
                viewport = body.viewport.model_dump() if body.viewport else None
                yield AgentStreamEvent(
                    event="review_request",
                    data={
                        "reason": "Check the newly applied canvas for visual errors.",
                        "message": "Review the newly applied canvas and fix visual issues.",
                        "viewport": viewport,
                    },
                )
        yield AgentStreamEvent(event="done", data={})
```

- [ ] **Step 4: Add incremental JSON parser for streaming text models**

Modify `backend/app/agents/diagram/llm.py` only if the selected LangChain model exposes token streaming with JSON text. Add a helper that accepts text chunks and yields completed objects:

```python
def extract_completed_actions_from_json(buffer: str, cursor: int) -> tuple[list[dict], int]:
    try:
        parsed = json.loads(buffer)
    except json.JSONDecodeError:
        return [], cursor
    actions = parsed.get("actions")
    if not isinstance(actions, list):
        return [], cursor
    completed = [item for item in actions[cursor:] if isinstance(item, dict)]
    return completed, cursor + len(completed)
```

Use this only for models configured to produce JSON text. Keep tool-call `invoke` fallback from Task 3 so all providers still work.

- [ ] **Step 5: Run backend tests**

Run from `backend/`:

```bash
make test
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/app/agents/diagram/llm.py backend/app/agents/diagram/graph.py backend/app/tests/agents/test_diagram_graph.py
git commit -m "feat: request visual review after streamed diagram edits"
```

---

### Task 5: Frontend Types And Canvas Context

**Files:**
- Modify: `frontend/apps/web/src/types/agent.ts`
- Modify: `frontend/apps/web/src/lib/agent/canvas-context.ts`

**Interfaces:**
- Consumes: tldraw `Editor`.
- Produces: `buildAgentPromptRequest(editor, message, history, todos, options) -> Promise<AgentPromptRequest>` and `AgentStreamEvent` types.

- [ ] **Step 1: Extend TypeScript agent types**

Modify `frontend/apps/web/src/types/agent.ts` request section:

```ts
export type AgentTodoStatus = "todo" | "in-progress" | "done";

export type AgentTodoItem = {
  id: string;
  text: string;
  status: AgentTodoStatus;
};

export type AgentViewport = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type AgentLint = {
  type: string;
  shape_ids: string[];
  message?: string;
};

export type AgentPromptRequest = {
  message: string;
  shapes: AgentShapeSummary[];
  history: AgentHistoryItem[];
  todos?: AgentTodoItem[];
  viewport?: AgentViewport;
  selection?: string[];
  lints?: AgentLint[];
  screenshot?: string;
  review?: boolean;
};

export type AgentStatusEvent = { event: "status"; data: { text: string } };
export type AgentTodoEvent = { event: "todo"; data: AgentTodoItem };
export type AgentActionEvent = { event: "action"; data: AgentAction };
export type AgentReviewRequestEvent = {
  event: "review_request";
  data: { reason: string; message: string; viewport?: AgentViewport | null };
};
export type AgentErrorEvent = { event: "error"; data: { message: string } };
export type AgentDoneEvent = { event: "done"; data: Record<string, never> };

export type AgentStreamEvent =
  | AgentStatusEvent
  | AgentTodoEvent
  | AgentActionEvent
  | AgentReviewRequestEvent
  | AgentErrorEvent
  | AgentDoneEvent;
```

- [ ] **Step 2: Implement context serialization**

Modify `frontend/apps/web/src/lib/agent/canvas-context.ts`:

```ts
import {
  Box,
  FileHelpers,
  getArrowBindings,
  renderPlaintextFromRichText,
  type Editor,
  type TLArrowShape,
  type TLShape,
} from "tldraw";

import type {
  AgentHistoryItem,
  AgentLint,
  AgentPromptRequest,
  AgentTodoItem,
  AgentViewport,
  AgentShapeSummary,
} from "@/types/agent";
```

Keep existing `extractTextPreview` and `serializeShapesForAgent`, then add:

```ts
export function serializeViewportForAgent(editor: Editor): AgentViewport {
  const bounds = editor.getViewportPageBounds();
  return { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h };
}

export function serializeSelectionForAgent(editor: Editor): string[] {
  return editor.getSelectedShapeIds();
}

export function detectAgentLints(editor: Editor): AgentLint[] {
  const shapes = editor.getCurrentPageShapes();
  const lints: AgentLint[] = [];

  for (const shape of shapes) {
    const props = shape.props as Record<string, unknown>;
    if (typeof props.growY === "number" && props.growY > 5) {
      lints.push({
        type: "text-overflow",
        shape_ids: [shape.id],
        message: "Text appears to exceed the shape bounds.",
      });
    }
  }

  for (const shape of shapes) {
    if (shape.type !== "arrow") continue;
    const bindings = getArrowBindings(editor, shape as TLArrowShape);
    if (!bindings.start || !bindings.end) {
      lints.push({
        type: "unbound-arrow",
        shape_ids: [shape.id],
        message: "Arrow is missing a start or end binding.",
      });
    }
  }

  for (let i = 0; i < shapes.length; i++) {
    const a = editor.getShapePageBounds(shapes[i]);
    if (!a) continue;
    for (let j = i + 1; j < shapes.length; j++) {
      const b = editor.getShapePageBounds(shapes[j]);
      if (!b) continue;
      if (Box.Collides(a, b)) {
        lints.push({
          type: "overlap",
          shape_ids: [shapes[i].id, shapes[j].id],
          message: "Shape bounds overlap.",
        });
      }
    }
  }

  return lints.slice(0, 20);
}

export async function captureAgentScreenshot(editor: Editor): Promise<string | undefined> {
  const bounds = editor.getViewportPageBounds();
  const shapes = editor.getCurrentPageShapesSorted().filter((shape) => {
    const shapeBounds = editor.getShapeMaskedPageBounds(shape);
    return shapeBounds ? Box.Collides(bounds, shapeBounds) : false;
  });
  if (shapes.length === 0) return undefined;

  try {
    const result = await editor.toImage(shapes, {
      format: "jpeg",
      background: true,
      bounds,
      padding: 0,
      pixelRatio: 1,
      scale: 1,
    });
    return await FileHelpers.blobToDataUrl(result.blob);
  } catch (err) {
    console.warn("Failed to capture agent screenshot", err);
    return undefined;
  }
}

export async function buildAgentPromptRequest(
  editor: Editor,
  message: string,
  history: AgentHistoryItem[],
  todos: AgentTodoItem[],
  options: { review?: boolean } = {},
): Promise<AgentPromptRequest> {
  return {
    message,
    history,
    shapes: serializeShapesForAgent(editor),
    todos,
    viewport: serializeViewportForAgent(editor),
    selection: serializeSelectionForAgent(editor),
    lints: detectAgentLints(editor),
    screenshot: await captureAgentScreenshot(editor),
    review: options.review ?? false,
  };
}
```

- [ ] **Step 3: Run frontend type check**

Run from `frontend/`:

```bash
pnpm check-types
```

Expected: PASS. If `getSelectedShapeIds()` type returns readonly ids, convert with `Array.from(editor.getSelectedShapeIds())`.

- [ ] **Step 4: Commit**

```bash
git add frontend/apps/web/src/types/agent.ts frontend/apps/web/src/lib/agent/canvas-context.ts
git commit -m "feat: serialize visual context for diagram agent"
```

---

### Task 6: Frontend SSE Handling, Todos, And Review Loop

**Files:**
- Modify: `frontend/apps/web/src/hooks/useDiagramAgent.ts`
- Create: `frontend/apps/web/src/components/chat/agent-progress.tsx`
- Modify: `frontend/apps/web/src/components/canvas-workspace.tsx`

**Interfaces:**
- Consumes: `buildAgentPromptRequest`, `AgentStreamEvent`.
- Produces: `sendPrompt(message, history, callbacks)` handles action/todo/status/error/review events.

- [ ] **Step 1: Replace SSE parser and hook signature**

Modify imports in `frontend/apps/web/src/hooks/useDiagramAgent.ts`:

```ts
import { useCallback, useState } from "react";
import type { Editor, TLShapeId } from "tldraw";

import { applyAgentAction, sanitizeAgentAction } from "@/lib/agent/apply-agent-action";
import { buildAgentPromptRequest } from "@/lib/agent/canvas-context";
import { BACKEND_URL, getJwt } from "@/lib/api/client";
import type {
  AgentAction,
  AgentHistoryItem,
  AgentReviewRequestEvent,
  AgentStreamEvent,
  AgentTodoItem,
} from "@/types/agent";
```

Replace types and parser:

```ts
export type DiagramAgentCallbacks = {
  onAssistantMessage: (text: string) => void;
  onTodo: (todo: AgentTodoItem) => void;
  onStatus: (text: string | null) => void;
};

export type UseDiagramAgentResult = {
  sendPrompt: (
    message: string,
    history: AgentHistoryItem[],
    todos: AgentTodoItem[],
    callbacks: DiagramAgentCallbacks,
  ) => Promise<void>;
  sending: boolean;
  lastError: string | null;
};

function parseSseEvent(rawEvent: string): AgentStreamEvent | null {
  const eventLine = rawEvent.split("\n").find((line) => line.startsWith("event:"));
  const dataLine = rawEvent.split("\n").find((line) => line.startsWith("data:"));
  if (!dataLine) return null;
  const event = eventLine?.slice("event:".length).trim() || "action";
  const json = dataLine.slice("data:".length).trim();
  const data = json ? JSON.parse(json) : {};
  return { event, data } as AgentStreamEvent;
}
```

- [ ] **Step 2: Implement recursive review handling**

Inside `useDiagramAgent`, replace `sendPrompt` body with a helper:

```ts
      const runPrompt = async (
        promptMessage: string,
        promptHistory: AgentHistoryItem[],
        currentTodos: AgentTodoItem[],
        callbacks: DiagramAgentCallbacks,
        options: { review?: boolean } = {},
      ): Promise<void> => {
        if (!editor) return;
        const token = await getJwt();
        const body = await buildAgentPromptRequest(
          editor,
          promptMessage,
          promptHistory,
          currentTodos,
          options,
        );

        const res = await fetch(`${BACKEND_URL}/canvases/${canvasId}/agent/prompt`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
        if (!res.ok || !res.body) {
          throw new Error(`${res.status}: ${await res.text()}`);
        }

        const idMap = new Map<string, TLShapeId>();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let reviewRequest: AgentReviewRequestEvent["data"] | null = null;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const rawEvent of events) {
            const event = parseSseEvent(rawEvent);
            if (!event) continue;

            if (event.event === "status") callbacks.onStatus(event.data.text);
            if (event.event === "todo") callbacks.onTodo(event.data);
            if (event.event === "error") throw new Error(event.data.message);
            if (event.event === "review_request") reviewRequest = event.data;
            if (event.event !== "action") continue;

            const action: AgentAction = event.data;
            if (action.action === "message") {
              callbacks.onAssistantMessage(action.text);
              continue;
            }

            const sanitized = sanitizeAgentAction(editor, action, idMap);
            if (!sanitized) continue;
            editor.run(() => applyAgentAction(editor, sanitized, idMap));
          }
        }

        if (reviewRequest && !options.review) {
          await runPrompt(reviewRequest.message, promptHistory, currentTodos, callbacks, { review: true });
        }
      };
```

Then define the public callback:

```ts
      try {
        await runPrompt(message, history, todos, callbacks);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Diagram agent request failed.";
        setLastError(message);
      } finally {
        callbacks.onStatus(null);
        setSending(false);
      }
```

- [ ] **Step 3: Add progress component**

Create `frontend/apps/web/src/components/chat/agent-progress.tsx`:

```tsx
"use client";

import { CheckCircle2, Circle, Loader2, Sparkles } from "lucide-react";

import type { AgentTodoItem } from "@/types/agent";

type Props = {
  status: string | null;
  todos: AgentTodoItem[];
};

export default function AgentProgress({ status, todos }: Props) {
  if (!status && todos.length === 0) return null;

  return (
    <div className="border-b-2 border-[#25211b]/10 bg-[#fff7df] px-4 py-3">
      {status && (
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[#7c5cff]">
          <Sparkles className="size-3.5 animate-pulse" />
          {status}
        </div>
      )}
      {todos.length > 0 && (
        <ol className="space-y-1">
          {todos.map((todo) => (
            <li key={todo.id} className="flex items-center gap-2 text-xs font-semibold text-[#25211b]">
              {todo.status === "done" ? (
                <CheckCircle2 className="size-3.5 text-[#2c8a5a]" />
              ) : todo.status === "in-progress" ? (
                <Loader2 className="size-3.5 animate-spin text-[#7c5cff]" />
              ) : (
                <Circle className="size-3.5 text-[#7a6b5c]" />
              )}
              {todo.text}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Wire workspace state**

Modify `frontend/apps/web/src/components/canvas-workspace.tsx` imports:

```ts
import AgentProgress from "@/components/chat/agent-progress";
import type { AgentTodoItem } from "@/types/agent";
```

Add state near existing state:

```ts
  const [agentTodos, setAgentTodos] = useState<AgentTodoItem[]>([]);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
```

Update `sendMessage` callback:

```ts
    await sendPrompt(text, history, agentTodos, {
      onAssistantMessage: (assistantText) => {
        setMessages((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: "assistant", content: assistantText },
        ]);
      },
      onTodo: (todo) => {
        setAgentTodos((prev) => {
          const index = prev.findIndex((item) => item.id === todo.id);
          if (index === -1) return [...prev, todo];
          const next = [...prev];
          next[index] = todo;
          return next;
        });
      },
      onStatus: setAgentStatus,
    });
```

Update dependency array to include `agentTodos`.

Replace the current inline `progress={...}` prop with:

```tsx
            progress={<AgentProgress status={agentStatus} todos={agentTodos} />}
```

- [ ] **Step 5: Run frontend type check**

Run from `frontend/`:

```bash
pnpm check-types
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/apps/web/src/hooks/useDiagramAgent.ts frontend/apps/web/src/components/chat/agent-progress.tsx frontend/apps/web/src/components/canvas-workspace.tsx
git commit -m "feat: stream diagram agent progress and review events"
```

---

### Task 7: Documentation And End-To-End Verification

**Files:**
- Modify: `docs/backend.md`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: final implemented API behavior.
- Produces: documented protocol and verification evidence.

- [ ] **Step 1: Update backend docs**

Modify the diagram agent section in `docs/backend.md` to state:

```md
`POST /canvases/{canvas_id}/agent/prompt` streams named SSE events from a backend-owned LangGraph diagram agent. The frontend sends the current canvas context (`shapes`, `viewport`, `selection`, `lints`, optional `screenshot`, `todos`, and chat `history`) with each request.

SSE events:

- `action`: a validated shape or message action; frontend applies shape actions immediately through `applyAgentAction`.
- `todo`: `{ id, text, status }` update for the agent task list.
- `status`: short progress text.
- `review_request`: asks the frontend to capture updated canvas context and call the same endpoint once with `review: true`.
- `error`: recoverable model/validation error.
- `done`: stream terminator.

The backend still does not write blocks for agent actions. Shape persistence remains the responsibility of tldraw editor side effects in `registerShapePersist`.
```

- [ ] **Step 2: Update CLAUDE.md**

Replace the diagram agent note in `CLAUDE.md` with a concise version of the new behavior:

```md
**Diagram agent (`POST /canvases/{id}/agent/prompt`)** — backend-owned LangGraph agent that streams named SSE events. `action` events are applied immediately by the frontend to the live tldraw `Editor`; existing `registerShapePersist` side effects persist resulting shapes. The frontend sends full canvas context on each request: shapes, chat history, viewport, selection, lints, todos, and optional screenshot. Visual self-review is a second internal same-route request with `review: true`, not an in-memory paused graph. The backend never writes blocks directly for agent actions.
```

- [ ] **Step 3: Run backend verification**

Run from `backend/`:

```bash
make test
```

Expected: PASS.

- [ ] **Step 4: Run frontend verification**

Run from `frontend/`:

```bash
pnpm check-types
```

Expected: PASS.

- [ ] **Step 5: Manual verification**

Run the apps using the project commands:

```bash
make up
```

Run from `frontend/`:

```bash
pnpm dev:web
```

Open `http://localhost:3001`, create or open a canvas, and prompt:

```text
Draw a simple three-step signup funnel with arrows and labels.
```

Expected: shapes appear incrementally while the agent is still working; the todo/status panel updates; the final stream completes without a full-page reload.

- [ ] **Step 6: Commit docs**

```bash
git add docs/backend.md CLAUDE.md
git commit -m "docs: describe LangGraph diagram agent protocol"
```

---

## Self-Review Notes

- Spec coverage: backend-owned LangGraph is covered by Tasks 2-3; streaming shape actions by Tasks 2-4 and Task 6; todos by Tasks 1, 2, and 6; visual context by Task 5; self-review by Tasks 4 and 6; docs by Task 7.
- Placeholder scan: no placeholder markers, generic test-only steps, or undefined task handoffs remain.
- Type consistency: backend `AgentTodoItem`, `AgentViewport`, `AgentLint`, and `AgentStreamEvent` match frontend `AgentTodoItem`, `AgentViewport`, `AgentLint`, and `AgentStreamEvent`; review uses `review: true` on the same prompt endpoint.
