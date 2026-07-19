import { apiFetch } from "./client";
import type {
  BlockContent,
  BlockSource,
  BlockType,
  CanvasBlock,
} from "@/types/blocks";

export type CreateBlockInput = {
  type: BlockType;
  source: BlockSource;
  content: BlockContent;
  position: { x: number; y: number };
  size: { width: number; height: number };
  replacement_claim?: string;
};

export type BlockPatch = {
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  content?: BlockContent;
};

export function loadBlocksApi(canvasId: string): Promise<CanvasBlock[]> {
  return apiFetch(`/canvases/${canvasId}/blocks`);
}

export function createBlockApi(
  canvasId: string,
  input: CreateBlockInput,
): Promise<CanvasBlock> {
  return apiFetch(`/canvases/${canvasId}/blocks`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function patchBlockApi(
  blockId: string,
  patch: BlockPatch,
): Promise<CanvasBlock> {
  return apiFetch(`/blocks/${blockId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteBlockApi(blockId: string): Promise<void> {
  return apiFetch(`/blocks/${blockId}`, { method: "DELETE" });
}
