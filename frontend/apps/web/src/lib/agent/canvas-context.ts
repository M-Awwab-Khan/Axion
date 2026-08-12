import {
  Box,
  FileHelpers,
  getArrowBindings,
  renderPlaintextFromRichText,
  type Editor,
  type TLArrowShape,
  type TLShape,
} from "tldraw";

import type {
  AgentHistoryItem,
  AgentLint,
  AgentPromptRequest,
  AgentShapeSummary,
  AgentTodoItem,
  AgentViewport,
  CanvasSelectionItem,
} from "@/types/agent";
import { getIconById } from "@/lib/icons/icon-catalog";

const TEXT_PREVIEW_MAX_LENGTH = 120;

/** Shapes whose `props.richText` is meaningful enough to summarize for the agent. */
const RICH_TEXT_SHAPE_TYPES = new Set(["geo", "text", "note"]);

function extractTextPreview(
  editor: Editor,
  shape: TLShape,
): string | undefined {
  if (!RICH_TEXT_SHAPE_TYPES.has(shape.type)) return undefined;
  const richText = (shape.props as Record<string, unknown>).richText;
  if (!richText) return undefined;
  try {
    const text = renderPlaintextFromRichText(editor, richText as never).trim();
    if (!text) return undefined;
    return text.length > TEXT_PREVIEW_MAX_LENGTH
      ? `${text.slice(0, TEXT_PREVIEW_MAX_LENGTH)}…`
      : text;
  } catch {
    return undefined;
  }
}

/**
 * Build a lightweight summary of the current canvas for the diagram agent's
 * context window. Distinct from `shapeToTldrawContent` in `lib/block-to-shape.ts`
 * (which serves the block-persistence round trip) — this is a much smaller
 * projection meant only to ground the LLM's references to existing shapes.
 */
export function serializeShapesForAgent(
  editor: Editor,
  maxShapes = 60,
  selectedIds: string[] = [],
): AgentShapeSummary[] {
  const shapes = editor.getCurrentPageShapes();
  const selectedSet = new Set(selectedIds);
  const selected = shapes.filter((shape) => selectedSet.has(shape.id));
  const remaining = shapes.filter((shape) => !selectedSet.has(shape.id));
  const prioritized = [
    ...selected,
    ...remaining.slice(-Math.max(0, maxShapes - selected.length)),
  ];

  return prioritized.map((shape) => {
    const props = shape.props as Record<string, unknown>;
    if ((shape.type as string) === "icon-block") {
      const iconId = props.icon_id as string | undefined;
      const icon = iconId ? getIconById(iconId) : undefined;
      return {
        id: shape.id,
        type: "icon",
        x: shape.x,
        y: shape.y,
        ...(typeof props.w === "number" ? { w: props.w } : {}),
        ...(typeof props.h === "number" ? { h: props.h } : {}),
        ...(iconId ? { icon_id: iconId } : {}),
        ...(typeof props.label === "string" && props.label
          ? { label: props.label }
          : {}),
        ...(icon ? { category: icon.category } : {}),
        ...(typeof props.color === "string" ? { color: props.color } : {}),
      };
    }
    const text = extractTextPreview(editor, shape);
    return {
      id: shape.id,
      type: shape.type,
      x: shape.x,
      y: shape.y,
      ...(typeof props.w === "number" ? { w: props.w } : {}),
      ...(typeof props.h === "number" ? { h: props.h } : {}),
      ...(typeof props.color === "string" ? { color: props.color } : {}),
      ...(typeof props.bend === "number" ? { bend: props.bend } : {}),
      ...(text ? { text } : {}),
    };
  });
}

export function serializeViewportForAgent(editor: Editor): AgentViewport {
  const bounds = editor.getViewportPageBounds();
  return { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h };
}

