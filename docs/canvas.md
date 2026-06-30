# Canvas Reference

## Block Types (`types/blocks.ts`)

```
BlockType = "text" | "pdf" | "image" | "video" | "diagram"
          | "quiz" | "flashcard_set" | "embed" | "tldraw_shape"
```

`TldrawShapeContent` — wraps any native tldraw shape: `{ tldraw_type, props, rotation, opacity, is_locked }`.

## Custom Shape Utils (`components/canvas/shapes/`)

| Block type | tldraw shape type | ShapeUtil file |
|------------|-------------------|----------------|
| `text` | `text-block` | `text-block-shape.tsx` |
| `image` | `image-block` | `image-block-shape.tsx` |
| `video` | `video-block` | `video-block-shape.tsx` |
| `pdf` | `pdf-block` | `pdf-block-shape.tsx` |
| `diagram` | `diagram-block` | `diagram-block-shape.tsx` |
| `quiz` | `quiz-block` | `quiz-block-shape.tsx` |
| `flashcard_set` | `flashcard-set-block` | `flashcard-set-block-shape.tsx` |
| `embed` | `embed` | tldraw built-in |
| `tldraw_shape` | varies (`content.tldraw_type`) | tldraw built-in |

`BLOCK_TYPE_TO_SHAPE_TYPE` in `shapes/index.ts` maps block type → shape type. `tldraw_shape` maps to a placeholder string; `blockToShape()` handles it before reaching the map.

## `lib/block-to-shape.ts`

- **`blockToShape(block)`** — `CanvasBlock` → `TLShapePartial`. Special-cases `tldraw_shape`: reads `content.tldraw_type` as the tldraw shape type, restores `props`, `rotation`, `opacity`, `isLocked` directly.
- **`shapeToTldrawContent(shape)`** — `TLShape` → `TldrawShapeContent`. Serialises native shapes for the backend.
- **`shapePropsToContent(shapeType, props)`** — inverse for custom block shapes only.
- **`contentToProps(type, content, size)`** — maps backend content → tldraw props. `tldraw_shape` case returns `content.props` verbatim.

## `lib/shape-persist.ts`

`registerShapePersist(editor, canvasId)` — attaches handlers, returns cleanup fn.

**Change handler:**
- Custom block shapes: geometry dirty set (debounce 500 ms) + content dirty set (debounce 800 ms), separate flushes.
- Native tldraw shapes: single dirty set, one flush (position + full props), debounce 800 ms. Fires on any prop, rotation, opacity, or position change.

**Create handler:**
- Skips shapes that already have `meta.blockId` (shapes loaded from backend).
- `embed`: creates `embed` block, writes `blockId` to shape meta.
- Native types: creates `tldraw_shape` block, writes `blockId` to meta, then immediately patches with the latest shape state (in case shape was modified while `createBlock` was in-flight).

**Delete handler:** calls `deleteBlock(blockId)` immediately; removes shape id from all dirty sets to cancel pending flushes.

**`saveAll(editor)`** — force-flushes all managed shapes without debounce. Used by the Save button in `CanvasWorkspace`.

## `CanvasWorkspace` (`components/canvas-workspace.tsx`)

- On editor mount: `loadBlocks` → `ed.createShape(blockToShape(block))` for each → `zoomToFit`.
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

- **`client.ts`** — `apiFetch<T>(path, init?)`: fetches JWT from `/api/auth/token`, caches 14 min, adds `Authorization: Bearer` to every request to `NEXT_PUBLIC_BACKEND_URL`. Returns `undefined` for 204 responses.
- **`canvases.ts`** — `listCanvasesApi`, `createCanvasApi`, `renameCanvasApi`, `deleteCanvasApi`.
- **`blocks.ts`** — `loadBlocksApi`, `createBlockApi`, `patchBlockApi`, `deleteBlockApi`.
- `canvas-store.ts` / `canvas-list-store.ts` are thin re-export shims pointing to the API layer.

## Dashboard (`components/dashboard/dashboard.tsx`)

Uses TanStack Query (`useQuery` + three `useMutation`s). `QueryClientProvider` is in `components/providers.tsx`.  
All mutations invalidate `["canvases"]` on success.
