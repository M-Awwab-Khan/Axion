"use client";

import { useValue } from "tldraw";
import type { Editor } from "tldraw";

import type { BlockType } from "@/types/blocks";
import type { CanvasAttachment } from "@/components/canvas/types";

/** Maps a selected shape to an attachment, using `meta` set at creation. */
function shapeToAttachment(shape: {
  id: string;
  meta: Record<string, unknown>;
}): CanvasAttachment | null {
  const meta = shape.meta as {
    blockId?: string;
    name?: string;
    kind?: BlockType;
  };
  if (!meta.blockId) return null;
  return {
    shapeId: String(shape.id),
    blockId: meta.blockId,
    name: meta.name ?? meta.blockId,
    kind: (meta.kind ?? "text") as CanvasAttachment["kind"],
  };
}

/**
 * Derives the chat's attachment chips from the current tldraw selection.
 * Uses tldraw's reactive `useValue` so chips update live as the selection
 * changes. Returns `[]` when nothing is selected.
 */
export function useSelectionAttachments(
  editor: Editor | null,
): CanvasAttachment[] {
  return useValue(
    "selection-attachments",
    () => {
      if (!editor) return [];
      return editor
        .getSelectedShapes()
        .map((s) => shapeToAttachment({ id: s.id, meta: s.meta }))
        .filter((a): a is CanvasAttachment => Boolean(a));
    },
    [editor],
  );
}
