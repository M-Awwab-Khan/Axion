import type { BlockType } from "@/types/blocks";
import type { DroppedFileKind } from "@/components/canvas/types";

/** Map a dropped file's MIME / extension to the block kind we should create. */
export function classifyDroppedFile(file: {
  type: string;
  name: string;
}): DroppedFileKind | null {
  if (file.type.startsWith("image/")) return "image";
  if (
    file.type.startsWith("text/") ||
    file.name.endsWith(".txt") ||
    file.name.endsWith(".md")
  ) {
    return "text";
  }
  if (file.name.endsWith(".pdf")) return "pdf";
  return null;
}

/** Maps a dropped-file kind to the canvas block type it becomes. */
export function droppedKindToBlockType(kind: DroppedFileKind): BlockType {
  switch (kind) {
    case "image":
      return "image";
    case "text":
      return "text";
    case "pdf":
      return "pdf";
  }
}

/** Read a small text file's contents (for text block content). */
export async function readFileText(file: File): Promise<string> {
  return file.text();
}
