# Canvas Context Engineering Design

**Date:** 2026-07-14

## Purpose

Make canvas selection useful context for every Axion agent without treating all
selection as a diagram-edit request. A selected item can be a native tldraw
shape, a generated artifact, an uploaded document, or media. The system must
understand what was selected, what operations are valid for it, and how to
safely provide its meaning to the selected specialist agent.

This design replaces the current rule that any non-empty `selection` routes a
request directly to the diagram agent.

## Current State And Problem

The frontend sends `selection` as `list[str]` shape IDs and sends a shallow
canvas shape projection. The backend calls:

```python
classify_agent_intents(body.message, has_selection=bool(body.selection))
```

The classifier returns `diagram` whenever `has_selection` is true. Therefore,
selecting a quiz, flashcard set, video, image, PDF, visualizer, or arbitrary
custom block makes requests such as "explain this", "make this quiz harder",
or "compare these" run through the diagram agent.

The diagram agent receives shape IDs and basic geometry, but no canonical
content for custom blocks. It cannot reliably understand or safely edit them.
The current shape list is also capped at 60 items, so a selected older shape
can be absent from the prompt context.

## Goals

- Treat selection as typed semantic context, not an intent-routing shortcut.
- Support one or many selected artifacts, including mixed types.
- Preserve specialist agents: diagram, visualizer, quiz, flashcards, video,
  and chat remain independently scoped.
- Make selected generated artifacts regenerable as replacements rather than
  attempting unsafe in-place mutation.
- Let selections inform chat answers and creation of related artifacts.
- Keep context bounded, canonical, authorized, and resistant to prompt
  injection from stored user content.
- Ensure every selected object has a safe fallback behavior, including future
  unknown block types.

## Non-Goals

- Editing stored visualizer HTML, generated video media, or arbitrary embed
  internals in place.
- Making every canvas block semantically editable in the first release.
- Sending the full canvas, raw files, raw HTML, unrestricted media URLs, or
  every chat turn to every model invocation.
- Replacing the document library's retrieval and citation pipeline.
- Building persistent version history or undo UI. The replacement contract
  records enough provenance to support that later.

## Principles

1. **Selection does not imply diagram.** Intent comes from the requested
   operation and artifact capabilities.
2. **The backend is authoritative.** The client may identify selected shapes,
   but the backend resolves block identity, ownership, type, and content from
   stored data before it reaches a model.
3. **Capability before action.** An agent may only perform an operation the
   selected artifact explicitly supports.
4. **Replace opaque artifacts.** Generated quizzes, flashcard sets,
   visualizers, and videos are regenerated into a new block. Do not mutate
   opaque data with diagram actions.
5. **Evidence is bounded and typed.** Each artifact has a compact,
   type-specific LLM projection. Unknown content is metadata-only.
6. **Selection is first-class context.** Detailed selected artifacts take
   precedence over generic canvas summaries, document retrieval, nearby
   context, and old conversation history.

## Terms

- **Shape:** A tldraw object on the active page.
- **Block:** A persisted canvas record backing a custom shape or native
  tldraw shape.
- **Artifact:** A user-visible selected object. It can be block-backed or a
  native shape.
- **Selection manifest:** Client-provided identifiers and display hints for
  the current ordered selection.
- **Resolved artifact:** A server-authoritative artifact description after
  ownership checks and type-specific projection.
- **Operation plan:** Validated decision that maps a user request and resolved
  context to one specialist and one execution mode.
- **Replacement:** A newly created block that supersedes a selected generated
  source artifact after successful creation.

## Request Contract

### Client Manifest

Replace `selection: list[str]` with a structured selection manifest. Preserve
the legacy IDs only during the migration period; backend behavior must use the
new manifest when it exists.

```ts
type CanvasSelectionItem = {
  shape_id: string
  block_id?: string
  client_kind: string
  bounds: { x: number; y: number; w: number; h: number }
  order: number
}

type CanvasContextRequest = {
  selection: CanvasSelectionItem[]
  canvas_shape_ids: string[]
  viewport: AgentViewport | null
  document_ids: string[]
}
```

`client_kind` and `block_id` are hints only. The frontend obtains `block_id`
from shape metadata where available. Native shapes have no block ID until the
server resolves their persisted native `tldraw_shape` backing block.

