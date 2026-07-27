import uuid
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, model_validator

# ── Single-shape actions ───────────────────────────────────────────────────────

AgentShapeType = Literal["geo", "arrow", "text", "note", "icon"]
AgentGeoKind = Literal["rectangle", "ellipse", "diamond", "triangle", "cloud", "hexagon", "oval"]


class CreateShapeAction(BaseModel):
    action: Literal["create"]
    shape_id: str
    shape_type: AgentShapeType
    # x/y are required for geo/text/note (they have no other way to be
    # positioned), but optional for a fully-bound arrow — a model that's
    # connecting two existing shapes via from_shape_id/to_shape_id has no
    # reason to compute an anchor point, since the binding determines the
    # arrow's actual rendered position.
    x: float | None = None
    y: float | None = None
    w: float | None = None
    h: float | None = None
    text: str | None = None
    color: str | None = None
    fill: str | None = None
    geo: AgentGeoKind | None = None
    bend: float | None = None
    icon_id: str | None = None
    label: str | None = None
    background: str | None = None
    from_shape_id: str | None = None
    to_shape_id: str | None = None

    @model_validator(mode="after")
    def _require_position_unless_bound_arrow(self) -> "CreateShapeAction":
        is_fully_bound_arrow = (
            self.shape_type == "arrow" and self.from_shape_id and self.to_shape_id
        )
        if self.shape_type == "icon" and not self.icon_id:
            raise ValueError("icon_id is required for icon create actions.")
        if not is_fully_bound_arrow and (self.x is None or self.y is None):
            raise ValueError(
                "x/y are required for create actions except a fully-bound arrow "
                "(one with both from_shape_id and to_shape_id set)."
            )
        return self


class UpdateShapeAction(BaseModel):
    action: Literal["update"]
    shape_id: str
    x: float | None = None
    y: float | None = None
    w: float | None = None
    h: float | None = None
    text: str | None = None
    color: str | None = None
    bend: float | None = None


class MoveShapeAction(BaseModel):
    action: Literal["move"]
    shape_id: str
    x: float
    y: float


class DeleteShapeAction(BaseModel):
    action: Literal["delete"]
    shape_id: str


class Citation(BaseModel):
    """One retrieved-chunk source backing a chat answer. Attached
    programmatically from what RetrievalService actually fetched, never
    requested from the LLM — a citation can't reference a chunk/page that
    wasn't actually retrieved."""

    document_id: str
    filename: str
    page_start: int | None = None
    page_end: int | None = None
    heading_path: str | None = None


class MessageAction(BaseModel):
    action: Literal["message"]
    text: str
    follow_ups: list[str] = Field(default_factory=list, max_length=4)
    citations: list[Citation] = Field(default_factory=list)


# ── Batch actions (operate on multiple shapes at once) ─────────────────────────

AgentAlignment = Literal["left", "right", "top", "bottom", "center-horizontal", "center-vertical"]
AgentDirection = Literal["horizontal", "vertical"]
AgentReorderOp = Literal["to_front", "to_back", "forward", "backward"]


class RotateAction(BaseModel):
    action: Literal["rotate"]
    shape_ids: list[str]
    radians: float


class ResizeAction(BaseModel):
    action: Literal["resize"]
    shape_ids: list[str]
    scale: float


class AlignAction(BaseModel):
    action: Literal["align"]
    shape_ids: list[str]
    alignment: AgentAlignment


class DistributeAction(BaseModel):
    action: Literal["distribute"]
    shape_ids: list[str]
    direction: AgentDirection


class StackAction(BaseModel):
    action: Literal["stack"]
    shape_ids: list[str]
    direction: AgentDirection
    gap: float | None = None


class ReorderAction(BaseModel):
    action: Literal["reorder"]
    shape_ids: list[str]
    operation: AgentReorderOp


