# Canvas Context Engineering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace selection-implies-diagram routing with a typed, bounded, server-authoritative canvas context pipeline that supports multi-selection, specialist routing, and replacement-based regeneration.

**Architecture:** The frontend sends a minimal ordered selection manifest and selected-first canvas projection. The backend resolves canonical block data through artifact adapters, builds a bounded `AgentContext`, asks a structured operation planner for intent/mode, validates the plan deterministically, and gives the chosen specialist only its typed evidence package. Generated quiz, flashcard, visualizer, and video changes are emitted as create-and-replace operations rather than mutable custom-shape actions.

**Tech Stack:** Next.js 16, React, TypeScript, tldraw 5, FastAPI, Pydantic v2, SQLAlchemy, Alembic, LangChain/LiteLLM, PostgreSQL, pytest, ruff.

## Global Constraints

- Never route to `diagram` solely because selection is non-empty.
- Treat client `block_id`, `client_kind`, bounds, and capabilities as untrusted hints; resolve canonical data with both `canvas_id` and `user_id`.
- Maximum 8 detailed selected artifacts, 12 selected artifacts total, 1,200 semantic characters per artifact, and 4,000 semantic characters across selection.
- Never send visualizer HTML, raw asset bytes, signed URLs, full PDF text, arbitrary embed contents, or unrestricted native-shape props to a model.
- Unknown and embed artifacts are metadata-only and support `reference` only.
- Preserve current no-selection classifier behavior.
- Regeneration creates a new block and only removes/replaces the source after persistence succeeds.
- The backend issues a five-minute, one-time HMAC-signed replacement claim; the block API verifies and consumes it before persisting replacement provenance.
- A batch replacement reports independent source-specific successes or failures; never roll back successful sources because another source failed.
- Do not commit changes unless the user explicitly requests a commit.

---

## File Structure

| Path | Responsibility |
|---|---|
| `frontend/apps/web/src/types/agent.ts` | Selection manifest, replacement SSE metadata, and frontend agent request contracts. |
| `frontend/apps/web/src/lib/agent/canvas-context.ts` | Selected-first projection, manifest serialization, bounded local neighborhood, screenshot input. |
| `frontend/apps/web/src/hooks/useCanvasAgent.ts` | Applies replacement block SSE events to persisted blocks and live tldraw shapes. |
| `frontend/apps/web/src/lib/block-to-shape.ts` | Exposes geometry/meta helpers needed to replace a source shape without losing placement. |
| `backend/app/schemas/agent.py` | Validated context, artifact, operation-plan, and stream-event schemas. |
| `backend/app/agents/canvas/context.py` | Artifact adapter registry, canonical resolution, projection limits, and agent-specific evidence packages. |
| `backend/app/agents/canvas/planner.py` | LLM structured operation planner plus deterministic fallback and validation. |
| `backend/app/agents/canvas/intent.py` | No-selection classifier only; removes `has_selection`. |
| `backend/app/agents/canvas/router.py` | Orchestrates context assembly, planning, validation, and specialist dispatch. |
| `backend/app/agents/{chat,quiz,flashcards,visualizer,video}/` | Accepts typed evidence instead of relying on raw selection IDs/shallow shapes. |
| `backend/app/models/block.py` | Stores source/replacement provenance and one-time replacement claims. |
| `backend/app/schemas/block.py` | Accepts a signed replacement claim during block creation; browser callers cannot submit provenance directly. |
| Alembic-generated file in `backend/app/migrations/versions/` named by `make migrate msg="add block replacement provenance"` | Adds nullable provenance fields to `blocks`. |
| `backend/tests/agents/canvas/` | Pure adapter, planner, validation, and router tests. Create this test hierarchy because the repository currently has no backend tests. |
| `docs/backend.md`, `docs/canvas.md` | Documents selection-aware routing and replacement semantics. |

## Task 1: Define Cross-Stack Context Contracts

**Files:**
- Modify: `frontend/apps/web/src/types/agent.ts:152-231`
- Modify: `backend/app/schemas/agent.py:159-230`
- Create: `backend/tests/agents/canvas/test_context_schemas.py`

