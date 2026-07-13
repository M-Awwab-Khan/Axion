import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field
from schemas.agent import Citation


class ChatSessionCreate(BaseModel):
    title: str = Field(default="New chat", min_length=1, max_length=255)


class ChatSessionPatch(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class ChatSessionRead(BaseModel):
    id: uuid.UUID
    canvas_id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ChatMessageCreate(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)
    follow_ups: list[str] | None = Field(default=None, max_length=4)
    citations: list[Citation] | None = Field(default=None, max_length=20)


class ChatMessageRead(ChatMessageCreate):
    id: uuid.UUID
    session_id: uuid.UUID
    created_at: datetime

    model_config = {"from_attributes": True}
