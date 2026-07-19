import type { TLShape, TLShapePartial } from "tldraw";

import type {
  BlockContent,
  BlockType,
  CanvasBlock,
  TldrawArrowBinding,
  TldrawAsset,
  TldrawShapeContent,
} from "@/types/blocks";

import { BLOCK_TYPE_TO_SHAPE_TYPE } from "@/components/canvas/shapes";

/** tldraw shape ids must be prefixed; backend ids are not. */
export function blockShapeId(blockId: string): `shape:${string}` {
  return `shape:${blockId}`;
}

/**
 * Map a backend block's content to the props of the matching tldraw shape.
 * The `w`/`h` geometry props are included so shapes render at the saved size.
 */
function contentToProps(
  type: BlockType,
  content: BlockContent,
  size: { width: number; height: number },
): Record<string, unknown> {
  const w = size.width;
  const h = size.height;
  switch (content.type) {
    case "text":
      return { text: content.text, w, h };
    case "image":
      return {
        image_url: content.image_url,
        alt: content.alt_text ?? "",
        w,
        h,
      };
    case "video":
      return { video_url: content.video_url, title: content.title, w, h };
    case "pdf":
      return { file_url: content.file_url, filename: content.filename, w, h };
    case "diagram":
      return { format: content.format, source_code: content.source_code, w, h };
    case "visualizer":
      return {
        widget_id: content.widget_id,
        category: content.category,
        title: content.title,
        validation_status: content.generation.validation_status,
        w,
        h,
      };
    case "quiz":
      return { questions: content.questions, w, h };
    case "flashcard_set":
      return { cards: content.cards, w, h };
    case "embed":
      return { url: content.url, w, h };
    case "icon":
      return {
        icon_id: content.icon_id,
        label: content.label ?? "",
        color: content.color ?? "#25211b",
        background: content.background ?? "#ffffff",
        w,
        h,
      };
    case "tldraw_shape":
      // Props are stored verbatim for native tldraw shapes; size comes from props itself.
      return content.props;
    default: {
      const _exhaustive: never = content;
      void _exhaustive;
      return { w, h };
    }
  }
}

/**
 * Serialize a tldraw-native shape into a `TldrawShapeContent` block content.
 * Pass `asset` for image / video shapes so the pixel data survives a page reload.
 */
export function shapeToTldrawContent(
  shape: TLShape,
  asset?: TldrawAsset,
  bindings?: TldrawArrowBinding[],
): TldrawShapeContent {
  return {
    type: "tldraw_shape",
    tldraw_type: shape.type,
    props: shape.props as Record<string, unknown>,
    rotation: shape.rotation,
    opacity: shape.opacity,
    is_locked: shape.isLocked,
    ...(asset ? { asset } : {}),
    ...(bindings?.length ? { bindings } : {}),
  };
}

/**
 * Extract a tldraw asset from a block's content, if present.
 * Returns a store-compatible record that can be passed to `editor.store.put()`.
 */
export function extractBlockAsset(
  block: CanvasBlock,
): Record<string, unknown> | null {
  if (block.type !== "tldraw_shape") return null;
  const c = block.content as TldrawShapeContent;
  if (!c.asset) return null;
  return {
    id: c.asset.id,
    type: c.asset.type,
    typeName: "asset",
    props: c.asset.props,
    meta: {},
  };
}

export function extractBlockArrowBindings(
  block: CanvasBlock,
): TldrawArrowBinding[] {
  if (block.type !== "tldraw_shape") return [];
  const c = block.content as TldrawShapeContent;
  return c.tldraw_type === "arrow" ? (c.bindings ?? []) : [];
}

/**
 * Reconstruct block content from a tldraw shape's props.
 * This is the inverse of `contentToProps` — used when persisting edits back to
 * the backend.  Returns `null` for unrecognised shape types.
 */
export function shapePropsToContent(
  shapeType: string,
  props: Record<string, unknown>,
): BlockContent | null {
  switch (shapeType) {
    case "text-block":
      return { type: "text", text: (props.text as string) ?? "" };
    case "image-block":
      return {
        type: "image",
        image_url: props.image_url as string,
        alt_text: (props.alt as string) ?? undefined,
      };
    case "video-block":
      return {
        type: "video",
        video_url: props.video_url as string,
        title: (props.title as string) ?? "",
      };
    case "pdf-block":
      return {
        type: "pdf",
        file_url: props.file_url as string,
        filename: (props.filename as string) ?? "",
      };
    case "diagram-block":
      return {
        type: "diagram",
        format: props.format as "mermaid" | "svg",
        source_code: (props.source_code as string) ?? "",
      };
    case "visualizer-block":
      // Visualizer HTML is immutable and is never reconstructed from shape props.
      return null;
    case "quiz-block":
      return { type: "quiz", questions: (props.questions as []) ?? [] };
    case "flashcard-set-block":
      return { type: "flashcard_set", cards: (props.cards as []) ?? [] };
    case "embed":
      return { type: "embed", url: (props.url as string) ?? "" };
    case "icon-block":
      return {
        type: "icon",
        icon_id: (props.icon_id as string) ?? "general-box",
        label: (props.label as string) || undefined,
        color: (props.color as string) || undefined,
        background: (props.background as string) || undefined,
      };
    default:
      return null;
  }
}

/** A readable display name for a block — used in shape `meta.name`. */
export function blockDisplayName(block: CanvasBlock): string {
  const c = block.content;
  switch (c.type) {
    case "text":
      return c.text.slice(0, 40) || "Text note";
    case "image":
      return c.alt_text || "Image";
    case "video":
      return c.title || "Animation";
    case "pdf":
      return c.filename || "PDF";
    case "diagram":
      return c.format === "mermaid" ? "Mermaid diagram" : "Diagram";
    case "visualizer":
      return `${c.category.replace("_", " ")} · ${c.title}`;
    case "quiz":
      return `Quiz · ${c.questions.length}`;
    case "flashcard_set":
      return `Flashcards · ${c.cards.length}`;
    case "embed":
      return `Embed · ${c.url}`;
    case "icon":
      return c.label || c.icon_id;
    case "tldraw_shape":
      return c.tldraw_type;
  }
}

/**
 * Convert a backend `CanvasBlock` into a tldraw shape partial that can be
 * passed to `editor.createShape()`.
 */
export function blockToShape(block: CanvasBlock): TLShapePartial<TLShape> {
  // Native tldraw shapes store the actual shape type inside their content.
  if (block.type === "tldraw_shape") {
    const c = block.content as TldrawShapeContent;
    return {
      id: blockShapeId(block.id) as TLShape["id"],
      type: c.tldraw_type as TLShape["type"],
      x: block.position.x,
      y: block.position.y,
      rotation: c.rotation,
      opacity: c.opacity,
      isLocked: c.is_locked,
      meta: {
        blockId: block.id,
        canvasId: block.canvas_id,
        source: block.source,
        kind: "tldraw_shape",
        createdAt: block.created_at,
      },
      props: c.props,
    };
  }

  const shapeType = BLOCK_TYPE_TO_SHAPE_TYPE[block.type];
  return {
    id: blockShapeId(block.id) as TLShape["id"],
    type: shapeType as TLShape["type"],
    x: block.position.x,
    y: block.position.y,
    rotation: 0,
    isLocked: false,
    meta: {
      blockId: block.id,
      canvasId: block.canvas_id,
      source: block.source,
      kind: block.type,
      name: blockDisplayName(block),
      createdAt: block.created_at,
    },
    props: contentToProps(block.type, block.content, block.size),
  };
}
