/**
 * Shape persistence — keeps tldraw shape state in sync with the backend.
 *
 * Responsibilities:
 *  1. Custom block shapes (text-block, image-block, …, embed)
 *     - Geometry (position / size): debounced 500 ms after drag/resize.
 *     - Content (text, URL, …): debounced 800 ms after a prop edit.
 *  2. Native tldraw shapes (geo, draw, arrow, text, note, …)
 *     - Created by the user → backend block created, shape meta updated.
 *     - Any change → position + full props saved, debounced 800 ms.
 *  3. All shapes: delete → backend block removed immediately.
 */

import {
  getArrowBindings,
  type Editor,
  type TLArrowShape,
  type TLShape,
} from "tldraw";

import { createBlock, deleteBlock, patchBlock } from "@/lib/canvas-store";
import {
  shapePropsToContent,
  shapeToTldrawContent,
} from "@/lib/block-to-shape";
import type { TldrawArrowBinding, TldrawAsset } from "@/types/blocks";
import { uploadFileApi } from "@/lib/api/upload";

// ── Shape type sets ───────────────────────────────────────────────────────────

const CUSTOM_BLOCK_SHAPE_TYPES = new Set([
  "text-block",
  "image-block",
  "video-block",
  "pdf-block",
  "diagram-block",
  "visualizer-block",
  "quiz-block",
  "flashcard-set-block",
  "icon-block",
  "embed",
]);

export const NATIVE_TLDRAW_SHAPE_TYPES = new Set([
  "geo",
  "draw",
  "arrow",
  "text",
  "note",
  "line",
  "highlight",
  "frame",
  // tldraw built-in media types (inserted via toolbar media button)
  "image",
  "video",
]);

const ALL_MANAGED_SHAPE_TYPES = new Set([
  ...CUSTOM_BLOCK_SHAPE_TYPES,
  ...NATIVE_TLDRAW_SHAPE_TYPES,
]);

const GEOMETRY_DEBOUNCE_MS = 500;
const CONTENT_DEBOUNCE_MS = 800;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getBlockId(shape: TLShape): string | undefined {
  return (shape.meta as Record<string, unknown>)?.blockId as string | undefined;
}

function geometryChanged(prev: TLShape, next: TLShape): boolean {
  const pp = prev.props as Record<string, number>;
  const np = next.props as Record<string, number>;
  return (
    prev.x !== next.x || prev.y !== next.y || pp.w !== np.w || pp.h !== np.h
  );
}

function contentChanged(prev: TLShape, next: TLShape): boolean {
  const pp = prev.props as Record<string, unknown>;
  const np = next.props as Record<string, unknown>;
  for (const key of Object.keys(np)) {
    if (key === "w" || key === "h") continue;
    if (JSON.stringify(pp[key]) !== JSON.stringify(np[key])) return true;
  }
  return false;
}

function nativeShapeChanged(prev: TLShape, next: TLShape): boolean {
  return (
    prev.x !== next.x ||
    prev.y !== next.y ||
    prev.rotation !== next.rotation ||
    prev.opacity !== next.opacity ||
    prev.isLocked !== next.isLocked ||
    JSON.stringify(prev.props) !== JSON.stringify(next.props)
  );
}

// ── Asset helpers (for tldraw image / video shapes) ───────────────────────────

/**
 * Return the tldraw asset referenced by a shape's `assetId` prop, if any.
 * The returned object is ready to store in `TldrawShapeContent.asset`.
 */
function getShapeAsset(
  editor: Editor,
  shape: TLShape,
): TldrawAsset | undefined {
  const assetId = (shape.props as Record<string, unknown>).assetId as
    string | undefined;
  if (!assetId) return undefined;
  const asset = editor.getAsset(assetId as never) as
    Record<string, unknown> | undefined;
  if (!asset) return undefined;
  return {
    id: asset.id as string,
    type: asset.type as string,
    props: asset.props as Record<string, unknown>,
  };
}

function getShapeArrowBindings(
  editor: Editor,
  shape: TLShape,
): TldrawArrowBinding[] | undefined {
  if (shape.type !== "arrow") return undefined;
  const bindings = getArrowBindings(editor, shape as TLArrowShape);
  return [bindings.start, bindings.end]
    .filter((binding): binding is NonNullable<typeof binding> =>
      Boolean(binding),
    )
    .map((binding) => {
      const target = editor.getShape(binding.toId);
      const targetBlockId = target ? getBlockId(target) : undefined;
      return {
        terminal: binding.props.terminal,
        ...(targetBlockId
          ? { target_block_id: targetBlockId }
          : { target_shape_id: binding.toId }),
        normalized_anchor: binding.props.normalizedAnchor,
        is_exact: binding.props.isExact,
        is_precise: binding.props.isPrecise,
        snap: binding.props.snap,
      };
    });
}

/**
 * If a shape's asset has a `data:` src (freshly uploaded via tldraw's media
 * picker), upload it to Cloudinary and replace the src with the permanent URL.
 * After this resolves, `getShapeAsset()` will return the updated asset.
 */
