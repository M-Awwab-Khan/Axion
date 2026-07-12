import uuid
from datetime import datetime, timezone

from core.database import Base
from sqlalchemy import Column, DateTime, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship


class Canvas(Base):
    __tablename__ = "canvases"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(String, nullable=False, index=True)
    name = Column(String(255), nullable=False)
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

    blocks = relationship(
        "Block", back_populates="canvas", cascade="all, delete-orphan", passive_deletes=True
    )
    chat_sessions = relationship(
        "ChatSession", back_populates="canvas", cascade="all, delete-orphan", passive_deletes=True
    )
