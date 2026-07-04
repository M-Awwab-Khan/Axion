"use client";

import { useCallback, useState } from "react";
import type { Editor, TLShapeId } from "tldraw";

import { applyAgentAction, sanitizeAgentAction } from "@/lib/agent/apply-agent-action";
import { serializeShapesForAgent } from "@/lib/agent/canvas-context";
import { BACKEND_URL, getJwt } from "@/lib/api/client";
import type { AgentAction, AgentHistoryItem, AgentPromptRequest } from "@/types/agent";

export type UseDiagramAgentResult = {
  sendPrompt: (
    message: string,
    history: AgentHistoryItem[],
    onAssistantMessage: (text: string) => void,
  ) => Promise<void>;
  sending: boolean;
  lastError: string | null;
};

/** Parses one `data: {...}` SSE event body into an `AgentAction`, or `null`
 * for the terminal `done` sentinel / a blank keep-alive line. */
function parseSseEvent(rawEvent: string): AgentAction | null {
  const dataLine = rawEvent
    .split("\n")
    .find((line) => line.startsWith("data:"));
  if (!dataLine) return null;
  const json = dataLine.slice("data:".length).trim();
  if (!json || json === "{}") return null;
  return JSON.parse(json) as AgentAction;
}

/**
 * Drives the diagram agent: builds canvas context, POSTs the prompt to the
 * backend, reads the SSE action stream, and applies each action directly to
 * the live tldraw `Editor`. Persistence happens automatically afterwards via
 * `registerShapePersist`'s existing `editor.sideEffects` handlers — this hook
 * never talks to the block REST API itself.
 */
export function useDiagramAgent(editor: Editor | null, canvasId: string): UseDiagramAgentResult {
  const [sending, setSending] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const sendPrompt = useCallback(
    async (
      message: string,
      history: AgentHistoryItem[],
      onAssistantMessage: (text: string) => void,
    ) => {
      if (!editor) return;
      setSending(true);
      setLastError(null);

      try {
        const shapes = serializeShapesForAgent(editor);
        const token = await getJwt();
        const body: AgentPromptRequest = { message, shapes, history };

        const res = await fetch(`${BACKEND_URL}/canvases/${canvasId}/agent/prompt`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
        if (!res.ok || !res.body) {
          throw new Error(`${res.status}: ${await res.text()}`);
        }

        const idMap = new Map<string, TLShapeId>();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const rawEvent of events) {
            let action: AgentAction | null;
            try {
              action = parseSseEvent(rawEvent);
            } catch (err) {
              console.error("Failed to parse agent SSE event:", rawEvent, err);
              continue;
            }
            if (!action) continue;

            if (action.action === "message") {
              onAssistantMessage(action.text);
              continue;
            }

            const sanitized = sanitizeAgentAction(editor, action, idMap);
            if (!sanitized) continue;
            try {
              editor.run(() => applyAgentAction(editor, sanitized, idMap));
            } catch (err) {
              console.error("Agent action failed:", sanitized, err);
            }
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Diagram agent request failed.";
        setLastError(message);
      } finally {
        setSending(false);
      }
    },
    [editor, canvasId],
  );

  return { sendPrompt, sending, lastError };
}
