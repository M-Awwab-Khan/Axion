"use client";

import { useRef, useState } from "react";
import {
  FileUp,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize,
  BookOpen,
  GalleryThumbnails,
  Library,
  Shapes,
} from "lucide-react";
import type { Editor } from "tldraw";

import { createBlock, type CreateBlockInput } from "@/lib/canvas-store";
import {
  classifyDroppedFile,
  droppedKindToBlockType,
  readFileText,
} from "@/lib/file-utils";
import { uploadFileApi } from "@/lib/api/upload";
import { uploadDocumentApi, type DocumentAsset } from "@/lib/api/documents";
import { blockShapeId, blockToShape } from "@/lib/block-to-shape";
import { toast } from "sonner";
import DocumentLibraryPanel from "./document-library-panel";
import IconLibraryPanel from "./icon-library-panel";
import FlashcardModal, { type FlashcardDraft } from "./modals/flashcard-modal";
import QuizModal from "./modals/quiz-modal";
import type { IconCatalogItem } from "@/lib/icons/icon-catalog";
import type { QuizQuestion } from "@/types/blocks";

type Props = {
  editor: Editor | null;
  canvasId: string;
};

function spawn() {
  return { x: 300 + Math.random() * 60, y: 240 + Math.random() * 60 };
}

async function addBlock(
  editor: Editor,
  canvasId: string,
  input: CreateBlockInput,
) {
  const block = await createBlock(canvasId, input);
  editor.createShape(blockToShape(block));
  editor.select(blockShapeId(block.id) as never);
}

const DIVIDER = <div className="mx-auto h-px w-7 bg-[#25211b]/15" />;

