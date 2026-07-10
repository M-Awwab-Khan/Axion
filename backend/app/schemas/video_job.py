import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field
from schemas.block import BlockRead

VideoJobStatus = Literal[
    "queued",
    "starting",
    "planning",
    "loading_skills",
    "narrating",
    "aligning",
    "writing_code",
    "rendering",
    "assembling",
    "uploading",
    "completed",
    "failed",
]


class VideoJobCreate(BaseModel):
    canvas_id: uuid.UUID
    block_id: uuid.UUID
    user_id: str
    prompt: str


class VideoJobWebhook(BaseModel):
    job_id: uuid.UUID
    status: VideoJobStatus
    message: str | None = None
    progress: float = Field(default=0.0, ge=0, le=100)
    canvas_id: uuid.UUID | None = None
    block_id: uuid.UUID | None = None
    video_url: str | None = None
    public_id: str | None = None
    resource_type: str | None = None
    title: str | None = None
    duration_seconds: float | None = None
    error: str | None = None


class VideoJobRead(BaseModel):
    id: uuid.UUID
    canvas_id: uuid.UUID
    block_id: uuid.UUID
    status: str
    message: str | None
    progress: float
    video_url: str | None
    title: str | None
    duration_seconds: float | None
    error: str | None
    block: BlockRead | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class VideoJobStartedEvent(BaseModel):
    job: VideoJobRead
    block: BlockRead
