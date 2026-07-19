import { apiFetch, apiFetchMultipart } from "./client";

export type DocumentStatus =
  | "uploaded"
  | "queued"
  | "parsing"
  | "chunking"
  | "embedding"
  | "summarizing"
  | "ready"
  | "failed";

export type DocumentAsset = {
  id: string;
  filename: string;
  byte_size: number;
  mime_type: string;
  storage_url: string;
  status: DocumentStatus;
  status_detail: string | null;
  error_message: string | null;
  page_count: number | null;
  created_at: string;
  updated_at: string;
};

export type DocumentUploadResponse = DocumentAsset & { duplicate: boolean };

export type ChatDocumentAttachment = {
  document: DocumentAsset;
  attached_at: string;
};

export const uploadDocumentApi = (file: File) => {
  const form = new FormData();
  form.append("file", file);
  return apiFetchMultipart<DocumentUploadResponse>("/documents", form);
};

export const getDocumentApi = (id: string) =>
  apiFetch<DocumentAsset>(`/documents/${id}`);

/** Full user-wide document library, newest first (backend default ordering). */
export const listDocumentsApi = () => apiFetch<DocumentAsset[]>("/documents");

export const deleteDocumentApi = (id: string) =>
  apiFetch<void>(`/documents/${id}`, { method: "DELETE" });

export const attachDocumentsApi = (sessionId: string, documentIds: string[]) =>
  apiFetch<ChatDocumentAttachment[]>(`/chat-sessions/${sessionId}/documents`, {
    method: "POST",
    body: JSON.stringify({ document_ids: documentIds }),
  });

export const listAttachedDocumentsApi = (sessionId: string) =>
  apiFetch<ChatDocumentAttachment[]>(`/chat-sessions/${sessionId}/documents`);

export const detachDocumentApi = (sessionId: string, documentId: string) =>
  apiFetch<void>(`/chat-sessions/${sessionId}/documents/${documentId}`, {
    method: "DELETE",
  });

/** Terminal document-worker statuses — polling stops at either. */
export const isTerminalDocumentStatus = (status: DocumentStatus) =>
  status === "ready" || status === "failed";