AgentAction = Annotated[
    CreateShapeAction
    | UpdateShapeAction
    | MoveShapeAction
    | DeleteShapeAction
    | MessageAction
    | RotateAction
    | ResizeAction
    | AlignAction
    | DistributeAction
    | StackAction
    | ReorderAction,
    Field(discriminator="action"),
]


class AgentActionBatch(BaseModel):
    actions: list[AgentAction]


# ── Request / context types ─────────────────────────────────────────────────────


class AgentShapeSummary(BaseModel):
    id: str
    type: str
    x: float
    y: float
    w: float | None = None
    h: float | None = None
    text: str | None = None
    color: str | None = None
    bend: float | None = None
    icon_id: str | None = None
    label: str | None = None
    category: str | None = None


class AgentHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    text: str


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


ArtifactKind = Literal[
    "native_shape",
    "text",
    "image",
    "pdf",
    "diagram",
    "visualizer",
    "quiz",
    "flashcard_set",
    "video",
    "embed",
    "icon",
    "unknown",
]
ArtifactCapability = Literal[
    "reference", "compare", "derive", "layout_edit", "diagram_edit", "regenerate"
]


class ArtifactBounds(BaseModel):
    x: float
    y: float
    w: float
    h: float


class CanvasSelectionItem(BaseModel):
    shape_id: str
    block_id: uuid.UUID | None = None
    client_kind: str
    bounds: ArtifactBounds
    order: int = Field(ge=0)


class CanvasContextRequest(BaseModel):
    selection: list[CanvasSelectionItem] = Field(default_factory=list, max_length=12)
    canvas_shape_ids: list[str] = Field(default_factory=list, max_length=48)


class ResolvedArtifact(BaseModel):
    shape_id: str
    block_id: uuid.UUID | None = None
    kind: ArtifactKind
    title: str | None = None
    summary: str | None = None
    semantic_content: dict[str, Any] | None = None
    capabilities: list[ArtifactCapability]
    bounds: ArtifactBounds
    source: dict[str, str] | None = None


class AgentContext(BaseModel):
    artifacts: list[ResolvedArtifact] = Field(default_factory=list, max_length=8)
    selection_ids: list[str] = Field(default_factory=list, max_length=12)
    neighborhood: list[AgentShapeSummary] = Field(default_factory=list, max_length=24)
    omitted_count: int = 0
    estimated_bytes: int = 0
    warnings: list[str] = Field(default_factory=list)


class ContextOperationPlan(BaseModel):
    operation: Literal[
        "explain",
        "compare",
        "derive",
        "create_related",
        "regenerate",
        "layout_edit",
        "diagram_edit",
        "clarify",
    ]
    intent: Literal["diagram", "visualizer", "quiz", "flashcard_set", "video", "chat", "clarify"]
    mode: Literal["none", "single", "per_artifact", "combined"]
    source_shape_ids: list[str] = Field(default_factory=list, max_length=12)
    target: Literal["answer", "new_artifact", "replacement", "canvas_layout"]
    clarification: str | None = None
    used_fallback: bool = False


class AgentPromptRequest(BaseModel):
    message: str
    shapes: list[AgentShapeSummary] = Field(default_factory=list)
    history: list[AgentHistoryItem] = Field(default_factory=list)
    todos: list[AgentTodoItem] = Field(default_factory=list)
    viewport: AgentViewport | None = None
    context: CanvasContextRequest = Field(default_factory=CanvasContextRequest)
    editable_shape_ids: list[str] = Field(default_factory=list)
    lints: list[AgentLint] = Field(default_factory=list)
    screenshot: str | None = None
    review: bool = False
    # Document library ids attached to the active chat session for this
    # turn. Empty for canvases that haven't attached any documents — the
    # chat agent skips retrieval entirely in that case.
    document_ids: list[uuid.UUID] = Field(default_factory=list)
    resolved_context: AgentContext | None = Field(default=None, exclude=True)
    operation_plan: ContextOperationPlan | None = Field(default=None, exclude=True)


