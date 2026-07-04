from typing import Annotated, Literal

from pydantic import BaseModel, Field, model_validator

# ── Single-shape actions ───────────────────────────────────────────────────────

AgentShapeType = Literal["geo", "arrow", "text", "note"]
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
    from_shape_id: str | None = None
    to_shape_id: str | None = None

    @model_validator(mode="after")
    def _require_position_unless_bound_arrow(self) -> "CreateShapeAction":
        is_fully_bound_arrow = (
            self.shape_type == "arrow" and self.from_shape_id and self.to_shape_id
        )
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


class MoveShapeAction(BaseModel):
    action: Literal["move"]
    shape_id: str
    x: float
    y: float


class DeleteShapeAction(BaseModel):
    action: Literal["delete"]
    shape_id: str


class MessageAction(BaseModel):
    action: Literal["message"]
    text: str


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


class AgentHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    text: str


class AgentPromptRequest(BaseModel):
    message: str
    shapes: list[AgentShapeSummary] = Field(default_factory=list)
    history: list[AgentHistoryItem] = Field(default_factory=list)


# ── Tool schema (hand-written — see comment below) ──────────────────────────────

# Hand-written as a SINGLE FLAT object schema (every field from every action
# type as an optional property, discriminated by the `action` enum) rather
# than a `oneOf` of per-action object schemas.
#
# We tried `oneOf` + `const` first (the natural mapping from the discriminated
# Pydantic union below) and it silently broke on Gemini/Vertex: their function
# calling schema support is a subset of OpenAPI 3.0 that does not include
# `oneOf`/`anyOf` or `const` at all. litellm's schema translation drops what it
# can't map, so the model received a near-empty items schema and started
# emitting bare integers instead of action objects. A flat object with a plain
# `enum` discriminator and optional properties is well within every major
# provider's supported schema subset (OpenAI, Anthropic, Gemini/Vertex).
# Pydantic's discriminated union (below) still enforces the real per-action
# required fields server-side — a model that sends `action: "create"` without
# `x`/`y` still fails validation and surfaces as a clear 502, it's just the
# *wire* schema handed to the model that's flat.

_ACTION_FIELD_GUIDE = """\
Fields used per `action` value (omit fields that don't apply):
- create: shape_id, shape_type, x, y, w?, h?, text?, color?, fill?, geo?, \
from_shape_id?, to_shape_id? — x/y may be omitted ONLY for an arrow that sets \
BOTH from_shape_id and to_shape_id (a bound arrow's position comes from the \
binding, not x/y)
- update: shape_id, x?, y?, w?, h?, text?, color?
- move: shape_id, x, y
- delete: shape_id
- message: text
- rotate: shape_ids, radians
- resize: shape_ids, scale
- align: shape_ids, alignment
- distribute: shape_ids, direction
- stack: shape_ids, direction, gap?
- reorder: shape_ids, operation
"""

AGENT_ACTION_TOOL_SCHEMA: dict = {
    "type": "object",
    "required": ["actions"],
    "properties": {
        "actions": {
            "type": "array",
            "items": {
                "type": "object",
                "description": _ACTION_FIELD_GUIDE,
                "required": ["action"],
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": [
                            "create",
                            "update",
                            "move",
                            "delete",
                            "message",
                            "rotate",
                            "resize",
                            "align",
                            "distribute",
                            "stack",
                            "reorder",
                        ],
                    },
                    "shape_id": {
                        "type": "string",
                        "description": (
                            "A single shape id — either an id from the current canvas "
                            "context, or a placeholder invented earlier in this batch. "
                            "Used by create/update/move/delete."
                        ),
                    },
                    "shape_ids": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": (
                            "Multiple shape ids to apply a batch operation to. Used by "
                            "rotate/resize/align/distribute/stack/reorder."
                        ),
                    },
                    "shape_type": {
                        "type": "string",
                        "enum": ["geo", "arrow", "text", "note"],
                        "description": "Only used by create.",
                    },
                    "x": {
                        "type": "number",
                        "description": (
                            "Used by create/update/move. Required for create UNLESS it's an "
                            "arrow with both from_shape_id and to_shape_id set."
                        ),
                    },
                    "y": {
                        "type": "number",
                        "description": (
                            "Used by create/update/move. Required for create UNLESS it's an "
                            "arrow with both from_shape_id and to_shape_id set."
                        ),
                    },
                    "w": {"type": "number", "description": "Width. Used by create/update."},
                    "h": {"type": "number", "description": "Height. Used by create/update."},
                    "text": {
                        "type": "string",
                        "description": "Label text (create/update) or reply text (message).",
                    },
                    "color": {"type": "string", "description": "Used by create/update."},
                    "fill": {"type": "string", "description": "Only used by create (geo shapes)."},
                    "geo": {
                        "type": "string",
                        "enum": [
                            "rectangle",
                            "ellipse",
                            "diamond",
                            "triangle",
                            "cloud",
                            "hexagon",
                            "oval",
                        ],
                        "description": "Only used by create when shape_type is geo.",
                    },
                    "from_shape_id": {
                        "type": "string",
                        "description": "Only used by create when shape_type is arrow.",
                    },
                    "to_shape_id": {
                        "type": "string",
                        "description": "Only used by create when shape_type is arrow.",
                    },
                    "radians": {
                        "type": "number",
                        "description": "Delta rotation in radians. Only used by rotate.",
                    },
                    "scale": {
                        "type": "number",
                        "description": (
                            "Uniform scale factor, e.g. 1.5 = 50% bigger. Only used by resize."
                        ),
                    },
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
                        "description": "Only used by align.",
                    },
                    "direction": {
                        "type": "string",
                        "enum": ["horizontal", "vertical"],
                        "description": "Only used by distribute/stack.",
                    },
                    "gap": {"type": "number", "description": "Only used by stack."},
                    "operation": {
                        "type": "string",
                        "enum": ["to_front", "to_back", "forward", "backward"],
                        "description": "Only used by reorder.",
                    },
                },
            },
        },
    },
}
