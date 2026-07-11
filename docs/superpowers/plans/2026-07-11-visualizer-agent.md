# Visualizer Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate and safely render interactive visualizer widgets as persisted canvas blocks while preserving editable tldraw diagrams.

**Architecture:** The backend classifies non-edit visual requests, generates a validated HTML fragment through a five-node LangGraph pipeline, and emits the existing `block` SSE event. The frontend persists and displays the block as a resizeable tldraw shape whose iframe loads a separately originated, host-owned widget document. The widget document gets its theme, CSP, and bridge from the host, not from LLM output.

**Tech Stack:** FastAPI, SQLAlchemy/Postgres JSONB, Pydantic, LangGraph/LangChain, LiteLLM provider configuration, Next.js 16, React, tldraw, Playwright, pnpm, uv.

## Global Constraints

- Do not change the existing diagram agent's editable tldraw action contract.
- Deterministic selection/edit routing takes precedence over any visualizer classifier.
- Treat generated HTML/SVG/JS as untrusted; never use `dangerouslySetInnerHTML` in the canvas app.
- Publish fragments only, never full document wrappers.
- Permit only reviewed examples whose manifest entry is approved and whose source SHA-256 matches.
- Use `widgets.localhost:3001` in local development and a configurable `widgets.<domain>` production origin.
- Do not write automated tests; the user will manually exercise the flows and report failures.
- Verify each implementation task with the listed type-check, lint, build, or manual command before proceeding.

---

## File Structure

- `backend/app/agents/visualizer/`: classifier, prompt assembly, generation graph, lint, render validation, and example retrieval.
- `backend/app/agents/visualizer/prompts/`: Axion-owned copies of the visualizer specification, category rules, and optional appendices.
- `backend/app/routers/widget.py`: authenticated block-document data route and scoped widget-storage API.
- `frontend/apps/web/src/app/widgets/[widgetId]/route.ts`: hostname-restricted widget document publisher with CSP and bridge injection.
- `frontend/apps/web/src/components/canvas/shapes/visualizer-block-shape.tsx`: tldraw iframe block.
- `frontend/apps/web/src/lib/widgets/`: widget origin, signed document URLs, theme values, and bridge protocol helpers.

### Task 1: Add The Visualizer Contract And Prompt Assets

**Files:**
- Create: `backend/app/agents/visualizer/__init__.py`
- Create: `backend/app/agents/visualizer/types.py`
- Create: `backend/app/agents/visualizer/prompts/classifier.md`
- Create: `backend/app/agents/visualizer/prompts/design-system-spec.md`
- Create: `backend/app/agents/visualizer/prompts/math-engine-appendix.md`
- Create: `backend/app/agents/visualizer/prompts/storage-api-appendix.md`
- Create: `backend/app/agents/visualizer/prompts/category/{diagram,chart,interactive_sim,data_viz,game,mockup}.md`
- Modify: `backend/app/schemas/block.py`
- Modify: `frontend/apps/web/src/types/blocks.ts`

**Interfaces:**
- Produces `VisualizerCategory`, `VisualizerClassification`, `VisualizerGeneration`, and `VisualizerBlockContent` for later backend/frontend work.
- Produces Axion-owned prompt files copied from the reviewed widget-builder specification.

- [ ] Define strict Pydantic visualizer types in `types.py`.

```python
VisualizerCategory = Literal["diagram", "chart", "interactive_sim", "data_viz", "game", "mockup"]

class VisualizerClassification(BaseModel):
    category: VisualizerCategory
    subject_domain: str
    needs_math_engine: bool
    needs_persistent_state: bool
    needs_3d: bool
    entities: list[str]
    complexity: Literal["low", "medium", "high"]

class VisualizerGeneration(BaseModel):
    prompt_version: str
    classifier_model: str
    generator_model: str
    validation_status: Literal["passed", "fallback"]
    retry_count: int
    latency_ms: int
    failure_reason: str | None = None
```

- [ ] Add `VisualizerBlockContent` to `schemas/block.py` and include it in `BlockContent` and `BlockType`.

```python
class VisualizerBlockContent(BaseModel):
    type: Literal["visualizer"]
    widget_id: uuid.UUID
    html: str
    category: VisualizerCategory
    title: str
    accessibility_summary: str
    generation: VisualizerGeneration
```