**Interfaces:**
- Produces frontend `CanvasSelectionItem`, `AgentContextRequest`, and `AgentBlockEvent` replacement metadata.
- Produces backend `ArtifactKind`, `ArtifactCapability`, `CanvasSelectionItem`, `ResolvedArtifact`, `AgentContext`, and `ContextOperationPlan`.
- Later tasks consume `AgentPromptRequest.context`, not a string-only `selection` field.

- [ ] **Step 1: Write failing Pydantic schema tests**

```python
from schemas.agent import AgentPromptRequest, CanvasSelectionItem


def test_request_accepts_ordered_selection_manifest() -> None:
    body = AgentPromptRequest.model_validate({
        "message": "Compare these",
        "context": {
            "selection": [{
                "shape_id": "shape:block-a",
                "block_id": "00000000-0000-0000-0000-000000000001",
                "client_kind": "visualizer",
                "bounds": {"x": 1, "y": 2, "w": 300, "h": 200},
                "order": 0,
            }],
            "canvas_shape_ids": ["shape:block-a"],
        },
    })

    assert body.context.selection[0].shape_id == "shape:block-a"
    assert body.context.selection[0].order == 0


def test_selection_manifest_rejects_more_than_twelve_items() -> None:
    items = [
        {"shape_id": f"shape:{index}", "client_kind": "text", "bounds": {"x": 0, "y": 0, "w": 1, "h": 1}, "order": index}
        for index in range(13)
    ]
    try:
        AgentPromptRequest.model_validate({"message": "Explain", "context": {"selection": items}})
    except ValueError:
        return
    raise AssertionError("expected validation failure")
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `uv run pytest tests/agents/canvas/test_context_schemas.py -v` from `backend/`.

Expected: FAIL because the manifest/context models do not exist.

- [ ] **Step 3: Add the exact request and planner types**

Add Pydantic models with these exact fields:

```python
ArtifactKind = Literal[
    "native_shape", "text", "image", "pdf", "diagram", "visualizer",
    "quiz", "flashcard_set", "video", "embed", "icon", "unknown",
]
ArtifactCapability = Literal[
    "reference", "compare", "derive", "layout_edit", "diagram_edit", "regenerate",
]

class ArtifactBounds(BaseModel):
    x: float
    y: float
    w: float
    h: float

class CanvasSelectionItem(BaseModel):
    shape_id: str
    block_id: uuid.UUID | None = None
    client_kind: str
    bounds: ArtifactBounds
    order: int = Field(ge=0)

class CanvasContextRequest(BaseModel):
    selection: list[CanvasSelectionItem] = Field(default_factory=list, max_length=12)
    canvas_shape_ids: list[str] = Field(default_factory=list, max_length=48)

class AgentPromptRequest(BaseModel):
    # retain current request fields
    context: CanvasContextRequest = Field(default_factory=CanvasContextRequest)
```

Add `ResolvedArtifact`, `AgentContext`, and `ContextOperationPlan` exactly as
specified in `docs/superpowers/specs/2026-07-14-canvas-context-engineering-design.md`.
Use `max_length=8` on detailed resolved artifacts and `max_length=12` on all
selection IDs. Remove `selection: list[str]` from the new request contract;
do not perpetuate a second production routing field.

In `frontend/apps/web/src/types/agent.ts`, mirror `CanvasSelectionItem` and
make `AgentPromptRequest.context` required. Change `AgentBlockEvent` to:

```ts
export type AgentBlockEvent = {
  event: "block";
  data: CreateBlockInput & {
    source_shape_id?: string;
    replaces_block_id?: string;
    replacement_mode?: "replace";
    replacement_claim?: string;
  };
};
```

- [ ] **Step 4: Run schema, lint, and type verification**

Run: `uv run pytest tests/agents/canvas/test_context_schemas.py -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

Run: `npx tsc --noEmit` from `frontend/apps/web/`.

Expected: PASS after every `AgentPromptRequest` caller supplies `context`.

## Task 2: Build Selected-First Frontend Context Serialization

