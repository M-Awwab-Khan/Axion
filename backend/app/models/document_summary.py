import uuid
from datetime import datetime, timezone

from core.database import Base
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID


class DocumentSummary(Base):
    """Hierarchical summaries (chunk/section/document level), fully owned
    by the document-worker service — the backend only reads this table
    (see docs/document-worker-service-spec.md Section 6.5). The
    `level='document', scope_ref='root'` row is the one used for
    whole-document questions."""

    __tablename__ = "document_summaries"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_asset_id = Column(
        UUID(as_uuid=True),
        ForeignKey("document_assets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    level = Column(String(16), nullable=False)
    scope_ref = Column(Text, nullable=False)
    summary_text = Column(Text, nullable=False)
    token_count = Column(Integer, nullable=False)
    model = Column(String, nullable=False)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
