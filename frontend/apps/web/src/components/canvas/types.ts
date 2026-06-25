/**
 * Canvas-agnostic shared types, used by the chat panel and the canvas
 * orchestrator. tldraw-specific types live alongside the shapes that own them.
 */

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

/**
 * A canvas block surfaced to the chat as an attachment. We keep a lightweight
 * summary rather than the block content — the canvas owns the actual content.
 */
export type CanvasAttachment = {
  /** tldraw shape id of the block this attachment came from. */
  shapeId: string;
  /** Backend block id, mirrored into the shape's `meta`. */
  blockId: string;
  name: string;
  kind: "text" | "pdf" | "image" | "video" | "diagram" | "quiz" | "flashcard_set";
};

export type DroppedFileKind = "image" | "text" | "pdf";
