"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";

export function LeftPanel({ isSignUp }: { isSignUp: boolean }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 20 }}
      animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="hidden lg:block"
    >
      <p className="mb-5 inline-flex rounded-full bg-[#b8f7d4] px-4 py-2 text-sm font-black ring-2 ring-[#25211b]">
        {isSignUp
          ? "Start your learning journey"
          : "Pick up where your notes left off"}
      </p>
      <h1 className="max-w-xl font-display text-6xl font-black leading-[0.92] tracking-[-0.05em] text-[#25211b]">
        {isSignUp
          ? "your study desk starts here."
          : "your study desk is waiting."}
      </h1>
      <p className="mt-6 max-w-xl font-sans text-xl font-semibold leading-8 text-[#5c5145]">
        {isSignUp
          ? "Create an account to build your personal learning canvas — add notes, upload materials, and ask Axion anything."
          : "Sign in to reopen your canvas, keep your questions in context, and continue from the last idea you were working through."}
      </p>
      <motion.div
        animate={
          reduceMotion ? undefined : { rotate: [-2, 2, -2], y: [0, -10, 0] }
        }
        transition={{
          duration: 4.5,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="mt-10 max-w-md rounded-[2rem] bg-[#ffe38a] p-6 shadow-[0_9px_0_#25211b] ring-2 ring-[#25211b]"
      >
        <Sparkles className="mb-5 size-8 text-[#7c5cff]" />
        <p className="font-display text-3xl font-black leading-none">
          Today&apos;s next question
        </p>
        <p className="mt-3 font-sans text-lg font-bold leading-7 text-[#5c5145]">
          Can you show me why the tangent line touches only one tiny moment?
        </p>
      </motion.div>
    </motion.div>
  );
}