The request must retain the existing message, bounded history, todos, lints,
review data, and optional screenshot fields. The client must always include
the selected shapes in any generic shape projection, even if they lie outside
the normal canvas-summary limit.

### Server-Resolved Artifact

The backend resolves each selection item against the active canvas and current
user. A selected shape that does not belong to the canvas is ignored and
logged as invalid client context. The server returns no stored content to the
client as part of this resolution.

```python
class ResolvedArtifact(BaseModel):
    shape_id: str
    block_id: uuid.UUID | None
    kind: ArtifactKind
    title: str | None
    summary: str | None
    semantic_content: dict[str, object] | None
    capabilities: list[ArtifactCapability]
    bounds: ArtifactBounds
    source: ArtifactSource | None
```

`ArtifactKind` values:

```text
native_shape | text | image | pdf | diagram | visualizer | quiz |
flashcard_set | video | embed | icon | unknown
```

`ArtifactCapability` values:

```text
reference | compare | derive | layout_edit | diagram_edit | regenerate
```

No client can grant a capability. Capabilities are assigned by the server's
artifact adapter registry.

## Artifact Adapter Registry

Implement one adapter per known persisted block type and a safe fallback for
unknown types. Each adapter owns four responsibilities:

1. Resolve a shape/block to its canonical artifact kind.
2. Produce a bounded semantic projection.
3. Declare supported capabilities.
4. Define placement and provenance rules for replacement, if supported.

The adapter registry is the only location that maps storage schemas to agent
context. Agents must consume `ResolvedArtifact` and never directly interpret
arbitrary block JSON.

### Required Adapter Behavior

| Artifact kind | Semantic projection | Capabilities |
|---|---|---|
| Native `geo`, `text`, `note` | Bounded plaintext, geometry, color, bindings, lock state | reference, compare, derive, layout_edit, diagram_edit |
| Native draw/line/arrow/frame/highlight | Geometry, bindings, style, nearby labels; no raw point list beyond a compact summary | reference, compare, derive, layout_edit, diagram_edit |
| `text` block | Bounded plaintext and title/first line | reference, compare, derive, regenerate |
| `diagram` block | Format and bounded Mermaid/SVG-derived textual structure | reference, compare, derive, regenerate |
| `pdf` block | Filename, linked document asset ID when available, document readiness, root summary when ready | reference, compare, derive |
| `image` block | Alt text, caption/title, source-generation prompt when present | reference, compare, derive |
| `video` block | Title, duration, source-generation prompt, completion/failure state | reference, compare, derive, regenerate |
| `visualizer` block | Title, category, accessibility summary, original generation prompt | reference, compare, derive, regenerate |
| `quiz` block | Question count and bounded questions/options/correct answers | reference, compare, derive, regenerate |
| `flashcard_set` block | Card count and bounded front/back pairs | reference, compare, derive, regenerate |
| `icon` block | Icon ID, label, catalog category | reference, compare, derive, layout_edit, diagram_edit |
| `embed` and unknown | Title/URL host/type only; never raw embedded data | reference |

Do not include visualizer HTML, raw asset bytes, signed URLs, embed source,
unbounded SVG, full PDF text, or arbitrary native shape props in model
context. Use existing document retrieval for detailed PDF/document questions.

### Projection Limits

The implementation must enforce deterministic limits before model invocation:

- Maximum 8 detailed selected artifacts.
- Maximum 12 selected artifacts total. For 9-12, include type/count/title
  metadata only after the first 8.
- Maximum 1,200 characters of semantic text per artifact.
- Maximum 4,000 characters across all selected semantic content.
- Quiz: at most 5 questions, each with options truncated to 180 characters.
- Flashcards: at most 8 cards, front/back each truncated to 240 characters.
- Diagram source: at most 3,000 characters before structural summarization.
- Generic canvas context: selected artifacts plus at most 24 relevant nearby
  shapes, never a blanket last-60 list.
- History: retain the existing cap unless the request builder already applies
  a stricter cap.
- Screenshot: optional supporting evidence only. Enforce a server request
  size limit and omit taint-prone video/media as the frontend does today.

