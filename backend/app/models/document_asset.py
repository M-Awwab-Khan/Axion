import uuid
from datetime import datetime, timezone

from core.database import Base
from sqlalchemy import BigInteger, Column, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID


class DocumentAsset(Base):
    """User-wide document library entry. Shared with the document-worker
    service (see docs/document-worker-service-spec.md Section 3) — the
    backend owns row creation and `user_id`/`filename`/`content_hash`/
    `byte_size`/`mime_type`/`storage_url`/`storage_public_id`; the worker
    owns `page_count`, `parsed_markdown(_url)`, `status`, `status_detail`,
    `error_message` after enqueue. Never write those from the backend once
    a job exists."""

    __tablename__ = "document_assets"
    __table_args__ = (
        UniqueConstraint("user_id", "content_hash", name="uq_document_assets_user_hash"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False, index=True)
    filename = Column(String, nullable=False)
    content_hash = Column(String(64), nullable=False, index=True)
    byte_size = Column(BigInteger, nullable=False)
    mime_type = Column(String, nullable=False)
    storage_url = Column(Text, nullable=False)
    storage_public_id = Column(Text, nullable=True)

    # Worker-owned from here down.
    page_count = Column(Integer, nullable=True)
    parsed_markdown = Column(Text, nullable=True)
    parsed_markdown_url = Column(Text, nullable=True)
    status = Column(String(32), nullable=False, default="uploaded")
    status_detail = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
