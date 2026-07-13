import uuid
from datetime import datetime

from fastapi import HTTPException
from models.chat_document_attachment import ChatDocumentAttachment
from models.chat_session import ChatSession
from models.document_asset import DocumentAsset
from sqlalchemy.orm import Session


class ChatDocumentService:
    """Attach/detach/list document library entries on a chat session. Fully
    backend-owned (docs/document-worker-service-spec.md Section 3) — the
    document-worker never touches chat_document_attachments."""

    def __init__(self, db: Session):
        self.db = db

    def _owned_session(self, session_id: uuid.UUID, user_id: str) -> ChatSession:
        session = self.db.query(ChatSession).filter_by(id=session_id, user_id=user_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Chat session not found")
        return session

    def _owned_assets(self, document_ids: list[uuid.UUID], user_id: str) -> list[DocumentAsset]:
        assets = (
            self.db.query(DocumentAsset)
            .filter(DocumentAsset.id.in_(document_ids), DocumentAsset.user_id == user_id)
            .all()
        )
        found_ids = {asset.id for asset in assets}
        missing = [str(doc_id) for doc_id in document_ids if doc_id not in found_ids]
        if missing:
            raise HTTPException(
                status_code=404, detail=f"Document(s) not found or not owned: {', '.join(missing)}"
            )
        return assets

    def attach(
        self, session_id: uuid.UUID, user_id: str, document_ids: list[uuid.UUID]
    ) -> list[tuple[DocumentAsset, datetime]]:
        self._owned_session(session_id, user_id)
        assets = self._owned_assets(document_ids, user_id)

        already_attached = {
            row.document_asset_id
            for row in self.db.query(ChatDocumentAttachment.document_asset_id)
            .filter(
                ChatDocumentAttachment.chat_session_id == session_id,
                ChatDocumentAttachment.document_asset_id.in_(document_ids),
            )
            .all()
        }
        for asset in assets:
            if asset.id in already_attached:
                continue
            self.db.add(
                ChatDocumentAttachment(chat_session_id=session_id, document_asset_id=asset.id)
            )
        self.db.commit()
        return self.list_attached(session_id, user_id)

    def detach(self, session_id: uuid.UUID, user_id: str, document_id: uuid.UUID) -> None:
        self._owned_session(session_id, user_id)
        row = (
            self.db.query(ChatDocumentAttachment)
            .filter_by(chat_session_id=session_id, document_asset_id=document_id)
            .first()
        )
        if not row:
            raise HTTPException(status_code=404, detail="Document is not attached to this chat")
        self.db.delete(row)
        self.db.commit()

    def list_attached(
        self, session_id: uuid.UUID, user_id: str
    ) -> list[tuple[DocumentAsset, datetime]]:
        self._owned_session(session_id, user_id)
        rows = (
            self.db.query(DocumentAsset, ChatDocumentAttachment.created_at)
            .join(
                ChatDocumentAttachment,
                ChatDocumentAttachment.document_asset_id == DocumentAsset.id,
            )
            .filter(ChatDocumentAttachment.chat_session_id == session_id)
            .order_by(ChatDocumentAttachment.created_at.asc())
            .all()
        )
        return [(asset, attached_at) for asset, attached_at in rows]
