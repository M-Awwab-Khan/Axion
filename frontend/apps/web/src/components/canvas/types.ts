/**
 * Canvas-agnostic shared types, used by the chat panel and the canvas
 * orchestrator. tldraw-specific types live alongside the shapes that own them.
 */

import type { Citation } from "@/types/agent";
import type { DocumentStatus } from "@/lib/api/documents";

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  followUps?: string[];
  /** Persisted on chat_messages.citations (JSONB) and reloaded with the
   * rest of chat history. */
  citations?: Citation[];
};

/** A document uploaded via the chat composer. `status` starts as the
 * frontend-only "uploading" while the POST /documents call is in flight,
 * then mirrors the backend's document_assets.status once known. */
export type LocalChatFile = {
  id: string;
  name: string;
  type: string;
  size: number;
  documentId?: string;
  status?: "uploading" | DocumentStatus;
  statusDetail?: string | null;
  errorMessage?: string | null;
  duplicate?: boolean;
};

export type ChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  localFiles: LocalChatFile[];
  /** document_assets ids currently attached to this chat session on the backend. */
  attachedDocumentIds: string[];
  /** False for a freshly-created local session with no backend row yet —
   * distinct from message-count heuristics so attaching a file before the
   * first message doesn't create a duplicate backend session on send. */
  persisted: boolean;
  updatedAt: number;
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
  kind:
    "text" | "pdf" | "image" | "video" | "diagram" | "quiz" | "flashcard_set";
};

export type DroppedFileKind = "image" | "text" | "pdf";
