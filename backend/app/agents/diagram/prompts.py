import json

from schemas.agent import AgentPromptRequest


def build_diagram_system_prompt(body: AgentPromptRequest) -> str:
    context = {
        "shapes": [shape.model_dump(exclude_none=True) for shape in body.shapes],
        "todos": [todo.model_dump() for todo in body.todos],
        "viewport": body.viewport.model_dump() if body.viewport else None,
        "selection": body.selection,
        "lints": [lint.model_dump(exclude_none=True) for lint in body.lints],
        "has_screenshot": bool(body.screenshot),
        "review": body.review,
    }

    return "\n".join(
        [
            "You are a diagramming assistant embedded in a tldraw canvas.",
            "Use the available tools to create and edit the diagram.",
            "Call tools as soon as each group of shapes is ready so the canvas can update "
            "while you work.",
            "Use exact ids for existing shapes and short placeholder ids for new shapes.",
            "Prefer align/distribute/stack/resize/reorder actions for group layout edits.",
            "When review is true, focus on fixing visible layout errors and "
            "avoid restarting the diagram.",
            "During review, use the screenshot plus shapes/lints to identify visual errors.",
            "Arrows support a bend field. Use bend 0 for straight arrows; use positive or "
            "negative values around 40-160 to curve arrows around shapes, separate parallel "
            "connections, reduce crossings, or show feedback loops. During review, update "
            "arrow bend when it improves readability.",
            "During review, call request_review if visual errors remain or you changed "
            "the canvas.",
            "During review, call finish_review if the diagram looks good.",
            "Current canvas context:",
            json.dumps(context, indent=2),
        ]
    )
