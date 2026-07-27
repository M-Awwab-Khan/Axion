import json
from collections.abc import Iterator
from typing import Protocol

from agents.diagram.prompts import build_diagram_system_prompt
from agents.diagram.tool_logger import agent_tool_logger
from core.logger import logger
from langgraph.graph import END, StateGraph
from pydantic import ValidationError
from schemas.agent import AgentActionBatch, AgentPromptRequest, AgentStreamEvent
from typing_extensions import TypedDict

MAX_CONSECUTIVE_DROPPED_ACTIONS = 24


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
        pending_review_request: dict | None = None
        finished_review = False
        editable_ids = set(body.editable_shape_ids)
        seen_action_keys: set[str] = set()
        shape_state = {
            shape.id: shape.model_dump(exclude_none=True)
            for shape in body.shapes
        }
        dropped_action_streak = 0
        stopped_duplicate_stream = False

        for raw_action in self.model.stream_actions(system_prompt=system_prompt, body=body):
            control = raw_action.get("action")
            if control == "review_request" or control == "request_review":
                pending_review_request = raw_action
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

            if body.review and editable_ids:
                limited_action = _limit_action_to_editable_shapes(raw_action, editable_ids)
                if limited_action is None:
                    agent_tool_logger.dropped_action(
                        reason="outside editable_shape_ids during review",
                        action=raw_action,
                    )
                    dropped_action_streak += 1
                    if dropped_action_streak >= MAX_CONSECUTIVE_DROPPED_ACTIONS:
                        stopped_duplicate_stream = True
                        agent_tool_logger.stopped_stream(
                            reason="too many consecutive dropped review actions",
                            dropped_count=dropped_action_streak,
                        )
                        break
                    continue
                raw_action = limited_action

            try:
                batch = AgentActionBatch.model_validate({"actions": [raw_action]})
            except ValidationError as exc:
                logger.warning("Invalid diagram action from model: %s raw=%s", exc, raw_action)
                continue

            action = batch.actions[0].model_dump(exclude_none=True)
            action_key = _action_key(action)
            if action_key in seen_action_keys:
                agent_tool_logger.dropped_action(
                    reason="duplicate action in request", action=action
                )
                dropped_action_streak += 1
                if dropped_action_streak >= MAX_CONSECUTIVE_DROPPED_ACTIONS:
                    stopped_duplicate_stream = True
                    agent_tool_logger.stopped_stream(
                        reason="too many consecutive duplicate actions",
                        dropped_count=dropped_action_streak,
                    )
                    break
                continue
            seen_action_keys.add(action_key)

            if _is_noop_action(action, shape_state):
                agent_tool_logger.dropped_action(
                    reason="no-op against canvas snapshot", action=action
                )
                dropped_action_streak += 1
                if dropped_action_streak >= MAX_CONSECUTIVE_DROPPED_ACTIONS:
                    stopped_duplicate_stream = True
                    agent_tool_logger.stopped_stream(
                        reason="too many consecutive no-op actions",
                        dropped_count=dropped_action_streak,
                    )
                    break
                continue

            valid_count += 1
            if action.get("action") != "message":
                changed_canvas = True
            if body.review and action.get("action") == "create" and isinstance(
                action.get("shape_id"), str
            ):
                editable_ids.add(action["shape_id"])
            _apply_action_to_shape_state(action, shape_state)
            agent_tool_logger.accepted_action(action=action)
            dropped_action_streak = 0
            yield AgentStreamEvent(event="action", data=action)

        if valid_count == 0 and stopped_duplicate_stream:
            yield AgentStreamEvent(
                event="review_done",
                data={"message": "Stopped repeated duplicate diagram actions."},
            )
        elif valid_count == 0 and not pending_review_request and not finished_review:
            yield AgentStreamEvent(
                event="todo",
                data={"id": "t1", "text": "Plan diagram changes", "status": "done"},
            )
            yield AgentStreamEvent(
                event="error", data={"message": "Model returned no valid diagram actions."}
            )
        else:
            yield AgentStreamEvent(
                event="todo",
                data={"id": "t1", "text": "Plan diagram changes", "status": "done"},
            )
            if pending_review_request and changed_canvas and not finished_review:
                yield AgentStreamEvent(
                    event="review_request",
                    data={
                        "reason": pending_review_request.get(
                            "reason", "Check the updated canvas for visual errors."
                        ),
                        "message": pending_review_request.get(
                            "message",
                            "Review the updated canvas and fix remaining visual errors.",
                        ),
                        "viewport": body.viewport.model_dump() if body.viewport else None,
                    },
                )
            elif pending_review_request and not changed_canvas and not finished_review:
                yield AgentStreamEvent(
                    event="review_done",
                    data={"message": "Review complete; no scoped changes were needed."},
                )
            elif changed_canvas and not body.review and not finished_review:
                yield AgentStreamEvent(
                    event="review_request",
                    data={
                        "reason": "Check the newly applied canvas for visual errors.",
                        "message": "Review the newly applied canvas and fix visual issues.",
                        "viewport": body.viewport.model_dump() if body.viewport else None,
                    },
                )

        yield AgentStreamEvent(event="done", data={})


