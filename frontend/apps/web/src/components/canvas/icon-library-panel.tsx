"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";

import { IconRenderer } from "@/lib/icons/icon-renderer";
import {
  ICON_CATEGORIES,
  searchIcons,
  type IconCatalogItem,
  type IconCategory,
} from "@/lib/icons/icon-catalog";

type Props = {
  onClose: () => void;
  onSelect: (icon: IconCatalogItem) => void;
};

export default function IconLibraryPanel({ onClose, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IconCategory | undefined>();
  const icons = searchIcons(query, category).slice(0, 240);

  return (
    <div className="absolute left-20 top-1/2 z-50 flex max-h-[78vh] w-[min(720px,calc(100vw-7rem))] -translate-y-1/2 flex-col rounded-3xl border-2 border-[#25211b] bg-[#fff7df] p-4 shadow-[0_6px_0_#25211b]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[#25211b]">Icon library</h2>
          <p className="text-xs font-medium text-[#62594b]">
            Open generic icons for diagrams
          </p>
        </div>
        <button
          onClick={onClose}
          className="grid size-9 place-items-center rounded-full bg-white text-[#25211b] shadow-[0_2px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5 hover:bg-[#fff7df]"
          aria-label="Close icon library"
        >
          <X className="size-4 stroke-[3]" />
        </button>
      </div>

      <label className="mb-3 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[#25211b] ring-2 ring-[#25211b]">
        <Search className="size-4 text-[#62594b]" />
        <input
          className="w-full bg-transparent text-sm font-semibold text-[#25211b] outline-none placeholder:text-[#8a7b66]"
          placeholder="Search server, team, chart, API..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <div className="mb-3 flex max-h-20 flex-wrap gap-2 overflow-y-auto pr-1">
        <button
          onClick={() => setCategory(undefined)}
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ring-2 ring-[#25211b] ${
            !category ? "bg-[#25211b] text-white" : "bg-white text-[#25211b]"
          }`}
        >
          All
        </button>
        {ICON_CATEGORIES.map((item) => (
          <button
            key={item.id}
            onClick={() => setCategory(item.id)}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ring-2 ring-[#25211b] ${
              category === item.id
                ? "bg-[#25211b] text-white"
                : "bg-white text-[#25211b]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {icons.length ? (
        <div className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
          {icons.map((icon) => (
            <button
              key={icon.id}
              onClick={() => onSelect(icon)}
              className="flex min-h-24 flex-col items-center justify-center rounded-2xl bg-white p-2 text-[#25211b] ring-1 ring-[#25211b]/20 transition hover:-translate-y-0.5 hover:ring-2 hover:ring-[#25211b]"
              title={icon.name}
            >
              <IconRenderer iconId={icon.id} className="mb-2 size-7" />
              <span className="line-clamp-2 text-center text-[11px] font-bold leading-tight">
                {icon.name}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid min-h-40 place-items-center rounded-2xl bg-white text-sm font-semibold text-[#62594b]">
          No icons found
        </div>
      )}
    </div>
  );
}