**Files:**
- Modify: `frontend/apps/web/src/lib/agent/canvas-context.ts:21-192`
- Modify: `frontend/apps/web/src/types/agent.ts`

**Interfaces:**
- Consumes tldraw `Editor`, selected shape IDs, and shape metadata (`meta.blockId`, `meta.kind`).
- Produces `serializeSelectionManifest(editor): CanvasSelectionItem[]` and a `buildAgentPromptRequest()` that supplies `context`.
- The backend must not trust semantic content from this task; it only uses IDs, ordering, and geometry.

- [ ] **Step 1: Add a focused serialization test or temporary type fixture**

Because the web package has no configured unit-test runner, create a compile-time fixture in `canvas-context.ts` only if needed, then remove it. Use the existing type check as the mandatory verification. The implementation must satisfy this value shape:

```ts
{
  shape_id: "shape:abc",
  block_id: "block-uuid",
  client_kind: "quiz",
  bounds: { x: 120, y: 80, w: 340, h: 280 },
  order: 0,
}
```

- [ ] **Step 2: Implement selected-first serialization**

Replace `serializeSelectionForAgent()` with:

```ts
export function serializeSelectionManifest(editor: Editor): CanvasSelectionItem[] {
  return Array.from(editor.getSelectedShapeIds()).flatMap((shapeId, order) => {
    const shape = editor.getShape(shapeId)
    const bounds = shape && editor.getShapePageBounds(shape)
    if (!shape || !bounds) return []
    const meta = shape.meta as Record<string, unknown>
    return [{
      shape_id: shape.id,
      ...(typeof meta.blockId === "string" ? { block_id: meta.blockId } : {}),
      client_kind: typeof meta.kind === "string" ? meta.kind : shape.type,
      bounds: { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h },
      order,
    }]
  }).slice(0, 12)
}
```

Refactor `serializeShapesForAgent()` so it accepts selected IDs and always
includes selected shapes before non-selected shapes. Keep a total cap of 60
for backward-compatible generic shape summaries, but do not depend on that
summary for semantic selected-block context.

Build `context` in `buildAgentPromptRequest()`:

```ts
const selection = serializeSelectionManifest(editor)
return {
  message,
  history,
  shapes: serializeShapesForAgent(editor, 60, selection.map((item) => item.shape_id)),
  todos,
  viewport: serializeViewportForAgent(editor),
  context: { selection, canvas_shape_ids: editor.getCurrentPageShapeIds() },
  editable_shape_ids: options.editableShapeIds ?? [],
  lints: detectAgentLints(editor),
  screenshot: await captureAgentScreenshot(editor),
  review: options.review ?? false,
  document_ids: documentIds,
}
```

Cap `canvas_shape_ids` at 48 and preserve selection order. Do not send custom
block content from the browser.

- [ ] **Step 3: Verify the web request contract**

Run: `npx tsc --noEmit` from `frontend/apps/web/`.

Expected: PASS.

Run: `pnpm --filter web build` from `frontend/`.

Expected: PASS.

## Task 3: Implement Server-Authoritative Artifact Adapters

**Files:**
- Create: `backend/app/agents/canvas/context.py`
- Create: `backend/tests/agents/canvas/test_artifact_context.py`
- Modify: `backend/app/schemas/block.py` only if a typed content parser helper is necessary

**Interfaces:**
- Consumes `Block`, a selected shape manifest entry, and canonical block JSON.
- Produces `resolve_artifacts(db, canvas_id, user_id, selection) -> tuple[list[ResolvedArtifact], list[str]]`.
- Produces `build_neighborhood(body, resolved) -> list[AgentShapeSummary]`.

- [ ] **Step 1: Write failing adapter tests for every high-risk type**