class AgentStreamEvent(BaseModel):
    event: Literal[
        "action",
        "todo",
        "status",
        "review_request",
        "review_done",
        "block",
        "video_job",
        "error",
        "done",
    ]
    data: dict


# ── Tools (hand-written — see comment below) ────────────────────────────────────

# One small, single-purpose tool per action verb, instead of one big
# polymorphic tool with an `action` discriminator field.
#
# We previously used a single tool taking one `actions: array<...>` argument,
# first as a `oneOf` of per-action object schemas, then as one flat object
# with every field from every action as an optional property. Both were
# unreliable on Gemini/Vertex: `oneOf`/`const` aren't in the OpenAPI 3.0
# subset Gemini's function calling supports at all (unsupported schema fields
# are dropped before the request reaches the model, so it got a near-empty items
# schema and emitted bare integers instead of action objects); the flat
# fallback fixed that but still asked the model to pick the right handful of
# fields out of ~15 on every single item, which is exactly the kind of
# large-object-with-many-optional-properties shape Gemini is least reliable
# with. Splitting into ~15 tiny tools — most with 1-3 fields, discriminated
# by *which tool was called* rather than a field inside its arguments —
# removes the discriminator field entirely and keeps every individual
# schema small, which every provider's function calling (OpenAI, Anthropic,
# Gemini/Vertex) handles reliably.
#
# `expand_tool_call()` translates a (tool name, parsed arguments) pair back
# into the flat `{"action": ..., ...}` dicts the rest of the app already
# understands (Pydantic validation via `AgentActionBatch` below, SSE
# streaming in routers/agent.py, and the frontend action dispatcher are all
# unchanged) — only the wire interface shown to the model changed.

_SHAPE_ID_DESC = "An id from the current canvas, or a placeholder made up earlier this turn."
_SHAPE_IDS_FIELD = {"type": "array", "items": {"type": "string"}, "description": _SHAPE_ID_DESC}
_GEO_ENUM = ["rectangle", "ellipse", "diamond", "triangle", "cloud", "hexagon", "oval"]


def _tool(name: str, description: str, parameters: dict) -> dict:
    return {
        "type": "function",
        "function": {"name": name, "description": description, "parameters": parameters},
    }


def _array_tool(name: str, description: str, item_name: str, item_schema: dict) -> dict:
    """A tool taking one batch array argument, e.g. `create_boxes(boxes: [...])`."""
    return _tool(
        name,
        description,
        {
            "type": "object",
            "required": [item_name],
            "properties": {
                item_name: {"type": "array", "items": item_schema},
            },
        },
    )


