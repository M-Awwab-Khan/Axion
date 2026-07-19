"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import type { Components } from "react-markdown";

const T = "text-[#25211b]";
const MONO = "font-mono text-xs";

const components: Components = {
  h1: ({ children }) => (
    <h1 className={`mb-2 text-xl font-extrabold leading-tight ${T}`}>
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className={`mb-1.5 text-lg font-bold leading-tight ${T}`}>
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className={`mb-1 text-base font-bold ${T}`}>{children}</h3>
  ),
  p: ({ children }) => (
    <p className={`mb-2 text-sm leading-relaxed last:mb-0 ${T}`}>{children}</p>
  ),
  strong: ({ children }) => (
    <strong className={`font-bold ${T}`}>{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#4078f2] underline underline-offset-2 hover:opacity-75"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className={`mb-2 list-disc pl-5 text-sm ${T}`}>{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className={`mb-2 list-decimal pl-5 text-sm ${T}`}>{children}</ol>
  ),
  li: ({ children }) => <li className="mb-0.5 leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="mb-2 border-l-4 border-[#25211b]/30 pl-3 text-sm italic text-[#7a6b5c]">
      {children}
    </blockquote>
  ),
  // Inline code
  code: ({ className, children, ...props }) => {
    const isBlock = className?.includes("language-");
    if (!isBlock) {
      return (
        <code
          className={`rounded bg-[#25211b]/10 px-1 py-0.5 ${MONO} ${T}`}
          {...props}
        >
          {children}
        </code>
      );
    }
    return (
      <code className={`${className ?? ""} ${MONO}`} {...props}>
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="hljs mb-2 overflow-x-auto rounded-xl border border-[#25211b]/10 p-3 text-xs leading-relaxed">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-[#25211b]/5">{children}</thead>,
  th: ({ children }) => (
    <th
      className={`border border-[#25211b]/20 px-2.5 py-1.5 text-left text-xs font-bold ${T}`}
    >
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className={`border border-[#25211b]/20 px-2.5 py-1.5 text-xs ${T}`}>
      {children}
    </td>
  ),
  hr: () => <hr className="my-3 border-[#25211b]/15" />,
};

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex, rehypeHighlight];

type Props = { text: string };

/** Renders markdown with GFM, math (KaTeX), and syntax-highlighted code. */
export default function MarkdownContent({ text }: Props) {
  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      components={components}
    >
      {text}
    </ReactMarkdown>
  );
}
