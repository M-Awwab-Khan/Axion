import json

from schemas.agent import AgentPromptRequest


def build_quiz_prompt(body: AgentPromptRequest) -> str:
    context = {
        "message": body.message,
        "history": [item.model_dump() for item in body.history[-6:]],
        "selection": body.selection,
        "shapes": [shape.model_dump(exclude_none=True) for shape in body.shapes[-40:]],
    }
    return "\n".join(
        [
            "Create a concise multiple-choice quiz for a learning canvas.",
            "Return only valid JSON with this shape:",
            '{"questions":[{"question":"...","options":["..."],"correct_index":0}]}',
            "Use 4 options unless the user asks for a different count.",
            "Keep questions and options short enough to fit a canvas card.",
            "Current context:",
            json.dumps(context, indent=2),
        ]
    )
