import json

from schemas.agent import AgentPromptRequest


def build_flashcard_prompt(body: AgentPromptRequest) -> str:
    context = {
        "message": body.message,
        "history": [item.model_dump() for item in body.history[-6:]],
        "selection": body.selection,
        "shapes": [shape.model_dump(exclude_none=True) for shape in body.shapes[-40:]],
    }
    return "\n".join(
        [
            "Create concise study flashcards for a learning canvas.",
            "Return only valid JSON with this shape:",
            '{"cards":[{"front":"...","back":"..."}]}',
            "Keep each front and back short enough to fit a flashcard UI.",
            "Current context:",
            json.dumps(context, indent=2),
        ]
    )
