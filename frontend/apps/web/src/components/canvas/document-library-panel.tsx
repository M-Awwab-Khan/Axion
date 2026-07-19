"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Library,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  deleteDocumentApi,
  isTerminalDocumentStatus,
  listDocumentsApi,
  uploadDocumentApi,
  type DocumentAsset,
} from "@/lib/api/documents";
import { documentStatusLabel, DocumentStatusIcon } from "@/lib/document-status";

type Props = {
  onClose: () => void;
  onAddToCanvas: (documents: DocumentAsset[]) => void;
};

const ACCEPTED_DOCUMENT_TYPES =
  "application/pdf,text/markdown,text/plain,.pdf,.md,.markdown,.txt";
const POLL_INTERVAL_MS = 3000;

export default function DocumentLibraryPanel({
  onClose,
  onAddToCanvas,
}: Props) {
  const [documents, setDocuments] = useState<DocumentAsset[] | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    listDocumentsApi()
      .then(setDocuments)
      .catch(() => toast.error("Failed to load your document library."));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Poll while anything visible is still processing, so status/badges update live.
  useEffect(() => {
    if (!documents?.some((doc) => !isTerminalDocumentStatus(doc.status)))
      return;
    const timer = setTimeout(refresh, POLL_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [documents, refresh]);

  const handleUpload = async (files: FileList | File[]) => {
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        try {
          await uploadDocumentApi(file);
        } catch (err) {
          console.error("Upload failed", file.name, err);
          toast.error(`Failed to upload ${file.name}`);
        }
      }
      refresh();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: DocumentAsset) => {
    if (
      !window.confirm(
        `Delete "${doc.filename}" from your library? This also removes it from any chats currently using it.`,
      )
    )
      return;
    try {
      await deleteDocumentApi(doc.id);
      setDocuments(
        (current) => current?.filter((d) => d.id !== doc.id) ?? null,
      );
      setSelected((current) => {
        const next = new Set(current);
        next.delete(doc.id);
        return next;
      });
    } catch (err) {
      console.error("Delete failed", doc.id, err);
      toast.error(`Failed to delete ${doc.filename}`);
    }
  };

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddSelectedToCanvas = () => {
    if (!documents) return;
    const docs = documents.filter((doc) => selected.has(doc.id));
    if (!docs.length) return;
    onAddToCanvas(docs);
    setSelected(new Set());
  };

  const filtered = (documents ?? []).filter((doc) =>
    doc.filename.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="absolute left-20 top-1/2 z-50 flex max-h-[78vh] w-[min(640px,calc(100vw-7rem))] -translate-y-1/2 flex-col rounded-3xl border-2 border-[#25211b] bg-[#fff7df] p-4 shadow-[0_6px_0_#25211b]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Library className="size-5 text-[#7c5cff]" />
          <div>
            <h2 className="text-lg font-black text-[#25211b]">
              Document library
            </h2>
            <p className="text-xs font-medium text-[#62594b]">
              Your uploaded PDFs, Markdown, and text files
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="grid size-9 place-items-center rounded-full bg-white text-[#25211b] shadow-[0_2px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5 hover:bg-[#fff7df]"
          aria-label="Close document library"
        >
          <X className="size-4 stroke-[3]" />
        </button>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[#25211b] ring-2 ring-[#25211b]">
          <Search className="size-4 text-[#62594b]" />
          <input
            className="w-full bg-transparent text-sm font-semibold text-[#25211b] outline-none placeholder:text-[#8a7b66]"
            placeholder="Search your documents..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-[#7c5cff] px-3 py-2 text-sm font-bold text-white shadow-[0_3px_0_#25211b] transition hover:-translate-y-0.5 disabled:opacity-50"
        >
          <Upload className="size-4" /> Upload
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_DOCUMENT_TYPES}
          className="hidden"
          onChange={(event) => {
            if (event.target.files?.length)
              void handleUpload(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {documents === null ? (
        <div className="grid min-h-40 place-items-center rounded-2xl bg-white text-sm font-semibold text-[#62594b]">
          Loading…
        </div>
      ) : filtered.length === 0 ? (
        <div className="grid min-h-40 place-items-center rounded-2xl bg-white text-sm font-semibold text-[#62594b]">
          {documents.length === 0
            ? "No documents yet — upload a PDF, Markdown, or text file."
            : "No documents match your search."}
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
          {filtered.map((doc) => {
            const isSelected = selected.has(doc.id);
            return (
              <div
                key={doc.id}
                className={`flex items-center gap-2 rounded-2xl bg-white p-2.5 ring-1 ring-[#25211b]/15 ${isSelected ? "ring-2 ring-[#7c5cff]" : ""}`}
              >
                <button
                  onClick={() => toggleSelected(doc.id)}
                  aria-label={
                    isSelected
                      ? `Deselect ${doc.filename}`
                      : `Select ${doc.filename}`
                  }
                  className={`grid size-6 shrink-0 place-items-center rounded-md ring-2 ${isSelected ? "bg-[#7c5cff] ring-[#7c5cff]" : "ring-[#25211b]/20"}`}
                >
                  {isSelected && <CheckCircle2 className="size-4 text-white" />}
                </button>
                <FileText className="size-4 shrink-0 text-[#7a6b5c]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#25211b]">
                    {doc.filename}
                  </div>
                  <div className="flex items-center gap-1 text-xs font-medium text-[#7a6b5c]">
                    <DocumentStatusIcon
                      status={doc.status}
                      className="size-2.5"
                    />
                    {documentStatusLabel(doc.status, doc.error_message)}
                  </div>
                </div>
                <button
                  onClick={() => void handleDelete(doc)}
                  aria-label={`Delete ${doc.filename}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-[#7a6b5c] hover:bg-[#ffc4df] hover:text-[#25211b]"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-[#25211b]/10 pt-3">
        <span className="text-xs font-semibold text-[#62594b]">
          {selected.size
            ? `${selected.size} selected`
            : "Select documents to add to the canvas"}
        </span>
        <button
          onClick={handleAddSelectedToCanvas}
          disabled={!selected.size}
          className="rounded-xl bg-[#7c5cff] px-4 py-2 text-sm font-bold text-white shadow-[0_3px_0_#25211b] transition hover:-translate-y-0.5 disabled:opacity-40"
        >
          Add to canvas
        </button>
      </div>
    </div>
  );
}
