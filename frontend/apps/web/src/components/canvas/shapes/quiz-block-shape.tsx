"use client";

import { useState } from "react";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
} from "tldraw";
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

/** Interactive MCQ list; per-question answered state is local only (v1). */
function QuizView({ shape }: { shape: QuizBlockShape }) {
  const { questions, w, h } = shape.props;
  const [selected, setSelected] = useState<Record<number, number | null>>({});

  const stopPropagation = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <HTMLContainer
      className="flex flex-col overflow-y-auto rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <div className="bg-[#7c5cff] px-3 py-1.5 text-xs font-bold text-white">
        Quiz · {questions.length} question{questions.length === 1 ? "" : "s"}
      </div>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
        {questions.map((q, qi) => {
          const picked = selected[qi];
          const answered = picked !== undefined && picked !== null;
          return (
            <div key={qi} className="flex flex-col gap-1.5">
              <p className="text-sm font-bold text-[#25211b]">{q.question}</p>
              {q.options.map((opt, oi) => {
                const isPicked = picked === oi;
                const isCorrect = oi === q.correct_index;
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
                    onClick={() => setSelected((s) => ({ ...s, [qi]: oi }))}
                    className={`rounded-lg px-2.5 py-1 text-left text-xs font-semibold ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </HTMLContainer>
  );
}
