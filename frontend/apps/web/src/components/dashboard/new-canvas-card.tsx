"use client";

import { Plus } from "lucide-react";
import { motion } from "framer-motion";

type Props = {
  index: number;
  onClick: () => void;
};

export default function NewCanvasCard({ index, onClick }: Props) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06 }}
      onClick={onClick}
      className="group flex min-h-[17rem] flex-col items-center justify-center gap-4 rounded-[2rem] border-[3px] border-dashed border-[#25211b]/25 bg-white/50 p-8 text-center transition hover:border-[#7c5cff] hover:bg-white hover:shadow-[0_8px_0_#7c5cff40]"
    >
      <div className="grid size-14 place-items-center rounded-2xl border-2 border-[#25211b]/20 bg-[#fff7df] transition group-hover:border-[#7c5cff] group-hover:bg-[#7c5cff]/10">
        <Plus className="size-7 text-[#25211b]/40 transition group-hover:text-[#7c5cff]" />
      </div>
      <div>
        <p className="font-display text-lg font-black text-[#25211b]/50 transition group-hover:text-[#25211b]">
          New canvas
        </p>
        <p className="mt-1 text-xs font-semibold text-[#7a6b5c]/60 transition group-hover:text-[#7a6b5c]">
          Start a fresh study space
        </p>
      </div>
    </motion.button>
  );
}
