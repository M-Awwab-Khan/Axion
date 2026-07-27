"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import Link from "next/link";
import { ArrowLeft, MessageCircle, Save } from "lucide-react";
import type { Editor, TLShapeId } from "tldraw";

import CanvasToolbar from "@/components/canvas/canvas-toolbar";
import TldrawCanvas from "@/components/canvas/tldraw-canvas";
import type {
  ChatMessage,
  ChatSession,
  LocalChatFile,
} from "@/components/canvas/types";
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
import { createBlock } from "@/lib/canvas-store";
import {
  createChatMessage,
  createChatSession,
  listChatMessages,
  listChatSessions,
  patchChatSession,
} from "@/lib/api/chat";
import {
  attachDocumentsApi,
  detachDocumentApi,
  getDocumentApi,
  isTerminalDocumentStatus,
  listAttachedDocumentsApi,
  uploadDocumentApi,
  type DocumentAsset,
} from "@/lib/api/documents";
import { registerShapePersist, saveAll } from "@/lib/shape-persist";
import type { AgentTodoItem } from "@/types/agent";

const DOCUMENT_POLL_INTERVAL_MS = 3000;

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hey! This is your learning canvas. Add text/notes, drop files, or ask me to generate diagrams, quizzes, and flashcards.",
};

/** How many prior turns to send as follow-up context (e.g. "make them bigger"). */
const HISTORY_WINDOW = 10;

function newSession(): ChatSession {
  return {
    id: crypto.randomUUID(),
    title: "New chat",
    messages: [WELCOME],
    localFiles: [],
    attachedDocumentIds: [],
    persisted: false,
    updatedAt: Date.now(),
  };
}

type Props = { canvasId: string };

