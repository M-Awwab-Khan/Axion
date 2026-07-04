import { renderPlaintextFromRichText, type Editor, type TLShape } from "tldraw";

import type { AgentShapeSummary } from "@/types/agent";

const TEXT_PREVIEW_MAX_LENGTH = 120;

/** Shapes whose `props.richText` is meaningful enough to summarize for the agent. */
const RICH_TEXT_SHAPE_TYPES = new Set(["geo", "text", "note"]);

function extractTextPreview(editor: Editor, shape: TLShape): string | undefined {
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
export function serializeShapesForAgent(editor: Editor, maxShapes = 60): AgentShapeSummary[] {
  const shapes = editor.getCurrentPageShapes();
  const selected = shapes.length > maxShapes ? shapes.slice(-maxShapes) : shapes;

  return selected.map((shape) => {
    const props = shape.props as Record<string, unknown>;
    const text = extractTextPreview(editor, shape);
    return {
      id: shape.id,
      type: shape.type,
      x: shape.x,
      y: shape.y,
      ...(typeof props.w === "number" ? { w: props.w } : {}),
      ...(typeof props.h === "number" ? { h: props.h } : {}),
      ...(text ? { text } : {}),
    };
  });
}
