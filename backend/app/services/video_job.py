import uuid

from fastapi import HTTPException
from models.block import Block
from models.video_job import VideoGenerationJob
from schemas.block import BlockRead
from schemas.video_job import VideoJobCreate, VideoJobRead, VideoJobWebhook
from sqlalchemy.orm import Session


class VideoJobService:
    def __init__(self, db: Session):
        self.db = db

    def create_job(self, data: VideoJobCreate) -> VideoGenerationJob:
        job = VideoGenerationJob(
            canvas_id=data.canvas_id,
            block_id=data.block_id,
            user_id=data.user_id,
            prompt=data.prompt,
            status="starting",
            message="Starting video generation",
            progress=0.0,
        )
        self.db.add(job)
        self.db.commit()
        self.db.refresh(job)
        return job

    def get_owned_job(self, job_id: uuid.UUID, user_id: str) -> VideoGenerationJob:
        job = self.db.query(VideoGenerationJob).filter(VideoGenerationJob.id == job_id).first()
        if not job:
            raise HTTPException(status_code=404, detail="Video job not found")
        if job.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied")
        return job

    def get_job(self, job_id: uuid.UUID) -> VideoGenerationJob:
        job = self.db.query(VideoGenerationJob).filter(VideoGenerationJob.id == job_id).first()
        if not job:
            raise HTTPException(status_code=404, detail="Video job not found")
        return job

    def apply_webhook(self, job_id: uuid.UUID, event: VideoJobWebhook) -> VideoGenerationJob:
        job = self.get_job(job_id)
        if event.job_id != job.id:
            raise HTTPException(status_code=400, detail="Webhook job_id mismatch")

        job.status = event.status
        job.message = event.message
        job.progress = event.progress
        job.video_url = event.video_url or job.video_url
        job.public_id = event.public_id or job.public_id
        job.resource_type = event.resource_type or job.resource_type
        job.title = event.title or job.title
        job.duration_seconds = event.duration_seconds or job.duration_seconds
        job.error = event.error or job.error

        if event.status == "completed":
            if not event.video_url:
                raise HTTPException(
                    status_code=400, detail="Completed video webhook missing video_url"
                )
            block = self.db.query(Block).filter(Block.id == job.block_id).first()
            if not block:
                raise HTTPException(status_code=404, detail="Linked video block not found")
            block.content = {
                "type": "video",
                "video_url": event.video_url,
                "title": event.title or job.title or "Generated animation",
                **(
                    {"duration_seconds": event.duration_seconds}
                    if event.duration_seconds is not None
                    else {}
                ),
            }
            job.progress = 100.0

        if event.status == "failed":
            job.progress = 100.0

        self.db.commit()
        self.db.refresh(job)
        return job

    def read_job(self, job: VideoGenerationJob) -> VideoJobRead:
        block = self.db.query(Block).filter(Block.id == job.block_id).first()
        return VideoJobRead(
            id=job.id,
            canvas_id=job.canvas_id,
            block_id=job.block_id,
            status=job.status,
            message=job.message,
            progress=job.progress,
            video_url=job.video_url,
            title=job.title,
            duration_seconds=job.duration_seconds,
            error=job.error,
            block=BlockRead.from_orm_block(block) if block else None,
            created_at=job.created_at,
            updated_at=job.updated_at,
        )
