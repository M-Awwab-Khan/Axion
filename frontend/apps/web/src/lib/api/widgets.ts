import { apiFetch } from "./client";

export type WidgetDocumentUrl = { url: string; expires_at: string };

export function createWidgetDocumentUrl(
  widgetId: string,
): Promise<WidgetDocumentUrl> {
  return apiFetch(`/widgets/${widgetId}/document-url`, { method: "POST" });
}

export function getWidgetStorage(
  widgetId: string,
  key: string,
): Promise<{ value: string | null }> {
  return apiFetch(`/widgets/${widgetId}/storage/${encodeURIComponent(key)}`);
}

export function setWidgetStorage(
  widgetId: string,
  key: string,
  value: string,
): Promise<{ value: string }> {
  return apiFetch(`/widgets/${widgetId}/storage/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify({ value }),
  });
}
