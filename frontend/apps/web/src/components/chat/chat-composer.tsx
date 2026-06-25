import { useEffect, useRef } from "react";
import {
  ArrowUp,
  Paperclip,
  FileText,
  Image as ImageIcon,
  Clapperboard,
  GraduationCap,
  Flame,
  Pencil,
} from "lucide-react";
import type { CanvasAttachment } from "@/components/canvas/types";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  attachments: CanvasAttachment[];
};

const SUGGESTIONS = [
  "Explain what I just drew",
  "Turn this into a step-by-step proof",
  "Make a visual summary",
];

export default function ChatComposer({
  value,
  onChange,
  onSend,
  sending,
  attachments,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-grow the textarea up to a max height.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const hasAttachments = attachments.length > 0;
  const disabled = (!value.trim() && !hasAttachments) || sending;

  return (
    <div className="border-t-2 border-[#25211b] bg-white/70 p-3">
      {SUGGESTIONS.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onChange(s)}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#25211b] shadow-[0_3px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-2xl border-2 border-[#25211b] bg-[#fff7df] p-2 shadow-[0_4px_0_#25211b]">
        {/* Render selection context/sources inside the chatbox */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-b border-[#25211b]/10 pb-2 mb-1 px-1">
            {attachments.map((file, i) => {
              const Icon =
                file.kind === "image"
                  ? ImageIcon
                  : file.kind === "video"
                    ? Clapperboard
                    : file.kind === "quiz"
                      ? GraduationCap
                      : file.kind === "flashcard_set"
                        ? Flame
                        : file.kind === "text"
                          ? Pencil
                          : FileText;
              return (
                <span
                  key={file.shapeId || i}
                  className="inline-flex items-center gap-1 rounded-md bg-[#b8f7d4] px-2 py-0.5 text-xs font-bold text-[#25211b] ring-1 ring-[#25211b]"
                >
                  <Icon className="size-3 shrink-0" />
                  <span className="truncate max-w-[12rem]">{file.name}</span>
                </span>
              );
            })}
          </div>
        )}

        <div className="flex items-end gap-2">
          <button
            className="mb-1 ml-1 shrink-0 text-[#7a6b5c] hover:text-[#7c5cff]"
            aria-label="Attach file"
            title="Drop files onto the canvas to attach them"
          >
            <Paperclip className="size-5" />
          </button>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            rows={1}
            placeholder="Ask about your canvas..."
            className="max-h-40 flex-1 resize-none bg-transparent py-1.5 font-[var(--font-nunito)] text-sm font-semibold text-[#25211b] outline-none placeholder:text-[#7a6b5c]"
          />
          <button
            onClick={onSend}
            disabled={disabled}
            className="mb-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[#7c5cff] text-white shadow-[0_3px_0_#25211b] transition hover:-translate-y-0.5 hover:bg-[#674bf2] disabled:opacity-40"
            aria-label="Send message"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
