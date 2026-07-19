import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Paperclip,
  FileText,
  Image as ImageIcon,
  Clapperboard,
  GraduationCap,
  Flame,
  Pencil,
  Mic,
  X,
} from "lucide-react";
import type {
  CanvasAttachment,
  LocalChatFile,
} from "@/components/canvas/types";
import type { DocumentAsset } from "@/lib/api/documents";
import { documentStatusLabel, DocumentStatusIcon } from "@/lib/document-status";
import SlashAttachPicker from "./slash-attach-picker";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  attachments: CanvasAttachment[];
  localFiles: LocalChatFile[];
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (file: LocalChatFile) => void;
  onAttachExisting: (document: DocumentAsset) => void;
};

/** Matches the backend/document-worker's product scope (PDF, Markdown, plain text). */
const ACCEPTED_DOCUMENT_TYPES =
  "application/pdf,text/markdown,text/plain,.pdf,.md,.markdown,.txt";

function fileStatusLabel(file: LocalChatFile): string {
  if (file.status === "ready" && file.duplicate) return "Already in library";
  return documentStatusLabel(file.status, file.errorMessage);
}

/** Slash commands recognized at the start of the composer, mirroring the
 * two entry points agreed for the document library: /attach (search +
 * attach a known document) and /docs (see what's attached to this chat). */
function parseSlashCommand(
  value: string,
): { command: "attach"; query: string } | { command: "docs" } | null {
  const trimmed = value.trimStart();
  if (trimmed === "/docs" || trimmed.startsWith("/docs "))
    return { command: "docs" };
  if (trimmed === "/attach" || trimmed.startsWith("/attach ")) {
    return { command: "attach", query: trimmed.slice("/attach".length).trim() };
  }
  return null;
}

export default function ChatComposer({
  value,
  onChange,
  onSend,
  sending,
  attachments,
  localFiles,
  onAddFiles,
  onRemoveFile,
  onAttachExisting,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [listening, setListening] = useState(false);

  // Auto-grow the textarea up to a max height.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const slashCommand = parseSlashCommand(value);
  const attachedFiles = localFiles.filter((file) => file.documentId);
  const hasAttachments = attachments.length > 0;
  const disabled = slashCommand
    ? true
    : (!value.trim() && !hasAttachments) || sending;
  const addFiles = (files: FileList | File[]) => onAddFiles(Array.from(files));
  const startVoice = () => {
    const Recognition =
      (window as any).SpeechRecognition ??
      (window as any).webkitSpeechRecognition;
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onresult = (event: any) =>
      onChange(`${value}${value ? " " : ""}${event.results[0][0].transcript}`);
    recognition.start();
  };

  return (
    <div
      className="border-t-2 border-[#25211b] bg-white/70 p-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        addFiles(event.dataTransfer.files);
      }}
    >
      {slashCommand?.command === "attach" && (
        <SlashAttachPicker
          query={slashCommand.query}
          onSelect={(document) => {
            onAttachExisting(document);
            onChange("");
          }}
        />
      )}
      {slashCommand?.command === "docs" && (
        <div className="mb-2 max-h-64 overflow-y-auto rounded-2xl border-2 border-[#25211b] bg-white p-2 shadow-[0_4px_0_#25211b]">
          <div className="mb-1.5 px-1 text-[0.65rem] font-bold uppercase tracking-wide text-[#7a6b5c]">
            Attached to this chat
          </div>
          {attachedFiles.length === 0 ? (
            <div className="px-2 py-3 text-sm font-semibold text-[#7a6b5c]">
              No documents attached yet — try /attach or the paperclip button.
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {attachedFiles.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-[#25211b]"
                >
                  <FileText className="size-4 shrink-0 text-[#7a6b5c]" />
                  <span className="flex-1 truncate">{file.name}</span>
                  <DocumentStatusIcon status={file.status} />
                  <span className="shrink-0 text-xs font-medium text-[#7a6b5c]">
                    {fileStatusLabel(file)}
                  </span>
                  <button
                    onClick={() => onRemoveFile(file)}
                    aria-label={`Remove ${file.name}`}
                    className="rounded p-0.5 hover:bg-[#ffc4df]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-2xl border-2 border-[#25211b] bg-[#fff7df] p-2 shadow-[0_4px_0_#25211b]">
        {localFiles.length ? (
          <div className="flex flex-wrap gap-1.5">
            {localFiles.map((file) => (
              <span
                key={file.id}
                title={fileStatusLabel(file)}
                className="inline-flex items-center gap-1 rounded-md bg-[#ffc4df] px-2 py-1 text-xs font-bold"
              >
                <FileText className="size-3" />
                {file.name}
                <DocumentStatusIcon status={file.status} />
                <button
                  onClick={() => onRemoveFile(file)}
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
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

        <div className="flex items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="grid size-9 shrink-0 place-items-center rounded-xl text-[#7a6b5c] hover:bg-white hover:text-[#7c5cff]"
            aria-label="Attach document"
            title="Attach a PDF, Markdown, or text document to chat with"
          >
            <Paperclip className="size-5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_DOCUMENT_TYPES}
            className="hidden"
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                // /attach and /docs are resolved by picking an item, not by
                // hitting Enter — a bare Enter while one is active just does
                // nothing rather than sending the raw "/attach ..." text.
                if (!slashCommand) onSend();
              }
            }}
            rows={1}
            placeholder="Ask about your canvas... (try /attach or /docs)"
            className="max-h-40 flex-1 resize-none bg-transparent py-2 font-[var(--font-nunito)] text-sm font-semibold text-[#25211b] outline-none placeholder:text-[#7a6b5c]"
          />
          <button
            onClick={startVoice}
            className={`grid size-9 shrink-0 place-items-center rounded-xl ${listening ? "bg-[#e9e2ff] text-[#7c5cff]" : "text-[#7a6b5c] hover:bg-white hover:text-[#7c5cff]"}`}
            aria-label="Dictate message"
            title="Dictate message"
          >
            <Mic className="size-5" />
          </button>
          <button
            onClick={onSend}
            disabled={disabled}
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#7c5cff] text-white shadow-[0_3px_0_#25211b] transition hover:-translate-y-0.5 hover:bg-[#674bf2] disabled:opacity-40"
            aria-label="Send message"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
