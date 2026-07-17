/**
 * Wire types for the canvas agent (`POST /canvases/{id}/agent/prompt`).
 * Mirrors `backend/app/schemas/agent.py` field-for-field — snake_case
 * preserved on purpose, no camelCase transform layer.
 */

import type { CreateBlockInput } from "@/lib/canvas-store";
import type { VideoJob } from "@/lib/api/video-jobs";
import type { CanvasBlock } from "@/types/blocks";

export type AgentShapeType = "geo" | "arrow" | "text" | "note" | "icon";

export type AgentGeoKind =
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "triangle"
  | "cloud"
  | "hexagon"
  | "oval";

export type AgentAlignment =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "center-horizontal"
  | "center-vertical";

export type AgentDirection = "horizontal" | "vertical";

export type AgentReorderOp = "to_front" | "to_back" | "forward" | "backward";

// ── Single-shape actions ────────────────────────────────────────────────────

export type CreateShapeAction = {
  action: "create";
  shape_id: string;
  shape_type: AgentShapeType;
  // Required unless this is an arrow with both from_shape_id and to_shape_id
  // set — a fully-bound arrow's position comes from the binding, not x/y.
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  text?: string;
  color?: string;
  fill?: string;
  geo?: AgentGeoKind;
  bend?: number;
  icon_id?: string;
  label?: string;
  background?: string;
  from_shape_id?: string;
  to_shape_id?: string;
};

export type UpdateShapeAction = {
  action: "update";
  shape_id: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  text?: string;
  color?: string;
  bend?: number;
  icon_id?: string;
  label?: string;
  category?: string;
};

export type MoveShapeAction = {
  action: "move";
  shape_id: string;
  x: number;
  y: number;
};

export type DeleteShapeAction = {
  action: "delete";
  shape_id: string;
};

export type Citation = {
  document_id: string;
  filename: string;
  page_start?: number | null;
  page_end?: number | null;
  heading_path?: string | null;
};

export type MessageAction = {
  action: "message";
  text: string;
  follow_ups?: string[];
  citations?: Citation[];
};

// ── Batch actions (operate on multiple shapes at once) ──────────────────────

export type RotateAction = {
  action: "rotate";
  shape_ids: string[];
  radians: number;
};

export type ResizeAction = {
  action: "resize";
  shape_ids: string[];
  scale: number;
};

export type AlignAction = {
  action: "align";
  shape_ids: string[];
  alignment: AgentAlignment;
};

export type DistributeAction = {
  action: "distribute";
  shape_ids: string[];
  direction: AgentDirection;
};

export type StackAction = {
  action: "stack";
  shape_ids: string[];
  direction: AgentDirection;
  gap?: number;
};

export type ReorderAction = {
  action: "reorder";
  shape_ids: string[];
  operation: AgentReorderOp;
};

export type AgentAction =
  | CreateShapeAction
  | UpdateShapeAction
  | MoveShapeAction
  | DeleteShapeAction
  | MessageAction
  | RotateAction
  | ResizeAction
  | AlignAction
  | DistributeAction
  | StackAction
  | ReorderAction;

// ── Request / context types ─────────────────────────────────────────────────

export type AgentShapeSummary = {
  id: string;
  type: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  text?: string;
  color?: string;
  bend?: number;
};

export type AgentHistoryItem = {
  role: "user" | "assistant";
  text: string;
};

export type AgentPromptRequest = {
  message: string;
  shapes: AgentShapeSummary[];
  history: AgentHistoryItem[];
  todos?: AgentTodoItem[];
  viewport?: AgentViewport;
  context: CanvasContextRequest;
  editable_shape_ids?: string[];
  lints?: AgentLint[];
  screenshot?: string;
  review?: boolean;
  document_ids?: string[];
};

export type CanvasSelectionItem = {
  shape_id: string;
  block_id?: string;
  client_kind: string;
  bounds: { x: number; y: number; w: number; h: number };
  order: number;
};

export type CanvasContextRequest = {
  selection: CanvasSelectionItem[];
  canvas_shape_ids: string[];
};

export type AgentTodoStatus = "todo" | "in-progress" | "done";

export type AgentTodoItem = {
  id: string;
  text: string;
  status: AgentTodoStatus;
};

export type AgentViewport = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type AgentLint = {
  type: string;
  shape_ids: string[];
  message?: string;
};

export type AgentStatusEvent = { event: "status"; data: { text: string } };
export type AgentTodoEvent = { event: "todo"; data: AgentTodoItem };
export type AgentActionEvent = { event: "action"; data: AgentAction };
export type AgentBlockEvent = {
  event: "block";
  data: CreateBlockInput & {
    source_shape_id?: string;
    replaces_block_id?: string;
    replacement_mode?: "replace";
    replacement_claim?: string;
  };
};
export type AgentVideoJobEvent = {
  event: "video_job";
  data: { job: VideoJob; block: CanvasBlock };
};
export type AgentReviewRequestEvent = {
  event: "review_request";
  data: { reason: string; message: string; viewport?: AgentViewport | null };
};
export type AgentReviewDoneEvent = { event: "review_done"; data: { message?: string } };
export type AgentErrorEvent = { event: "error"; data: { message: string } };
export type AgentDoneEvent = { event: "done"; data: Record<string, never> };

export type AgentStreamEvent =
  | AgentStatusEvent
  | AgentTodoEvent
  | AgentActionEvent
  | AgentBlockEvent
  | AgentVideoJobEvent
  | AgentReviewRequestEvent
  | AgentReviewDoneEvent
  | AgentErrorEvent
  | AgentDoneEvent;