```python
def test_visualizer_projection_excludes_html() -> None:
    artifact = project_block(make_block(
        "visualizer",
        {"type": "visualizer", "html": "<script>steal()</script>", "title": "Queue", "category": "interactive_sim", "accessibility_summary": "Queue controls", "generation": make_generation()},
    ))
    assert artifact.kind == "visualizer"
    assert artifact.capabilities == ["reference", "compare", "derive", "regenerate"]
    assert "html" not in (artifact.semantic_content or {})


def test_quiz_projection_is_bounded() -> None:
    artifact = project_block(make_quiz_block(question_count=9, text_length=500))
    assert len(artifact.semantic_content["questions"]) == 5
    assert len(artifact.semantic_content["questions"][0]["question"]) <= 180


def test_embed_and_unknown_are_reference_only() -> None:
    assert project_block(make_embed_block()).capabilities == ["reference"]
    assert project_unknown_block().capabilities == ["reference"]
```

Build test factories in the same test file. Do not require a database for pure
projection tests.

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/agents/canvas/test_artifact_context.py -v` from `backend/`.

Expected: FAIL because `context.py` does not exist.

- [ ] **Step 3: Implement adapters and bounded projections**

Create an `ArtifactAdapter` protocol and `project_block(block: Block) -> ResolvedArtifact`.
Use a mapping keyed by persisted `Block.type`; handle native data by inspecting
`TldrawShapeContent.tldraw_type`. Implement the exact capability table in the
approved spec. Keep each type projection in a small function, for example:

```python
def _project_flashcards(content: dict[str, object]) -> dict[str, object]:
    cards = content.get("cards", [])
    return {
        "card_count": len(cards) if isinstance(cards, list) else 0,
        "cards": [
            {"front": _truncate(card.get("front"), 240), "back": _truncate(card.get("back"), 240)}
            for card in cards[:8]
            if isinstance(card, dict)
        ],
    }
```

Implement `_truncate(value, limit)` with a stable ellipsis suffix and apply
the 1,200-character-per-artifact and 4,000-character-global budgets after
projection. `resolve_artifacts()` must query blocks with:

```python
db.query(Block).filter(
    Block.canvas_id == canvas_id,
    Block.user_id == user_id,
    Block.id.in_(requested_block_ids),
).all()
```

Never fetch a block by ID alone. Resolve native shapes by their block-backed
shape ID convention and stored `tldraw_shape` content, but return an
`unknown/reference` item when canonical persistence is not found.

Build neighborhood context only from supplied shallow shape summaries: retain
selected items, arrow-linked IDs, and items inside a selected frame; cap at
24 and never infer semantics from arbitrary props.

- [ ] **Step 4: Add resolution/ownership tests and verify**

Add a fake SQLAlchemy-query seam or a small SQLite test fixture that proves a
block matching the requested ID but wrong `canvas_id` or `user_id` is omitted.

Run: `uv run pytest tests/agents/canvas/test_artifact_context.py -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

## Task 4: Add the Context Operation Planner And Safe Fallback

**Files:**
- Create: `backend/app/agents/canvas/planner.py`
- Modify: `backend/app/agents/canvas/intent.py:80-97`
- Create: `backend/tests/agents/canvas/test_operation_planner.py`

**Interfaces:**
- Consumes `message: str`, `AgentContext`, document readiness summary, and short history summary.
- Produces `plan_operation(...) -> ContextOperationPlan`.
- Produces `validate_plan(plan, context) -> ContextOperationPlan` or a clarification plan.

- [ ] **Step 1: Write failing deterministic validation tests**

```python
def test_non_empty_quiz_selection_does_not_become_diagram() -> None:
    context = make_context([make_artifact("quiz", ["reference", "regenerate"])])
    plan = validate_plan(make_plan("regenerate", "quiz", "single", "replacement"), context)
    assert plan.intent == "quiz"


def test_mixed_regeneration_becomes_clarification() -> None:
    context = make_context([
        make_artifact("quiz", ["reference", "regenerate"]),
        make_artifact("video", ["reference", "regenerate"]),
    ])
    plan = validate_plan(make_plan("regenerate", "quiz", "per_artifact", "replacement"), context)
    assert plan.operation == "clarify"


def test_compare_routes_to_chat_without_mutation() -> None:
    context = make_context([make_artifact("visualizer", ["reference", "compare"])] * 2)
    plan = validate_plan(make_plan("compare", "chat", "combined", "answer"), context)
    assert plan.target == "answer"
```

