import uuid
from collections.abc import Generator

from agents.diagram.events import format_sse
from agents.diagram.graph import DiagramAgent
from agents.diagram.llm import get_action_model
from core.auth import CurrentUser, get_current_user
from core.database import get_db
from core.logger import logger
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from schemas.agent import AgentPromptRequest
from services.canvas import CanvasService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/canvases/{canvas_id}/agent", tags=["agent"])


def get_diagram_agent() -> DiagramAgent:
    return DiagramAgent(model=get_action_model())


def _stream_agent_events(
    agent: DiagramAgent, body: AgentPromptRequest, canvas_id: uuid.UUID
) -> Generator[str, None, None]:
    for event in agent.stream(body):
        logger.info(
            "── agent SSE out ── canvas=%s event=%s data=%s",
            canvas_id,
            event.event,
            event.data,
        )
        yield format_sse(event)


@router.post("/prompt")
def prompt_agent(
    canvas_id: uuid.UUID,
    body: AgentPromptRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    agent: DiagramAgent = Depends(get_diagram_agent),
) -> StreamingResponse:
    # Ownership check — raises 404/403 exactly like the REST canvas/block endpoints.
    CanvasService(db).get_canvas(canvas_id, current_user.id)

    logger.info(
        "── agent request ── canvas=%s user=%s message=%r shapes=%d history=%d review=%s",
        canvas_id,
        current_user.id,
        body.message,
        len(body.shapes),
        len(body.history),
        body.review,
    )

    return StreamingResponse(
        _stream_agent_events(agent, body, canvas_id), media_type="text/event-stream"
    )