async function uploadAssetIfNeeded(
  editor: Editor,
  shape: TLShape,
): Promise<void> {
  const assetId = (shape.props as Record<string, unknown>).assetId as
    string | undefined;
  if (!assetId) return;
  const asset = editor.getAsset(assetId as never);
  if (!asset) return;
  const assetRecord = asset as Record<string, unknown>;
  const props = assetRecord.props as Record<string, unknown>;
  const src = props.src as string | undefined;
  if (!src || !src.startsWith("data:")) return;

  const mimeType = (props.mimeType as string | null) ?? "image/jpeg";
  const filename = (props.name as string | null) ?? "upload";
  const blob = await fetch(src).then((r) => r.blob());
  const file = new File([blob], filename, { type: mimeType });

  try {
    const { url } = await uploadFileApi(file);
    editor.store.put([
      {
        ...assetRecord,
        props: { ...props, src: url },
      } as never,
    ]);
  } catch (err) {
    console.error("Failed to upload tldraw media asset:", err);
    // Continue with the data: URL as fallback — shape still renders locally.
  }
}

// ── Public: explicit save-all ─────────────────────────────────────────────────

/**
 * Immediately persist every managed shape on the canvas (bypasses debounce).
 * Used by the explicit Save button.
 */
export async function saveAll(editor: Editor): Promise<void> {
  const shapes = editor
    .getCurrentPageShapes()
    .filter((s) => ALL_MANAGED_SHAPE_TYPES.has(s.type) && getBlockId(s));
  await Promise.all(
    shapes.map((shape) => {
      const blockId = getBlockId(shape)!;
      if (NATIVE_TLDRAW_SHAPE_TYPES.has(shape.type)) {
        return patchBlock(blockId, {
          position: { x: shape.x, y: shape.y },
          content: shapeToTldrawContent(
            shape,
            getShapeAsset(editor, shape),
            getShapeArrowBindings(editor, shape),
          ),
        });
      }
      const props = shape.props as Record<string, unknown>;
      const content = shapePropsToContent(shape.type, props);
      return patchBlock(blockId, {
        position: { x: shape.x, y: shape.y },
        size: {
          width: (props.w as number) ?? 0,
          height: (props.h as number) ?? 0,
        },
        ...(content ? { content } : {}),
      });
    }),
  );
}

// ── Public: register all persistence handlers ─────────────────────────────────

/**
 * Attach shape-change, shape-create, and shape-delete handlers to the editor.
 * Returns a cleanup function — call it on component unmount.
 */
