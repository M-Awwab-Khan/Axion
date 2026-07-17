import os

from agents.canvas.json_output import parse_json_object, response_text
from agents.diagram.llm import _model_from_env
from langchain_core.messages import HumanMessage, SystemMessage
from schemas.agent import AgentContext, ContextOperationPlan

_PROMPT = """Return one JSON object only. Do not return operations, artifact_id, payload,
layout_modifications, question content, or any schema other than this exact shape:
{"operation":"regenerate","intent":"quiz","mode":"single","source_shape_ids":["shape:id"],"target":"replacement","clarification":null}

operation is one of explain, compare, derive, create_related, regenerate, layout_edit,
diagram_edit, clarify. intent is one of diagram, visualizer, quiz, flashcard_set, video,
chat, clarify. mode is one of none, single, per_artifact, combined. target is one of
answer, new_artifact, replacement, canvas_layout.

Explain/compare use chat. Regenerate replaces only homogeneous compatible artifact types.
Layout and diagram edits require native diagram-capable artifacts. Selected artifact manifest follows:"""


def _clarify(message: str) -> ContextOperationPlan:
    return ContextOperationPlan(operation="clarify", intent="clarify", mode="none", target="answer", clarification=message, used_fallback=True)


def validate_plan(plan: ContextOperationPlan, context: AgentContext) -> ContextOperationPlan:
    artifacts = [item for item in context.artifacts if item.shape_id in plan.source_shape_ids]
    if plan.operation in {"explain", "compare"}:
        return plan.model_copy(update={"intent": "chat", "target": "answer"})
    if plan.operation in {"layout_edit", "diagram_edit"}:
        capability = "layout_edit" if plan.operation == "layout_edit" else "diagram_edit"
        if artifacts and all(capability in artifact.capabilities for artifact in artifacts):
            return plan.model_copy(update={"intent": "diagram", "target": "canvas_layout"})
        return _clarify("The selected items cannot be edited as one diagram. Choose native shapes or ask me to create related content.")
    if plan.operation == "regenerate":
        kinds = {artifact.kind for artifact in artifacts}
        if len(kinds) == 1 and kinds <= {"quiz", "flashcard_set", "visualizer", "video"} and all("regenerate" in artifact.capabilities for artifact in artifacts):
            return plan.model_copy(update={"intent": next(iter(kinds)), "target": "replacement"})
        return _clarify("I can regenerate one compatible artifact type at a time. Please narrow the selection.")
    if plan.operation in {"derive", "create_related"}:
        return plan
    return _clarify("Tell me whether you want an explanation, comparison, related content, or a replacement.")


def _legacy_plan(value: dict, context: AgentContext) -> ContextOperationPlan | None:
    """Accept the older learning-content router shape during the classifier migration."""
    operation = value.get("action") or value.get("operation")
    if operation not in {"explain", "compare", "derive", "create_related", "regenerate", "layout_edit", "diagram_edit", "clarify"}:
        return None
    source_id = value.get("artifact_id")
    source_ids = [source_id] if source_id in context.selection_ids else context.selection_ids
    if operation == "regenerate":
        artifact = next((item for item in context.artifacts if item.shape_id in source_ids), None)
        if not artifact:
            return None
        return ContextOperationPlan(operation="regenerate", intent=artifact.kind, mode="single" if len(source_ids) == 1 else "per_artifact", source_shape_ids=source_ids, target="replacement")
    if operation in {"layout_edit", "diagram_edit"}:
        return ContextOperationPlan(operation="layout_edit", intent="diagram", mode="combined", source_shape_ids=source_ids, target="canvas_layout")
    if operation in {"explain", "compare"}:
        return ContextOperationPlan(operation=operation, intent="chat", mode="combined", source_shape_ids=source_ids, target="answer")
    return None


def plan_operation(message: str, context: AgentContext) -> ContextOperationPlan:
    manifest = [{"shape_id": item.shape_id, "kind": item.kind, "title": item.title, "summary": item.summary, "capabilities": item.capabilities} for item in context.artifacts]
    try:
        model = _model_from_env(os.getenv("CANVAS_INTENT_CLASSIFIER_MODEL"), temperature=0)
        response = model.invoke([SystemMessage(content=_PROMPT), HumanMessage(content=f"Request: {message}\nManifest: {manifest}")])
        output = response_text(response.content)
        raw = parse_json_object(output)
        try:
            plan = ContextOperationPlan.model_validate(raw)
        except Exception:
            plan = _legacy_plan(raw, context)
            if not plan:
                raise
        return validate_plan(plan, context)
    except Exception:
        native = context.artifacts and all("diagram_edit" in item.capabilities for item in context.artifacts)
        if native and any(word in message.lower() for word in ("align", "move", "resize", "delete", "layout")):
            return ContextOperationPlan(operation="layout_edit", intent="diagram", mode="combined", source_shape_ids=context.selection_ids, target="canvas_layout", used_fallback=True)
        return _clarify("I need a little more detail about what you want to do with the selected items.")
