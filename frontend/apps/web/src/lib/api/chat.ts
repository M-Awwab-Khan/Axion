import { apiFetch } from "./client";
import type { Citation } from "@/types/agent";

export type PersistedChatSession = {
  id: string;
  canvas_id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export type PersistedChatMessage = {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  follow_ups?: string[];
  citations?: Citation[];
  created_at: string;
};

export const listChatSessions = (canvasId: string) =>
  apiFetch<PersistedChatSession[]>(`/canvases/${canvasId}/chat-sessions`);
export const createChatSession = (canvasId: string, title = "New chat") =>
  apiFetch<PersistedChatSession>(`/canvases/${canvasId}/chat-sessions`, {
    method: "POST",
    body: JSON.stringify({ title }),
  });
export const patchChatSession = (id: string, title: string) =>
  apiFetch<PersistedChatSession>(`/chat-sessions/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
export const deleteChatSession = (id: string) =>
  apiFetch<void>(`/chat-sessions/${id}`, { method: "DELETE" });
export const listChatMessages = (id: string) =>
  apiFetch<PersistedChatMessage[]>(`/chat-sessions/${id}/messages`);
export const createChatMessage = (
  id: string,
  body: Omit<PersistedChatMessage, "id" | "session_id" | "created_at">,
) =>
  apiFetch<PersistedChatMessage>(`/chat-sessions/${id}/messages`, {
    method: "POST",
    body: JSON.stringify(body),
  });