export default function CanvasWorkspace({ canvasId }: Props) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [sessions, setSessions] = useState<ChatSession[]>(() => [newSession()]);
  const [activeSessionId, setActiveSessionId] = useState(
    () => sessions[0]?.id ?? "",
  );
  const [input, setInput] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const [agentTodos, setAgentTodos] = useState<AgentTodoItem[]>([]);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const loadedRef = useRef(false);

  const attachments = useSelectionAttachments(editor);
  const { sendPrompt, sending, lastError } = useCanvasAgent(editor, canvasId);
  const activeSession =
    sessions.find((session) => session.id === activeSessionId) ?? sessions[0];
  const messages = activeSession?.messages ?? [];
  const updateSession = useCallback(
    (id: string, update: (session: ChatSession) => ChatSession) => {
      setSessions((current) =>
        current.map((session) =>
          session.id === id ? update(session) : session,
        ),
      );
    },
    [],
  );

  useEffect(() => {
    void (async () => {
      const stored = await listChatSessions(canvasId);
      if (!stored.length) {
        setSessionsLoaded(true);
        return;
      }
      const mapped = await Promise.all(
        stored.map(async (session) => {
          const [messages, attachments] = await Promise.all([
            listChatMessages(session.id),
            listAttachedDocumentsApi(session.id).catch(() => []),
          ]);
          return {
            id: session.id,
            title: session.title,
            localFiles: [],
            attachedDocumentIds: attachments.map(
              (attachment) => attachment.document.id,
            ),
            persisted: true,
            updatedAt: new Date(session.updated_at).getTime(),
            messages: messages.map((message) => ({
              id: message.id,
              role: message.role,
              content: message.content,
              followUps: message.follow_ups,
              citations: message.citations,
            })),
          };
        }),
      );
      setSessions(mapped);
      setActiveSessionId(mapped[0].id);
      setSessionsLoaded(true);
    })().catch((error) => console.error("Failed to load chat sessions", error));
  }, [canvasId]);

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
          blocks.map((block) => [
            block.id,
            blockShapeId(block.id) as TLShapeId,
          ]),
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
    updateSession(activeSessionId, (session) => ({
      ...session,
      messages: [
        ...session.messages,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `⚠️ ${lastError}`,
        },
      ],
    }));
  }, [lastError, activeSessionId, updateSession]);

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

  /** Creates the backend chat_sessions row for the active session on first
   * use (first message OR first document attach, whichever happens first),
   * and never again — `persisted` (not a message-count heuristic) is what
   * makes attach-before-first-message safe. */
  const ensureSessionId = useCallback(async (): Promise<string> => {
    if (sessionsLoaded && activeSession?.persisted) return activeSessionId;
    const oldId = activeSessionId;
    const stored = await createChatSession(canvasId);
    setActiveSessionId(stored.id);
    setSessions((current) =>
      current.map((session) =>
        session.id === oldId
          ? { ...session, id: stored.id, persisted: true }
          : session,
      ),
    );
    return stored.id;
  }, [sessionsLoaded, activeSession, activeSessionId, canvasId]);

  const sendMessage = useCallback(
    async (nextMessage?: string) => {
      const text = (nextMessage ?? input).trim();
      if (!text || sending) return;

      const history = messages
        .filter((m) => m.id !== "welcome")
        .slice(-HISTORY_WINDOW)
        .map((m) => ({ role: m.role, text: m.content }));
      const documentIds = activeSession?.attachedDocumentIds ?? [];

      const sessionId = await ensureSessionId();
      const title =
        activeSession?.title === "New chat"
          ? text.slice(0, 42)
          : (activeSession?.title ?? "New chat");
      updateSession(sessionId, (session) => ({
        ...session,
        title,
        updatedAt: Date.now(),
        messages: [
          ...session.messages,
          { id: crypto.randomUUID(), role: "user", content: text },
        ],
      }));
      void createChatMessage(sessionId, { role: "user", content: text });
      if (title !== "New chat") void patchChatSession(sessionId, title);
      setInput("");

      const currentTodos: AgentTodoItem[] = [];
      setAgentTodos(currentTodos);
      setAgentStatus(null);

      await sendPrompt(text, history, currentTodos, documentIds, {
        onAssistantMessage: (assistantText, followUps, citations) => {
          updateSession(sessionId, (session) => ({
            ...session,
            updatedAt: Date.now(),
            messages: [
              ...session.messages,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                content: assistantText,
                followUps,
                citations,
              },
            ],
          }));
          void createChatMessage(sessionId, {
            role: "assistant",
            content: assistantText,
            follow_ups: followUps,
            citations,
          });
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
        onFinished: () => setAgentTodos([]),
      });
    },
    [
      input,
      sending,
      messages,
      activeSession,
      sendPrompt,
      agentTodos,
      ensureSessionId,
      updateSession,
    ],
  );

  const pollDocumentStatus = useCallback(
    (sessionId: string, fileId: string, documentId: string) => {
      const tick = async () => {
        let doc;
        try {
          doc = await getDocumentApi(documentId);
        } catch (err) {
          console.error("Failed to poll document status", documentId, err);
          return;
        }
        updateSession(sessionId, (session) => ({
          ...session,
          localFiles: session.localFiles.map((file) =>
            file.id === fileId
              ? {
                  ...file,
                  status: doc.status,
                  statusDetail: doc.status_detail,
                  errorMessage: doc.error_message,
                }
              : file,
          ),
        }));
        if (!isTerminalDocumentStatus(doc.status)) {
          setTimeout(() => void tick(), DOCUMENT_POLL_INTERVAL_MS);
        }
      };
      void tick();
    },
    [updateSession],
  );

  const handleAddFiles = useCallback(
    async (files: File[]) => {
      const sessionId = await ensureSessionId();
      for (const file of files) {
        const fileId = crypto.randomUUID();
        updateSession(sessionId, (session) => ({
          ...session,
          localFiles: [
            ...session.localFiles,
            {
              id: fileId,
              name: file.name,
              type: file.type || "file",
              size: file.size,
              status: "uploading",
            },
          ],
        }));

        let uploaded;
        try {
          uploaded = await uploadDocumentApi(file);
        } catch (err) {
          console.error("Document upload failed", file.name, err);
          updateSession(sessionId, (session) => ({
            ...session,
            localFiles: session.localFiles.map((f) =>
              f.id === fileId
                ? { ...f, status: "failed", errorMessage: "Upload failed" }
                : f,
            ),
          }));
          continue;
        }

        updateSession(sessionId, (session) => ({
          ...session,
          localFiles: session.localFiles.map((f) =>
            f.id === fileId
              ? {
                  ...f,
                  documentId: uploaded.id,
                  status: uploaded.status,
                  statusDetail: uploaded.status_detail,
                  errorMessage: uploaded.error_message,
                  duplicate: uploaded.duplicate,
                }
              : f,
          ),
          attachedDocumentIds: session.attachedDocumentIds.includes(uploaded.id)
            ? session.attachedDocumentIds
            : [...session.attachedDocumentIds, uploaded.id],
        }));

        try {
          await attachDocumentsApi(sessionId, [uploaded.id]);
        } catch (err) {
          console.error(
            "Failed to attach document to chat session",
            uploaded.id,
            err,
          );
        }

        if (!isTerminalDocumentStatus(uploaded.status)) {
          pollDocumentStatus(sessionId, fileId, uploaded.id);
        }
      }
    },
    [ensureSessionId, updateSession, pollDocumentStatus],
  );

  /** Attaches already-processed library documents (from the document library
   * panel or the /attach slash command) — distinct from handleAddFiles,
   * which uploads brand-new bytes. Adds a matching localFiles entry for
   * each so they show up in the composer's chip row and /docs the same way
   * freshly-uploaded documents do. */
  const attachExistingDocuments = useCallback(
    async (documents: DocumentAsset[]) => {
      const sessionId = await ensureSessionId();
      const currentSession =
        sessions.find((session) => session.id === sessionId) ?? activeSession;
      const alreadyAttached = new Set(
        (currentSession?.localFiles ?? [])
          .map((file) => file.documentId)
          .filter(Boolean),
      );
      const toAdd = documents.filter((doc) => !alreadyAttached.has(doc.id));
      if (!toAdd.length) return;

      const withFileIds = toAdd.map((doc) => ({
        ...doc,
        _fileId: crypto.randomUUID(),
      }));
      updateSession(sessionId, (session) => ({
        ...session,
        localFiles: [
          ...session.localFiles,
          ...withFileIds.map((doc) => ({
            id: doc._fileId,
            name: doc.filename,
            type: doc.mime_type,
            size: doc.byte_size,
            documentId: doc.id,
            status: doc.status,
            statusDetail: doc.status_detail,
            errorMessage: doc.error_message,
          })),
        ],
        attachedDocumentIds: Array.from(
          new Set([
            ...session.attachedDocumentIds,
            ...toAdd.map((doc) => doc.id),
          ]),
        ),
      }));

      try {
        await attachDocumentsApi(
          sessionId,
          toAdd.map((doc) => doc.id),
        );
      } catch (err) {
        console.error("Failed to attach documents to chat session", err);
      }

      for (const doc of withFileIds) {
        if (!isTerminalDocumentStatus(doc.status))
          pollDocumentStatus(sessionId, doc._fileId, doc.id);
      }
    },
    [
      sessions,
      activeSession,
      ensureSessionId,
      updateSession,
      pollDocumentStatus,
    ],
  );

  const handleRemoveFile = useCallback(
    (file: LocalChatFile) => {
      updateSession(activeSessionId, (session) => ({
        ...session,
        localFiles: session.localFiles.filter((f) => f.id !== file.id),
        attachedDocumentIds: file.documentId
          ? session.attachedDocumentIds.filter((id) => id !== file.documentId)
          : session.attachedDocumentIds,
      }));
      if (file.documentId && activeSession?.persisted) {
        void detachDocumentApi(activeSessionId, file.documentId).catch((err) =>
          console.error("Failed to detach document", file.documentId, err),
        );
      }
    },
    [activeSessionId, activeSession, updateSession],
  );

  const exportMessage = useCallback(
    async (message: ChatMessage) => {
      if (!editor || message.role !== "assistant") return;
      const bounds = editor.getViewportPageBounds();
      const block = await createBlock(canvasId, {
        type: "text",
        source: "ai_generated",
        content: { type: "text", text: message.content },
        position: {
          x: bounds.x + bounds.w / 2 - 180,
          y: bounds.y + bounds.h / 2 - 120,
        },
        size: { width: 360, height: 240 },
      });
      editor.createShape(blockToShape(block));
    },
    [canvasId, editor],
  );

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
            {saveStatus === "saving"
              ? "Saving…"
              : saveStatus === "saved"
                ? "Saved ✓"
                : "Save"}
          </button>
        </div>

        {/* Bottom-right: chat toggle — HelpMenu is nulled in tldraw so this corner is free */}
        <button
          onClick={() => setChatOpen((v) => !v)}
          className="absolute bottom-4 right-4 z-50 flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-[#25211b] shadow-[0_4px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
          aria-label={chatOpen ? "Close chat" : "Open chat"}
        >
          <MessageCircle className="size-5" />
          {!chatOpen && "Ask Axion"}
        </button>
        <AnimatePresence mode="popLayout">
          {chatOpen && (
            <ChatPanel
              messages={messages}
              input={input}
              sending={sending}
              attachments={attachments}
              onInputChange={setInput}
              onSend={sendMessage}
              onFollowUp={sendMessage}
              loadingText={loadingText}
              sessions={sessions}
              activeSessionId={activeSessionId}
              localFiles={activeSession?.localFiles ?? []}
              onSwitchSession={setActiveSessionId}
              onNewSession={() => {
                const session = newSession();
                setSessions((current) => [...current, session]);
                setActiveSessionId(session.id);
              }}
              onAddFiles={(files: File[]) => void handleAddFiles(files)}
              onRemoveFile={handleRemoveFile}
              onAttachExisting={(document) =>
                void attachExistingDocuments([document])
              }
              onExportMessage={exportMessage}
              onClose={() => setChatOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