- [ ] **Step 2: Run the tests to verify failure**

Run: `uv run pytest tests/agents/canvas/test_operation_planner.py -v` from `backend/`.

Expected: FAIL because planner functions are missing.

- [ ] **Step 3: Implement planner prompt, parsing, validation, and fallback**

Use the existing `_model_from_env()`, `response_text()`, and
`parse_json_object()` conventions from `intent.py`. The planner prompt must
receive only a manifest of kinds/titles/summaries/capabilities/count/order,
not semantic content.

Support exactly these operations and targets:

```python
operation: Literal[
    "explain", "compare", "derive", "create_related", "regenerate",
    "layout_edit", "diagram_edit", "clarify",
]
target: Literal["answer", "new_artifact", "replacement", "canvas_layout"]
```

Implement validation rules from the approved spec. In particular:

- `explain` and `compare` require `intent="chat"`, `target="answer"`.
- Diagram/layout requires the matching capability for every source.
- Per-artifact regeneration requires homogeneous `quiz`, `flashcard_set`,
  `visualizer`, or `video` sources.
- Heterogeneous `combined` never has `target="replacement"`.
- Invalid LLM output or a planner exception uses a deterministic fallback and
  never defaults to diagram just because selection exists.

Change `classify_agent_intents(message)` to remove `has_selection`; retain it
as the no-selection classifier only.

- [ ] **Step 4: Verify planner behavior**

Run: `uv run pytest tests/agents/canvas/test_operation_planner.py -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

## Task 5: Route With Resolved Context And Specialist Evidence Packages

**Files:**
- Modify: `backend/app/agents/canvas/router.py:23-78`
- Modify: `backend/app/agents/chat/graph.py:14-159`
- Modify: `backend/app/agents/quiz/prompts.py:6-23`
- Modify: `backend/app/agents/flashcards/prompts.py:6-22`
- Modify: `backend/app/agents/diagram/prompts.py`
- Create: `backend/tests/agents/canvas/test_router_context.py`

**Interfaces:**
- Consumes `AgentPromptRequest`, `canvas_id`, `user_id`, `db`.
- Produces specialist requests with `resolved_context: AgentContext` and `operation_plan: ContextOperationPlan` available to prompts.
- Existing agents retain their stream event contracts in this task.

- [ ] **Step 1: Write failing router dispatch tests with fake agents**

```python
def test_selected_visualizers_comparison_dispatches_chat() -> None:
    router = CanvasAgentRouter(chat_agent=RecordingAgent(), diagram_agent=FailingAgent())
    events = list(router.stream(make_request("Compare these", selected_visualizers=2), canvas_id=CANVAS_ID, user_id="u", db=fake_db()))
    assert router.chat_agent.calls == 1
    assert router.diagram_agent.calls == 0


def test_selected_native_shapes_alignment_dispatches_diagram() -> None:
    router = CanvasAgentRouter(diagram_agent=RecordingAgent(), chat_agent=FailingAgent())
    list(router.stream(make_request("Align these", selected_native_shapes=2), canvas_id=CANVAS_ID, user_id="u", db=fake_db()))
    assert router.diagram_agent.calls == 1
```

- [ ] **Step 2: Run router tests to verify failure**

Run: `uv run pytest tests/agents/canvas/test_router_context.py -v` from `backend/`.

Expected: FAIL because the router still checks `bool(body.selection)`.

- [ ] **Step 3: Integrate context assembly and planner dispatch**

Refactor `CanvasAgentRouter.stream()` to:

```python
context = build_agent_context(body, canvas_id=canvas_id, user_id=user_id, db=db)
plan = plan_operation(body.message, context=context, history=body.history, document_ids=body.document_ids)
plan = validate_plan(plan, context)
body = body.model_copy(update={"resolved_context": context, "operation_plan": plan})
```

Add `resolved_context` and `operation_plan` as server-only optional fields on
`AgentPromptRequest` with `exclude=True` from any response serialization.

For no selection, call `classify_agent_intents(body.message)` and preserve
the existing multi-intent loop. For selection, dispatch exactly the validated
planner intent. A clarification plan yields the existing chat/clarify response
path with a focused message.

Update prompts so they serialize `body.resolved_context` rather than raw
`body.selection`. Wrap all artifact/document reference material in an explicit
untrusted-data instruction. The chat agent must attach selected artifact
projections before retrieved document context, and must keep retrieval
citations unchanged.

- [ ] **Step 4: Run routing and existing agent checks**

Run: `uv run pytest tests/agents/canvas/test_router_context.py tests/agents/canvas/test_operation_planner.py -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

