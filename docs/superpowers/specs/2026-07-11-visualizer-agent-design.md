# Visualizer Agent Design

## Goal

Add a generated-widget path to the Axion learning canvas without weakening the
existing editable tldraw diagram workflow. The visualizer creates validated,
interactive HTML artifacts for charts, simulations, dashboards, games, mockups,
and explicitly requested static or step-through diagrams.

## Boundaries

The existing diagram agent remains the sole path for editable canvas-native
diagrams. Requests to draw, edit, move, resize, connect, or otherwise mutate
canvas shapes always route to the diagram agent. A selected-shape follow-up such
as "make this larger" must not create a visualizer block.

The visualizer creates an immutable generated artifact. Users can move and
resize its tldraw block normally. Requests to change the visualizer regenerate
and replace its artifact; the application does not edit its internal HTML or
SVG in place.

## Routing

Add `visualizer` to the canvas-agent intent union and router. Deterministic edit
and selection detection runs before classifier-based visualizer routing.

Use a small structured-output classifier for non-edit requests. It returns one
of `diagram`, `chart`, `interactive_sim`, `data_viz`, `game`, or `mockup`, plus
math, persistence, 3D, entity, subject, and complexity requirements.

- Editable or unspecified structural diagrams route to the tldraw diagram agent.
- Charts, data visualization, games, mockups, and parameter-driven simulations
  route to the visualizer.
- Static SVG widgets and light step-through diagrams require explicit wording
  such as "static visual", "embed", or "interactive walkthrough".
- Existing broad `visualize` and `chart` diagram keywords are replaced so they
  do not shadow visualizer categories.

`CanvasAgentRouter` delegates visualizer requests to `VisualizerAgent`. The
agent reuses the current `status`, `block`, `action`, `error`, and `done` SSE
events. It does not use the diagram screenshot review loop.

## Generation Pipeline

`backend/app/agents/visualizer/` contains a five-node LangGraph pipeline:

1. Classify the request with a cheap structured-output model.
2. Assemble deterministic context from the design system, category spec,
   optional math/storage appendices, and up to two approved examples.
3. Generate one HTML fragment with the configured coding model.
4. Lint and render the fragment, with at most two model repair attempts.
5. Publish a validated fragment or a static fallback card.

The pipeline uses the existing provider configuration. The final context is
token-capped; approved examples are dropped before required specifications.

## Reviewed Examples

Human-reviewed examples live at
`backend/app/agents/visualizer/examples/`. The manifest is the retrieval
authority. Retrieval requires `approved: true`, a known category, an existing
fragment path, and a source file whose SHA-256 matches the manifest. Generated
artifacts never enter this library.

The source HTML remains standalone review material. Its `.fragment.html`
companion is the retrieval artifact. The publisher, rather than the fragment,
owns the document wrapper, CSP, theme tokens, and bridge injection.

## Persisted Block

Add a `visualizer` block type in the backend and frontend block unions. Its
content includes:

- `html`: immutable validated fragment or fallback fragment.
- `widget_id`: stable UUID used by the delivery route and bridge.
- `category`, `title`, and `accessibility_summary`.
- `generation`: prompt/spec version, model identifiers, validation result,
  retry count, latency, and optional failure reason.

The visualizer agent emits a normal `block` SSE payload. The frontend persists
it via the current block API and creates a tldraw shape with the returned block,
matching quiz and flashcard behavior.

## Canvas Rendering

Register `visualizer-block` as a custom resizeable tldraw shape. It uses a
host-owned category/title affordance, loading and error states, and a sandboxed
iframe. It never injects generated HTML with `dangerouslySetInnerHTML`.

Existing shape persistence records canvas geometry. It must not patch visualizer
content from iframe state. Regeneration replaces the block content deliberately.

## Sandbox Delivery

Serve widget documents from `widgets.<domain>` in production and
`widgets.localhost:3001` locally. This is a hostname-routed portion of the
existing Next.js application, not another deployed service. Development can use
the browser's `*.localhost` handling, with an `/etc/hosts` fallback where needed.

Each widget route returns a host-owned document shell that supplies:

- A restrictive CSP with `default-src 'none'` and only approved script, style,
  font, image, and connection origins.
- The generated fragment after deterministic validation.
- Exact theme token values for the current light or dark theme.
- A host-owned postMessage bridge.

Iframes use `sandbox="allow-scripts allow-same-origin"`. The separate subdomain
ensures this cannot become same-origin with the authenticated canvas app.
Disallow forms, popups, downloads, top navigation, storage APIs, and direct
parent-DOM access.

## Bridge And Storage

The publisher injects `window.storage.get`, `window.storage.set`, and
`window.sendPrompt`; generated fragments cannot define bridge code. Every
message has a per-render capability token. The host validates the exact origin,
`event.source === iframe.contentWindow`, widget ID, token, and strict message
schema.

Storage keys are created server-side as
`widget:<widget_id>:<user_id>:<key>`. Every read and write performs user and
widget ownership authorization. Widgets use short relative keys only. Theme
changes use a dedicated bridge message so iframe tokens update without assuming
parent CSS variables cross origins.

## Validation

Before rendering, deterministic lint rejects document wrappers, unapproved
scripts, `fetch`, cookie or browser-storage APIs, `eval`, `new Function`,
`position: fixed`, generated bridge declarations, prohibited style patterns,
and malformed fragments.

Playwright renders the production document shell at 680px and 380px in light
and dark themes. Validation collects screenshots, console errors, page errors,
and lint output. Failed output gets at most two repair passes. Persistent
failure publishes a static fallback card, never broken or unvalidated code.

Screenshots and detailed reports are short-lived internal artifacts. Compact
generation audit metadata stays on the persisted block.

## Rollout And Tests

Protect generation with `VISUALIZER_ENABLED` and category-level flags. Release
`chart` and `interactive_sim` first, then visualizer diagrams, then data-viz,
mockups, and games after bridge persistence has been proven.

Tests cover routing boundaries, manifest and checksum validation, context
assembly limits, block schemas, lint policy, fallback behavior, sandbox headers,
bridge source/origin/token validation, and storage authorization. Playwright
fixtures cover a representative chart, math simulator, diagram, dashboard,
game, and mockup, including a stateful game storage round trip.
