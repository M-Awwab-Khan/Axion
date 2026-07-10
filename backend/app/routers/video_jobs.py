import os
import uuid

from core.auth import CurrentUser, get_current_user
from core.database import get_db
from fastapi import APIRouter, Depends, Header, HTTPException, status
from schemas.video_job import VideoJobRead, VideoJobWebhook
from services.video_job import VideoJobService
from sqlalchemy.orm import Session

router = APIRouter(tags=["video-jobs"])


@router.get("/video-jobs/{job_id}", response_model=VideoJobRead)
def get_video_job(
    job_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VideoJobRead:
    service = VideoJobService(db)
    job = service.get_owned_job(job_id, current_user.id)
    return service.read_job(job)


@router.post("/internal/video-jobs/{job_id}/events", status_code=status.HTTP_204_NO_CONTENT)
def receive_video_job_event(
    job_id: uuid.UUID,
    body: VideoJobWebhook,
    x_axion_webhook_secret: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> None:
    expected = os.getenv("MANIM_WEBHOOK_SECRET")
    if expected and x_axion_webhook_secret != expected:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")
    VideoJobService(db).apply_webhook(job_id, body)
