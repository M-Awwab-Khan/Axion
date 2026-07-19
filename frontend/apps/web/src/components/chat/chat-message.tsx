import { motion, useReducedMotion } from "framer-motion";
import { Copy, CornerDownRight, FilePlus2, FileText } from "lucide-react";
import rehypeKatex from "rehype-katex";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { Components } from "react-markdown";

import type { ChatMessage } from "@/components/canvas/types";

type Citation = NonNullable<ChatMessage["citations"]>[number];

function citationLocationLabel(citation: Citation): string {
  if (citation.heading_path) return citation.heading_path;
  if (citation.page_start != null) {
    return citation.page_end && citation.page_end !== citation.page_start
      ? `p.${citation.page_start}-${citation.page_end}`
      : `p.${citation.page_start}`;
  }
  return "";
}

/** Collapse per-chunk citations down to one pill per source document —
 * several chunks from the same file otherwise render as a wall of
 * near-duplicate pills. Section/page labels move into the tooltip. */
function groupCitationsByDocument(citations: Citation[]) {
  const byDocument = new Map<
    string,
    { filename: string; locations: string[] }
  >();
  for (const citation of citations) {
    const existing = byDocument.get(citation.document_id);
    const location = citationLocationLabel(citation);
    if (existing) {
      if (location && !existing.locations.includes(location))
        existing.locations.push(location);
    } else {
      byDocument.set(citation.document_id, {
        filename: citation.filename,
        locations: location ? [location] : [],
      });
    }
  }
  return Array.from(byDocument.entries()).map(([documentId, group]) => ({
    documentId,
    ...group,
  }));
}

function chatMarkdownComponents(isUser: boolean): Components {
  const text = isUser ? "text-white" : "text-[#25211b]";
  const muted = isUser ? "text-white/80" : "text-[#7a6b5c]";
  return {
    p: ({ children }) => <p className={`mb-2 last:mb-0 ${text}`}>{children}</p>,
    strong: ({ children }) => (
      <strong className={`font-extrabold ${text}`}>{children}</strong>
    ),
    em: ({ children }) => <em className="italic">{children}</em>,
    ul: ({ children }) => (
      <ul className={`mb-2 list-disc pl-5 ${text}`}>{children}</ul>
    ),
    ol: ({ children }) => (
      <ol className={`mb-2 list-decimal pl-5 ${text}`}>{children}</ol>
    ),
    li: ({ children }) => (
      <li className="mb-0.5 leading-relaxed">{children}</li>
    ),
    a: ({ href, children }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={
          isUser
            ? "underline underline-offset-2"
            : "text-[#4078f2] underline underline-offset-2"
        }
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
      <blockquote className={`mb-2 border-l-4 pl-3 italic ${muted}`}>
        {children}
      </blockquote>
    ),
  };
}

export default function ChatMessageView({
  message,
  onExport,
  onFollowUp,
}: {
  message: ChatMessage;
  onExport?: () => void;
  onFollowUp?: (text: string) => void;
}) {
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
        {!isUser && (
          <>
            <div className="mt-3 flex gap-2 opacity-70 transition hover:opacity-100">
              <button
                onClick={() =>
                  void navigator.clipboard.writeText(message.content)
                }
                className="rounded-md p-1 hover:bg-[#fff7df]"
                aria-label="Copy response"
              >
                <Copy className="size-3.5" />
              </button>
              <button
                onClick={onExport}
                className="rounded-md p-1 hover:bg-[#fff7df]"
                aria-label="Add response to canvas"
              >
                <FilePlus2 className="size-3.5" />
              </button>
            </div>
            {message.citations?.length ? (
              <div className="mt-3 border-t border-[#25211b]/10 pt-3">
                <div className="mb-1.5 text-[0.65rem] font-bold uppercase tracking-wide text-[#7a6b5c]">
                  Sources
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {groupCitationsByDocument(message.citations).map((group) => (
                    <span
                      key={group.documentId}
                      title={[group.filename, ...group.locations].join("\n")}
                      className="inline-flex max-w-[14rem] items-center gap-1 rounded-md bg-[#b8f7d4] px-2 py-0.5 text-xs font-bold text-[#25211b] ring-1 ring-[#25211b]"
                    >
                      <FileText className="size-3 shrink-0" />
                      <span className="truncate">{group.filename}</span>
                      {group.locations.length > 1 && (
                        <span className="shrink-0 rounded-full bg-[#25211b]/10 px-1.5 text-[0.65rem]">
                          {group.locations.length}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            {message.followUps?.length ? (
              <div className="mt-4 space-y-1 border-t border-[#25211b]/10 pt-3">
                {message.followUps.map((followUp) => (
                  <button
                    key={followUp}
                    onClick={() => onFollowUp?.(followUp)}
                    className="flex w-full items-start gap-2 rounded-lg px-1 py-1 text-left text-sm font-semibold leading-snug text-[#25211b] transition hover:cursor-pointer hover:text-[#7c5cff]"
                  >
                    <CornerDownRight className="mt-0.5 size-4 shrink-0" />
                    <span>{followUp}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </motion.div>
  );
}
