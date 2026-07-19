"use client";

import { motion } from "framer-motion";
import { Plus } from "lucide-react";

type Props = { onCreateNew: () => void };

export default function EmptyState({ onCreateNew }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="mx-auto flex max-w-md flex-col items-center gap-6 py-20 text-center"
    >
      {/* Decorative scattered cards */}
      <div className="relative h-36 w-72">
        <div className="absolute left-2 top-4 h-20 w-32 -rotate-6 rounded-2xl bg-[#ffe38a] shadow-[0_5px_0_#25211b] ring-2 ring-[#25211b]" />
        <div className="absolute right-2 top-6 h-20 w-32 rotate-4 rounded-2xl bg-[#b8f7d4] shadow-[0_5px_0_#25211b] ring-2 ring-[#25211b]" />
        <div className="absolute bottom-0 left-1/2 h-16 w-28 -translate-x-1/2 rounded-2xl bg-[#ffc4df] shadow-[0_5px_0_#25211b] ring-2 ring-[#25211b]" />
      </div>

      <div>
        <h2 className="font-display text-3xl font-black text-[#25211b]">
          Your study desk is empty
        </h2>
        <p className="mt-2 font-sans text-base font-semibold text-[#7a6b5c]">
          Create your first canvas to start collecting notes, asking questions,
          and building visual explanations.
        </p>
      </div>

      <button
        onClick={onCreateNew}
        className="flex items-center gap-2 rounded-full bg-[#7c5cff] px-6 py-3 font-sans text-base font-black text-white shadow-[0_6px_0_#25211b] transition hover:-translate-y-0.5 hover:bg-[#674bf2]"
      >
        <Plus className="size-4" /> Create my first canvas
      </button>
    </motion.div>
  );
}
