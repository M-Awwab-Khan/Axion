import type { ShapeUtil } from "tldraw";

import type { BlockType } from "@/types/blocks";

import { DiagramBlockShapeUtil } from "./diagram-block-shape";
import { FlashcardSetBlockShapeUtil } from "./flashcard-set-block-shape";
import { IconBlockShapeUtil } from "./icon-block-shape";
import { ImageBlockShapeUtil } from "./image-block-shape";
import { PdfBlockShapeUtil } from "./pdf-block-shape";
import { QuizBlockShapeUtil } from "./quiz-block-shape";
import { TextBlockShapeUtil } from "./text-block-shape";
import { VideoBlockShapeUtil } from "./video-block-shape";
import { VisualizerBlockShapeUtil } from "./visualizer-block-shape";

/**
 * All custom content-block shape utils, registered with the `<Tldraw>` engine.
 * Order doesn't matter — tldraw dispatches by `static type`.
 */
export const customShapeUtils = [
  TextBlockShapeUtil,
  ImageBlockShapeUtil,
  VideoBlockShapeUtil,
  PdfBlockShapeUtil,
  DiagramBlockShapeUtil,
  VisualizerBlockShapeUtil,
  QuizBlockShapeUtil,
  FlashcardSetBlockShapeUtil,
  IconBlockShapeUtil,
] as const;

/** Maps a logical block type → the tldraw shape-type string we registered. */
export const BLOCK_TYPE_TO_SHAPE_TYPE: Record<BlockType, string> = {
  text: "text-block",
  image: "image-block",
  video: "video-block",
  pdf: "pdf-block",
  diagram: "diagram-block",
  visualizer: "visualizer-block",
  quiz: "quiz-block",
  flashcard_set: "flashcard-set-block",
  // tldraw built-ins — no custom ShapeUtil needed
  embed: "embed",
  icon: "icon-block",
  // placeholder; blockToShape handles tldraw_shape before reaching this map
  tldraw_shape: "tldraw_shape",
};

export type AnyBlockShapeUtil = (typeof customShapeUtils)[number];
export type BlockShapeUtilClass = typeof ShapeUtil;
