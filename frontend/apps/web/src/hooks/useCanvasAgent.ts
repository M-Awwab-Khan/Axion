"use client";

import { useCallback, useState } from "react";
import type { Editor, TLShapeId } from "tldraw";

import {
  applyAgentAction,
  sanitizeAgentAction,
} from "@/lib/agent/apply-agent-action";
import {
  buildAgentPromptRequest,
  captureAgentScreenshot,
} from "@/lib/agent/canvas-context";
import { BACKEND_URL, getJwt } from "@/lib/api/client";
import {
  deleteAgentScreenshot,
  uploadAgentScreenshot,
} from "@/lib/api/upload";
import { getVideoJob, type VideoJob } from "@/lib/api/video-jobs";
import { blockShapeId, blockToShape } from "@/lib/block-to-shape";
import { createBlock, deleteBlock } from "@/lib/canvas-store";
import type { CanvasBlock } from "@/types/blocks";
import type {
  AgentAction,
  AgentHistoryItem,
  AgentReviewRequestEvent,
  AgentStreamEvent,
  AgentTodoItem,
  Citation,
} from "@/types/agent";

const MAX_REVIEW_ITERATIONS = 5;
const VIDEO_JOB_POLL_INTERVAL_MS = 2000;

export type CanvasAgentCallbacks = {
  onAssistantMessage: (
    text: string,
    followUps?: string[],
    citations?: Citation[],
  ) => void;
  onTodo: (todo: AgentTodoItem) => void;
  onStatus: (text: string | null) => void;
  onFinished: () => void;
};

export type UseCanvasAgentResult = {
  sendPrompt: (
    message: string,
    history: AgentHistoryItem[],
    todos: AgentTodoItem[],
    documentIds: string[],
    callbacks: CanvasAgentCallbacks,
  ) => Promise<void>;
  sending: boolean;
  lastError: string | null;
};

function parseSseEvent(rawEvent: string): AgentStreamEvent | null {
  const lines = rawEvent.split("\n");
  const eventLine = lines.find((line) => line.startsWith("event:"));
  const dataLine = lines.find((line) => line.startsWith("data:"));
  if (!dataLine) return null;
  const event = eventLine?.slice("event:".length).trim() || "action";
  const json = dataLine.slice("data:".length).trim();
  const data = json ? JSON.parse(json) : {};
  return { event, data } as AgentStreamEvent;
}

/**
 * Drives the canvas agent: builds canvas context, POSTs the prompt to the
 * backend, reads the SSE stream, and applies diagram actions or generated
 * structured blocks to the live tldraw `Editor`.
 */