def _limit_action_to_editable_shapes(action: dict, editable_ids: set[str]) -> dict | None:
    if action.get("action") in {"create", "message"}:
        return action
    shape_id = action.get("shape_id")
    if isinstance(shape_id, str):
        return action if shape_id in editable_ids else None
    shape_ids = action.get("shape_ids")
    if isinstance(shape_ids, list):
        filtered = [shape_id for shape_id in shape_ids if shape_id in editable_ids]
        return {**action, "shape_ids": filtered} if filtered else None
    return action


def _action_key(action: dict) -> str:
    return json.dumps(action, sort_keys=True, separators=(",", ":"), default=str)


def _same_number(left: object, right: object) -> bool:
    return (
        isinstance(left, int | float)
        and isinstance(right, int | float)
        and abs(left - right) < 0.001
    )


def _same_value(left: object, right: object) -> bool:
    if isinstance(left, int | float) or isinstance(right, int | float):
        return _same_number(left, right)
    return left == right


def _is_noop_action(action: dict, shape_state: dict[str, dict]) -> bool:
    kind = action.get("action")
    if kind == "message":
        return False
    if kind == "create":
        return False
    if kind == "delete":
        return action.get("shape_id") not in shape_state
    if kind == "move":
        current = shape_state.get(str(action.get("shape_id")))
        return bool(
            current
            and _same_value(action.get("x"), current.get("x"))
            and _same_value(action.get("y"), current.get("y"))
        )
    if kind == "update":
        current = shape_state.get(str(action.get("shape_id")))
        if not current:
            return False
        fields = ["x", "y", "w", "h", "text", "color", "bend"]
        provided = [field for field in fields if field in action]
        return bool(provided) and all(
            _same_value(action.get(field), current.get(field)) for field in provided
        )
    return False


def _apply_action_to_shape_state(action: dict, shape_state: dict[str, dict]) -> None:
    kind = action.get("action")
    shape_id = action.get("shape_id")
    if not isinstance(shape_id, str):
        return
    if kind == "create":
        current = shape_state.setdefault(shape_id, {"id": shape_id})
        current["type"] = action.get("shape_type")
        for field in ("x", "y", "w", "h", "text", "color", "bend"):
            if field in action:
                current[field] = action[field]
        return
    if kind == "delete":
        shape_state.pop(shape_id, None)
        return
    if kind == "move":
        current = shape_state.setdefault(shape_id, {"id": shape_id})
        current["x"] = action["x"]
        current["y"] = action["y"]
        return
    if kind == "update":
        current = shape_state.setdefault(shape_id, {"id": shape_id})
        for field in ("x", "y", "w", "h", "text", "color", "bend"):
            if field in action:
                current[field] = action[field]
