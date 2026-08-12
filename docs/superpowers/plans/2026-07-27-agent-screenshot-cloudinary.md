# Agent Screenshot Cloudinary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Send agent canvas screenshots to OpenAI-compatible model servers as temporary Cloudinary HTTPS URLs and delete them after each request.

**Architecture:** A dedicated authenticated backend route stores transient JPEGs in the `axion/agent-screenshots` folder and returns their URL plus public ID. The browser uploads each captured screenshot before its SSE request, uses the URL in prompt context, then deletes the asset in a `finally` block.

**Tech Stack:** FastAPI, Cloudinary Python SDK, Next.js, TypeScript, tldraw.

## Global Constraints

- Screenshots must use `axion/agent-screenshots`, never the permanent generic upload flow.
- Delete each screenshot after its matching SSE request, including failure paths.
- Reject deletion requests for public IDs outside the screenshot folder.
- On upload failure, continue the agent request without a screenshot.
- Retain the backend `data:` URL guard for `openai/...` model configurations.
- Automated tests are out of scope at the user's request.

---

### Task 1: Add screenshot-scoped Cloudinary API routes

**Files:**
- Modify: `backend/app/core/storage.py`
- Modify: `backend/app/routers/upload.py`
- Modify: `backend/app/schemas/upload.py`

**Interfaces:**
- Produces: `POST /upload/agent-screenshot` returning `{ url, public_id }` and `DELETE /upload/agent-screenshot/{public_id:path}`.

- [ ] **Step 1: Add an image-only screenshot upload method**

Add `CloudinaryStorage.upload_agent_screenshot(data: bytes, filename: str) -> UploadResult`. Reject data above the existing size limit and use `cloudinary.uploader.upload` with `folder="axion/agent-screenshots"`, `resource_type="image"`, `use_filename=False`, and `unique_filename=True`.

- [ ] **Step 2: Add a restricted deletion method**

Add `CloudinaryStorage.delete_agent_screenshot(public_id: str) -> None`. Raise a 400 `HTTPException` unless `public_id.startswith("axion/agent-screenshots/")`; otherwise call `delete(public_id, resource_type="image")`.

- [ ] **Step 3: Add authenticated upload and deletion routes**

In `backend/app/routers/upload.py`, add:

```python
@router.post("/agent-screenshot", response_model=UploadResponse)
async def upload_agent_screenshot(file: UploadFile, ...):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=415, detail="Agent screenshots must be images.")
    result = storage.upload_agent_screenshot(await file.read(), file.filename or "canvas.jpg")
    return UploadResponse(url=result.url, public_id=result.public_id, resource_type=result.resource_type)


@router.delete("/agent-screenshot/{public_id:path}", status_code=204)
def delete_agent_screenshot(public_id: str, ...):
    storage.delete_agent_screenshot(public_id)
```

- [ ] **Step 4: Commit the backend API**

```bash
git add backend/app/core/storage.py backend/app/routers/upload.py backend/app/schemas/upload.py
git commit -m "feat: add transient agent screenshot uploads"
```

### Task 2: Upload and clean up screenshots around every SSE request

**Files:**
- Modify: `frontend/apps/web/src/lib/api/upload.ts`
- Modify: `frontend/apps/web/src/hooks/useCanvasAgent.ts`
- Modify: `frontend/apps/web/src/lib/agent/canvas-context.ts`

**Interfaces:**
- Consumes: `captureAgentScreenshot(editor): Promise<string | undefined>` and the screenshot API from Task 1.
- Produces: `AgentPromptRequest.screenshot` containing a temporary HTTPS URL or `undefined`.

- [ ] **Step 1: Add screenshot upload API helpers**

Add `uploadAgentScreenshot(file: File): Promise<UploadResult>` posting multipart data to `/upload/agent-screenshot`; add `deleteAgentScreenshot(publicId: string): Promise<void>` issuing `DELETE /upload/agent-screenshot/${encodeURIComponent(publicId)}` through the authenticated API client.

- [ ] **Step 2: Allow prompt construction to receive the uploaded URL**

Add `screenshot?: string` to the `options` parameter of `buildAgentPromptRequest` and set `screenshot: options.screenshot` in its result instead of calling `captureAgentScreenshot` internally.

- [ ] **Step 3: Capture, upload, and delete screenshots in `runPrompt`**

Before building the prompt, capture the data URL, convert it to a JPEG `File`, upload it, and retain `public_id`. Build the prompt with the returned HTTPS URL. In a `finally` that wraps the complete fetch/SSE reader flow, call `deleteAgentScreenshot(public_id)` if upload succeeded; log cleanup failures without replacing the original agent error. If capture or upload fails, log a warning and build the prompt without `screenshot`.

- [ ] **Step 4: Commit the frontend flow**

```bash
git add frontend/apps/web/src/lib/api/upload.ts frontend/apps/web/src/hooks/useCanvasAgent.ts frontend/apps/web/src/lib/agent/canvas-context.ts
git commit -m "feat: send agent screenshots by Cloudinary URL"
```

### Task 3: Perform static validation without model calls

**Files:**
- Modify: none

- [ ] **Step 1: Check Python and TypeScript syntax**

Run: `docker exec app python -m compileall -q /app/core/storage.py /app/routers/upload.py && pnpm --dir frontend/apps/web exec tsc --noEmit`

Expected: exit 0.

- [ ] **Step 2: Confirm screenshot URL behavior in source**

Run: `rg -n 'agent-screenshots|uploadAgentScreenshot|deleteAgentScreenshot|data:' backend/app frontend/apps/web/src/hooks/useCanvasAgent.ts frontend/apps/web/src/lib/agent/canvas-context.ts`

Expected: the dedicated folder and upload/delete helpers exist; no OpenAI path sends a `data:` screenshot.

- [ ] **Step 3: Check whitespace**

Run: `git diff --check`

Expected: no output.
