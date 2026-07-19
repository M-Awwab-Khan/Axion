"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

import type {
  SocketConnectionState,
  SocketErrorMessage,
  SocketStatusMessage,
} from "@/hooks/useCanvasSocket";

const STAGE_ORDER = [
  "math_understanding",
  "sandbox_executor",
  "rendering",
  "done",
] as const;

const STAGE_LABEL: Record<string, string> = {
  math_understanding: "Understanding your question",
  sandbox_executor: "Writing the animation",
  rendering: "Rendering + narration",
  done: "Done",
};

type Props = {
  connection: SocketConnectionState;
  status: SocketStatusMessage | null;
  error: SocketErrorMessage | null;
};

/**
 * A compact pipeline-status strip shown above the chat. Reflects the staged
 * WebSocket status messages while the AI generates a block.
 */
export default function ProgressStream({ connection, status, error }: Props) {
  const reduceMotion = useReducedMotion();
  const visible = connection !== "idle";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, height: 0 }}
          animate={reduceMotion ? undefined : { opacity: 1, height: "auto" }}
          exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
          className="border-b-2 border-[#25211b]/10 bg-[#fff7df]"
        >
          <div className="px-4 py-3">
            {error ? (
              <div className="flex items-center gap-2 text-sm font-bold text-[#c0345c]">
                <XCircle className="size-4" />
                {error.message}
              </div>
            ) : (
              <ol className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {STAGE_ORDER.filter((s) => s !== "done").map((stage) => {
                  const currentIdx = status
                    ? STAGE_ORDER.indexOf(status.stage)
                    : -1;
                  const myIdx = STAGE_ORDER.indexOf(stage);
                  const active = status?.stage === stage;
                  const complete = currentIdx > myIdx;
                  return (
                    <li
                      key={stage}
                      className={`flex items-center gap-1.5 text-xs font-bold ${
                        active
                          ? "text-[#7c5cff]"
                          : complete
                            ? "text-[#2c8a5a]"
                            : "text-[#7a6b5c]"
                      }`}
                    >
                      {active ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : complete ? (
                        <CheckCircle2 className="size-3.5" />
                      ) : (
                        <span className="size-2 rounded-full bg-current opacity-40" />
                      )}
                      {STAGE_LABEL[stage]}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
