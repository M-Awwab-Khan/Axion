import os
from functools import lru_cache
from typing import Literal

from agents.canvas.json_output import parse_json_object, response_text
from agents.diagram.llm import _model_from_env
from core.logger import logger
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field, field_validator

CanvasAgentIntent = Literal[
    "diagram",
    "visualizer",
    "quiz",
    "flashcard_set",
    "video",
    "chat",
    "clarify",
]

_CLASSIFIER_PROMPT = """You route requests in Axion, a learning canvas with five agents.

Return JSON only: {"intents": ["..."]}. Choose one or more intents only from:
diagram, visualizer, quiz, flashcard_set, video, chat, clarify.

Agent contracts:
- diagram: editable native tldraw shapes. Use for requests to draw or edit flowcharts,
  architecture diagrams, maps, sequences, relationships, or anything the user expects
  to move, relabel, connect, resize, or otherwise edit as canvas objects.
- visualizer: a sandboxed immutable interactive widget. Use for charts, plots, graphs,
  data dashboards, simulations with controls, calculators, games, UI mockups, and an
  explicitly requested compact/static/step-through embedded visual. The widget can be
  moved and resized on the canvas, but changing its internals means regeneration.
- quiz: multiple-choice questions that assess the topic.
- flashcard_set: front/back study cards for recall and memorization.
- video: a narrated or animated video request.
- chat: general educational Q/A, explanations, tutoring, definitions, comparisons,
  worked reasoning, and casual learning conversation that does not explicitly request
  a canvas artifact.
- clarify: use only when even a normal chat response needs one focused follow-up.

Routing rules:
- A request can request multiple outputs, for example "make a chart and quiz" returns
  ["visualizer", "quiz"]. Preserve the user-requested order.
- Default structural diagrams to diagram. Send a structural diagram to visualizer only
  when the user explicitly asks for static, embedded, compact, step-through, or light
  interaction.
- Numeric charts, plots, distributions, comparisons, trends, dashboards, simulations,
  games, mockups, and interactive explanatory tools are visualizer even if the wording
  starts with "create", "make", "build", "show", or "explain".
- Verbs such as add, remove, move, change, reset, resize, or delete can describe controls
  inside a requested widget. Route by the complete requested artifact, not one verb. For
  example, a stack/queue visualizer with add/remove controls is visualizer, while a request
  to move or delete existing canvas shapes is diagram.
- Do not route a generic creation verb to clarify when the requested artifact is clear.
- Do not infer quiz, flashcards, or video merely because the request is educational.
- "What is photosynthesis?", "Explain recursion", and "Why does a rainbow form?"
  are chat. Do not turn a normal explanation request into a visualizer unless the user
  asks for a chart, simulation, interactive visual, or other artifact.
"""


class CanvasIntentClassification(BaseModel):
    intents: list[CanvasAgentIntent] = Field(min_length=1, max_length=4)

    @field_validator("intents")
    @classmethod
    def _unique_intents(cls, intents: list[CanvasAgentIntent]) -> list[CanvasAgentIntent]:
        return list(dict.fromkeys(intents))


@lru_cache(maxsize=1)
def _intent_model():
    model_name = os.getenv("CANVAS_INTENT_CLASSIFIER_MODEL") or os.getenv(
        "VISUALIZER_CLASSIFIER_MODEL"
    )
    return _model_from_env(model_name, temperature=0)


def classify_agent_intents(message: str, *, has_selection: bool = False) -> list[CanvasAgentIntent]:
    # Selected-shape follow-ups must keep the editable-canvas contract without
    # allowing a classifier to create a separate widget.
    if has_selection:
        return ["diagram"]
    try:
        response = _intent_model().invoke(
            [SystemMessage(content=_CLASSIFIER_PROMPT), HumanMessage(content=message)]
        )
        output = response_text(response.content)
        try:
            classification = CanvasIntentClassification.model_validate_json(output)
        except Exception:
            classification = CanvasIntentClassification.model_validate(parse_json_object(output))
        return classification.intents
    except Exception:
        logger.exception("Canvas intent classification failed")
        return ["clarify"]
