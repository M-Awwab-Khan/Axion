"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  GripVertical,
  MessageSquarePlus,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@axion/ui/components/dropdown-menu";
import { TextShimmer } from "@axion/ui/components/text-shimmer";

import type {
  CanvasAttachment,
  ChatMessage,
  ChatSession,
  LocalChatFile,
} from "@/components/canvas/types";
import type { DocumentAsset } from "@/lib/api/documents";
import ChatComposer from "./chat-composer";
import ChatMessageView from "./chat-message";

type Props = {
  messages: ChatMessage[];
  input: string;
  sending: boolean;
  attachments: CanvasAttachment[];
  onInputChange: (value: string) => void;
  onSend: () => void;
  loadingText?: string | null;
  sessions: ChatSession[];
  activeSessionId: string;
  localFiles: LocalChatFile[];
  onSwitchSession: (id: string) => void;
  onNewSession: () => void;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (file: LocalChatFile) => void;
  onAttachExisting: (document: DocumentAsset) => void;
  onExportMessage: (message: ChatMessage) => void;
  onFollowUp: (text: string) => void;
  onClose: () => void;
};

type ResizeEdge = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
type Frame = { x: number; y: number; width: number; height: number };

export default function ChatPanel({
  messages,
  input,
  sending,
  attachments,
  onInputChange,
  onSend,
  loadingText,
  sessions,
  activeSessionId,
  localFiles,
  onSwitchSession,
  onNewSession,
  onAddFiles,
  onRemoveFile,
  onAttachExisting,
  onExportMessage,
  onFollowUp,
  onClose,
}: Props) {
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [messages, reduceMotion]);

  const beginResize = (
    edge: ResizeEdge,
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const panel = panelRef.current;
    const parent = panel?.offsetParent as HTMLElement | null;
    if (!panel || !parent) return;
    const rect = panel.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();
    const start: Frame = {
      x: rect.left - parentRect.left,
      y: rect.top - parentRect.top,
      width: rect.width,
      height: rect.height,
    };
    setFrame(start);
    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - event.clientX;
      const dy = move.clientY - event.clientY;
      let { x, y, width, height } = start;
      if (edge.includes("e")) width += dx;
      if (edge.includes("s")) height += dy;
      if (edge.includes("w")) {
        x += dx;
        width -= dx;
      }
      if (edge.includes("n")) {
        y += dy;
        height -= dy;
      }
      const minWidth = 320;
      const minHeight = 384;
      if (width < minWidth) {
        if (edge.includes("w")) x -= minWidth - width;
        width = minWidth;
      }
      if (height < minHeight) {
        if (edge.includes("n")) y -= minHeight - height;
        height = minHeight;
      }
      setFrame({ x, y, width, height });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const beginMove = (event: React.PointerEvent<SVGSVGElement>) => {
    event.preventDefault();
    const panel = panelRef.current;
    const parent = panel?.offsetParent as HTMLElement | null;
    if (!panel || !parent) return;
    const rect = panel.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();
    const start = {
      x: rect.left - parentRect.left,
      y: rect.top - parentRect.top,
      width: rect.width,
      height: rect.height,
    };
    setFrame(start);
    const onMove = (move: PointerEvent) =>
      setFrame({
        ...start,
        x: start.x + move.clientX - event.clientX,
        y: start.y + move.clientY - event.clientY,
      });
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <motion.aside
      initial={reduceMotion ? false : { x: 40, opacity: 0 }}
      animate={reduceMotion ? undefined : { x: 0, opacity: 1 }}
      exit={reduceMotion ? undefined : { x: 40, opacity: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      ref={panelRef}
      className="absolute bottom-20 right-6 z-50 flex h-[min(44rem,calc(100svh-7rem))] min-h-96 w-[min(28rem,calc(100vw-2rem))] min-w-80 max-h-[calc(100%-6rem)] max-w-[calc(100%-3rem)] flex-col overflow-hidden rounded-3xl border-2 border-[#25211b] bg-[#fff7df] shadow-[0_8px_0_#25211b]"
      style={
        frame
          ? {
              left: frame.x,
              top: frame.y,
              right: "auto",
              bottom: "auto",
              width: frame.width,
              height: frame.height,
            }
          : undefined
      }
    >
      <div className="flex cursor-default items-center gap-2 border-b-2 border-[#25211b] bg-white px-4 py-3">
        <GripVertical
          onPointerDown={beginMove}
          className="size-4 cursor-grab text-[#7a6b5c] active:cursor-grabbing"
        />
        <Sparkles className="size-5 text-[#7c5cff]" />
        <span className="font-[var(--font-baloo)] text-xl font-black tracking-tight">
          Ask Axion
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="ml-auto flex min-w-0 max-w-40 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold hover:bg-[#fff7df]"
            aria-label="Switch chat"
          >
            <span className="truncate">
              {sessions.find((session) => session.id === activeSessionId)
                ?.title ?? "New chat"}
            </span>
            <ChevronDown className="size-3 shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-72 rounded-xl border-2 border-[#25211b] bg-white p-1 shadow-[0_4px_0_#25211b]">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-bold text-[#7a6b5c]">
                Conversations
              </DropdownMenuLabel>
              {sessions.map((session) => (
                <DropdownMenuItem
                  key={session.id}
                  onClick={() => onSwitchSession(session.id)}
                  className="rounded-lg text-sm font-semibold text-[#25211b]"
                >
                  {session.id === activeSessionId ? (
                    <Check className="size-4 text-[#7c5cff]" />
                  ) : (
                    <span className="size-4" />
                  )}
                  {session.title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="my-1 bg-[#25211b]/10" />
            <DropdownMenuItem
              onClick={onNewSession}
              className="rounded-lg text-sm font-bold text-[#7c5cff]"
            >
              <MessageSquarePlus className="size-4" />
              New chat
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          onClick={onNewSession}
          className="grid size-8 place-items-center rounded-lg bg-[#fff7df] hover:bg-[#b8f7d4]"
          aria-label="New chat"
        >
          <Plus className="size-4" />
        </button>
        <button
          onClick={onClose}
          className="grid size-8 place-items-center rounded-lg text-[#7a6b5c] hover:bg-[#ffc4df] hover:text-[#25211b]"
          aria-label="Close chat"
        >
          <X className="size-4" />
        </button>
      </div>
      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto px-4 py-5"
      >
        {messages.map((msg) => (
          <ChatMessageView
            key={msg.id}
            message={msg}
            onExport={() => onExportMessage(msg)}
            onFollowUp={onFollowUp}
          />
        ))}
        {sending && (
          <TextShimmer
            className="px-1 font-[var(--font-nunito)] text-sm font-bold [--base-color:#7a6b5c] [--base-gradient-color:#7c5cff]"
            duration={1.4}
          >
            {loadingText || "Thinking"}
          </TextShimmer>
        )}
      </div>

      <ChatComposer
        value={input}
        onChange={onInputChange}
        onSend={onSend}
        sending={sending}
        attachments={attachments}
        localFiles={localFiles}
        onAddFiles={onAddFiles}
        onRemoveFile={onRemoveFile}
        onAttachExisting={onAttachExisting}
      />
      {(["n", "ne", "e", "se", "s", "sw", "w", "nw"] as ResizeEdge[]).map(
        (edge) => (
          <div
            key={edge}
            onPointerDown={(event) => beginResize(edge, event)}
            className={`absolute z-10 ${resizeHandleClass(edge)}`}
            aria-hidden="true"
          />
        ),
      )}
    </motion.aside>
  );
}

function resizeHandleClass(edge: ResizeEdge): string {
  const classes: Record<ResizeEdge, string> = {
    n: "-top-1.5 left-3 right-3 h-3 cursor-n-resize",
    ne: "-right-1.5 -top-1.5 size-4 cursor-ne-resize",
    e: "-right-1.5 bottom-3 top-3 w-3 cursor-e-resize",
    se: "-bottom-1.5 -right-1.5 size-4 cursor-se-resize",
    s: "-bottom-1.5 left-3 right-3 h-3 cursor-s-resize",
    sw: "-bottom-1.5 -left-1.5 size-4 cursor-sw-resize",
    w: "-left-1.5 bottom-3 top-3 w-3 cursor-w-resize",
    nw: "-left-1.5 -top-1.5 size-4 cursor-nw-resize",
  };
  return classes[edge];
}
