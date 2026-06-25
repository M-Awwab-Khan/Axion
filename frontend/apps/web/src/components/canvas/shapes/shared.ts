import { T } from "tldraw";

/**
 * Shared schema + helpers for content-block shapes.
 *
 * Every content block on this canvas is a rectangular, resizable,
 * non-rotatable box, so each shape util extends `BaseBoxShapeUtil`. The fields
 * below are reused across the per-type prop schemas.
 */

/** Common metadata stored on every block shape's `meta` field. */
export const blockMetaProps = {
  blockId: T.string,
  name: T.string,
  kind: T.string,
} as const;

/** Default `meta` values — real values are set at creation time. */
export function defaultBlockMeta(kind: string) {
  return {
    blockId: "",
    name: "",
    kind,
  };
}

/**
 * Stop the editor from rendering rotate handles for content blocks. Rotated
 * PDFs/videos/quizzes make no product sense, so this is overridden on every
 * shape util as `hideRotateHandle: () => true`.
 */
export const noRotate = () => true;