- [ ] Mirror the exact JSON contract in `frontend/apps/web/src/types/blocks.ts` using string IDs and TypeScript unions.
- [ ] Copy the reviewed specification references into `prompts/`; preserve the category filenames and keep the runtime generation rules fragment-only.
- [ ] Write `classifier.md` with the strict JSON classification output and the routing-category definitions.
- [ ] Run `cd backend && uv run ruff check app/schemas/block.py app/agents/visualizer`.
- [ ] Run `cd frontend && pnpm check-types`.

### Task 2: Build Deterministic Example Retrieval And Fragment Linting

**Files:**
- Create: `backend/app/agents/visualizer/examples.py`
- Create: `backend/app/agents/visualizer/lint.py`
- Create: `backend/app/agents/visualizer/publisher.py`
- Modify: `backend/app/agents/visualizer/types.py`

**Interfaces:**
- Consumes `VisualizerClassification` and `examples/manifest.json`.
- Produces `load_reviewed_examples(category, limit=2) -> list[ReviewedExample]` and `lint_fragment(html) -> list[str]`.
- Produces `publish_fragment(html, ...) -> PublishedVisualizer` used by the graph.

- [ ] Parse `examples/manifest.json` once with a module-level cache. Resolve every source and fragment path relative to the examples directory; reject directory traversal.
- [ ] For each candidate, require `approved is True`, a supported category, an existing fragment, and a SHA-256 match of the standalone source file before returning its fragment.
- [ ] Limit retrieval to two examples from the requested category. Do not implement vector search until embeddings and a reviewed indexing strategy are available; deterministic category rotation is sufficient for the reviewed 39-example MVP.
- [ ] Implement `lint_fragment()` with explicit rejection messages for full-document tags, inline bridge declarations, `localStorage`, `sessionStorage`, `document.cookie`, `eval`, `new Function`, `fetch`, `position:fixed`, unapproved script `src` hosts, and malformed script/style tags.
- [ ] Permit only `cdnjs.cloudflare.com`, `cdn.jsdelivr.net`, `unpkg.com`, `esm.sh`, `fonts.googleapis.com`, and `fonts.gstatic.com` as external resource hosts.
- [ ] Implement `publish_fragment()` to strip accidental Markdown fences, rerun lint, append no generated code, and return a static fallback fragment plus `validation_status="fallback"` on failure.
- [ ] Run `cd backend && uv run ruff check app/agents/visualizer`.
- [ ] Manually run a short Python invocation that loads two chart examples and confirms a forbidden `eval()` fragment returns a lint error.

### Task 3: Implement Classify, Assemble, Generate, Render, And Repair Nodes

**Files:**
- Create: `backend/app/agents/visualizer/llm.py`
- Create: `backend/app/agents/visualizer/graph.py`
- Create: `backend/app/agents/visualizer/render.py`
- Modify: `backend/pyproject.toml`
- Modify: `backend/uv.lock`

**Interfaces:**
- Consumes `AgentPromptRequest`, `VisualizerClassification`, `assemble_context()`, and `publish_fragment()`.
- Produces `VisualizerAgent.stream(body, offset=0) -> Iterator[AgentStreamEvent]`.
- Produces `validate_and_repair(html, context) -> PublishedVisualizer`.

- [ ] Add Playwright as a backend dependency and install browser binaries in the Docker image or Compose startup so validation runs inside the API container.
- [ ] Implement `get_visualizer_classifier_model()` and `get_visualizer_generator_model()` in `llm.py`. The classifier must use a configurable cheap model (`VISUALIZER_CLASSIFIER_MODEL`, defaulting to the existing configured provider model); the generator uses `VISUALIZER_GENERATOR_MODEL` or `LLM_MODEL`.
- [ ] Implement context assembly: always include design-system and one category spec; conditionally include math and storage appendices; append up to two verified examples; remove examples first if the assembled prompt exceeds the configured 6,000-token character budget.
- [ ] Implement a LangGraph state with the classification fields, assembled prompt, generated HTML, lint report, screenshot artifact paths, retry count, final fragment, and validation status.
- [ ] Have the generator request exactly one HTML fragment. Parse fenced output defensively and do not accept prose outside the fragment.
- [ ] Implement Playwright validation against the same document shell/CSP used by the publisher at 680px and 380px in light and dark modes. Record screenshots, console errors, page errors, and overflow checks as short-lived files under `/tmp/axion-visualizer-validation/`.
- [ ] On lint or rendering failure, send the report and screenshots to the generator for at most two full-fragment repairs. Publish the fallback after the cap.
- [ ] Emit status messages: `Classifying visualization`, `Generating interactive widget`, and `Checking desktop and mobile layouts`.
- [ ] Run `cd backend && uv lock && uv run ruff check app/agents/visualizer && uv run python -c "from agents.visualizer.graph import VisualizerAgent"`.
- [ ] Rebuild the backend image with `cd backend && docker compose build app` to confirm Playwright dependencies are installable.

