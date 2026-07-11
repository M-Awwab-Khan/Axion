from typing import Literal

CanvasAgentIntent = Literal["diagram", "visualizer", "quiz", "flashcard_set", "video", "clarify"]

_QUIZ_TERMS = ("quiz", "question", "questions", "mcq", "multiple choice", "test me")
_FLASHCARD_TERMS = ("flashcard", "flash card", "cards", "memorize", "study cards")
_VIDEO_TERMS = (
    "video",
    "animation",
    "animated",
    "narrated video",
    "manim",
    "animate",
)
_DIAGRAM_TERMS = (
    "diagram",
    "draw",
    "flow",
    "flowchart",
    "architecture",
    "map",
    "sequence",
)
_VISUALIZER_TERMS = (
    "visualize",
    "visualization",
    "chart",
    "graph",
    "dashboard",
    "data viz",
    "simulation",
    "simulator",
    "interactive",
    "game",
    "mockup",
)
_EDIT_TERMS = (
    "make this",
    "make it",
    "move",
    "resize",
    "bigger",
    "smaller",
    "align",
    "space",
    "delete",
    "remove",
    "change",
)


def classify_agent_intents(message: str, *, has_selection: bool = False) -> list[CanvasAgentIntent]:
    text = message.lower().strip()
    intents: list[CanvasAgentIntent] = []
    if any(term in text for term in _VIDEO_TERMS):
        intents.append("video")
    if has_selection or any(term in text for term in _EDIT_TERMS):
        intents.append("diagram")
    elif any(term in text for term in _DIAGRAM_TERMS):
        intents.append("diagram")
    elif any(term in text for term in _VISUALIZER_TERMS):
        intents.append("visualizer")
    if any(term in text for term in _QUIZ_TERMS):
        intents.append("quiz")
    if any(term in text for term in _FLASHCARD_TERMS):
        intents.append("flashcard_set")
    if intents:
        return intents
    return ["clarify"]