## Task 6: Add Quiz And Flashcard Regeneration With Provenance

**Files:**
- Create: Alembic-generated migration in `backend/app/migrations/versions/` via `make migrate msg="add block replacement provenance"`
- Modify: `backend/app/models/block.py:10-43`
- Modify: `backend/app/schemas/block.py:169-211`
- Modify: `backend/app/agents/quiz/graph.py:17-46`
- Modify: `backend/app/agents/flashcards/graph.py:17-45`
- Create: `backend/tests/agents/canvas/test_replacement_events.py`

**Interfaces:**
- Adds nullable `replaces_block_id: UUID` and `generation_context: JSONB` to `blocks`, plus a claim table/record that tracks HMAC claim nonce, expiry, and consumption.
- A generated block SSE payload may carry `source_shape_id`, `replaces_block_id`, `replacement_mode="replace"`, and `replacement_claim`.
- `QuizAgent.stream()` and `FlashcardAgent.stream()` generate one replacement event per source for `mode="single"` or `mode="per_artifact"`.

- [ ] **Step 1: Write failing replacement event tests**

```python
def test_quiz_regeneration_emits_source_mapping() -> None:
    agent = QuizAgent(model=FixedQuizModel())
    body = make_regeneration_body(kind="quiz", source_shape_ids=["shape:source"])
    block_event = next(event for event in agent.stream(body) if event.event == "block")
    assert block_event.data["source_shape_id"] == "shape:source"
    assert block_event.data["replaces_block_id"] == str(SOURCE_BLOCK_ID)
    assert block_event.data["replacement_mode"] == "replace"
    assert block_event.data["replacement_claim"]
```

- [ ] **Step 2: Run the test to verify failure**

Run: `uv run pytest tests/agents/canvas/test_replacement_events.py -v` from `backend/`.

Expected: FAIL because block events have no replacement mapping.

- [ ] **Step 3: Implement migration, model, and event behavior**

Generate an Alembic revision using `make migrate msg="add block replacement provenance"` from `backend/`. Edit the revision so upgrade adds nullable fields and downgrade removes them:

```python
op.add_column("blocks", sa.Column("replaces_block_id", postgresql.UUID(as_uuid=True), nullable=True))
op.add_column("blocks", sa.Column("generation_context", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
op.create_table(
    "block_replacement_claims",
    sa.Column("nonce", sa.String(length=64), primary_key=True),
    sa.Column("canvas_id", postgresql.UUID(as_uuid=True), nullable=False),
    sa.Column("user_id", sa.String(), nullable=False),
    sa.Column("source_block_id", postgresql.UUID(as_uuid=True), nullable=False),
    sa.Column("target_block_type", sa.String(length=32), nullable=False),
    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
)
```

Add corresponding `Block` provenance fields and a `BlockReplacementClaim`
model. Issue claims in the router after plan validation with `BETTER_AUTH_SECRET`
using HMAC-SHA256 over a JSON payload containing nonce, canvas ID, user ID,
source block ID, target block type, and five-minute expiration. Persist the
nonce before sending the SSE event.

Extend `BlockCreate` with `replacement_claim: str | None = None`; do not add
client-settable provenance fields. In `BlockService.create_block()`, verify the
HMAC and atomically update the matching unconsumed, unexpired claim with
`consumed_at = now()`. Reject claims whose canvas/user/type does not match the
request. The service, not the browser, writes `replaces_block_id` and
`generation_context` after claim verification.

