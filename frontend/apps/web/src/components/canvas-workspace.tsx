"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import Link from "next/link";
import { ArrowLeft, PanelRightClose, PanelRightOpen, Save } from "lucide-react";
import type { Editor, TLShapeId } from "tldraw";

import CanvasToolbar from "@/components/canvas/canvas-toolbar";
import TldrawCanvas from "@/components/canvas/tldraw-canvas";
import type { ChatMessage } from "@/components/canvas/types";
import ChatPanel from "@/components/chat/chat-panel";
import { useCanvasAgent } from "@/hooks/useCanvasAgent";
import { useSelectionAttachments } from "@/hooks/useSelectionAttachments";
import {
  blockShapeId,
  blockToShape,
  extractBlockArrowBindings,
  extractBlockAsset,
} from "@/lib/block-to-shape";
import { loadBlocks } from "@/lib/canvas-store";
import { registerShapePersist, saveAll } from "@/lib/shape-persist";
import type { AgentTodoItem } from "@/types/agent";

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hey! This is your learning canvas. Add text/notes, drop files, or ask me to generate diagrams, quizzes, and flashcards.",
};

/** How many prior turns to send as follow-up context (e.g. "make them bigger"). */
const HISTORY_WINDOW = 10;

type Props = { canvasId: string };

export default function CanvasWorkspace({ canvasId }: Props) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [agentTodos, setAgentTodos] = useState<AgentTodoItem[]>([]);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const loadedRef = useRef(false);

  const attachments = useSelectionAttachments(editor);
  const { sendPrompt, sending, lastError } = useCanvasAgent(editor, canvasId);

  const handleEditorReady = useCallback(
    async (ed: Editor) => {
      setEditor(ed);
      if (loadedRef.current) return;
      loadedRef.current = true;
      try {
        const blocks = await loadBlocks(canvasId);
        for (const block of blocks) {
          // Re-register the tldraw asset before creating the shape, otherwise
          // image / video shapes render blank (assetId points to nothing).
          const asset = extractBlockAsset(block);
          if (asset) ed.store.put([asset as never]);
          ed.createShape(blockToShape(block));
        }
        const blockShapeIds = new Map(
          blocks.map((block) => [block.id, blockShapeId(block.id) as TLShapeId]),
        );
        const bindings = blocks.flatMap((block) => {
          const arrowId = blockShapeIds.get(block.id);
          if (!arrowId) return [];
          return extractBlockArrowBindings(block).flatMap((binding) => {
            const targetId = binding.target_block_id
              ? blockShapeIds.get(binding.target_block_id)
              : (binding.target_shape_id as TLShapeId | undefined);
            if (!targetId || !ed.getShape(targetId as never)) return [];
            return [
              {
                type: "arrow" as const,
                fromId: arrowId,
                toId: targetId,
                props: {
                  terminal: binding.terminal,
                  normalizedAnchor: binding.normalized_anchor,
                  isExact: binding.is_exact,
                  isPrecise: binding.is_precise,
                  snap: binding.snap,
                },
              },
            ];
          });
        });
        if (bindings.length) ed.createBindings(bindings);
        ed.zoomToFit();
      } catch (err) {
        console.error("Failed to load blocks:", err);
      }
    },
    [canvasId],
  );

  useEffect(() => {
    if (!lastError) return;
    setMessages((prev) => [
      ...prev,
      { id: `err-${Date.now()}`, role: "assistant", content: `⚠️ ${lastError}` },
    ]);
  }, [lastError]);

  useEffect(() => {
    if (!editor) return;
    return registerShapePersist(editor, canvasId);
  }, [editor, canvasId]);

  const handleSave = useCallback(async () => {
    if (!editor || saveStatus === "saving") return;
    setSaveStatus("saving");
    try {
      await saveAll(editor);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch (err) {
      console.error("Save failed:", err);
      setSaveStatus("idle");
    }
  }, [editor, saveStatus]);

  const activeTodo = agentTodos.find((todo) => todo.status === "in-progress");
  const loadingText = activeTodo?.text ?? agentStatus ?? null;

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;

    const history = messages
      .filter((m) => m.id !== "welcome")
      .slice(-HISTORY_WINDOW)
      .map((m) => ({ role: m.role, text: m.content }));

    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "user", content: text }]);
    setInput("");

    await sendPrompt(text, history, agentTodos, {
      onAssistantMessage: (assistantText) => {
        setMessages((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: "assistant", content: assistantText },
        ]);
      },
      onTodo: (todo) => {
        setAgentTodos((prev) => {
          const index = prev.findIndex((item) => item.id === todo.id);
          if (index === -1) return [...prev, todo];
          const next = [...prev];
          next[index] = todo;
          return next;
        });
      },
      onStatus: setAgentStatus,
    });
  }, [input, sending, messages, sendPrompt, agentTodos]);

  return (
    <div className="flex h-svh w-screen overflow-hidden bg-[#fff7df]">
      <div className="relative flex-1">
        <TldrawCanvas onEditorReady={handleEditorReady} />
        <CanvasToolbar editor={editor} canvasId={canvasId} />

        {/* Top-left: back + save */}
        <div className="absolute left-4 top-4 z-50 flex items-center gap-2">
          <Link
            href="/dashboard"
            className="grid size-10 place-items-center rounded-full bg-white/90 text-[#25211b] shadow-[0_4px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="size-5" />
          </Link>

          <button
            onClick={handleSave}
            disabled={saveStatus === "saving"}
            className="flex h-10 items-center gap-1.5 rounded-full bg-white/90 px-4 text-sm font-semibold text-[#25211b] shadow-[0_4px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save className="size-4" />
            {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved ✓" : "Save"}
          </button>
        </div>

        {/* Bottom-right: chat toggle — HelpMenu is nulled in tldraw so this corner is free */}
        <button
          onClick={() => setChatOpen((v) => !v)}
          className="absolute bottom-4 right-4 z-50 grid size-10 place-items-center rounded-full bg-white/90 text-[#25211b] shadow-[0_4px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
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
            loadingText={loadingText}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
