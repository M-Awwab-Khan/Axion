"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

import { listDocumentsApi, type DocumentAsset } from "@/lib/api/documents";
import { documentStatusLabel, DocumentStatusIcon } from "@/lib/document-status";

type Props = {
  /** Text typed after "/attach" — filters the library by filename. */
  query: string;
  onSelect: (document: DocumentAsset) => void;
};

/** Inline popover for the /attach slash command — lists the user's document
 * library (fetched fresh each time it mounts, i.e. each time the user types
 * "/attach") so newly-uploaded documents show up without a stale cache. */
export default function SlashAttachPicker({ query, onSelect }: Props) {
  const [documents, setDocuments] = useState<DocumentAsset[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDocumentsApi()
      .then((docs) => {
        if (!cancelled) setDocuments(docs);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load your document library.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = (documents ?? []).filter((doc) =>
    doc.filename.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="mb-2 max-h-64 overflow-y-auto rounded-2xl border-2 border-[#25211b] bg-white p-2 shadow-[0_4px_0_#25211b]">
      <div className="mb-1.5 px-1 text-[0.65rem] font-bold uppercase tracking-wide text-[#7a6b5c]">
        Attach a document —{" "}
        {query.trim() ? `matching "${query.trim()}"` : "type to search"}
      </div>
      {documents === null ? (
        <div className="flex items-center gap-2 px-2 py-3 text-sm font-semibold text-[#7a6b5c]">
          <Loader2 className="size-4 animate-spin" /> Loading your library…
        </div>
      ) : error ? (
        <div className="px-2 py-3 text-sm font-semibold text-[#c1272d]">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-2 py-3 text-sm font-semibold text-[#7a6b5c]">
          {documents.length === 0
            ? "No documents in your library yet — attach one from the paperclip or the document library."
            : "No documents match."}
        </div>
      ) : (
        <div className="flex flex-col gap-0.5">
          {filtered.map((doc) => (
            <button
              key={doc.id}
              onClick={() => onSelect(doc)}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-[#25211b] hover:bg-[#fff7df]"
            >
              <FileText className="size-4 shrink-0 text-[#7a6b5c]" />
              <span className="flex-1 truncate">{doc.filename}</span>
              <DocumentStatusIcon status={doc.status} />
              <span className="shrink-0 text-xs font-medium text-[#7a6b5c]">
                {documentStatusLabel(doc.status, doc.error_message)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
