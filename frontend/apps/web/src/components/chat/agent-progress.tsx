"use client";

import { CheckCircle2, Circle, Loader2, Sparkles } from "lucide-react";

import type { AgentTodoItem } from "@/types/agent";

type Props = {
  status: string | null;
  todos: AgentTodoItem[];
};

export default function AgentProgress({ status, todos }: Props) {
  if (!status && todos.length === 0) return null;

  return (
    <div className="border-b-2 border-[#25211b]/10 bg-[#fff7df] px-4 py-3">
      {status && (
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[#7c5cff]">
          <Sparkles className="size-3.5 animate-pulse" />
          {status}
        </div>
      )}
      {todos.length > 0 && (
        <ol className="space-y-1">
          {todos.map((todo) => (
            <li key={todo.id} className="flex items-center gap-2 text-xs font-semibold text-[#25211b]">
              {todo.status === "done" ? (
                <CheckCircle2 className="size-3.5 text-[#2c8a5a]" />
              ) : todo.status === "in-progress" ? (
                <Loader2 className="size-3.5 animate-spin text-[#7c5cff]" />
              ) : (
                <Circle className="size-3.5 text-[#7a6b5c]" />
              )}
              {todo.text}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
