import uuid
from datetime import datetime, timezone

from core.database import Base
from sqlalchemy import Column, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID


class ChatDocumentAttachment(Base):
    """Links a chat session to a user-wide document library entry. Fully
    backend-owned — the document-worker never touches this table (see
    docs/document-worker-service-spec.md Section 3)."""

    __tablename__ = "chat_document_attachments"
    __table_args__ = (
        UniqueConstraint(
            "chat_session_id", "document_asset_id", name="uq_chat_document_attachments_session_doc"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    chat_session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("chat_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_asset_id = Column(
        UUID(as_uuid=True),
        ForeignKey("document_assets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
