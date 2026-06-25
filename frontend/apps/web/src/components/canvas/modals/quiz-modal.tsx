"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { QuizQuestion } from "@/types/blocks";

type Props = {
  onClose: () => void;
  onConfirm: (questions: QuizQuestion[]) => void;
};

function emptyQuestion(): QuizQuestion {
  return { question: "", options: ["", "", "", ""], correct_index: 0 };
}

export default function QuizModal({ onClose, onConfirm }: Props) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([emptyQuestion()]);

  const updateQuestion = (i: number, text: string) =>
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === i ? { ...q, question: text } : q)),
    );

  const updateOption = (qi: number, oi: number, text: string) =>
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qi
          ? { ...q, options: q.options.map((o, j) => (j === oi ? text : o)) }
          : q,
      ),
    );

  const setCorrect = (qi: number, oi: number) =>
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qi ? { ...q, correct_index: oi } : q)),
    );

  const addQuestion = () =>
    setQuestions((prev) => [...prev, emptyQuestion()]);

  const removeQuestion = (i: number) =>
    setQuestions((prev) => prev.filter((_, idx) => idx !== i));

  const handleSubmit = () => {
    const valid = questions.filter((q) => q.question.trim());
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
          <h2 className="text-base font-bold text-[#25211b]">New Quiz</h2>
          <button
            onClick={onClose}
            className="grid size-7 place-items-center rounded-lg text-[#25211b] hover:bg-[#7c5cff]/20"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
          {questions.map((q, qi) => (
            <div
              key={qi}
              className="flex flex-col gap-2.5 rounded-xl border-2 border-[#25211b]/20 bg-white p-3"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#7a6b5c]">
                <span>Question {qi + 1}</span>
                {questions.length > 1 && (
                  <button
                    onClick={() => removeQuestion(qi)}
                    className="grid size-6 place-items-center rounded-lg text-[#25211b] hover:bg-[#ffc4df]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>

              <input
                value={q.question}
                onChange={(e) => updateQuestion(qi, e.target.value)}
                placeholder="Question text"
                className="w-full rounded-lg border-2 border-[#25211b]/20 bg-[#fff7df] px-2.5 py-1.5 text-sm text-[#25211b] outline-none focus:border-[#25211b] placeholder:text-[#7a6b5c]"
              />

              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7a6b5c]">
                Options — click circle to mark correct
              </p>
              {q.options.map((opt, oi) => (
                <div key={oi} className="flex items-center gap-2">
                  <button
                    onClick={() => setCorrect(qi, oi)}
                    className={`size-4 shrink-0 rounded-full border-2 transition ${
                      q.correct_index === oi
                        ? "border-[#25211b] bg-[#b8f7d4]"
                        : "border-[#25211b]/30 bg-white"
                    }`}
                    aria-label={`Mark option ${oi + 1} as correct`}
                  />
                  <input
                    value={opt}
                    onChange={(e) => updateOption(qi, oi, e.target.value)}
                    placeholder={`Option ${oi + 1}`}
                    className="w-full rounded-lg border-2 border-[#25211b]/20 bg-[#fff7df] px-2.5 py-1 text-xs text-[#25211b] outline-none focus:border-[#25211b] placeholder:text-[#7a6b5c]"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        <button
          onClick={addQuestion}
          className="flex items-center gap-1.5 self-start rounded-xl border-2 border-dashed border-[#25211b]/30 px-3 py-1.5 text-xs font-semibold text-[#25211b] hover:border-[#25211b] hover:bg-white"
        >
          <Plus className="size-3.5" /> Add question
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
            className="rounded-xl border-2 border-[#25211b] bg-[#7c5cff] px-4 py-1.5 text-sm font-bold text-white shadow-[0_3px_0_#25211b] hover:-translate-y-0.5 transition"
          >
            Add to Canvas
          </button>
        </div>
      </div>
    </div>
  );
}