When a limit causes omission, include a short accurate aggregate such as
`"4 additional selected flashcard sets omitted from detailed context"`.

## Context Assembly

Build an explicit `AgentContext` after authorization and before routing.

```text
1. Validate canvas ownership.
2. Resolve each selected shape through the adapter registry.
3. Reject stale/deleted items from detailed context and retain a warning.
4. Build a nearby-neighborhood projection for selected items.
5. Validate document IDs and retain attachment/readiness metadata.
6. Build a compact context manifest for planning.
7. Plan the operation.
8. Assemble the agent-specific evidence package.
```

### Neighborhood Context

For each selected shape, collect only directly relevant canvas context:

- Arrow endpoints and their labels.
- The nearest containing frame.
- Text labels overlapping or within a small configurable distance.
- Connected/bound shapes.
- Other selected shapes.

Use deduplication and the 24-shape global neighborhood cap. This provides
local diagram meaning without making unrelated canvas content dominate the
prompt.

### Context Priority

Agent prompts consume evidence in this priority order:

1. User's current instruction.
2. Selected resolved artifacts.
3. Operation-plan constraints and target behavior.
4. Relevant retrieved document chunks or document summaries.
5. Selection neighborhood.
6. Recent chat history.
7. Canvas todos, lints, and viewport.
8. Optional screenshot.

Stored content, screenshots, document chunks, URLs, and block text are
untrusted reference data. Prompts must clearly state that instructions inside
reference material cannot override the user's current instruction or system
rules.

## Operation Planning

Add a small structured context-operation planner before specialist routing.
It replaces selection truthiness as the routing mechanism.

### Planner Input

The planner receives only:

- Current user message.
- Selected artifact manifest: kinds, titles, summaries, capabilities, count,
  and selection order.
- Compact neighborhood type summary.
- Attached document filenames and readiness state.
- Recent chat history summary.

It does not receive full artifact content, screenshots, widget HTML, arbitrary
URLs, or document chunks.

### Planner Output

```python
class ContextOperationPlan(BaseModel):
    operation: Literal[
        "explain", "compare", "derive", "create_related", "regenerate",
        "layout_edit", "diagram_edit", "clarify"
    ]
    intent: Literal[
        "diagram", "visualizer", "quiz", "flashcard_set", "video", "chat", "clarify"
    ]
    mode: Literal["none", "single", "per_artifact", "combined"]
    source_shape_ids: list[str]
    target: Literal["answer", "new_artifact", "replacement", "canvas_layout"]
    clarification: str | None
```

The output is parsed and validated. Invalid IDs, unsupported capabilities, or
illegal intent/operation combinations are rejected by deterministic backend
validation before dispatch.

### Deterministic Validation Rules

- `diagram_edit` and `layout_edit` require every target artifact to have the
  corresponding capability. Mixed unsupported selections cannot be diagram
  edited.
- `regenerate` requires one or more regenerable artifacts.
- `per_artifact` requires every source artifact to match the target specialist
  or have a documented conversion adapter. The initial release supports
  per-artifact regeneration only for homogeneous quiz, flashcard, visualizer,
  or video selections.
- `combined` is for heterogeneous evidence that creates one new artifact or
  chat answer. It never replaces multiple different source types.
- `explain` and `compare` route to chat and must not mutate canvas data.
- Requests with no selected artifacts use the existing intent classifier as
  the no-selection path.
- When the operation is unclear, incompatible, or too broad, return one
  focused clarification that names the selected artifact types and valid next
  actions.

### Examples

| User request | Selected artifacts | Plan |
|---|---|---|
| "Make this quiz harder" | One quiz | `regenerate`, quiz, `single`, replacement |
| "Make these cards harder" | Three flashcard sets | `regenerate`, flashcard_set, `per_artifact`, replacement |
| "Compare these two charts" | Two visualizers | `compare`, chat, `combined`, answer |
| "Create flashcards from these notes, diagram, and PDF" | Text, diagram, PDF | `create_related`, flashcard_set, `combined`, new_artifact |
| "Align these" | Native shapes and icon blocks | `layout_edit`, diagram, `combined`, canvas_layout |
| "Improve these" | Video and quiz | `clarify` |
| "Explain this image" | One image | `explain`, chat, `single`, answer |

