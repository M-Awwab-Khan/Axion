import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

# ── Content variants ──────────────────────────────────────────────────────────

class TextBlockContent(BaseModel):
    type: Literal["text"]
    text: str


class PdfBlockContent(BaseModel):
    type: Literal["pdf"]
    file_url: str
    filename: str


class ImageBlockContent(BaseModel):
    type: Literal["image"]
    image_url: str
    alt_text: str | None = None


class VideoBlockContent(BaseModel):
    type: Literal["video"]
    video_url: str
    title: str
    duration_seconds: int | None = None


class DiagramBlockContent(BaseModel):
    type: Literal["diagram"]
    format: Literal["mermaid", "svg"]
    source_code: str


VisualizerCategory = Literal[
    "diagram", "chart", "interactive_sim", "data_viz", "game", "mockup"
]


class VisualizerGeneration(BaseModel):
    prompt_version: str = "v1"
    classifier_model: str
    generator_model: str
    validation_status: Literal["passed", "fallback"]
    retry_count: int = 0
    latency_ms: int = 0
    failure_reason: str | None = None


class VisualizerBlockContent(BaseModel):
    type: Literal["visualizer"]
    widget_id: uuid.UUID
    html: str
    category: VisualizerCategory
    title: str
    accessibility_summary: str
    generation: VisualizerGeneration


class QuizQuestion(BaseModel):
    question: str
    options: list[str]
    correct_index: int


class QuizBlockContent(BaseModel):
    type: Literal["quiz"]
    questions: list[QuizQuestion]


class Flashcard(BaseModel):
    front: str
    back: str


class FlashcardSetBlockContent(BaseModel):
    type: Literal["flashcard_set"]
    cards: list[Flashcard]


class EmbedBlockContent(BaseModel):
    type: Literal["embed"]
    url: str


class IconBlockContent(BaseModel):
    type: Literal["icon"]
    icon_id: str
    label: str | None = None
    color: str | None = None
    background: str | None = None


class TldrawAsset(BaseModel):
    id: str
    type: str
    props: dict[str, Any]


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


BlockContent = (
    TextBlockContent
    | PdfBlockContent
    | ImageBlockContent
    | VideoBlockContent
    | DiagramBlockContent
    | VisualizerBlockContent
    | QuizBlockContent
    | FlashcardSetBlockContent
    | EmbedBlockContent
    | IconBlockContent
    | TldrawShapeContent
)

BlockType = Literal[
    "text",
    "pdf",
    "image",
    "video",
    "diagram",
    "visualizer",
    "quiz",
    "flashcard_set",
    "embed",
    "icon",
    "tldraw_shape",
]
BlockSource = Literal["user", "ai_generated"]


# ── Geometry helpers ──────────────────────────────────────────────────────────

class Position(BaseModel):
    x: float
    y: float


class Size(BaseModel):
    width: float
    height: float


# ── Request schemas ───────────────────────────────────────────────────────────

class BlockCreate(BaseModel):
    type: BlockType
    source: BlockSource
    content: BlockContent = Field(..., discriminator="type")
    position: Position
    size: Size
    replacement_claim: str | None = None


class BlockPatch(BaseModel):
    position: Position | None = None
    size: Size | None = None
    # Raw dict so the caller can patch any content type without re-validating the union.
    content: dict[str, Any] | None = None


# ── Response schema ───────────────────────────────────────────────────────────

class BlockRead(BaseModel):
    id: uuid.UUID
    canvas_id: uuid.UUID
    type: str
    source: str
    content: dict[str, Any]
    position: Position
    size: Size
    created_at: datetime
    updated_at: datetime
    replaces_block_id: uuid.UUID | None = None

    model_config = {"from_attributes": True}

    @classmethod
    def from_orm_block(cls, block: Any) -> "BlockRead":
        return cls(
            id=block.id,
            canvas_id=block.canvas_id,
            type=block.type,
            source=block.source,
            content=block.content,
            position=Position(x=block.position_x, y=block.position_y),
            size=Size(width=block.width, height=block.height),
            created_at=block.created_at,
            updated_at=block.updated_at,
            replaces_block_id=block.replaces_block_id,
        )
