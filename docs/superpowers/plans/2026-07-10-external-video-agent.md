# External Video Agent Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the external Manim FastAPI service with Axion so video prompts create an immediate placeholder video block, track generation progress, and update the block when Cloudinary video generation completes.

**Architecture:** The canvas agent router detects video intent and delegates to a backend `VideoAgent`. `VideoAgent` creates a placeholder `video` block and `video_generation_jobs` row, starts the external Manim service, emits a `video_job` SSE event to the frontend, and returns immediately. The Manim service sends webhook milestones to Axion; the frontend polls job status and updates the live video shape when the backend patches the final video URL.

**Tech Stack:** FastAPI, SQLAlchemy, Postgres, Pydantic, httpx, SSE, Next.js, React, tldraw.

## Global Constraints

- Do not run Manim inside the main backend.
- Manim service uploads final videos to Cloudinary directly.
- Main backend stores video job state in Postgres, not Redis for MVP.
- Frontend polls job status rather than holding long SSE connections for progress.
- Placeholder `video` block appears immediately on the canvas.
- Main backend patches the linked block on completion; frontend reflects that patch.
- Webhook endpoint uses shared secret header `X-Axion-Webhook-Secret`.

---

## Tasks

### Task 1: Backend Video Job Model And Schemas

- [ ] Create `backend/app/models/video_job.py` with `VideoGenerationJob` SQLAlchemy model.
- [ ] Import it from `backend/app/models/__init__.py`.
- [ ] Create `backend/app/schemas/video_job.py` with job read, start, and webhook schemas.
- [ ] Add a migration creating `video_generation_jobs`.
- [ ] Verify backend ruff for model/schema/migration.

### Task 2: Backend Video Job Service And Routes

- [ ] Create `backend/app/services/video_job.py` to create jobs, update webhook status, patch final linked block content, and read owned jobs.
- [ ] Create `backend/app/routers/video_jobs.py` with authenticated polling endpoint `GET /video-jobs/{job_id}` and unauthenticated internal webhook endpoint `POST /internal/video-jobs/{job_id}/events` protected by shared secret.
- [ ] Register router in `backend/app/routers/__init__.py` and `backend/app/main.py`.
- [ ] Verify backend ruff for service/router.

### Task 3: Backend Video Agent And Intent Routing

- [ ] Extend `backend/app/agents/canvas/intent.py` with `video` intent terms.
- [ ] Create `backend/app/agents/video/graph.py` with `VideoAgent.stream(body, canvas_id, user_id, db)`.
- [ ] `VideoAgent` creates placeholder video block, creates job row, calls external Manim `POST /jobs`, emits `video_job`, status, message, and done events.
- [ ] Modify `backend/app/agents/canvas/router.py` to support video intent and DB/user context.
- [ ] Modify `backend/app/routers/agent.py` to pass `canvas_id`, `current_user.id`, and `db` to router stream.
- [ ] Verify backend ruff for agent/router.

### Task 4: Frontend Video Job Event And Polling

- [ ] Add `AgentVideoJobEvent` to `frontend/apps/web/src/types/agent.ts`.
- [ ] Create `frontend/apps/web/src/lib/api/video-jobs.ts` for polling.
- [ ] Update `frontend/apps/web/src/hooks/useCanvasAgent.ts` to handle `video_job`: create the backend-returned placeholder shape and poll until completed/failed.
- [ ] On completion, update the existing video shape props from `job.block.content`.
- [ ] Verify frontend `npx tsc --noEmit`.

### Task 5: Docs And Verification

- [ ] Update `CLAUDE.md`, `docs/backend.md`, and `docs/canvas.md` with external video service behavior.
- [ ] Run targeted backend ruff and frontend type check.
- [ ] Manual verification: prompt for animated video, confirm placeholder appears, job polls, final URL updates the video block.

## Self-Review Notes

- Covers backend job persistence, webhook ingress, router integration, frontend polling, placeholder block, and docs.
- No Manim code is copied into Axion.
- The design can later evolve to async worker/Redis without changing the frontend-visible block/job contract.