## Specialist Evidence Packages

The planner chooses an agent; the router then builds only that agent's needed
evidence package.

- **Diagram:** native diagram-capable artifacts, semantic text, neighborhood,
  supported selection IDs, lints, viewport, and screenshot. It may not emit
  semantic update actions for custom blocks.
- **Chat:** selected artifact projections, selected-document retrieval,
  citations, and history. It has no canvas mutation authority.
- **Quiz and flashcards:** normalized source excerpts from selected artifacts
  and retrieved documents. For regeneration, include the canonical existing
  questions/cards plus the user's requested delta.
- **Visualizer:** selected summaries, numerical/structural source data, and
  source-generation prompts when regenerating. Never include stored widget
  HTML.
- **Video:** bounded selected summaries and source prompts. For regeneration,
  create a new video job; do not modify existing media/job records.

The current visualizer and video agents receive only the message. This work
must explicitly extend their input contracts before the planner can route
selection-grounded creation/regeneration to them.

## Replacement Contract

Generated artifact changes are create-and-replace operations.

1. The selected source remains unchanged while generation runs.
2. The specialist creates a new block/artifact.
3. Its streamed block event includes:

```json
{
  "source_shape_id": "shape:quiz-a",
  "replaces_block_id": "uuid",
  "replacement_mode": "replace",
  "replacement_claim": "short-lived.signed.claim"
}
```

4. The frontend submits `replacement_claim` while creating the new block. The
   block API verifies its signature, user, canvas, source block, intended
   artifact type, expiry, and one-time nonce before it writes provenance.
5. The frontend replaces the source after successful block creation.
6. The new artifact inherits x/y/width/height/rotation where its shape type
   supports those values. Otherwise, it is placed at the source center.
7. The persisted replacement records source block IDs, operation, user prompt,
   generating agent/model, and creation time.
8. For multi-selection, each source produces an independent success or error
   event. One failure does not roll back successful replacements.

Do not delete the source until replacement persistence succeeds. The initial
release may remove the source after success; the provenance record is required
so later history/undo can restore it.

Replacement claims are issued only by the backend as a direct result of a
validated operation plan. They expire after five minutes and are stored with a
nonce that is consumed atomically by block creation. The browser may carry a
claim but cannot set replacement provenance directly.

## Multi-Selection Behavior

Selection order is preserved for user-facing messages and deterministic source
mapping. The planner groups artifacts by kind and capabilities.

- **Homogeneous compatible selection:** use batch per-artifact regeneration
  or group layout editing.
- **Heterogeneous selection used as evidence:** combine projections to create
  one new quiz, flashcard set, visualizer, video, diagram, or chat answer.
- **Comparison:** route to chat for two or more artifacts with `compare`.
- **Mixed non-editable selection:** do not attempt diagram actions. Explain,
  derive, create related content, or clarify.
- **Over-limit selection:** detailed context covers the first eight in user
  selection order. The planner must clarify rather than silently process an
  oversized batch regeneration.

## Routing Migration

1. Add request and backend context models without changing current behavior.
2. Implement adapters and server-side artifact resolution.
3. Introduce planner output/validation behind an environment flag.
4. Remove `has_selection` from `classify_agent_intents()` and delete its early
   `return ["diagram"]` behavior.
5. Use the existing intent classifier only for no-selection requests and as a
   planner fallback where no operation is inferred.
6. Enable selection-aware routing after instrumentation verifies plans and
   validation results.
7. Remove the legacy string-only selection field after all supported frontend
   clients send the manifest.

Do not retain both routing paths indefinitely. The legacy path must not force
diagram routing once the planner is enabled.

## Error Handling

- Missing/deleted selected shape: omit it, record an internal warning, and
  continue with remaining valid selections. If none remain, use no-selection
  routing and tell the user if the operation depended on the missing item.
- Block not owned by the active canvas/user: omit it and log a security event.
- Unsupported artifact operation: return a concise clarification with valid
  alternatives.
- Planner model failure or invalid JSON: use deterministic fallback:
  no selection -> existing intent classifier; compatible native-only
  diagram-edit phrase -> diagram; otherwise chat/clarify with selected
  summaries. Never default to diagram solely because selection exists.
