"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { ArrowRight, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import type { Canvas } from "@/lib/canvas-list-store";
import { formatRelativeTime } from "@/lib/relative-time";
import CanvasThumbnail from "./canvas-thumbnail";

type Props = {
  canvas: Canvas;
  index: number;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

export default function CanvasCard({
  canvas,
  index,
  onRename,
  onDelete,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(canvas.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isRenaming) inputRef.current?.select();
  }, [isRenaming]);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== canvas.name) onRename(canvas.id, trimmed);
    else setDraftName(canvas.name);
    setIsRenaming(false);
  };

  const handleDeleteClick = () => {
    if (confirmDelete) {
      onDelete(canvas.id);
    } else {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
    }
    setMenuOpen(false);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06 }}
      className="group flex flex-col overflow-hidden rounded-[2rem] bg-white ring-2 ring-[#25211b] shadow-[0_8px_0_#25211b] transition hover:-translate-y-1 hover:shadow-[0_12px_0_#25211b]"
    >
      <CanvasThumbnail canvasId={canvas.id} />

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          {isRenaming ? (
            <input
              ref={inputRef}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  setDraftName(canvas.name);
                  setIsRenaming(false);
                }
              }}
              className="flex-1 rounded-lg border-2 border-[#7c5cff] bg-[#fff7df] px-2 py-0.5 font-display text-xl font-black text-[#25211b] outline-none"
            />
          ) : (
            <h2 className="flex-1 font-display text-xl font-black leading-tight text-[#25211b]">
              {canvas.name}
            </h2>
          )}

          {/* Options menu */}
          <div ref={menuRef} className="relative shrink-0">
            <button
              onClick={() => {
                setMenuOpen((v) => !v);
                setConfirmDelete(false);
              }}
              className="grid size-8 place-items-center rounded-xl text-[#7a6b5c] opacity-0 transition hover:bg-[#25211b]/8 group-hover:opacity-100"
              aria-label="Canvas options"
            >
              <MoreHorizontal className="size-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-9 z-20 min-w-[9rem] overflow-hidden rounded-2xl border-2 border-[#25211b] bg-white shadow-[0_6px_0_#25211b]">
                <button
                  onClick={() => {
                    setIsRenaming(true);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-bold text-[#25211b] hover:bg-[#fff7df]"
                >
                  <Pencil className="size-3.5" /> Rename
                </button>
                <button
                  onClick={handleDeleteClick}
                  className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-bold transition ${
                    confirmDelete
                      ? "bg-red-50 text-red-600"
                      : "text-[#25211b] hover:bg-[#ffc4df]"
                  }`}
                >
                  <Trash2 className="size-3.5" />
                  {confirmDelete ? "Confirm delete?" : "Delete"}
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="text-xs font-semibold text-[#7a6b5c]">
          {canvas.block_count} {canvas.block_count === 1 ? "block" : "blocks"} ·{" "}
          {formatRelativeTime(canvas.updated_at)}
        </p>

        <Link
          href={`/canvas?id=${canvas.id}`}
          className="mt-auto flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#25211b] bg-[#fff7df] py-2 text-sm font-black text-[#25211b] shadow-[0_3px_0_#25211b] transition hover:-translate-y-0.5 hover:bg-white"
        >
          Open canvas <ArrowRight className="size-4" />
        </Link>
      </div>
    </motion.article>
  );
}
