"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";

import type { CanvasAttachment, ChatMessage } from "@/components/canvas/types";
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
};

export default function ChatPanel({
  messages,
  input,
  sending,
  attachments,
  onInputChange,
  onSend,
  loadingText,
}: Props) {
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [messages, reduceMotion]);

  return (
    <motion.aside
      initial={reduceMotion ? false : { x: 40, opacity: 0 }}
      animate={reduceMotion ? undefined : { x: 0, opacity: 1 }}
      exit={reduceMotion ? undefined : { x: 40, opacity: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="flex w-full max-w-[24rem] flex-col border-l-2 border-[#25211b] bg-[#fff7df]"
    >
      <div className="flex items-center gap-2 border-b-2 border-[#25211b] bg-[#ffc4df] px-4 py-3">
        <Sparkles className="size-5 text-[#7c5cff]" />
        <span className="font-[var(--font-baloo)] text-xl font-black tracking-tight">
          Canvas Assistant
        </span>
      </div>
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5">
        {messages.map((msg) => (
          <ChatMessageView key={msg.id} message={msg} />
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl bg-white px-4 py-3 text-sm font-bold text-[#7c5cff] ring-2 ring-[#25211b]">
              {loadingText || "Working..."}
            </div>
          </div>
        )}
      </div>

      <ChatComposer
        value={input}
        onChange={onInputChange}
        onSend={onSend}
        sending={sending}
        attachments={attachments}
      />
    </motion.aside>
  );
}
