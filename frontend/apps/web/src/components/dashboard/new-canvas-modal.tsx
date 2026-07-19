"use client";

import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";

type Props = {
  onClose: () => void;
  onConfirm: (name: string) => void;
};

export default function NewCanvasModal({ onClose, onConfirm }: Props) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(name.trim() || "Untitled canvas");
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4"
      onPointerDown={onClose}
    >
      <div
        className="w-full max-w-sm rounded-[2rem] border-2 border-[#25211b] bg-[#fff7df] p-6 shadow-[0_8px_0_#25211b]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-2xl font-black text-[#25211b]">
            New canvas
          </h2>
          <button
            onClick={onClose}
            className="grid size-8 place-items-center rounded-xl text-[#25211b] hover:bg-[#25211b]/10"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="canvas-name"
              className="mb-1.5 block text-xs font-black uppercase tracking-wide text-[#7a6b5c]"
            >
              Canvas name
            </label>
            <input
              ref={inputRef}
              id="canvas-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Physics Notes"
              maxLength={60}
              className="w-full rounded-2xl border-2 border-[#25211b] bg-white px-4 py-2.5 font-sans text-base font-bold text-[#25211b] shadow-[0_3px_0_#25211b] outline-none placeholder:font-semibold placeholder:text-[#7a6b5c] focus:border-[#7c5cff] focus:shadow-[0_3px_0_#7c5cff]"
              onKeyDown={(e) => e.key === "Escape" && onClose()}
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl border-2 border-[#25211b]/20 py-2.5 text-sm font-bold text-[#25211b] hover:bg-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 rounded-2xl border-2 border-[#25211b] bg-[#7c5cff] py-2.5 text-sm font-black text-white shadow-[0_4px_0_#25211b] transition hover:-translate-y-0.5 hover:bg-[#674bf2]"
            >
              Create canvas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