export function registerShapePersist(
  editor: Editor,
  canvasId: string,
): () => void {
  // Dirty sets for custom block shapes
  const dirtyGeometry = new Set<string>();
  const dirtyContent = new Set<string>();
  // Dirty set for native tldraw shapes (position + full state in one pass)
  const dirtyNative = new Set<string>();

  let geoTimer: ReturnType<typeof setTimeout> | null = null;
  let contentTimer: ReturnType<typeof setTimeout> | null = null;
  let nativeTimer: ReturnType<typeof setTimeout> | null = null;

  // ── Flush helpers ───────────────────────────────────────────────────────────

  const flushGeometry = () => {
    for (const id of dirtyGeometry) {
      const shape = editor.getShape(id as never);
      if (!shape) continue;
      const blockId = getBlockId(shape);
      if (!blockId) continue;
      const p = shape.props as Record<string, number>;
      void patchBlock(blockId, {
        position: { x: shape.x, y: shape.y },
        size: { width: p.w ?? 0, height: p.h ?? 0 },
      });
    }
    dirtyGeometry.clear();
  };

  const flushContent = () => {
    for (const id of dirtyContent) {
      const shape = editor.getShape(id as never);
      if (!shape) continue;
      const blockId = getBlockId(shape);
      if (!blockId) continue;
      const content = shapePropsToContent(
        shape.type,
        shape.props as Record<string, unknown>,
      );
      if (content) void patchBlock(blockId, { content });
    }
    dirtyContent.clear();
  };

  const flushNative = () => {
    for (const id of dirtyNative) {
      const shape = editor.getShape(id as never);
      if (!shape) continue;
      const blockId = getBlockId(shape);
      if (!blockId) continue;
      void patchBlock(blockId, {
        position: { x: shape.x, y: shape.y },
        content: shapeToTldrawContent(
          shape,
          getShapeAsset(editor, shape),
          getShapeArrowBindings(editor, shape),
        ),
      });
    }
    dirtyNative.clear();
  };

  // ── Change handler ──────────────────────────────────────────────────────────

  const disposeChange = editor.sideEffects.registerAfterChangeHandler(
    "shape",
    (prev, next) => {
      if (!ALL_MANAGED_SHAPE_TYPES.has(next.type)) return;
      const id = next.id;

      if (NATIVE_TLDRAW_SHAPE_TYPES.has(next.type)) {
        if (!nativeShapeChanged(prev, next)) return;
        dirtyNative.add(id);
        if (nativeTimer) clearTimeout(nativeTimer);
        nativeTimer = setTimeout(flushNative, CONTENT_DEBOUNCE_MS);
      } else {
        if (geometryChanged(prev, next)) {
          dirtyGeometry.add(id);
          if (geoTimer) clearTimeout(geoTimer);
          geoTimer = setTimeout(flushGeometry, GEOMETRY_DEBOUNCE_MS);
        }
        if (contentChanged(prev, next)) {
          dirtyContent.add(id);
          if (contentTimer) clearTimeout(contentTimer);
          contentTimer = setTimeout(flushContent, CONTENT_DEBOUNCE_MS);
        }
      }
    },
  );

  // ── Create handler ──────────────────────────────────────────────────────────
  // Fires for ALL shape creations, including shapes loaded from the backend.
  // Shapes from the backend already have meta.blockId set via blockToShape(),
  // so they are skipped. Only user-created shapes without a blockId are handled.

  const disposeCreate = editor.sideEffects.registerAfterCreateHandler(
    "shape",
    (shape) => {
      if (getBlockId(shape)) return;

      const isEmbed = shape.type === "embed";
      const isIcon = (shape.type as string) === "icon-block";
      const isNative = NATIVE_TLDRAW_SHAPE_TYPES.has(shape.type);
      if (!isEmbed && !isIcon && !isNative) return;

      const props = shape.props as Record<string, unknown>;

      if (isEmbed || isIcon) {
        const content = shapePropsToContent(shape.type, props);
        if (!content) return;
        if (isEmbed && !props.url) return;
        void (async () => {
          try {
            const block = await createBlock(canvasId, {
              type: content.type,
              source:
                ((shape.meta as Record<string, unknown>).source as
                  "user" | "ai_generated") ?? "user",
              content,
              position: { x: shape.x, y: shape.y },
              size: {
                width: (props.w as number) ?? (isIcon ? 96 : 400),
                height: (props.h as number) ?? (isIcon ? 112 : 300),
              },
            });
            editor.updateShape({
              id: shape.id,
              type: shape.type,
              meta: {
                blockId: block.id,
                canvasId: block.canvas_id,
                source: block.source,
                kind: block.type,
                createdAt: block.created_at,
              },
            } as never);
          } catch (err) {
            console.error(`Failed to save ${shape.type} block:`, err);
          }
        })();
      } else {
        // Native tldraw shape (geo, draw, arrow, text, note, image, video, …)
        void (async () => {
          try {
            // Upload data: URLs to Cloudinary before persisting so the DB
            // stores a permanent URL instead of a base64 blob.
            await uploadAssetIfNeeded(editor, shape as TLShape);

            const block = await createBlock(canvasId, {
              type: "tldraw_shape",
              source: "user",
              content: shapeToTldrawContent(
                shape as TLShape,
                getShapeAsset(editor, shape as TLShape),
                getShapeArrowBindings(editor, shape as TLShape),
              ),
              position: { x: shape.x, y: shape.y },
              size: { width: 0, height: 0 },
            });
            editor.updateShape({
              id: shape.id,
              type: shape.type,
              meta: {
                blockId: block.id,
                canvasId: block.canvas_id,
                source: "user",
                kind: "tldraw_shape",
                createdAt: block.created_at,
              },
            });
            // The shape may have been modified while createBlock was in flight
            // (e.g. user still drawing). Save the latest state immediately.
            const latest = editor.getShape(shape.id as never);
            if (latest) {
              void patchBlock(block.id, {
                position: { x: latest.x, y: latest.y },
                content: shapeToTldrawContent(
                  latest,
                  getShapeAsset(editor, latest),
                  getShapeArrowBindings(editor, latest),
                ),
              });
            }

            if (shape.type === "arrow") {
              setTimeout(() => {
                const latestArrow = editor.getShape(shape.id as never);
                if (!latestArrow) return;
                void patchBlock(block.id, {
                  position: { x: latestArrow.x, y: latestArrow.y },
                  content: shapeToTldrawContent(
                    latestArrow,
                    getShapeAsset(editor, latestArrow),
                    getShapeArrowBindings(editor, latestArrow),
                  ),
                });
              }, CONTENT_DEBOUNCE_MS);
            }
          } catch (err) {
            console.error("Failed to save tldraw shape:", err);
          }
        })();
      }
    },
  );

  // ── Delete handler ──────────────────────────────────────────────────────────

  const disposeDelete = editor.sideEffects.registerAfterDeleteHandler(
    "shape",
    (shape) => {
      if (!ALL_MANAGED_SHAPE_TYPES.has(shape.type)) return;
      const blockId = getBlockId(shape);
      if (!blockId) return;
      dirtyGeometry.delete(shape.id);
      dirtyContent.delete(shape.id);
      dirtyNative.delete(shape.id);
      void deleteBlock(blockId);
    },
  );

  return () => {
    if (geoTimer) clearTimeout(geoTimer);
    if (contentTimer) clearTimeout(contentTimer);
    if (nativeTimer) clearTimeout(nativeTimer);
    disposeChange();
    disposeCreate();
    disposeDelete();
  };
}