export function serializeSelectionManifest(
  editor: Editor,
): CanvasSelectionItem[] {
  return Array.from(editor.getSelectedShapeIds())
    .flatMap((shapeId, order) => {
      const shape = editor.getShape(shapeId);
      const bounds = shape && editor.getShapePageBounds(shape);
      if (!shape || !bounds) return [];
      const meta = shape.meta as Record<string, unknown>;
      return [
        {
          shape_id: shape.id,
          ...(typeof meta.blockId === "string"
            ? { block_id: meta.blockId }
            : {}),
          client_kind: typeof meta.kind === "string" ? meta.kind : shape.type,
          bounds: { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h },
          order,
        },
      ];
    })
    .slice(0, 12);
}

export function detectAgentLints(editor: Editor): AgentLint[] {
  const shapes = editor.getCurrentPageShapes();
  const lints: AgentLint[] = [];

  for (const shape of shapes) {
    const props = shape.props as Record<string, unknown>;
    if (typeof props.growY === "number" && props.growY > 5) {
      lints.push({
        type: "text-overflow",
        shape_ids: [shape.id],
        message: "Text appears to exceed the shape bounds.",
      });
    }
  }

  for (const shape of shapes) {
    if (shape.type !== "arrow") continue;
    const bindings = getArrowBindings(editor, shape as TLArrowShape);
    if (!bindings.start || !bindings.end) {
      lints.push({
        type: "unbound-arrow",
        shape_ids: [shape.id],
        message: "Arrow is missing a start or end binding.",
      });
    }
  }

  for (let i = 0; i < shapes.length; i++) {
    const a = editor.getShapePageBounds(shapes[i]);
    if (!a) continue;
    for (let j = i + 1; j < shapes.length; j++) {
      const b = editor.getShapePageBounds(shapes[j]);
      if (!b) continue;
      if (Box.Collides(a, b)) {
        lints.push({
          type: "overlap",
          shape_ids: [shapes[i].id, shapes[j].id],
          message: "Shape bounds overlap.",
        });
      }
    }
  }

  return lints.slice(0, 20);
}

export async function captureAgentScreenshot(
  editor: Editor,
): Promise<string | undefined> {
  const bounds = editor.getViewportPageBounds();
  const shapes = editor.getCurrentPageShapesSorted().filter((shape) => {
    if (isUnsafeForScreenshotExport(shape)) return false;
    const shapeBounds = editor.getShapeMaskedPageBounds(shape);
    return shapeBounds ? Box.Collides(bounds, shapeBounds) : false;
  });
  if (shapes.length === 0) return undefined;

  try {
    const result = await editor.toImage(shapes, {
      format: "jpeg",
      background: true,
      bounds,
      padding: 0,
      pixelRatio: 1,
      scale: 1,
    });
    return await FileHelpers.blobToDataUrl(result.blob);
  } catch (err) {
    console.warn("Failed to capture agent screenshot", err);
    return undefined;
  }
}

function isUnsafeForScreenshotExport(shape: TLShape): boolean {
  // Browser canvas export is blocked once it has drawn cross-origin media.
  // Video blocks commonly use Cloudinary URLs, so omit them from agent
  // screenshots instead of letting one video poison all later prompts.
  return (shape.type as string) === "video-block" || shape.type === "video";
}

export async function buildAgentPromptRequest(
  editor: Editor,
  message: string,
  history: AgentHistoryItem[],
  todos: AgentTodoItem[],
  documentIds: string[] = [],
  options: { review?: boolean; editableShapeIds?: string[]; screenshot?: string } = {},
): Promise<AgentPromptRequest> {
  const selection = serializeSelectionManifest(editor);
  return {
    message,
    history,
    shapes: serializeShapesForAgent(
      editor,
      60,
      selection.map((item) => item.shape_id),
    ),
    todos,
    viewport: serializeViewportForAgent(editor),
    context: {
      selection,
      canvas_shape_ids: Array.from(editor.getCurrentPageShapeIds()).slice(
        0,
        48,
      ),
    },
    editable_shape_ids: options.editableShapeIds ?? [],
    lints: detectAgentLints(editor),
    screenshot: options.screenshot,
    review: options.review ?? false,
    document_ids: documentIds,
  };
}
