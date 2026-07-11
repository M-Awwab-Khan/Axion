import { motion, useReducedMotion } from "framer-motion";
import rehypeKatex from "rehype-katex";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { Components } from "react-markdown";

import type { ChatMessage } from "@/components/canvas/types";

function chatMarkdownComponents(isUser: boolean): Components {
  const text = isUser ? "text-white" : "text-[#25211b]";
  const muted = isUser ? "text-white/80" : "text-[#7a6b5c]";
  return {
    p: ({ children }) => <p className={`mb-2 last:mb-0 ${text}`}>{children}</p>,
    strong: ({ children }) => <strong className={`font-extrabold ${text}`}>{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    ul: ({ children }) => <ul className={`mb-2 list-disc pl-5 ${text}`}>{children}</ul>,
    ol: ({ children }) => <ol className={`mb-2 list-decimal pl-5 ${text}`}>{children}</ol>,
    li: ({ children }) => <li className="mb-0.5 leading-relaxed">{children}</li>,
    a: ({ href, children }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={isUser ? "underline underline-offset-2" : "text-[#4078f2] underline underline-offset-2"}
      >
        {children}
      </a>
    ),
    code: ({ className, children, ...props }) => {
      const isBlock = className?.includes("language-");
      if (isBlock) {
        return (
          <code className={`${className ?? ""} font-mono text-xs`} {...props}>
            {children}
          </code>
        );
      }
      return (
        <code
          className={`rounded px-1 py-0.5 font-mono text-xs ${
            isUser ? "bg-white/20 text-white" : "bg-[#25211b]/10 text-[#25211b]"
          }`}
          {...props}
        >
          {children}
        </code>
      );
    },
    pre: ({ children }) => (
      <pre
        className={`mb-2 overflow-x-auto rounded-xl p-3 text-xs leading-relaxed ${
          isUser ? "bg-white/15 text-white" : "bg-[#25211b]/5 text-[#25211b]"
        }`}
      >
        {children}
      </pre>
    ),
    blockquote: ({ children }) => (
      <blockquote className={`mb-2 border-l-4 pl-3 italic ${muted}`}>{children}</blockquote>
    ),
  };
}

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
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={chatMarkdownComponents(isUser)}
        >
          {message.content}
        </ReactMarkdown>
      </div>
    </motion.div>
  );
}
