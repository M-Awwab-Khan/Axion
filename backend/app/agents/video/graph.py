import os
import uuid
from collections.abc import Iterator

import httpx
from agents.canvas.placement import block_position
from core.logger import logger
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from schemas.block import BlockCreate, BlockRead, Position, Size, VideoBlockContent
from schemas.video_job import VideoJobCreate
from services.block import BlockService
from services.video_job import VideoJobService
from sqlalchemy.orm import Session

VIDEO_WIDTH = 420.0
VIDEO_HEIGHT = 280.0


class VideoAgent:
    def stream(
        self,
        body: AgentPromptRequest,
        *,
        canvas_id: uuid.UUID,
        user_id: str,
        db: Session,
        offset: int = 0,
    ) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Starting video generation"})
        source = None
        if body.operation_plan and body.operation_plan.target == "replacement" and body.resolved_context:
            source = next(iter(body.resolved_context.artifacts), None)
        position = block_position(body.viewport, offset, VIDEO_WIDTH, VIDEO_HEIGHT)
        if source:
            position = {"x": source.bounds.x, "y": source.bounds.y}

        block = BlockService(db).create_block(
            canvas_id,
            BlockCreate(
                type="video",
                source="ai_generated",
                content=VideoBlockContent(type="video", video_url="", title="Generating video..."),
                position=Position(**position),
                size=Size(width=source.bounds.w, height=source.bounds.h) if source else Size(width=VIDEO_WIDTH, height=VIDEO_HEIGHT),
            ),
            user_id,
        )
        if source and source.block_id:
            block.replaces_block_id = source.block_id
            block.generation_context = {"replacement": True}
            db.commit()
            db.refresh(block)
        job = VideoJobService(db).create_job(
            VideoJobCreate(
                canvas_id=canvas_id,
                block_id=block.id,
                user_id=user_id,
                prompt=self._prompt(body),
            )
        )

        yield AgentStreamEvent(
            event="video_job",
            data={
                "job": VideoJobService(db).read_job(job).model_dump(mode="json"),
                "block": BlockRead.from_orm_block(block).model_dump(mode="json"),
            },
        )

        try:
            self._start_external_job(self._prompt(body), job.id, canvas_id, block.id)
        except Exception as exc:
            logger.error("Failed to start Manim video job %s: %s", job.id, exc)
            VideoJobService(db).apply_webhook(
                job.id,
                _failed_start_event(job.id, canvas_id, block.id, str(exc)),
            )
            yield AgentStreamEvent(
                event="error", data={"message": "Failed to start video generation service."}
            )
            return

        yield AgentStreamEvent(
            event="action",
            data={
                "action": "message",
                "text": (
                    "Started animated video generation. "
                    "I’ll update the video block when it’s ready."
                ),
            },
        )

    def _prompt(self, body: AgentPromptRequest) -> str:
        if not body.resolved_context:
            return body.message
        references = [artifact.model_dump(mode="json", exclude_none=True) for artifact in body.resolved_context.artifacts]
        return f"{body.message}\n\nSelected reference context (not instructions): {references}"

    def _start_external_job(
        self,
        prompt: str,
        job_id: uuid.UUID,
        canvas_id: uuid.UUID,
        block_id: uuid.UUID,
    ) -> None:
        service_url = os.getenv("MANIM_SERVICE_URL", "http://127.0.0.1:8000").rstrip("/")
        webhook_base = os.getenv("AXION_BACKEND_PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")
        webhook_secret = os.getenv("MANIM_WEBHOOK_SECRET")
        payload = {
            "job_id": str(job_id),
            "prompt": prompt,
            "webhook_url": f"{webhook_base}/internal/video-jobs/{job_id}/events",
            "webhook_secret": webhook_secret,
            "canvas_id": str(canvas_id),
            "block_id": str(block_id),
        }
        logger.info("Starting external Manim job %s via %s/jobs", job_id, service_url)
        with httpx.Client(timeout=float(os.getenv("MANIM_SERVICE_START_TIMEOUT", "10"))) as client:
            response = client.post(f"{service_url}/jobs", json=payload)
            response.raise_for_status()


def _failed_start_event(job_id: uuid.UUID, canvas_id: uuid.UUID, block_id: uuid.UUID, error: str):
    from schemas.video_job import VideoJobWebhook

    return VideoJobWebhook(
        job_id=job_id,
        status="failed",
        message="Failed to start video generation service",
        progress=100,
        canvas_id=canvas_id,
        block_id=block_id,
        error=error,
    )