### Task 4: Route Visualizer Requests Through The Canvas Agent

**Files:**
- Modify: `backend/app/agents/canvas/intent.py`
- Modify: `backend/app/agents/canvas/router.py`
- Modify: `backend/app/schemas/agent.py`
- Modify: `backend/.env.example` if present, otherwise `backend/README.md`

**Interfaces:**
- Consumes `VisualizerAgent.stream(body, offset)`.
- Produces `CanvasAgentIntent = ... | "visualizer"` and normal `block` SSE events of type `visualizer`.

- [ ] Split current keyword matching into two phases: direct diagram editing detection and visualizer-candidate detection.
- [ ] Make `selection` or edit-language requests resolve to diagram before category classification. Preserve quiz, flashcard, and video behavior.
- [ ] Remove `chart` and `visualize` from unconditional diagram keywords. Use classifier routing for non-edit visual requests, with editable diagrams as the structural default.
- [ ] Add `visualizer_agent` optional injection to `CanvasAgentRouter`, construct the default agent, and stream it with the existing block placement offset.
- [ ] If `VISUALIZER_ENABLED` is false or the classified category flag is false, emit a message action explaining the unavailable category without creating a block.
- [ ] Document `VISUALIZER_ENABLED`, `VISUALIZER_CLASSIFIER_MODEL`, `VISUALIZER_GENERATOR_MODEL`, and category flags.
- [ ] Run `cd backend && uv run ruff check app/agents/canvas app/schemas/agent.py`.
- [ ] Manually call the agent endpoint with a selected-shape edit, a chart request, and a derivative-simulator request; confirm only the latter two create visualizer block events.

### Task 5: Add The Canvas Block Shape And Existing-Flow Persistence

**Files:**
- Create: `frontend/apps/web/src/components/canvas/shapes/visualizer-block-shape.tsx`
- Modify: `frontend/apps/web/src/components/canvas/shapes/index.ts`
- Modify: `frontend/apps/web/src/lib/block-to-shape.ts`
- Modify: `frontend/apps/web/src/lib/shape-persist.ts`
- Modify: `frontend/apps/web/src/hooks/useCanvasAgent.ts`
- Modify: `frontend/apps/web/src/types/agent.ts`

**Interfaces:**
- Consumes `VisualizerBlockContent` and `widgetDocumentUrl(widgetId, theme)`.
- Produces `VisualizerBlockShapeUtil` and `type: "visualizer-block"` props.

- [ ] Map visualizer content to `{ widget_id, category, title, accessibility_summary, validation_status, w, h }` in `block-to-shape.ts` and provide a display name such as `Chart · Global temperature`.
- [ ] Register `visualizer-block` in `customShapeUtils`, `BLOCK_TYPE_TO_SHAPE_TYPE`, `CUSTOM_BLOCK_SHAPE_TYPES`, and `shapePropsToContent`. Preserve the immutable HTML and generation object when geometry persistence runs; do not reconstruct block content from iframe props.
- [ ] Implement the shape as an `HTMLContainer` with the required `(0, 0, w, h)` indicator path, `canResize`, no rotate handle, a host header, and an iframe. Use `onPointerDown={event => event.stopPropagation()}` on the iframe wrapper so tldraw does not swallow interaction.
- [ ] Render an error card if the block is fallback or the iframe fails. Render a loading card until the iframe loads.
- [ ] Update the block-event TypeScript union as needed so the existing `useCanvasAgent` path creates and selects visualizer blocks without a second transport.
- [ ] Run `cd frontend && pnpm check-types`.
- [ ] Manually create a visualizer block through an SSE event, drag, resize, reload the canvas, and confirm the exact block reappears.

### Task 6: Deliver Sandboxed Widget Documents And Bridge APIs

