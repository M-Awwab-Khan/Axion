"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";

export type FlashcardDraft = { front: string; back: string };

type Props = {
  onClose: () => void;
  onConfirm: (cards: FlashcardDraft[]) => void;
};

export default function FlashcardModal({ onClose, onConfirm }: Props) {
  const [cards, setCards] = useState<FlashcardDraft[]>([
    { front: "", back: "" },
  ]);

  const updateCard = (i: number, field: keyof FlashcardDraft, value: string) =>
    setCards((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)),
    );

  const addCard = () => setCards((prev) => [...prev, { front: "", back: "" }]);

  const removeCard = (i: number) =>
    setCards((prev) => prev.filter((_, idx) => idx !== i));

  const handleSubmit = () => {
    const valid = cards.filter((c) => c.front.trim() || c.back.trim());
    if (valid.length === 0) return;
    onConfirm(valid);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40"
      onPointerDown={onClose}
    >
      <div
        className="flex w-full max-w-lg flex-col gap-4 rounded-2xl border-2 border-[#25211b] bg-[#fff7df] p-5 shadow-[0_6px_0_#25211b]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#25211b]">
            New Flashcard Set
          </h2>
          <button
            onClick={onClose}
            className="grid size-7 place-items-center rounded-lg text-[#25211b] hover:bg-[#ffc4df]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pr-1">
          {cards.map((card, i) => (
            <div
              key={i}
              className="flex flex-col gap-2 rounded-xl border-2 border-[#25211b]/20 bg-white p-3"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#7a6b5c]">
                <span>Card {i + 1}</span>
                {cards.length > 1 && (
                  <button
                    onClick={() => removeCard(i)}
                    className="grid size-6 place-items-center rounded-lg text-[#25211b] hover:bg-[#ffc4df]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <input
                value={card.front}
                onChange={(e) => updateCard(i, "front", e.target.value)}
                placeholder="Front (question / term)"
                className="w-full rounded-lg border-2 border-[#25211b]/20 bg-[#fff7df] px-2.5 py-1.5 text-sm text-[#25211b] outline-none focus:border-[#25211b] placeholder:text-[#7a6b5c]"
              />
              <input
                value={card.back}
                onChange={(e) => updateCard(i, "back", e.target.value)}
                placeholder="Back (answer / definition)"
                className="w-full rounded-lg border-2 border-[#25211b]/20 bg-[#fff7df] px-2.5 py-1.5 text-sm text-[#25211b] outline-none focus:border-[#25211b] placeholder:text-[#7a6b5c]"
              />
            </div>
          ))}
        </div>

        <button
          onClick={addCard}
          className="flex items-center gap-1.5 self-start rounded-xl border-2 border-dashed border-[#25211b]/30 px-3 py-1.5 text-xs font-semibold text-[#25211b] hover:border-[#25211b] hover:bg-white"
        >
          <Plus className="size-3.5" /> Add card
        </button>

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-xl border-2 border-[#25211b]/20 px-4 py-1.5 text-sm font-semibold text-[#25211b] hover:bg-white"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="rounded-xl border-2 border-[#25211b] bg-[#ffc4df] px-4 py-1.5 text-sm font-bold text-[#25211b] shadow-[0_3px_0_#25211b] hover:-translate-y-0.5 transition"
          >
            Add to Canvas
          </button>
        </div>
      </div>
    </div>
  );
}
