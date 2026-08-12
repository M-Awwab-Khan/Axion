# Agent Screenshot Cloudinary Uploads

## Goal

Allow OpenAI-compatible model servers to inspect canvas screenshots by passing
them an HTTPS Cloudinary URL rather than an unsupported browser `data:` URL.
Screenshots are deleted after the complete agent request and review loop.

## API

Add authenticated screenshot-specific upload and deletion routes. The upload
route accepts image files only, stores them in `axion/agent-screenshots`, and
returns the Cloudinary HTTPS URL and public ID. The deletion route accepts that
public ID and rejects IDs outside the screenshot folder, so it cannot delete
arbitrary user assets.

The existing generic `/upload` route continues to handle permanent assets and
is not used for transient agent screenshots.

## Frontend Flow

`useCanvasAgent` captures the existing JPEG screenshot, converts its `data:`
URL to a `File`, and uploads it before building each agent request. The
returned HTTPS URL becomes `AgentPromptRequest.screenshot`, which the backend
passes to vision-capable model clients.

The screenshot is retained throughout its matching SSE request. It is deleted
in a `finally` block after the request completes, fails, or is aborted. Every
review iteration captures and owns a separate screenshot, because each review
uses a changed canvas viewport.

If upload fails, the request continues without a screenshot. This preserves
text, shape, selection, viewport, and lint context instead of sending a
rejected `data:` URI to an OpenAI-compatible server.

## Backend Model Input

The existing `data:` image guard remains as defense in depth: it suppresses
only `data:` image URLs for `openai/...` models. Cloudinary `https:` URLs are
included for every provider that receives a screenshot.

## Validation

Verify screenshot uploads use the dedicated folder, deletion rejects unrelated
public IDs, and screenshot cleanup runs after successful and failed agent
requests. The remote model must receive an `https:` image URL, never a `data:`
URL.
