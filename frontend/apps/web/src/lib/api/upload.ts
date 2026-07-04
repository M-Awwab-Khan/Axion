import { apiFetchMultipart } from "./client";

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
