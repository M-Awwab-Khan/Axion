import { apiFetch } from "./client";
import type { CanvasBlock } from "@/types/blocks";

export type VideoJobStatus =
  | "queued"
  | "starting"
  | "planning"
  | "loading_skills"
  | "narrating"
  | "aligning"
  | "writing_code"
  | "rendering"
  | "assembling"
  | "uploading"
  | "completed"
  | "failed";

export type VideoJob = {
  id: string;
  canvas_id: string;
  block_id: string;
  status: VideoJobStatus;
  message?: string | null;
  progress: number;
  video_url?: string | null;
  title?: string | null;
  duration_seconds?: number | null;
  error?: string | null;
  block?: CanvasBlock | null;
  created_at: string;
  updated_at: string;
};

export function getVideoJob(jobId: string): Promise<VideoJob> {
  return apiFetch(`/video-jobs/${jobId}`);
}