AGENT_TOOLS: list[dict] = [
    _array_tool(
        "create_boxes",
        "Create one or more box shapes (rectangles, ellipses, diamonds, etc).",
        "boxes",
        {
            "type": "object",
            "required": ["shape_id", "x", "y"],
            "properties": {
                "shape_id": {"type": "string", "description": "A new id you make up."},
                "x": {"type": "number"},
                "y": {"type": "number"},
                "w": {"type": "number", "description": "Width, default 150."},
                "h": {"type": "number", "description": "Height, default 80."},
                "text": {"type": "string", "description": "Label text inside the box."},
                "color": {"type": "string", "description": "e.g. black, blue, red, green."},
                "fill": {"type": "string", "description": "e.g. solid, none, semi, pattern."},
                "geo": {"type": "string", "enum": _GEO_ENUM, "description": "Default rectangle."},
            },
        },
    ),
    _array_tool(
        "create_text_labels",
        "Create one or more plain text labels (no background box).",
        "labels",
        {
            "type": "object",
            "required": ["shape_id", "x", "y"],
            "properties": {
                "shape_id": {"type": "string", "description": "A new id you make up."},
                "x": {"type": "number"},
                "y": {"type": "number"},
                "w": {"type": "number", "description": "Wrap width, default 200."},
                "text": {"type": "string"},
                "color": {"type": "string", "description": "e.g. black, blue, red, green."},
            },
        },
    ),
    _array_tool(
        "create_notes",
        "Create one or more sticky notes.",
        "notes",
        {
            "type": "object",
            "required": ["shape_id", "x", "y"],
            "properties": {
                "shape_id": {"type": "string", "description": "A new id you make up."},
                "x": {"type": "number"},
                "y": {"type": "number"},
                "text": {"type": "string"},
                "color": {"type": "string", "description": "e.g. yellow, blue, green."},
            },
        },
    ),
    _array_tool(
        "create_arrows",
        (
            "Create one or more arrows. To connect two existing/just-created shapes, set "
            "from_shape_id/to_shape_id and omit x/y/w/h — the arrow will follow those shapes. "
            "For a floating arrow with no connection, set x/y (and optionally w/h) instead. "
            "Set bend to curve the arrow around other shapes or show feedback loops."
        ),
        "arrows",
        {
            "type": "object",
            "required": ["shape_id"],
            "properties": {
                "shape_id": {"type": "string", "description": "A new id you make up."},
                "from_shape_id": {"type": "string", "description": "Arrow's start shape."},
                "to_shape_id": {"type": "string", "description": "Arrow's end shape."},
                "x": {"type": "number", "description": "Start point. Only for a floating arrow."},
                "y": {"type": "number", "description": "Start point. Only for a floating arrow."},
                "w": {"type": "number", "description": "End x offset. Only for a floating arrow."},
                "h": {"type": "number", "description": "End y offset. Only for a floating arrow."},
                "bend": {
                    "type": "number",
                    "description": (
                        "Arrow curve amount. 0 is straight; +/-40 to +/-160 creates "
                        "a clear curve."
                    ),
                },
                "text": {"type": "string", "description": "Label text on the arrow."},
                "color": {"type": "string", "description": "e.g. black, blue, red, green."},
            },
        },
    ),
    _array_tool(
        "create_icons",
        "Create one or more built-in generic icon shapes by icon_id.",
        "icons",
        {
            "type": "object",
            "required": ["shape_id", "icon_id", "x", "y"],
            "properties": {
                "shape_id": {"type": "string", "description": "A new id you make up."},
                "icon_id": {"type": "string", "description": "An id from icon_catalog."},
                "label": {"type": "string", "description": "Optional label shown under the icon."},
                "x": {"type": "number"},
                "y": {"type": "number"},
                "w": {"type": "number", "description": "Width, default 96."},
                "h": {"type": "number", "description": "Height, default 112."},
                "color": {"type": "string", "description": "Icon stroke color."},
                "background": {"type": "string", "description": "Icon card background color."},
            },
        },
    ),
    _array_tool(
        "update_shapes",
        "Change properties of one or more existing shapes (position, size, text, or color).",
        "updates",
        {
            "type": "object",
            "required": ["shape_id"],
            "properties": {
                "shape_id": {"type": "string", "description": _SHAPE_ID_DESC},
                "x": {"type": "number"},
                "y": {"type": "number"},
                "w": {"type": "number"},
                "h": {"type": "number"},
                "text": {"type": "string"},
                "color": {"type": "string"},
                "bend": {
                    "type": "number",
                    "description": "For arrow shapes only. 0 straightens; +/-40 to +/-160 curves.",
                },
            },
        },
    ),
    _array_tool(
        "move_shapes",
        "Move one or more existing shapes to a new position.",
        "moves",
        {
            "type": "object",
            "required": ["shape_id", "x", "y"],
            "properties": {
                "shape_id": {"type": "string", "description": _SHAPE_ID_DESC},
                "x": {"type": "number"},
                "y": {"type": "number"},
            },
        },
    ),
    _tool(
        "delete_shapes",
        "Delete one or more existing shapes.",
        {
            "type": "object",
            "required": ["shape_ids"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
            },
        },
    ),
    _tool(
        "align_shapes",
        "Align multiple existing shapes to a shared edge or center line.",
        {
            "type": "object",
            "required": ["shape_ids", "alignment"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
                "alignment": {
                    "type": "string",
                    "enum": [
                        "left",
                        "right",
                        "top",
                        "bottom",
                        "center-horizontal",
                        "center-vertical",
                    ],
                },
            },
        },
    ),
    _tool(
        "distribute_shapes",
        "Space multiple existing shapes evenly along an axis.",
        {
            "type": "object",
            "required": ["shape_ids", "direction"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
                "direction": {"type": "string", "enum": ["horizontal", "vertical"]},
            },
        },
    ),
    _tool(
        "stack_shapes",
        "Arrange multiple existing shapes into a neat stack along an axis.",
        {
            "type": "object",
            "required": ["shape_ids", "direction"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
                "direction": {"type": "string", "enum": ["horizontal", "vertical"]},
                "gap": {"type": "number", "description": "Pixel gap between shapes."},
            },
        },
    ),
    _tool(
        "rotate_shapes",
        "Rotate one or more existing shapes by a delta angle.",
        {
            "type": "object",
            "required": ["shape_ids", "radians"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
                "radians": {"type": "number", "description": "Delta rotation in radians."},
            },
        },
    ),
    _tool(
        "resize_shapes",
        "Scale one or more existing shapes up or down.",
        {
            "type": "object",
            "required": ["shape_ids", "scale"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
                "scale": {"type": "number", "description": "Scale factor, e.g. 1.5 = 50% bigger."},
            },
        },
    ),
    _tool(
        "reorder_shapes",
        "Change the front-to-back stacking order of one or more existing shapes.",
        {
            "type": "object",
            "required": ["shape_ids", "operation"],
            "properties": {
                "shape_ids": _SHAPE_IDS_FIELD,
                "operation": {
                    "type": "string",
                    "enum": ["to_front", "to_back", "forward", "backward"],
                },
            },
        },
    ),
    _tool(
        "send_message",
        "Send a short conversational reply to the user, with or without other tool calls.",
        {
            "type": "object",
            "required": ["text"],
            "properties": {
                "text": {"type": "string", "description": "The reply text shown to the user."},
            },
        },
    ),
]