export function useCanvasAgent(
  editor: Editor | null,
  canvasId: string,
): UseCanvasAgentResult {
  const [sending, setSending] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const sendPrompt = useCallback(
    async (
      message: string,
      history: AgentHistoryItem[],
      todos: AgentTodoItem[],
      documentIds: string[],
      callbacks: CanvasAgentCallbacks,
    ) => {
      if (!editor) return;
      setSending(true);
      setLastError(null);

      const runPrompt = async (
        promptMessage: string,
        promptHistory: AgentHistoryItem[],
        currentTodos: AgentTodoItem[],
        options: { review?: boolean; editableShapeIds?: string[] } = {},
      ): Promise<AgentReviewRequestEvent["data"] | null> => {
        let screenshotPublicId: string | undefined;
        let screenshotUrl: string | undefined;
        try {
          const screenshot = await captureAgentScreenshot(editor);
          if (screenshot) {
            const blob = await fetch(screenshot).then((response) => response.blob());
            const uploaded = await uploadAgentScreenshot(
              new File([blob], "canvas.jpg", { type: "image/jpeg" }),
            );
            screenshotPublicId = uploaded.public_id;
            screenshotUrl = uploaded.url;
          }
        } catch (err) {
          console.warn("Failed to upload agent screenshot; continuing without it.", err);
        }

        try {
          const token = await getJwt();
          const body = await buildAgentPromptRequest(
            editor,
            promptMessage,
            promptHistory,
            currentTodos,
            documentIds,
            { ...options, screenshot: screenshotUrl },
          );

        const res = await fetch(
          `${BACKEND_URL}/canvases/${canvasId}/agent/prompt`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(body),
          },
        );
        if (!res.ok || !res.body) {
          throw new Error(`${res.status}: ${await res.text()}`);
        }

        const idMap = new Map<string, TLShapeId>();
        const touchedShapeIds = new Set<string>();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let reviewRequest: AgentReviewRequestEvent["data"] | null = null;
        let reviewDone = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const rawEvent of events) {
            let action: AgentStreamEvent | null;
            try {
              action = parseSseEvent(rawEvent);
            } catch (err) {
              console.error("Failed to parse agent SSE event:", rawEvent, err);
              continue;
            }
            if (!action) continue;

            if (action.event === "status") {
              callbacks.onStatus(action.data.text);
              continue;
            }

            if (action.event === "todo") {
              callbacks.onTodo(action.data);
              const index = currentTodos.findIndex(
                (todo) => todo.id === action.data.id,
              );
              if (index === -1) currentTodos.push(action.data);
              else currentTodos[index] = action.data;
              continue;
            }

            if (action.event === "error") {
              throw new Error(action.data.message);
            }

            if (action.event === "review_request") {
              reviewRequest = action.data;
              continue;
            }

            if (action.event === "review_done") {
              reviewDone = true;
              if (action.data.message)
                callbacks.onAssistantMessage(action.data.message);
              continue;
            }

            if (action.event === "block") {
              try {
                const replacement = action.data.replacement_mode === "replace";
                if (
                  replacement &&
                  (!action.data.source_shape_id ||
                    !action.data.replaces_block_id ||
                    !action.data.replacement_claim)
                ) {
                  throw new Error("Invalid replacement event.");
                }
                const source = replacement
                  ? editor.getShape(action.data.source_shape_id as TLShapeId)
                  : null;
                const sourceProps = source?.props as
                  Record<string, unknown> | undefined;
                const block = await createBlock(canvasId, {
                  ...action.data,
                  ...(source
                    ? {
                        position: { x: source.x, y: source.y },
                        size: {
                          width:
                            typeof sourceProps?.w === "number"
                              ? sourceProps.w
                              : action.data.size.width,
                          height:
                            typeof sourceProps?.h === "number"
                              ? sourceProps.h
                              : action.data.size.height,
                        },
                      }
                    : {}),
                });
                const shape = blockToShape(block);
                editor.createShape(shape);
                if (replacement && action.data.replaces_block_id) {
                  await deleteBlock(action.data.replaces_block_id);
                  if (source) editor.deleteShape(source.id);
                }
                editor.select(shape.id as TLShapeId);
              } catch (err) {
                console.error("Agent block creation failed:", action.data, err);
                throw new Error("Failed to create generated canvas block.");
              }
              continue;
            }

            if (action.event === "video_job") {
              const shape = blockToShape(action.data.block);
              editor.createShape(shape);
              editor.select(shape.id as TLShapeId);
              void pollVideoJob(editor, action.data.job.id, callbacks);
              continue;
            }

            if (action.event !== "action") continue;

            const agentAction: AgentAction = action.data;

            if (agentAction.action === "message") {
              callbacks.onAssistantMessage(
                agentAction.text,
                agentAction.follow_ups,
                agentAction.citations,
              );
              continue;
            }

            const sanitized = sanitizeAgentAction(editor, agentAction, idMap);
            if (!sanitized) continue;
            try {
              editor.run(() => applyAgentAction(editor, sanitized, idMap));
              for (const shapeId of touchedShapeIdsForAction(
                sanitized,
                idMap,
              )) {
                touchedShapeIds.add(shapeId);
              }
            } catch (err) {
              console.error("Agent action failed:", sanitized, err);
            }
          }
        }

        if (touchedShapeIds.size) {
          options.editableShapeIds?.push(...touchedShapeIds);
        }

          return reviewDone ? null : reviewRequest;
        } finally {
          if (screenshotPublicId) {
            try {
              await deleteAgentScreenshot(screenshotPublicId);
            } catch (err) {
              console.warn("Failed to delete agent screenshot", screenshotPublicId, err);
            }
          }
        }
      };

      try {
        const currentTodos = [...todos];
        const editableShapeIds: string[] = [];
        let reviewRequest = await runPrompt(message, history, currentTodos, {
          editableShapeIds,
        });
        let reviewIterations = 0;

        while (reviewRequest && reviewIterations < MAX_REVIEW_ITERATIONS) {
          reviewIterations += 1;
          reviewRequest = await runPrompt(
            reviewRequest.message,
            history,
            currentTodos,
            {
              review: true,
              editableShapeIds,
            },
          );
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Canvas agent request failed.";
        setLastError(message);
      } finally {
        callbacks.onFinished();
        callbacks.onStatus(null);
        setSending(false);
      }
    },
    [editor, canvasId],
  );

  return { sendPrompt, sending, lastError };
}

