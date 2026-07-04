import json
import uuid
from collections.abc import Generator

from core.agent_prompt import build_agent_system_prompt
from core.auth import CurrentUser, get_current_user
from core.database import get_db
from core.llm import LLMClient, get_llm_client
from core.logger import logger
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import ValidationError
from schemas.agent import AGENT_ACTION_TOOL_SCHEMA, AgentActionBatch, AgentPromptRequest
from services.canvas import CanvasService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/canvases/{canvas_id}/agent", tags=["agent"])


def _build_messages(body: AgentPromptRequest) -> list[dict]:
    messages = [{"role": item.role, "content": item.text} for item in body.history]
    messages.append({"role": "user", "content": body.message})
    return messages


def _stream_actions(batch: AgentActionBatch) -> Generator[str, None, None]:
    for action in batch.actions:
        yield f"data: {json.dumps(action.model_dump(exclude_none=True))}\n\n"
    yield "event: done\ndata: {}\n\n"


@router.post("/prompt")
def prompt_agent(
    canvas_id: uuid.UUID,
    body: AgentPromptRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    llm: LLMClient = Depends(get_llm_client),
) -> StreamingResponse:
    # Ownership check — raises 404/403 exactly like the REST canvas/block endpoints.
    CanvasService(db).get_canvas(canvas_id, current_user.id)

    system_prompt = build_agent_system_prompt(body.shapes)
    messages = _build_messages(body)

    raw_actions = llm.generate_actions(
        system_prompt=system_prompt,
        messages=messages,
        tool_schema=AGENT_ACTION_TOOL_SCHEMA,
    )

    try:
        logger.info("raw_actions: %s", raw_actions)
        batch = AgentActionBatch.model_validate({"actions": raw_actions})
    except ValidationError as exc:
        logger.error("Agent action batch failed validation: %s", exc)
        raise HTTPException(status_code=502, detail="Model returned malformed actions.") from exc

    logger.info(
        "Agent prompt for canvas=%s user=%s produced %d action(s)",
        canvas_id,
        current_user.id,
        len(batch.actions),
    )

    return StreamingResponse(_stream_actions(batch), media_type="text/event-stream")
