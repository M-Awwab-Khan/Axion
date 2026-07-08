from collections.abc import Iterator
from typing import Protocol

from agents.diagram.prompts import build_diagram_system_prompt
from core.logger import logger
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
        requested_review = False
        finished_review = False

        for raw_action in self.model.stream_actions(system_prompt=system_prompt, body=body):
            control = raw_action.get("action")
            if control == "review_request" or control == "request_review":
                requested_review = True
                yield AgentStreamEvent(
                    event="review_request",
                    data={
                        "reason": raw_action.get(
                            "reason", "Check the updated canvas for visual errors."
                        ),
                        "message": raw_action.get(
                            "message",
                            "Review the updated canvas and fix remaining visual errors.",
                        ),
                        "viewport": body.viewport.model_dump() if body.viewport else None,
                    },
                )
                continue
            if control == "review_done" or control == "finish_review":
                finished_review = True
                yield AgentStreamEvent(
                    event="review_done",
                    data={"message": raw_action.get("message", "The diagram looks good.")},
                )
                continue
            if control == "todo" or control == "update_todo":
                yield AgentStreamEvent(
                    event="todo",
                    data={
                        "id": raw_action.get("id", "t1"),
                        "text": raw_action.get("text", "Working on diagram"),
                        "status": raw_action.get("status", "in-progress"),
                    },
                )
                continue

            try:
                batch = AgentActionBatch.model_validate({"actions": [raw_action]})
            except ValidationError as exc:
                logger.warning("Invalid diagram action from model: %s raw=%s", exc, raw_action)
                continue

            action = batch.actions[0].model_dump(exclude_none=True)
            valid_count += 1
            if action.get("action") != "message":
                changed_canvas = True
            yield AgentStreamEvent(event="action", data=action)

        if valid_count == 0 and not requested_review and not finished_review:
            yield AgentStreamEvent(
                event="error", data={"message": "Model returned no valid diagram actions."}
            )
        else:
            yield AgentStreamEvent(
                event="todo",
                data={"id": "t1", "text": "Plan diagram changes", "status": "done"},
            )
            if changed_canvas and not body.review and not requested_review and not finished_review:
                yield AgentStreamEvent(
                    event="review_request",
                    data={
                        "reason": "Check the newly applied canvas for visual errors.",
                        "message": "Review the newly applied canvas and fix visual issues.",
                        "viewport": body.viewport.model_dump() if body.viewport else None,
                    },
                )

        yield AgentStreamEvent(event="done", data={})