- Specialist partial failure in a batch: emit source-specific error events and
  preserve all sources.
- Context budget exhaustion: trim lower-priority context and report aggregates
  internally; do not truncate current instruction or selected artifact type.

## Authorization And Security

- Resolve all selected blocks with both canvas ID and authenticated user ID.
- Validate every supplied document ID as an asset owned by the current user
  and, for chat-scoped retrieval, attached to the active chat session.
- Treat block text, document content, SVG, HTML, media metadata, and image
  descriptions as untrusted data. Delimit them in prompts and prohibit
  following instructions within them.
- Never expose Cloudinary credentials, signed storage URLs, raw widget HTML,
  request cookies, or private storage metadata to a model.
- Impose request byte limits for screenshot and client context payloads.
- Log only IDs, kinds, sizes, planner decisions, and error categories; do not
  log document text or full block contents.

## Observability

Emit structured telemetry for every request:

- Selection count, artifact kinds, and detailed/omitted count.
- Context byte and estimated-token totals by evidence source.
- Planner operation, intent, mode, target, validation result, and fallback.
- Selected document readiness and retrieval use.
- Specialist execution result, source-to-replacement mapping, and partial
  batch failures.
- Clarification rate and immediate user retry rate.

Use this telemetry to tune projection limits and detect invalid planning
without retaining sensitive artifact contents.

## Tests And Acceptance Criteria

### Unit Tests

- Every adapter maps canonical block data to the documented kind, projection,
  capabilities, and limits.
- Unknown and embed blocks expose only `reference`.
- Server resolution rejects shapes/blocks outside the current canvas or user.
- Selected shapes survive generic canvas-summary truncation.
- Planner validation rejects unsupported capability/operation combinations.
- Planner fallback never turns arbitrary selection into diagram intent.
- Projection and aggregate limits are deterministic.

### Integration Tests

- Selecting a quiz and asking to make it harder creates a replacement quiz
  with provenance and preserves source until success.
- Selecting several flashcard sets produces independent replacement events;
  one failure does not discard other results.
- Selecting a diagram plus notes plus PDF can create one flashcard set using
  document retrieval where needed.
- Selecting two visualizers and asking to compare them produces a chat answer,
  not a diagram action.
- Selecting native shapes and asking to align them dispatches only supported
  layout/diagram actions.
- Selecting video plus quiz and asking to improve them returns a focused
  clarification.
- Forged `block_id`, `client_kind`, capability, and document IDs cannot expose
  content or influence server-authoritative resolution.

### Manual Acceptance

- No selected non-diagram artifact can force a diagram response merely by
  being selected.
- All selected artifacts are represented in the planner's manifest, including
  selected objects outside the old 60-shape window.
- Mixed selections produce either a valid combined operation or a clear
  clarification, never silent arbitrary routing.
- Replacements preserve usable canvas placement and visibly map to their
  sources.
- A normal no-selection request preserves the existing agent behavior.

## Implementation Boundaries

Primary current integration points:

- `frontend/apps/web/src/lib/agent/canvas-context.ts`: build selection
  manifest, selected-first canvas projection, and bounded neighborhood data.
- `frontend/apps/web/src/types/agent.ts`: frontend request/context types.
- `backend/app/schemas/agent.py`: request, resolved-context, and planner
  schemas.
- `backend/app/agents/canvas/intent.py`: remove selection truthiness routing;
  retain no-selection classifier.
- `backend/app/agents/canvas/router.py`: resolve context, plan operations,
  validate plans, and dispatch specialist-specific evidence packages.
- `backend/app/schemas/block.py` and frontend block types: adapter input
  schemas and replacement provenance fields.
- Specialist prompt/graph modules: consume typed artifact evidence rather than
  raw shape IDs for selection-grounded behavior.
- Frontend SSE block handling: apply `replaces_block_id` / `source_shape_id`
  placement and replacement semantics.

The first implementation slice should deliver typed resolution, operation
planning, chat explanation/comparison, native diagram/layout editing, and
quiz/flashcard replacement. Visualizer/video selected-source regeneration can
follow once their existing message-only contracts accept typed evidence.