When a regeneration plan reaches quiz/flashcards, call their model once per
source artifact, using the source's canonical projected content and the user
requested delta. Emit a source-specific error and continue the next source if
one generation raises. Retain normal non-selection creation behavior.

- [ ] **Step 4: Apply migration and verify**

Run: `make exec-migration` from `backend/`.

Expected: migration applies successfully.

Run: `uv run pytest tests/agents/canvas/test_replacement_events.py -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

## Task 7: Apply Replacement Events In The Frontend

**Files:**
- Modify: `frontend/apps/web/src/hooks/useCanvasAgent.ts:154-164`
- Modify: `frontend/apps/web/src/lib/block-to-shape.ts:213-254`
- Create: `frontend/apps/web/src/lib/agent/replace-generated-block.ts`

**Interfaces:**
- Consumes persisted `CanvasBlock`, optional replacement metadata, tldraw `Editor`, and `canvasId`.
- Produces `replaceGeneratedBlock(editor, canvasId, sourceShapeId, sourceBlockId, input): Promise<TLShapeId>`.

- [ ] **Step 1: Specify and type-check replacement geometry behavior**

Implement the helper around this exact sequence:

```ts
const source = editor.getShape(sourceShapeId as TLShapeId)
const block = await createBlock(canvasId, {
  ...input,
  replacement_claim: input.replacement_claim,
  position: source ? { x: source.x, y: source.y } : input.position,
  size: source ? sourceSize(source, input.size) : input.size,
})
const replacement = blockToShape(block)
editor.createShape(replacement)
if (source) editor.deleteShape(source.id)
editor.select(replacement.id as TLShapeId)
return replacement.id as TLShapeId
```

`sourceSize()` must use source `props.w`/`props.h` only when numeric, otherwise
use the event's generated size. Do not delete the source before `createBlock()`
and `editor.createShape()` both succeed.

- [ ] **Step 2: Wire the SSE path**

In the `action.event === "block"` branch, branch on
`action.data.replacement_mode === "replace"`. Require both
`source_shape_id`, `replaces_block_id`, and `replacement_claim`; if any is
absent, reject the event as invalid instead of treating it as a normal create.
After successfully creating the replacement, call
`deleteBlock(replaces_block_id)` to delete the persisted source. If deletion
fails, keep both shapes/blocks and surface an actionable error instead of
silently losing data.

For a batch, handle every event independently and continue reading the SSE
stream after a source-specific failure.

- [ ] **Step 3: Verify frontend behavior**

Run: `npx tsc --noEmit` from `frontend/apps/web/`.

Expected: PASS.

Run: `pnpm --filter web build` from `frontend/`.

Expected: PASS.

Manual check: select one quiz, request a harder version, confirm the new quiz
appears at the same geometry and the source disappears only after creation.

## Task 8: Extend Visualizer And Video For Selected-Source Context

**Files:**
- Modify: `backend/app/agents/visualizer/graph.py`
- Modify: `backend/app/agents/visualizer/prompts.py` or the current visualizer prompt builder
- Modify: `backend/app/agents/video/graph.py`
- Modify: `backend/app/agents/video/prompts.py` if present; otherwise create it
- Create: `backend/tests/agents/canvas/test_visualizer_video_context.py`

**Interfaces:**
- Consumes `body.resolved_context` and `body.operation_plan`.
- Visualizer/video retain their existing block/job event types, augmented with replacement metadata when planned.

- [ ] **Step 1: Write failing specialist-context tests**

```python
def test_visualizer_regeneration_uses_summary_not_html() -> None:
    body = make_regeneration_body(kind="visualizer", source_html="<script>bad()</script>")
    prompt = build_visualizer_prompt(body)
    assert "Queue controls" in prompt
    assert "<script>bad()</script>" not in prompt


def test_video_regeneration_creates_new_job_with_source_mapping() -> None:
    events = list(VideoAgent(client=FixedVideoClient()).stream(make_regeneration_body(kind="video"), canvas_id=CANVAS_ID, user_id="u", db=fake_db()))
    event = next(item for item in events if item.event == "video_job")
    assert event.data["source_shape_id"] == "shape:video"
