"use client";

/**
 * Decorative mini-canvas thumbnail. Uses a deterministic colour and scattered
 * block shapes derived from the canvas id — no real canvas rendering needed.
 */

const PALETTES = [
  {
    bg: "bg-[#ffe38a]",
    block1: "bg-white/70",
    block2: "bg-[#ffc4df]/80",
    block3: "bg-white/50",
  },
  {
    bg: "bg-[#ffc4df]",
    block1: "bg-white/70",
    block2: "bg-[#ffe38a]/80",
    block3: "bg-white/50",
  },
  {
    bg: "bg-[#b8f7d4]",
    block1: "bg-white/70",
    block2: "bg-[#8ce8ff]/80",
    block3: "bg-white/50",
  },
  {
    bg: "bg-[#8ce8ff]",
    block1: "bg-white/70",
    block2: "bg-[#b8f7d4]/80",
    block3: "bg-white/50",
  },
  {
    bg: "bg-[#7c5cff]",
    block1: "bg-white/30",
    block2: "bg-[#ffc4df]/60",
    block3: "bg-white/20",
  },
] as const;

function paletteFor(id: string) {
  const hash = id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return PALETTES[hash % PALETTES.length];
}

type Props = { canvasId: string };

export default function CanvasThumbnail({ canvasId }: Props) {
  const p = paletteFor(canvasId);
  return (
    <div
      className={`relative h-36 overflow-hidden rounded-t-[calc(2rem-2px)] ${p.bg}`}
    >
      <div
        className={`absolute left-5 top-5 h-10 w-24 -rotate-6 rounded-xl ${p.block1} ring-1 ring-[#25211b]/15`}
      />
      <div
        className={`absolute right-7 top-8 h-8 w-20 rotate-4 rounded-xl ${p.block2} ring-1 ring-[#25211b]/15`}
      />
      <div
        className={`absolute bottom-6 left-12 h-7 w-28 rotate-2 rounded-lg ${p.block3} ring-1 ring-[#25211b]/15`}
      />
      <div
        className={`absolute bottom-4 right-5 h-5 w-14 -rotate-3 rounded-lg ${p.block1} ring-1 ring-[#25211b]/10`}
      />
    </div>
  );
}

export { paletteFor };
