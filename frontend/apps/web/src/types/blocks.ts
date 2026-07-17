/**
 * Block data model — the discriminated union describing every kind of content
 * block that can live on the learning canvas.
 *
 * This mirrors the backend `canvas_blocks` table's `content` JSONB column
 * (see docs/learning_canvas_requirements.md §6.1). The shared envelope fields
 * (`block_id`, `canvas_id`, `source`, `created_at`) live in tldraw's shape
 * `meta` field rather than in `props`, so each `BlockContent` variant carries
 * only type-specific payload.
 */

export type BlockType =
  | "text"
  | "pdf"
  | "image"
  | "video"
  | "diagram"
  | "visualizer"
  | "quiz"
  | "flashcard_set"
  | "embed"
  | "icon"
  | "tldraw_shape";

export type BlockSource = "user" | "ai_generated";

/** Envelope fields shared by every block; stored in shape `meta`. */
export type BlockMeta = {
  block_id: string;
  canvas_id: string;
  source: BlockSource;
  created_at: string;
};

export interface BaseBlockContent {
  type: BlockType;
}

export interface TextBlockContent extends BaseBlockContent {
  type: "text";
  text: string;
}

export interface PdfBlockContent extends BaseBlockContent {
  type: "pdf";
  file_url: string;
  filename: string;
}

export interface ImageBlockContent extends BaseBlockContent {
  type: "image";
  image_url: string;
  alt_text?: string;
}

export interface VideoBlockContent extends BaseBlockContent {
  type: "video";
  video_url: string;
  title: string;
  duration_seconds?: number;
}

export interface DiagramBlockContent extends BaseBlockContent {
  type: "diagram";
  format: "mermaid" | "svg";
  /** Mermaid syntax (format === "mermaid") or raw SVG markup (format === "svg"). */
  source_code: string;
}

export type VisualizerCategory =
  | "diagram"
  | "chart"
  | "interactive_sim"
  | "data_viz"
  | "game"
  | "mockup";

export interface VisualizerGeneration {
  prompt_version: string;
  classifier_model: string;
  generator_model: string;
  validation_status: "passed" | "fallback";
  retry_count: number;
  latency_ms: number;
  failure_reason?: string;
}

export interface VisualizerBlockContent extends BaseBlockContent {
  type: "visualizer";
  widget_id: string;
  html: string;
  category: VisualizerCategory;
  title: string;
  accessibility_summary: string;
  generation: VisualizerGeneration;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correct_index: number;
}

export interface QuizBlockContent extends BaseBlockContent {
  type: "quiz";
  questions: QuizQuestion[];
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface FlashcardSetBlockContent extends BaseBlockContent {
  type: "flashcard_set";
  cards: Flashcard[];
}

export interface EmbedBlockContent extends BaseBlockContent {
  type: "embed";
  url: string;
}

export interface IconBlockContent extends BaseBlockContent {
  type: "icon";
  icon_id: string;
  label?: string;
  color?: string;
  background?: string;
}

/** Minimal tldraw asset data needed to restore an image / video shape. */
export interface TldrawAsset {
  id: string;
  type: string;
  props: Record<string, unknown>;
}

export interface TldrawArrowBinding {
  terminal: "start" | "end";
  target_block_id?: string;
  target_shape_id?: string;
  normalized_anchor: { x: number; y: number };
  is_exact: boolean;
  is_precise: boolean;
  snap: "none" | "edge" | "center" | "edge-point";
}

/** Wraps any tldraw-native shape (geo, draw, arrow, text, note, etc.). */
export interface TldrawShapeContent extends BaseBlockContent {
  type: "tldraw_shape";
  tldraw_type: string;
  props: Record<string, unknown>;
  rotation: number;
  opacity: number;
  is_locked: boolean;
  /** Present for image / video shapes — carries the asset so it can be re-registered on restore. */
  asset?: TldrawAsset;
  /** Present for arrow shapes so bindings survive page reloads. */
  bindings?: TldrawArrowBinding[];
}

export type BlockContent =
  | TextBlockContent
  | PdfBlockContent
  | ImageBlockContent
  | VideoBlockContent
  | DiagramBlockContent
  | VisualizerBlockContent
  | QuizBlockContent
  | FlashcardSetBlockContent
  | EmbedBlockContent
  | IconBlockContent
  | TldrawShapeContent;

/** A content block plus its geometry + envelope, as served by the backend. */
export interface CanvasBlock {
  id: string;
  canvas_id: string;
  type: BlockType;
  source: BlockSource;
  content: BlockContent;
  position: { x: number; y: number };
  size: { width: number; height: number };
  created_at: string;
  updated_at: string;
  replaces_block_id?: string;
}