```

- [ ] **Step 2: Run tests to verify failure**

Run: `uv run pytest tests/agents/canvas/test_visualizer_video_context.py -v` from `backend/`.

Expected: FAIL because current agents use only `body.message`.

- [ ] **Step 3: Implement typed evidence support**

Feed visualizer/video only the selected artifact title, accessibility summary,
source prompt, normalized numeric/structural data, and user request. Never
include visualizer HTML or existing video URL. For regeneration, create a new
widget/video job and attach the source mapping metadata to the eventual block
or `video_job` event. Preserve the selected source through async video-job
completion; replace it only when the final block is ready.

- [ ] **Step 4: Verify specialist behavior**

Run: `uv run pytest tests/agents/canvas/test_visualizer_video_context.py -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

## Task 9: Add Observability, Documentation, And End-to-End Verification

**Files:**
- Modify: `backend/app/agents/canvas/router.py`
- Modify: `docs/backend.md`
- Modify: `docs/canvas.md`
- Modify: `docs/superpowers/specs/2026-07-14-canvas-context-engineering-design.md` only if implementation exposes a concrete design correction

**Interfaces:**
- Emits structured logs with IDs/counts/sizes/plan results only; never artifact text.
- Documents the finalized request routing and replacement behavior.

- [ ] **Step 1: Add safe structured logs**

Log at context assembly and post-plan dispatch with these fields:

```python
logger.info(
    "canvas_context plan=%s intent=%s mode=%s selected=%d detailed=%d omitted=%d bytes=%d fallback=%s",
    plan.operation,
    plan.intent,
    plan.mode,
    len(context.selection_ids),
    len(context.artifacts),
    context.omitted_count,
    context.estimated_bytes,
    plan.used_fallback,
)
```

Do not log message text, artifact semantic content, document chunks, URLs, or
full screenshots.

- [ ] **Step 2: Update operational documentation**

In `docs/backend.md`, replace the statement that a selected shape routes to
diagram with the context assembly and validated-operation flow. In
`docs/canvas.md`, document supported selection capabilities, the eight-detail
selection limit, unknown-block reference-only behavior, and create-and-replace
semantics.

- [ ] **Step 3: Run the full available verification suite**

Run: `uv run pytest tests -v && uv run ruff check app tests` from `backend/`.

Expected: PASS.

Run: `pnpm check-types && pnpm --filter web build` from `frontend/`.

Expected: PASS.

Run: `git diff --check` from the repository root.

Expected: no output.

- [ ] **Step 4: Execute the manual acceptance matrix**

1. No selection: request a diagram, visualizer, quiz, flashcards, video, and explanation; confirm existing routes remain correct.
2. One quiz: request “make this harder”; confirm a same-position replacement and provenance.
3. Three flashcard sets: request “make these shorter”; confirm independent replacements and partial failure isolation.
4. Two visualizers: request “compare these”; confirm chat answer and no diagram actions.
5. Native shapes and icons: request “align these”; confirm diagram/layout operations only.
6. Mixed notes, diagram, and PDF: request flashcards; confirm one new flashcard set uses selected evidence and document retrieval.
7. Video plus quiz: request “improve these”; confirm focused clarification, not diagram routing.
8. Select more than eight artifacts: confirm the system asks to narrow a batch regeneration rather than silently truncating it.

## Plan Self-Review

- Spec coverage: Tasks 1-3 cover typed manifest, server-authoritative resolution, adapters, limits, neighborhood, and security. Tasks 4-5 cover planning, validation, routing, and evidence packages. Tasks 6-8 cover replacement and every regenerable artifact type. Task 9 covers telemetry, docs, and acceptance verification.
- Placeholder scan: no incomplete implementation instructions remain. The migration task names the exact generator command because Alembic assigns the revision ID.
- Type consistency: `CanvasSelectionItem`, `ResolvedArtifact`, `AgentContext`, and `ContextOperationPlan` are defined in Task 1 and used unchanged in later tasks. Replacement metadata is defined in Task 1 and produced in Task 6/8 before it is consumed in Task 7.
