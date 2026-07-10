import uuid
from collections.abc import Generator

from agents.canvas.router import CanvasAgentRouter
from agents.diagram.events import format_sse
from core.auth import CurrentUser, get_current_user
from core.database import get_db
from core.logger import logger
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from schemas.agent import AgentPromptRequest
from services.canvas import CanvasService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/canvases/{canvas_id}/agent", tags=["agent"])


def get_canvas_agent_router() -> CanvasAgentRouter:
    return CanvasAgentRouter()


def _stream_agent_events(
    agent: CanvasAgentRouter,
    body: AgentPromptRequest,
    canvas_id: uuid.UUID,
    user_id: str,
    db: Session,
) -> Generator[str, None, None]:
    for event in agent.stream(body, canvas_id=canvas_id, user_id=user_id, db=db):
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
    agent: CanvasAgentRouter = Depends(get_canvas_agent_router),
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
        _stream_agent_events(agent, body, canvas_id, current_user.id, db),
        media_type="text/event-stream",
    )
