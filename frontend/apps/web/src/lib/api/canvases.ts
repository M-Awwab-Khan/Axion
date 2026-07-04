import { apiFetch } from "./client";

export type Canvas = {
  id: string;
  name: string;
  block_count: number;
  created_at: string;
  updated_at: string;
};

export function listCanvasesApi(): Promise<Canvas[]> {
  return apiFetch("/canvases");
}

export function createCanvasApi(name: string): Promise<Canvas> {
  return apiFetch("/canvases", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function renameCanvasApi(id: string, name: string): Promise<Canvas> {
  return apiFetch(`/canvases/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export function deleteCanvasApi(id: string): Promise<void> {
  return apiFetch(`/canvases/${id}`, { method: "DELETE" });
}
