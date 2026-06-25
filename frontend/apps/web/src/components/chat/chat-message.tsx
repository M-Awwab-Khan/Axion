import { motion, useReducedMotion } from "framer-motion";

import type { ChatMessage } from "@/components/canvas/types";

export default function ChatMessageView({ message }: { message: ChatMessage }) {
  const reduceMotion = useReducedMotion();
  const isUser = message.role === "user";

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 font-[var(--font-nunito)] text-[0.95rem] font-semibold leading-6 shadow-[0_3px_0_#25211b] ${
          isUser
            ? "bg-[#7c5cff] text-white ring-2 ring-[#25211b]"
            : "bg-white text-[#25211b] ring-2 ring-[#25211b]"
        }`}
      >
        <div>{message.content}</div>
      </div>
    </motion.div>
  );
}