def expand_tool_call(name: str, arguments: dict) -> list[dict]:
    """Translate one parsed tool call into the flat `{"action": ..., ...}` dicts
    the rest of the app (AgentActionBatch, SSE streaming, frontend dispatcher)
    already understands."""
    if name == "create_boxes":
        return [{"action": "create", "shape_type": "geo", **b} for b in arguments.get("boxes", [])]
    if name == "create_text_labels":
        return [
            {"action": "create", "shape_type": "text", **b} for b in arguments.get("labels", [])
        ]
    if name == "create_notes":
        return [
            {"action": "create", "shape_type": "note", **b} for b in arguments.get("notes", [])
        ]
    if name == "create_arrows":
        return [
            {"action": "create", "shape_type": "arrow", **b} for b in arguments.get("arrows", [])
        ]
    if name == "create_icons":
        return [
            {
                "action": "create",
                "shape_type": "icon",
                "w": 96,
                "h": 112,
                **b,
            }
            for b in arguments.get("icons", [])
        ]
    if name == "update_shapes":
        return [{"action": "update", **b} for b in arguments.get("updates", [])]
    if name == "move_shapes":
        return [{"action": "move", **b} for b in arguments.get("moves", [])]
    if name == "delete_shapes":
        return [{"action": "delete", "shape_id": sid} for sid in arguments.get("shape_ids", [])]
    if name in (
        "align_shapes",
        "distribute_shapes",
        "stack_shapes",
        "rotate_shapes",
        "resize_shapes",
        "reorder_shapes",
    ):
        return [{"action": name.removesuffix("_shapes"), **arguments}]
    if name == "send_message":
        return [{"action": "message", **arguments}]
    if name == "request_review":
        return [{"action": "request_review", **arguments}]
    if name == "finish_review":
        return [{"action": "finish_review", **arguments}]
    if name == "update_todo":
        return [{"action": "update_todo", **arguments}]
    return []
