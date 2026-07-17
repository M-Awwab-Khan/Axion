# Canvas Reference

## Block Types (`types/blocks.ts`)

```
BlockType = "text" | "pdf" | "image" | "video" | "diagram"
          | "visualizer" | "quiz" | "flashcard_set" | "embed" | "icon" | "tldraw_shape"
```

`IconBlockContent` — `{ type: "icon", icon_id, label?, color?, background? }`. Built-in icons render from the local open/generic Lucide catalog and do not use Cloudinary assets.

`TldrawShapeContent` — wraps any native tldraw shape: `{ tldraw_type, props, rotation, opacity, is_locked, asset?, bindings? }`.  
`TldrawAsset` — `{ id, type, props }`. Present for `image` / `video` shapes only. `props.src` holds the permanent Cloudinary URL; re-registered with `editor.store.put()` on canvas load so the shape renders correctly.
`bindings` is present for arrow shapes so start/end arrow bindings survive page reloads.

## Custom Shape Utils (`components/canvas/shapes/`)

| Block type | tldraw shape type | ShapeUtil file |
|------------|-------------------|----------------|
| `text` | `text-block` | `text-block-shape.tsx` |
| `image` | `image-block` | `image-block-shape.tsx` |
| `video` | `video-block` | `video-block-shape.tsx` |
| `pdf` | `pdf-block` | `pdf-block-shape.tsx` |
| `diagram` | `diagram-block` | `diagram-block-shape.tsx` |
| `visualizer` | `visualizer-block` | `visualizer-block-shape.tsx` |
| `quiz` | `quiz-block` | `quiz-block-shape.tsx` |
| `flashcard_set` | `flashcard-set-block` | `flashcard-set-block-shape.tsx` |
| `embed` | `embed` | tldraw built-in |
| `icon` | `icon-block` | `icon-block-shape.tsx` |
| `tldraw_shape` | varies (`content.tldraw_type`) | tldraw built-in |

`BLOCK_TYPE_TO_SHAPE_TYPE` in `shapes/index.ts` maps block type → shape type. `tldraw_shape` maps to a placeholder string; `blockToShape()` handles it before reaching the map.

## `lib/block-to-shape.ts`

- **`blockToShape(block)`** — `CanvasBlock` → `TLShapePartial`. Special-cases `tldraw_shape`: reads `content.tldraw_type` as the tldraw shape type, restores `props`, `rotation`, `opacity`, `isLocked` directly.
- **`extractBlockAsset(block)`** — returns a store-compatible asset record (`{ id, type, typeName:"asset", props, meta:{} }`) if the block is a `tldraw_shape` with an `asset`. Used by `CanvasWorkspace` to call `editor.store.put()` before `createShape()`.
- **`extractBlockArrowBindings(block)`** — returns saved arrow binding metadata for `tldraw_shape` arrow blocks. `CanvasWorkspace` restores these bindings after all shapes have been created so target shapes exist.
- **`shapeToTldrawContent(shape, asset?)`** — `TLShape` → `TldrawShapeContent`. Accepts an optional `TldrawAsset` (for image/video shapes) to include in the serialised content.
- **`shapePropsToContent(shapeType, props)`** — inverse for custom block shapes only.
- **`contentToProps(type, content, size)`** — maps backend content → tldraw props. `tldraw_shape` case returns `content.props` verbatim.

## `lib/shape-persist.ts`

`registerShapePersist(editor, canvasId)` — attaches handlers, returns cleanup fn.

**Managed native types:** `geo`, `draw`, `arrow`, `text`, `note`, `line`, `highlight`, `frame`, `image`, `video`.

**Change handler:**
- Custom block shapes: geometry dirty set (debounce 500 ms) + content dirty set (debounce 800 ms), separate flushes.
- Native tldraw shapes: single dirty set, one flush (position + full props + asset), debounce 800 ms. Fires on any prop, rotation, opacity, or position change.

