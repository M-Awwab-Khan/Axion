from schemas.agent import AgentViewport

DEFAULT_X = 300.0
DEFAULT_Y = 240.0
OFFSET = 36.0


def block_position(
    viewport: AgentViewport | None,
    index: int,
    width: float,
    height: float,
) -> dict[str, float]:
    if viewport:
        x = viewport.x + viewport.w / 2 - width / 2
        y = viewport.y + viewport.h / 2 - height / 2
    else:
        x = DEFAULT_X
        y = DEFAULT_Y
    return {"x": x + index * OFFSET, "y": y + index * OFFSET}