**Files:**
- Create: `backend/app/models/widget_storage.py`
- Create: `backend/app/schemas/widget.py`
- Create: `backend/app/services/widget.py`
- Create: `backend/app/routers/widget.py`
- Modify: `backend/app/models/__init__.py`
- Modify: `backend/app/main.py`
- Create: `backend/alembic/versions/20260711_add_widget_storage.py`
- Create: `frontend/apps/web/src/app/widgets/[widgetId]/route.ts`
- Create: `frontend/apps/web/src/lib/widgets/origin.ts`
- Create: `frontend/apps/web/src/lib/widgets/bridge.ts`
- Modify: `frontend/apps/web/src/components/canvas/shapes/visualizer-block-shape.tsx`
- Modify: `frontend/apps/web/.env.example` and `backend/.env.example` if present, otherwise their READMEs

**Interfaces:**
- Backend produces an authenticated document payload and authorizes `get/set` storage by widget block ownership.
- Frontend `GET /widgets/:widgetId` publishes a complete HTML document only when the request host equals the configured widget origin.

- [ ] Add `widget_storage` with UUID ID, `widget_id`, `user_id`, relative key, string value, and timestamps. Add a uniqueness constraint on `(widget_id, user_id, key)`.
- [ ] Create backend APIs that require the normal JWT and verify the requested visualizer block belongs to the authenticated user before returning document data or reading/writing storage.
- [ ] Have the canvas iframe request a short-lived HMAC-signed document URL containing widget ID, user ID, expiry, nonce, and theme. The backend validates the signature before returning the persisted visualizer fragment to the Next route; the browser never receives a backend JWT inside the iframe URL.
- [ ] In the Next route, reject requests whose `Host` does not match `WIDGET_ORIGIN`. Fetch the document payload server-to-server, construct the complete document, and set exact CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` headers.
- [ ] Inject light/dark token values, a per-render capability token, and audited bridge code. The bridge sends messages only to the exact parent origin and supports `widget:storage:get`, `widget:storage:set`, `widget:storage:result`, `widget:sendPrompt`, and `widget:theme`.
- [ ] In the parent bridge, require the iframe window reference, exact widget origin, widget ID, and capability token before forwarding an authorized storage or chat request. Namespace storage only on the backend as `widget:<widget_id>:<user_id>:<key>`.
- [ ] Configure `NEXT_PUBLIC_WIDGET_ORIGIN`, `WIDGET_ORIGIN`, `WIDGET_PARENT_ORIGIN`, `WIDGET_DOCUMENT_SECRET`, and matching backend settings. Default local values to `http://widgets.localhost:3001` and `http://localhost:3001`.
- [ ] Generate and apply the Alembic migration with `cd backend && make migrate msg="add widget storage" && make exec-migration`.
- [ ] Run `cd frontend && pnpm check-types` and `cd backend && make lint`.
- [ ] Manually verify `widgets.localhost:3001` loads a widget, the parent receives a valid bridge message, theme changes update the iframe, and an altered token/origin/key is rejected.

### Task 7: Final Configuration, Documentation, And Manual Release Checklist

**Files:**
- Modify: `docs/canvas.md`
- Modify: `docs/backend.md`
- Modify: `CLAUDE.md`
- Modify: `frontend/apps/web/.env.example` and `backend/.env.example` if present

**Interfaces:**
- Documents the supported block contract, origin setup, deployment requirements, flags, manual validation flow, and security boundaries.

- [ ] Document the visualizer block fields, iframe-only renderer, and the immutable-regeneration rule in `docs/canvas.md`.
- [ ] Document visualizer routing, widget document authentication, CSP, bridge validation, scoped storage, artifact retention, and all backend environment variables in `docs/backend.md`.
- [ ] Add local widget-origin startup instructions to `CLAUDE.md`, including the `widgets.localhost` fallback.
- [ ] Verify a clean production build with `cd frontend && pnpm build` and backend lint with `cd backend && make lint`.
- [ ] Complete the manual smoke flow: editable flowchart; chart; derivative simulation; reload; drag/resize; light/dark; fallback trigger; storage round-trip; invalid bridge request.

## Plan Self-Review

- Spec coverage: Tasks 1-7 cover routing, five-node generation, reviewed retrieval, persisted content, sandbox iframe delivery, explicit theming, validation/retries/fallback, bridge authorization, release flags, and documentation.
- Automated testing: deliberately omitted by explicit user request; each task includes type/lint/build and manual verification instead.
- Type consistency: `VisualizerBlockContent`, `VisualizerClassification`, `VisualizerGeneration`, `VisualizerAgent.stream`, and `PublishedVisualizer` are introduced before their consumers.
- Scope: vector embeddings, unreviewed generation retrieval, direct internal widget editing, and a separate deployment service are deliberately excluded.
