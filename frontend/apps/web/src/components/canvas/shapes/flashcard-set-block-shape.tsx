"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
} from "tldraw";
import "./registry";

export type FlashcardSetBlockShape = {
  id: string;
  type: "flashcard-set-block";
  props: {
    cards: {
      front: string;
      back: string;
    }[];
    w: number;
    h: number;
  };
};

const cardValidator = T.object({
  front: T.string,
  back: T.string,
});

export class FlashcardSetBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "flashcard-set-block" as const;

  static override props = {
    cards: T.arrayOf(cardValidator),
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): FlashcardSetBlockShape["props"] {
    return {
      cards: [
        { front: "Front", back: "Back" },
      ],
      w: 320,
      h: 220,
    };
  }

  override getGeometry(shape: FlashcardSetBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: FlashcardSetBlockShape) {
    return <FlashcardView shape={shape} />;
  }

  override getIndicatorPath(shape: FlashcardSetBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(0, 0, w, h, 8);
    return p;
  }
}

/** Flippable card with prev/next nav; index + flip state are local (v1). */
function FlashcardView({ shape }: { shape: FlashcardSetBlockShape }) {
  const { cards, w, h } = shape.props;
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const total = cards.length;
  const card = cards[Math.min(index, total - 1)] ?? { front: "", back: "" };

  const go = (delta: number) => {
    setFlipped(false);
    setIndex((i) => Math.max(0, Math.min(total - 1, i + delta)));
  };

  const stopPropagation = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <HTMLContainer
      className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <div className="flex items-center justify-between bg-[#ffc4df] px-3 py-1.5 text-xs font-bold text-[#25211b]">
        <span>Flashcards</span>
        <span>
          Card {Math.min(index + 1, total)} of {total}
        </span>
      </div>

      <button
        onPointerDown={stopPropagation}
        onClick={() => setFlipped((f) => !f)}
        className="flex flex-1 items-center justify-center p-4 text-center"
      >
        <span className="text-sm font-bold text-[#25211b]">
          {flipped ? card.back : card.front}
        </span>
      </button>

      <div className="flex items-center justify-between border-t-2 border-[#25211b]/10 px-2 py-1.5">
        <button
          onPointerDown={stopPropagation}
          onClick={() => go(-1)}
          disabled={index === 0}
          className="grid size-7 place-items-center rounded-lg text-[#25211b] hover:bg-[#fff7df] disabled:opacity-30"
          aria-label="Previous card"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7a6b5c]">
          tap card to flip
        </span>
        <button
          onPointerDown={stopPropagation}
          onClick={() => go(1)}
          disabled={index >= total - 1}
          className="grid size-7 place-items-center rounded-lg text-[#25211b] hover:bg-[#fff7df] disabled:opacity-30"
          aria-label="Next card"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </HTMLContainer>
  );
}
