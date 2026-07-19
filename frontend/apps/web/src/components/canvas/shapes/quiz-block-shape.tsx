"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BaseBoxShapeUtil, HTMLContainer, Rectangle2d, T } from "tldraw";
import "./registry";

export type QuizBlockShape = {
  id: string;
  type: "quiz-block";
  props: {
    questions: {
      question: string;
      options: string[];
      correct_index: number;
    }[];
    w: number;
    h: number;
  };
};

const questionValidator = T.object({
  question: T.string,
  options: T.arrayOf(T.string),
  correct_index: T.number,
});

export class QuizBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "quiz-block" as const;

  static override props = {
    questions: T.arrayOf(questionValidator),
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): QuizBlockShape["props"] {
    return {
      questions: [
        {
          question: "New question?",
          options: ["Option A", "Option B", "Option C", "Option D"],
          correct_index: 0,
        },
      ],
      w: 340,
      h: 260,
    };
  }

  override getGeometry(shape: QuizBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: QuizBlockShape) {
    return <QuizView shape={shape} />;
  }

  override getIndicatorPath(shape: QuizBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(0, 0, w, h, 8);
    return p;
  }
}

/** One-question-at-a-time MCQ; answer state is local only (v1). */
function QuizView({ shape }: { shape: QuizBlockShape }) {
  const { questions, w, h } = shape.props;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Record<number, number | null>>({});

  const total = questions.length;
  const safeIndex = Math.min(index, Math.max(total - 1, 0));
  const question = questions[safeIndex] ?? {
    question: "No questions yet.",
    options: [],
    correct_index: -1,
  };
  const picked = selected[safeIndex];
  const answered = picked !== undefined && picked !== null;

  const go = (delta: number) => {
    setIndex((i) => Math.max(0, Math.min(total - 1, i + delta)));
  };

  const stopPropagation = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <HTMLContainer
      className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <div className="flex items-center justify-between bg-[#7c5cff] px-3 py-1.5 text-xs font-bold text-white">
        <span>Quiz</span>
        <span>
          Question {total ? safeIndex + 1 : 0} of {total}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-3">
        <p className="text-sm font-bold leading-snug text-[#25211b]">
          {question.question}
        </p>
        <div className="flex flex-1 flex-col gap-1.5">
          {question.options.map((opt, oi) => {
            const isPicked = picked === oi;
            const isCorrect = oi === question.correct_index;
            let cls =
              "border-2 border-[#25211b]/20 bg-[#fff7df] text-[#25211b]";
            if (answered && isCorrect) {
              cls = "border-2 border-[#25211b] bg-[#b8f7d4] text-[#25211b]";
            } else if (answered && isPicked && !isCorrect) {
              cls = "border-2 border-[#25211b] bg-[#ffc4df] text-[#25211b]";
            }
            return (
              <button
                key={oi}
                onPointerDown={stopPropagation}
                onClick={() => setSelected((s) => ({ ...s, [safeIndex]: oi }))}
                className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold ${cls}`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between border-t-2 border-[#25211b]/10 px-2 py-1.5">
        <button
          onPointerDown={stopPropagation}
          onClick={() => go(-1)}
          disabled={safeIndex === 0}
          className="grid size-7 place-items-center rounded-lg text-[#25211b] hover:bg-[#fff7df] disabled:opacity-30"
          aria-label="Previous question"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7a6b5c]">
          choose an answer
        </span>
        <button
          onPointerDown={stopPropagation}
          onClick={() => go(1)}
          disabled={safeIndex >= total - 1}
          className="grid size-7 place-items-center rounded-lg text-[#25211b] hover:bg-[#fff7df] disabled:opacity-30"
          aria-label="Next question"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </HTMLContainer>
  );
}