export default function CanvasToolbar({ editor, canvasId }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [flashcardOpen, setFlashcardOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [iconLibraryOpen, setIconLibraryOpen] = useState(false);
  const [documentLibraryOpen, setDocumentLibraryOpen] = useState(false);

  const disabled = !editor;

  const handleAddText = async () => {
    if (!editor) return;
    await addBlock(editor, canvasId, {
      type: "text",
      source: "user",
      content: { type: "text", text: "" },
      position: spawn(),
      size: { width: 320, height: 160 },
    });
  };

  const handleUpload = () => fileInputRef.current?.click();

  /** Registers a pdf/text/markdown upload in the user-wide document library
   * too, so document-worker ingestion (parse/chunk/embed/summarize) starts
   * and it becomes available for /attach and /docs in chat. Best-effort —
   * failing to register shouldn't undo the canvas block that was already
   * created. */
  const registerInDocumentLibrary = async (file: File) => {
    try {
      const result = await uploadDocumentApi(file);
      if (!result.duplicate) {
        toast.success(`${file.name} added to your document library`);
      }
    } catch (err) {
      console.error("Failed to add to document library", file.name, err);
      toast.error(
        `Added ${file.name} to canvas, but failed to add it to your document library`,
      );
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editor || !e.target.files) return;
    const files = Array.from(e.target.files);
    e.target.value = "";
    for (const file of files) {
      const kind = classifyDroppedFile(file);
      if (!kind) {
        toast.error(`Unsupported file: ${file.name}`);
        continue;
      }
      const type = droppedKindToBlockType(kind);
      const p = spawn();
      if (kind === "text") {
        const text = await readFileText(file);
        await addBlock(editor, canvasId, {
          type,
          source: "user",
          content: { type: "text", text },
          position: p,
          size: { width: 320, height: 160 },
        });
        void registerInDocumentLibrary(file);
      } else if (kind === "image") {
        const toastId = toast.loading(`Uploading ${file.name}…`);
        try {
          const { url } = await uploadFileApi(file);
          await addBlock(editor, canvasId, {
            type,
            source: "user",
            content: { type: "image", image_url: url, alt_text: file.name },
            position: p,
            size: { width: 320, height: 240 },
          });
          toast.success(`Added ${file.name}`, { id: toastId });
        } catch {
          toast.error(`Failed to upload ${file.name}`, { id: toastId });
        }
        continue;
      } else if (kind === "pdf") {
        const toastId = toast.loading(`Uploading ${file.name}…`);
        try {
          const { url } = await uploadFileApi(file);
          await addBlock(editor, canvasId, {
            type,
            source: "user",
            content: { type: "pdf", file_url: url, filename: file.name },
            position: p,
            size: { width: 420, height: 540 },
          });
          toast.success(`Added ${file.name}`, { id: toastId });
          void registerInDocumentLibrary(file);
        } catch {
          toast.error(`Failed to upload ${file.name}`, { id: toastId });
        }
        continue;
      }
      toast.success(`Added ${file.name}`);
    }
  };

  const handleDelete = () => {
    if (!editor) return;
    editor.deleteShapes(editor.getSelectedShapeIds());
  };

  const handleCreateFlashcards = async (cards: FlashcardDraft[]) => {
    setFlashcardOpen(false);
    if (!editor) return;
    await addBlock(editor, canvasId, {
      type: "flashcard_set",
      source: "user",
      content: { type: "flashcard_set", cards },
      position: spawn(),
      size: { width: 320, height: 220 },
    });
    toast.success("Flashcard set added");
  };

  const handleCreateQuiz = async (questions: QuizQuestion[]) => {
    setQuizOpen(false);
    if (!editor) return;
    await addBlock(editor, canvasId, {
      type: "quiz",
      source: "user",
      content: { type: "quiz", questions },
      position: spawn(),
      size: { width: 340, height: 280 },
    });
    toast.success("Quiz added");
  };

  /** Document library panel's "Add to canvas" action — creates a pdf/text
   * block from a document already in the user's library (i.e. it may have
   * been uploaded from a different canvas entirely). Reuses the same
   * original file the library stored, fetched from its Cloudinary URL. */
  const handleAddDocumentsToCanvas = async (documents: DocumentAsset[]) => {
    if (!editor) return;
    for (const doc of documents) {
      const p = spawn();
      try {
        if (doc.mime_type === "application/pdf") {
          await addBlock(editor, canvasId, {
            type: "pdf",
            source: "user",
            content: {
              type: "pdf",
              file_url: doc.storage_url,
              filename: doc.filename,
            },
            position: p,
            size: { width: 420, height: 540 },
          });
        } else {
          const text = await fetch(doc.storage_url).then((res) => res.text());
          await addBlock(editor, canvasId, {
            type: "text",
            source: "user",
            content: { type: "text", text },
            position: p,
            size: { width: 320, height: 160 },
          });
        }
        toast.success(`Added ${doc.filename} to canvas`);
      } catch (err) {
        console.error("Failed to add document to canvas", doc.filename, err);
        toast.error(`Failed to add ${doc.filename} to canvas`);
      }
    }
  };

  const handleCreateIcon = async (icon: IconCatalogItem) => {
    setIconLibraryOpen(false);
    if (!editor) return;
    const bounds = editor.getViewportPageBounds();
    await addBlock(editor, canvasId, {
      type: "icon",
      source: "user",
      content: {
        type: "icon",
        icon_id: icon.id,
        label: icon.name,
        color: "#25211b",
        background: "#ffffff",
      },
      position: {
        x: bounds.x + bounds.w / 2 - 48,
        y: bounds.y + bounds.h / 2 - 56,
      },
      size: { width: 96, height: 112 },
    });
    toast.success(`Added ${icon.name}`);
  };

  const btn =
    "grid size-10 place-items-center rounded-xl bg-white/95 text-[#25211b] shadow-[0_3px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0";

  return (
    <>
      <div className="pointer-events-none absolute left-4 top-1/2 z-30 -translate-y-1/2 flex flex-col items-center gap-2">
        <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-2xl border-2 border-[#25211b] bg-[#fff7df]/95 p-1.5 shadow-[0_4px_0_#25211b]">
          <button
            className={btn}
            disabled={disabled}
            onClick={handleAddText}
            title="Add text note"
            aria-label="Add text note"
          >
            <Plus className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={handleUpload}
            title="Upload PDF or image"
            aria-label="Upload file"
          >
            <FileUp className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={() => setIconLibraryOpen(true)}
            title="Open icon library"
            aria-label="Open icon library"
          >
            <Shapes className="size-5" />
          </button>
          <button
            className={btn}
            onClick={() => setDocumentLibraryOpen(true)}
            title="Document library"
            aria-label="Open document library"
          >
            <Library className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={() => setFlashcardOpen(true)}
            title="Create flashcard set"
            aria-label="Create flashcard set"
          >
            <GalleryThumbnails className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={() => setQuizOpen(true)}
            title="Create quiz"
            aria-label="Create quiz"
          >
            <BookOpen className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={handleDelete}
            title="Delete selection"
            aria-label="Delete selection"
          >
            <Trash2 className="size-5" />
          </button>

          {DIVIDER}

          <button
            className={btn}
            disabled={disabled}
            onClick={() => editor?.zoomIn()}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={() => editor?.zoomOut()}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="size-5" />
          </button>
          <button
            className={btn}
            disabled={disabled}
            onClick={() => editor?.zoomToFit()}
            title="Zoom to fit"
            aria-label="Zoom to fit"
          >
            <Maximize className="size-5" />
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,text/*"
        className="hidden"
        onChange={handleFile}
      />

      {flashcardOpen && (
        <FlashcardModal
          onClose={() => setFlashcardOpen(false)}
          onConfirm={handleCreateFlashcards}
        />
      )}
      {quizOpen && (
        <QuizModal
          onClose={() => setQuizOpen(false)}
          onConfirm={handleCreateQuiz}
        />
      )}
      {iconLibraryOpen && (
        <IconLibraryPanel
          onClose={() => setIconLibraryOpen(false)}
          onSelect={handleCreateIcon}
        />
      )}
      {documentLibraryOpen && (
        <DocumentLibraryPanel
          onClose={() => setDocumentLibraryOpen(false)}
          onAddToCanvas={(documents) =>
            void handleAddDocumentsToCanvas(documents)
          }
        />
      )}
    </>
  );
}
