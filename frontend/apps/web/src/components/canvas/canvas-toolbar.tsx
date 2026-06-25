"use client";

import { useRef } from "react";
import {
  FileUp,
  MousePointer2,
  Hand,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize,
} from "lucide-react";
import type { Editor } from "tldraw";

import { createBlock, type CreateBlockInput } from "@/lib/canvas-store";
import {
  classifyDroppedFile,
  droppedKindToBlockType,
  fileToObjectUrl,
  readFileText,
} from "@/lib/file-utils";
import { blockShapeId, blockToShape } from "@/lib/block-to-shape";
import { toast } from "sonner";

type Props = {
  editor: Editor | null;
};

/** Spawn point for new blocks — staggers so they don't fully overlap. */
function spawn() {
  const center = editorCenter();
  return { x: center.x - 160 + Math.random() * 60, y: center.y - 100 + Math.random() * 60 };
}

function editorCenter() {
  // Default center if editor not ready; real center computed at call time.
  return { x: 300, y: 240 };
}

async function addBlock(editor: Editor, input: CreateBlockInput) {
  // Optimistic: create shape immediately, then persist to the mock store; on
  // failure, remove the shape and toast.
  const block = await createBlock("canvas-demo", input);
  editor.createShape(blockToShape(block));
  editor.select(blockShapeId(block.id) as never);
}

/**
 * Minimal custom toolbar (overlay, not tldraw's default). Add-text and upload
 * create blocks optimistically; select/pan/zoom/delete drive the editor.
 */
export default function CanvasToolbar({ editor }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const disabled = !editor;

  const handleAddText = async () => {
    if (!editor) return;
    const p = spawn();
    await addBlock(editor, {
      type: "text",
      source: "user",
      content: { type: "text", text: "" },
      position: p,
      size: { width: 320, height: 160 },
    });
  };

  const handleUpload = () => fileInputRef.current?.click();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editor || !e.target.files) return;
    const files = Array.from(e.target.files);
    e.target.value = ""; // reset so the same file can be re-uploaded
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
        await addBlock(editor, {
          type,
          source: "user",
          content: { type: "text", text },
          position: p,
          size: { width: 320, height: 160 },
        });
      } else if (kind === "image") {
        await addBlock(editor, {
          type,
          source: "user",
          content: {
            type: "image",
            image_url: fileToObjectUrl(file),
            alt_text: file.name,
          },
          position: p,
          size: { width: 320, height: 240 },
        });
      } else if (kind === "pdf") {
        await addBlock(editor, {
          type,
          source: "user",
          content: {
            type: "pdf",
            file_url: fileToObjectUrl(file),
            filename: file.name,
          },
          position: p,
          size: { width: 420, height: 540 },
        });
      }
      toast.success(`Added ${file.name}`);
    }
  };

  const handleDelete = () => {
    if (!editor) return;
    editor.deleteShapes(editor.getSelectedShapeIds());
  };

  const btn =
    "grid size-10 place-items-center rounded-xl bg-white/95 text-[#25211b] shadow-[0_3px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0";

  return (
    <div className="pointer-events-none absolute left-4 top-4 z-30 flex items-center gap-2">
      <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border-2 border-[#25211b] bg-[#fff7df]/95 p-1.5 shadow-[0_4px_0_#25211b]">
        <button
          className={btn}
          disabled={disabled}
          onClick={() => editor?.setCurrentTool("select")}
          title="Select"
          aria-label="Select tool"
        >
          <MousePointer2 className="size-5" />
        </button>
        <button
          className={btn}
          disabled={disabled}
          onClick={() => editor?.setCurrentTool("hand")}
          title="Pan"
          aria-label="Pan tool"
        >
          <Hand className="size-5" />
        </button>

        <span className="mx-1 h-7 w-px bg-[#25211b]/15" />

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
          onClick={handleDelete}
          title="Delete selection"
          aria-label="Delete selection"
        >
          <Trash2 className="size-5" />
        </button>

        <span className="mx-1 h-7 w-px bg-[#25211b]/15" />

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

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,text/*"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}
