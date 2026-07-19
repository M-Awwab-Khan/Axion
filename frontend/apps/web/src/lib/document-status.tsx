import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import type { DocumentStatus } from "@/lib/api/documents";

/** Shared between the chat composer's file chips and the document library
 * panel so both surfaces describe document-worker ingestion status the same way. */
export function documentStatusLabel(
  status: DocumentStatus | "uploading" | undefined,
  errorMessage?: string | null,
): string {
  switch (status) {
    case "uploading":
      return "Uploading…";
    case "uploaded":
    case "queued":
      return "Queued…";
    case "parsing":
      return "Parsing…";
    case "chunking":
      return "Chunking…";
    case "embedding":
      return "Embedding…";
    case "summarizing":
      return "Summarizing…";
    case "ready":
      return "Ready";
    case "failed":
      return errorMessage || "Failed";
    default:
      return "";
  }
}

export function DocumentStatusIcon({
  status,
  className = "size-3",
}: {
  status?: DocumentStatus | "uploading";
  className?: string;
}) {
  if (status === "ready")
    return <CheckCircle2 className={`${className} text-[#1f8a4c]`} />;
  if (status === "failed")
    return <AlertCircle className={`${className} text-[#c1272d]`} />;
  if (status) return <Loader2 className={`${className} animate-spin`} />;
  return null;
}
