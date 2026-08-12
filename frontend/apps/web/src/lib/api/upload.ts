import { apiFetch, apiFetchMultipart } from "./client";

export interface UploadResult {
  url: string;
  public_id: string;
  resource_type: string;
}

export async function uploadFileApi(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  return apiFetchMultipart<UploadResult>("/upload", form);
}

export async function uploadAgentScreenshot(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  return apiFetchMultipart<UploadResult>("/upload/agent-screenshot", form);
}

export async function deleteAgentScreenshot(publicId: string): Promise<void> {
  await apiFetch<void>(
    `/upload/agent-screenshot/${encodeURIComponent(publicId)}`,
    { method: "DELETE" },
  );
}
