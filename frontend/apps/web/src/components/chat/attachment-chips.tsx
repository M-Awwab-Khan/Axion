"use client";

import {
  Clapperboard,
  FileText,
  Flame,
  GraduationCap,
  Image as ImageIcon,
  Pencil,
} from "lucide-react";

import type { CanvasAttachment } from "@/components/canvas/types";

type Props = {
  attachments: CanvasAttachment[];
};

const ICON = {
  text: Pencil,
  pdf: FileText,
  image: ImageIcon,
  video: Clapperboard,
  diagram: FileText,
  quiz: GraduationCap,
  flashcard_set: Flame,
} as const;

/**
 * Read-only chips reflecting whatever is currently selected on the canvas.
 * There is no manual remove because the source of truth is the selection —
 * deselect on the canvas and the chip disappears.
 */
export default function AttachmentChips({ attachments }: Props) {
  if (attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 border-t border-[#25211b]/10 px-4 pt-3">
      {attachments.map((file, i) => {
        const Icon = ICON[file.kind] ?? FileText;
        return (
          <span
            key={file.shapeId || i}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#b8f7d4] px-3 py-1 text-xs font-bold text-[#25211b] ring-2 ring-[#25211b]"
          >
            <Icon className="size-3" />
            {file.name}
          </span>
        );
      })}
    </div>
  );
}
