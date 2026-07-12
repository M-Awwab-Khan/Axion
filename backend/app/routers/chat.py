import uuid

from core.auth import CurrentUser, get_current_user
from core.database import get_db
from fastapi import APIRouter, Depends, status
from schemas.chat import (
    ChatMessageCreate,
    ChatMessageRead,
    ChatSessionCreate,
    ChatSessionPatch,
    ChatSessionRead,
)
from services.chat import ChatService
from sqlalchemy.orm import Session

router = APIRouter(tags=["chat"])


@router.get("/canvases/{canvas_id}/chat-sessions", response_model=list[ChatSessionRead])
def list_sessions(
    canvas_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ChatService(db).list_sessions(canvas_id, current_user.id)


@router.post(
    "/canvases/{canvas_id}/chat-sessions",
    response_model=ChatSessionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_session(
    canvas_id: uuid.UUID,
    body: ChatSessionCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ChatService(db).create_session(canvas_id, body, current_user.id)


@router.patch("/chat-sessions/{session_id}", response_model=ChatSessionRead)
def patch_session(
    session_id: uuid.UUID,
    body: ChatSessionPatch,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ChatService(db).patch_session(session_id, body, current_user.id)


@router.delete("/chat-sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(
    session_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ChatService(db).delete_session(session_id, current_user.id)


@router.get("/chat-sessions/{session_id}/messages", response_model=list[ChatMessageRead])
def list_messages(
    session_id: uuid.UUID,
    limit: int = 100,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ChatService(db).list_messages(session_id, current_user.id, min(max(limit, 1), 100))


@router.post(
    "/chat-sessions/{session_id}/messages",
    response_model=ChatMessageRead,
    status_code=status.HTTP_201_CREATED,
)
def create_message(
    session_id: uuid.UUID,
    body: ChatMessageCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ChatService(db).create_message(session_id, body, current_user.id)
