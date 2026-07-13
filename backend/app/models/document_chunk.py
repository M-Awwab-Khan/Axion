import uuid
from datetime import datetime, timezone

import sqlalchemy as sa
from core.database import Base
from pgvector.sqlalchemy import Vector
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

# Must match document-worker's EMBEDDING_DIM exactly (see backend/.env and
# document-worker/.env) — it's a fixed pgvector column width set at
# migration time, not something either service can change independently.
EMBEDDING_DIM = 1536


class DocumentChunk(Base):
    """Fully owned by the document-worker service — the backend only reads
    this table for retrieval (see docs/document-worker-service-spec.md
    Section 3). `tsv` (a Postgres GENERATED ALWAYS AS ... STORED tsvector
    column derived from `content`) is intentionally NOT mapped here, same as
    the worker's own model — query it with `sa.func.to_tsvector(...)`
    directly instead."""

    __tablename__ = "document_chunks"
    __table_args__ = (
        UniqueConstraint("document_asset_id", "chunk_index", name="uq_document_chunks_asset_index"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_asset_id = Column(
        UUID(as_uuid=True),
        ForeignKey("document_assets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    chunk_index = Column(Integer, nullable=False)
    heading_path = Column(Text, nullable=True)
    page_start = Column(Integer, nullable=True)
    page_end = Column(Integer, nullable=True)
    content = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=False, index=True)
    token_count = Column(Integer, nullable=False)
    # `.with_variant(sa.Text(), "sqlite")` keeps the existing SQLite-backed
    # test harness (app/tests/conftest.py's Base.metadata.create_all) from
    # breaking — pgvector's Vector type has no SQLite DDL compiler.
    embedding = Column(Vector(EMBEDDING_DIM).with_variant(sa.Text(), "sqlite"), nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
