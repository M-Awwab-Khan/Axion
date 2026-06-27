import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field


class CanvasCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=255)]


class CanvasRename(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=255)]


class CanvasRead(BaseModel):
    id: uuid.UUID
    name: str
    block_count: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
