import uuid
from datetime import datetime, timezone

from core.database import Base
from sqlalchemy import Column, DateTime, Float, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship


class Block(Base):
    __tablename__ = "blocks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    canvas_id = Column(
        UUID(as_uuid=True),
        ForeignKey("canvases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(String, nullable=False, index=True)

    type = Column(String(32), nullable=False)
    source = Column(String(16), nullable=False)
    content = Column(JSONB, nullable=False)

    position_x = Column(Float, nullable=False, default=0.0)
    position_y = Column(Float, nullable=False, default=0.0)
    width = Column(Float, nullable=False, default=200.0)
    height = Column(Float, nullable=False, default=150.0)
    replaces_block_id = Column(UUID(as_uuid=True), ForeignKey("blocks.id", ondelete="SET NULL"), nullable=True)
    generation_context = Column(JSONB, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    canvas = relationship("Canvas", back_populates="blocks")