async function pollVideoJob(
  editor: Editor,
  jobId: string,
  callbacks: CanvasAgentCallbacks,
): Promise<void> {
  while (true) {
    await new Promise((resolve) =>
      setTimeout(resolve, VIDEO_JOB_POLL_INTERVAL_MS),
    );
    let job: VideoJob;
    try {
      job = await getVideoJob(jobId);
    } catch (err) {
      console.error("Video job poll failed", jobId, err);
      continue;
    }

    callbacks.onStatus(job.message ?? `Video generation: ${job.status}`);
    updateVideoJobPlaceholder(editor, job);

    if (job.status === "completed") {
      if (job.block) {
        applyBlockToEditor(editor, job.block);
        if (job.block.replaces_block_id) {
          await deleteBlock(job.block.replaces_block_id);
          editor.deleteShape(
            blockShapeId(job.block.replaces_block_id) as TLShapeId,
          );
        }
      }
      callbacks.onStatus(null);
      callbacks.onAssistantMessage(
        job.title ? `Video ready: ${job.title}` : "Video ready.",
      );
      return;
    }

    if (job.status === "failed") {
      callbacks.onStatus(null);
      callbacks.onAssistantMessage(job.error ?? "Video generation failed.");
      return;
    }
  }
}

function updateVideoJobPlaceholder(editor: Editor, job: VideoJob): void {
  const id = blockShapeId(job.block_id) as TLShapeId;
  const shape = editor.getShape(id);
  if (!shape || (shape.type as string) !== "video-block") return;
  const label = job.message
    ? `${job.message}${job.progress ? ` (${Math.round(job.progress)}%)` : ""}`
    : `Video generation: ${job.status}`;
  editor.updateShape({
    id,
    type: "video-block",
    props: {
      title: label,
    },
  } as never);
}

function applyBlockToEditor(editor: Editor, block: CanvasBlock): void {
  const shape = blockToShape(block);
  const existing = editor.getShape(shape.id as TLShapeId);
  if (!existing) {
    editor.createShape(shape);
    return;
  }
  editor.updateShape({
    id: shape.id as TLShapeId,
    type: shape.type,
    x: shape.x,
    y: shape.y,
    props: shape.props,
  } as never);
}

function resolveActionId(idMap: Map<string, TLShapeId>, id: string): string {
  return idMap.get(id) ?? id;
}

function touchedShapeIdsForAction(
  action: AgentAction,
  idMap: Map<string, TLShapeId>,
): string[] {
  switch (action.action) {
    case "create": {
      const id = idMap.get(action.shape_id);
      return id ? [id] : [];
    }
    case "update":
    case "move":
      return [resolveActionId(idMap, action.shape_id)];
    case "resize":
    case "rotate":
    case "align":
    case "distribute":
    case "stack":
    case "reorder":
      return action.shape_ids.map((id) => resolveActionId(idMap, id));
    case "delete":
    case "message":
      return [];
  }
}
