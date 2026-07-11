from typing import Literal, TypedDict

from pydantic import BaseModel, Field
from schemas.block import VisualizerCategory, VisualizerGeneration


class VisualizerClassification(BaseModel):
    category: VisualizerCategory
    subject_domain: str = "general"
    needs_math_engine: bool = False
    needs_persistent_state: bool = False
    needs_3d: bool = False
    entities: list[str] = Field(default_factory=list)
    complexity: Literal["low", "medium", "high"] = "medium"


class ReviewedExample(BaseModel):
    id: str
    category: VisualizerCategory
    title: str
    fragment: str


class PublishedVisualizer(BaseModel):
    html: str
    title: str
    accessibility_summary: str
    generation: VisualizerGeneration


class VisualizerState(TypedDict, total=False):
    classification: VisualizerClassification
    assembled_prompt: str
    generated_html: str
    lint_report: list[str]
    retry_count: int
