"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import type { Editor } from "tldraw";

import CanvasToolbar from "@/components/canvas/canvas-toolbar";
import TldrawCanvas from "@/components/canvas/tldraw-canvas";
import type { ChatMessage } from "@/components/canvas/types";
import ChatPanel from "@/components/chat/chat-panel";
import ProgressStream from "@/components/progress-stream";
import { useCanvasSocket } from "@/hooks/useCanvasSocket";
import { useSelectionAttachments } from "@/hooks/useSelectionAttachments";
import { blockShapeId, blockToShape } from "@/lib/block-to-shape";
import { DEFAULT_CANVAS, loadBlocks, patchBlock } from "@/lib/canvas-store";

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hey! This is your learning canvas. Add text/notes, drop files, or ask me to generate animations and diagrams.",
};

type Props = { canvasId?: string };

export default function CanvasWorkspace({ canvasId }: Props) {
  const CANVAS_ID = canvasId ?? DEFAULT_CANVAS;

  const [editor, setEditor] = useState<Editor | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const loadedRef = useRef(false);

  const attachments = useSelectionAttachments(editor);
  const socket = useCanvasSocket(CANVAS_ID);

  // --- Step 5.1: initial load on mount ------------------------------------
  const handleEditorReady = useCallback(async (ed: Editor) => {
    setEditor(ed);
    if (loadedRef.current) return; // strict-mode guard
    loadedRef.current = true;
    const blocks = await loadBlocks(CANVAS_ID);
    for (const block of blocks) {
      ed.createShape(blockToShape(block));
    }
    ed.zoomToFit();
  }, [CANVAS_ID]);

  // --- Step 5.2: stream incoming blocks onto the canvas --------------------
  useEffect(() => {
    if (!socket.lastBlock || !editor) return;
    editor.createShape(blockToShape(socket.lastBlock));
    editor.select(blockShapeId(socket.lastBlock.id) as never); // surface it without hijacking the camera
    socket.ackBlock();
  }, [socket.lastBlock, socket, editor]);

  // Surface socket errors as a chat message.
  useEffect(() => {
    if (!socket.lastError) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `err-${Date.now()}`,
        role: "assistant",
        content: `⚠️ ${socket.lastError!.message}`,
      },
    ]);
  }, [socket.lastError]);

  // --- Step 5.3: debounced position/size persistence on drag/resize --------
  useEffect(() => {
    if (!editor) return;
    return registerGeometryPersist(editor);
  }, [editor]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: text },
    ]);
    setInput("");
    setSending(true);

    // Drive the (mock) AI pipeline; the streamed block arrives via socket.
    socket.sendPrompt(text);

    // Synthetic assistant ack while the pipeline runs.
    await new Promise((r) => setTimeout(r, 400));
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "On it — generating that for you now.",
      },
    ]);
  }, [input, sending, socket]);

  // Flip sending off once the pipeline is done.
  useEffect(() => {
    if (sending && socket.status?.stage === "done") {
      setSending(false);
    }
  }, [sending, socket.status]);

  return (
    <div className="flex h-svh w-screen overflow-hidden bg-[#fff7df]">
      <div className="relative flex-1">
        <TldrawCanvas onEditorReady={handleEditorReady} />
        <CanvasToolbar editor={editor} />

        <button
          onClick={() => setChatOpen((v) => !v)}
          className="absolute right-4 top-4 z-50 grid size-10 place-items-center rounded-full bg-white/90 text-[#25211b] shadow-[0_4px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
          aria-label={chatOpen ? "Close chat" : "Open chat"}
        >
          {chatOpen ? (
            <PanelRightClose className="size-5" />
          ) : (
            <PanelRightOpen className="size-5" />
          )}
        </button>
      </div>

      <AnimatePresence mode="popLayout">
        {chatOpen && (
          <ChatPanel
            messages={messages}
            input={input}
            sending={sending}
            attachments={attachments}
            onInputChange={setInput}
            onSend={sendMessage}
            progress={
              <ProgressStream
                connection={socket.connection}
                status={socket.status}
                error={socket.lastError}
              />
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Register a debounced handler that persists shape geometry back to the mock
 * store whenever a content-block shape changes (drag/resize). Returns a cleanup
 * fn. This is the single seam that becomes PATCH /blocks/:id later.
 */
function registerGeometryPersist(editor: Editor): () => void {
  const SHAPE_TYPES = new Set([
    "text-block",
    "image-block",
    "video-block",
    "pdf-block",
    "diagram-block",
    "quiz-block",
    "flashcard-set-block",
  ]);
  const PERSIST_DEBOUNCE_MS = 500;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const dirty = new Set<string>();

  const flush = () => {
    for (const id of dirty) {
      const shape = editor.getShape(id as never);
      if (!shape || !SHAPE_TYPES.has(shape.type)) continue;
      const blockId = (shape.meta as { blockId?: string }).blockId;
      if (!blockId) continue;
      const props = shape.props as { w?: number; h?: number };
      void patchBlock(blockId, {
        position: { x: shape.x, y: shape.y },
        size: { width: props.w ?? 0, height: props.h ?? 0 },
      });
    }
    dirty.clear();
  };

  const dispose = editor.sideEffects.registerAfterChangeHandler(
    "shape",
    (_prev, next) => {
      if (!SHAPE_TYPES.has(next.type)) return;
      dirty.add(next.id);
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, PERSIST_DEBOUNCE_MS);
    },
  );

  return () => {
    if (timer) clearTimeout(timer);
    dispose();
  };
}
