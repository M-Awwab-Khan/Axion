from collections.abc import Iterator
from typing import Protocol

from agents.diagram.prompts import build_diagram_system_prompt
from langgraph.graph import END, StateGraph
from pydantic import ValidationError
from schemas.agent import AgentActionBatch, AgentPromptRequest, AgentStreamEvent
from typing_extensions import TypedDict


class ActionModel(Protocol):
    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest) -> Iterator[dict]: ...


class DiagramGraphState(TypedDict):
    body: AgentPromptRequest


class DiagramAgent:
    def __init__(self, model: ActionModel):
        self.model = model
        self.graph = self._build_graph()

    def _build_graph(self):
        graph = StateGraph(DiagramGraphState)
        graph.add_node("prepare", self._prepare)
        graph.set_entry_point("prepare")
        graph.add_edge("prepare", END)
        return graph.compile()

    def _prepare(self, state: DiagramGraphState) -> DiagramGraphState:
        return state

    def stream(self, body: AgentPromptRequest) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Planning diagram changes"})
        yield AgentStreamEvent(
            event="todo",
            data={"id": "t1", "text": "Plan diagram changes", "status": "in-progress"},
        )

        system_prompt = build_diagram_system_prompt(body)
        valid_count = 0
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
                yield AgentStreamEvent(
                    event="review_request",
                    data={
                        "reason": "Check the newly applied canvas for visual errors.",
                        "message": "Review the newly applied canvas and fix visual issues.",
                        "viewport": body.viewport.model_dump() if body.viewport else None,
                    },
                )

        yield AgentStreamEvent(event="done", data={})
