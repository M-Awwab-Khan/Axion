"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { CanvasBlock } from "@/types/blocks";

/**
 * WebSocket protocol shapes — these match the backend contract documented in
 * docs/learning_canvas_requirements.md §4.4. The transport here is an in-process
 * mock emitter; replacing it with a real `WebSocket` only changes the connect
 * step inside this file.
 */

export type SocketStatusStage =
  "math_understanding" | "sandbox_executor" | "rendering" | "done";

export type SocketStatusMessage = {
  type: "status";
  stage: SocketStatusStage;
  message: string;
};

export type SocketBlockCreatedMessage = {
  type: "block_created";
  block: CanvasBlock;
};

export type SocketErrorMessage = {
  type: "error";
  message: string;
  recoverable: boolean;
};

export type SocketServerMessage =
  SocketStatusMessage | SocketBlockCreatedMessage | SocketErrorMessage;

export type SocketConnectionState = "idle" | "running" | "error";

export type UseCanvasSocketResult = {
  connection: SocketConnectionState;
  /** The most recent status update (null before any prompt is sent). */
  status: SocketStatusMessage | null;
  /** A block the "server" just streamed in — consumed once by the caller. */
  lastBlock: CanvasBlock | null;
  lastError: SocketErrorMessage | null;
  sendPrompt: (text: string) => void;
  /** Call after consuming `lastBlock` so it isn't re-applied. */
  ackBlock: () => void;
};

/**
 * Mocked canvas WebSocket client. Emulates the real connection lifecycle and
 * staged status pipeline so the UI behaves exactly as it will against the real
 * backend — only the transport is fake.
 */
export function useCanvasSocket(canvasId: string): UseCanvasSocketResult {
  const [connection, setConnection] = useState<SocketConnectionState>("idle");
  const [status, setStatus] = useState<SocketStatusMessage | null>(null);
  const [lastBlock, setLastBlock] = useState<CanvasBlock | null>(null);
  const [lastError, setLastError] = useState<SocketErrorMessage | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const queue = useCallback((fn: () => void, delayMs: number) => {
    const t = setTimeout(fn, delayMs);
    timers.current.push(t);
  }, []);

  /** Push a server-sent message through the same handlers a real WS would use. */
  const receive = useCallback((msg: SocketServerMessage) => {
    switch (msg.type) {
      case "status":
        setStatus(msg);
        break;
      case "block_created":
        setLastBlock(msg.block);
        setStatus({ type: "status", stage: "done", message: "Block added" });
        setConnection("idle");
        break;
      case "error":
        setLastError(msg);
        setConnection("error");
        break;
    }
  }, []);

  const sendPrompt = useCallback(
    (text: string) => {
      clearTimers();
      setLastError(null);
      setConnection("running");
      setStatus({
        type: "status",
        stage: "math_understanding",
        message: "Understanding your question…",
      });

      const stages: Array<[SocketStatusStage, string, number]> = [
        ["math_understanding", "Understanding your question…", 0],
        ["sandbox_executor", "Writing & executing the animation…", 900],
        ["rendering", "Rendering + adding narration…", 1900],
      ];
      for (const [stage, message, at] of stages) {
        queue(() => receive({ type: "status", stage, message }), at);
      }

      // Finally stream in a generated block.
      queue(() => {
        const block: CanvasBlock = {
          id: `blk-gen-${Math.random().toString(36).slice(2, 10)}`,
          canvas_id: canvasId,
          type: "video",
          source: "ai_generated",
          content: {
            type: "video",
            // Public sample video so the <video> shape actually renders.
            video_url:
              "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
            title: `Generated for: ${text.slice(0, 48)}`,
            duration_seconds: 15,
          },
          position: {
            x: 200 + Math.random() * 200,
            y: 200 + Math.random() * 120,
          },
          size: { width: 360, height: 240 },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        receive({ type: "block_created", block });
      }, 2700);
    },
    [canvasId, clearTimers, queue, receive],
  );

  const ackBlock = useCallback(() => setLastBlock(null), []);

  return { connection, status, lastBlock, lastError, sendPrompt, ackBlock };
}