**Create handler:**
- Skips shapes that already have `meta.blockId` (shapes loaded from backend).
- `embed` and custom content blocks such as `icon-block`: creates the matching backend block and writes `blockId` to shape meta.
- Native types: for `image` / `video` shapes, calls `uploadAssetIfNeeded()` first — if the asset `src` is a `data:` URL (freshly picked via tldraw's media button), it is uploaded to Cloudinary and the asset in the editor is updated with the permanent URL before the block is created. Then creates a `tldraw_shape` block with `shapeToTldrawContent(shape, getShapeAsset(editor, shape))` so the asset is stored alongside the shape. Writes `blockId` to meta, then immediately patches with the latest shape state (in case shape was modified while `createBlock` was in-flight).
For arrows, a delayed patch captures bindings created shortly after shape creation.

**Delete handler:** calls `deleteBlock(blockId)` immediately; removes shape id from all dirty sets to cancel pending flushes.

**`saveAll(editor)`** — force-flushes all managed shapes without debounce. Used by the Save button in `CanvasWorkspace`.

## `CanvasWorkspace` (`components/canvas-workspace.tsx`)

- On editor mount: `loadBlocks` → for each block: `extractBlockAsset(block)` + `ed.store.put([asset])` if present, then `ed.createShape(blockToShape(block))`; after all shapes exist, saved arrow bindings are recreated → `zoomToFit`. The asset must be registered before `createShape` or tldraw image/video shapes render blank.
- Registers `registerShapePersist`; cleanup on unmount.
- Top-left overlay: back button (`/dashboard`), Save button (`saveAll`, shows "Saving…" / "Saved ✓").
- Bottom-right overlay: chat-toggle button (below tldraw's `HelpMenu` slot which is nulled).

## tldraw Component Overrides (`components/canvas/tldraw-canvas.tsx`)

```ts
{
  MenuPanel: null,       // removes top-left container (nulling only MainMenu leaves empty div)
  PageMenu: null,
  Minimap: null,
  NavigationPanel: BottomMainMenu,  // DefaultMainMenu at bottom-left, no zoom %
  HelpMenu: null,        // clears bottom-right for chat-toggle button
  // Toolbar + StylePanel intentionally NOT nulled — drawing tools + style panel stay active
}
```

No `persistenceKey` on `<Tldraw>` — shapes load exclusively from backend.

## API Layer (`lib/api/`)

- **`client.ts`** — `apiFetch<T>(path, init?)`: fetches JWT from `/api/auth/token`, caches 14 min, adds `Authorization: Bearer` to every request to `NEXT_PUBLIC_BACKEND_URL`. Returns `undefined` for 204 responses. Also exports `apiFetchMultipart<T>(path, body: FormData)` for file uploads (no `Content-Type` header set — browser adds the multipart boundary).
- **`canvases.ts`** — `listCanvasesApi`, `createCanvasApi`, `renameCanvasApi`, `deleteCanvasApi`.
- **`blocks.ts`** — `loadBlocksApi`, `createBlockApi`, `patchBlockApi`, `deleteBlockApi`.
- **`upload.ts`** — `uploadFileApi(file: File): Promise<{ url, public_id, resource_type }>`. Posts to `POST /upload` via `apiFetchMultipart`. Used by `canvas-toolbar.tsx` for image/PDF uploads and by `shape-persist.ts` for tldraw media assets.
- `canvas-store.ts` / `canvas-list-store.ts` are thin re-export shims pointing to the API layer.

## Built-In Icon Library

- `lib/icons/icon-catalog.ts` owns the open/generic icon metadata and search aliases.
- `lib/icons/icon-renderer.tsx` renders Lucide icons by `icon_id` and falls back safely for unknown ids.
- `components/canvas/icon-library-panel.tsx` is opened by the toolbar **Icons** button.
- Selecting an icon creates an `icon` block at the current viewport center. Agent `create_icons` actions create the same `icon-block` shape type.
- MVP intentionally excludes official AWS, Azure, and Google Cloud service icons; use generic/open symbols only.

## Document Library & Chat Attachment (`lib/api/documents.ts`, `components/canvas/document-library-panel.tsx`, `components/chat/`)

Two entry points onto the same user-wide document library (backend: `docs/backend.md`'s "Document library & retrieval" section), both funneling into `CanvasWorkspace`'s single `attachExistingDocuments()` / `handleAddFiles()` handlers so status polling, `localFiles` chips, and `attachedDocumentIds` stay consistent no matter which path was used:

- **Toolbar button** (`Library` icon) opens `DocumentLibraryPanel` — browse/search the full library, upload, delete, multi-select, and "Attach to chat". Mirrors `icon-library-panel.tsx`'s layout/styling.
- **Chat slash commands**, parsed in `chat-composer.tsx` (`parseSlashCommand`) from the composer textarea:
  - `/attach` renders `SlashAttachPicker` — fetches the library fresh on open (not cached), filters by whatever follows `/attach`, selecting an item attaches it and clears the input.
  - `/docs` lists documents currently attached to the active session (i.e. `localFiles.filter(f => f.documentId)`), with a remove button per entry.
  - A bare Enter while either is showing does nothing (doesn't send the raw `/attach ...` text) — resolved only by picking an item.
- `lib/document-status.tsx` — `documentStatusLabel()` / `DocumentStatusIcon` are shared between the composer's file chips, `SlashAttachPicker`, and `DocumentLibraryPanel` so ingestion status (`parsing`/`chunking`/`embedding`/`summarizing`/`ready`/`failed`) reads identically everywhere.
- Attaching a document (any entry point) always adds a matching `LocalChatFile` to the active session, even for an already-processed library document — this is what makes `/docs` and the composer chip row a complete, consistent picture of "what's attached" regardless of how it got attached.

## AI-Generated Structured Blocks

AI-generated quizzes and flashcards are first-class custom blocks, not tldraw-native shapes. The canvas agent emits `block` SSE events and the frontend creates them through the existing block API with `source: "ai_generated"`. The returned `CanvasBlock` is rendered with `blockToShape()` using the same `quiz-block` and `flashcard-set-block` ShapeUtils as manual toolbar creation.

Selected canvas objects are typed agent context, not an automatic diagram-edit instruction. Native shapes/icons support diagram and layout operations; generated quizzes, flashcards, visualizers, and videos are regenerated as replacements; PDFs, images, embeds, and unknown block types are reference context unless a specialist explicitly supports another operation. Multi-selection can be compared, used as combined evidence, or regenerated only when all sources have a compatible type. Replacement SSE events carry a short-lived signed claim; the block API verifies it before persisting source provenance, and the frontend removes the source only after the replacement block exists.

Visualizer blocks persist an immutable validated HTML fragment plus its category,
accessibility summary, generation metadata, and a stable `widget_id`. The canvas
never injects this HTML directly: `visualizer-block` requests a short-lived,
signed document URL and renders it only in a sandboxed cross-origin iframe.
Moving and resizing use normal block persistence; editing a visualizer means
regenerating the artifact, not modifying its internal SVG or HTML.

AI-generated animated videos use the existing `video` block type. The backend creates a placeholder video block immediately, starts an external Manim service, and emits a `video_job` SSE event. The frontend renders the placeholder and polls `GET /video-jobs/{job_id}`; when the final Cloudinary URL arrives through a webhook, the backend patches the block and the frontend updates the existing `video-block` shape.

## Dashboard (`components/dashboard/dashboard.tsx`)

Uses TanStack Query (`useQuery` + three `useMutation`s). `QueryClientProvider` is in `components/providers.tsx`.  
All mutations invalidate `["canvases"]` on success.
