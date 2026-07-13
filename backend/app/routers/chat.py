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
from schemas.document import AttachDocumentsRequest, ChatDocumentAttachmentRead, DocumentAssetRead
from services.chat import ChatService
from services.chat_document import ChatDocumentService
from sqlalchemy.orm import Session

router = APIRouter(tags=["chat"])


def _to_attachment_reads(
    rows: list[tuple],
) -> list[ChatDocumentAttachmentRead]:
    return [
        ChatDocumentAttachmentRead(
            document=DocumentAssetRead.model_validate(asset), attached_at=attached_at
        )
        for asset, attached_at in rows
    ]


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


@router.get(
    "/chat-sessions/{session_id}/documents", response_model=list[ChatDocumentAttachmentRead]
)
def list_attached_documents(
    session_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = ChatDocumentService(db).list_attached(session_id, current_user.id)
    return _to_attachment_reads(rows)


@router.post(
    "/chat-sessions/{session_id}/documents",
    response_model=list[ChatDocumentAttachmentRead],
    status_code=status.HTTP_201_CREATED,
)
def attach_documents(
    session_id: uuid.UUID,
    body: AttachDocumentsRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = ChatDocumentService(db).attach(session_id, current_user.id, body.document_ids)
    return _to_attachment_reads(rows)


@router.delete(
    "/chat-sessions/{session_id}/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def detach_document(
    session_id: uuid.UUID,
    document_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ChatDocumentService(db).detach(session_id, current_user.id, document_id)
