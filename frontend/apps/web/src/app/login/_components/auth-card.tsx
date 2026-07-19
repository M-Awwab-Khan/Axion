"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Chrome } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@axion/ui/components/button";
import { authClient } from "@/lib/auth-client";

import { SignInForm } from "./sign-in-form";
import { SignUpForm } from "./sign-up-form";

type Mode = "signin" | "signup";

export function AuthCard({
  mode,
  onModeChange,
}: {
  mode: Mode;
  onModeChange: (m: Mode) => void;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { isPending } = authClient.useSession();
  const isSignUp = mode === "signup";

  async function signInWithGoogle() {
    await authClient.signIn.social(
      { provider: "google", callbackURL: "/dashboard" },
      {
        onError: (e) => {
          toast.error(e.error.message || e.error.statusText);
        },
      },
    );
  }

  return (
    <motion.div
      key={mode}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.97, rotate: 1 }}
      animate={reduceMotion ? undefined : { opacity: 1, scale: 1, rotate: -1 }}
      transition={{ duration: 0.45 }}
      className="mx-auto w-full max-w-md rounded-[2.25rem] bg-white/90 p-5 shadow-[0_12px_0_#25211b] ring-2 ring-[#25211b] sm:p-7"
    >
      <div
        className={`mb-7 rounded-[1.75rem] p-5 ring-2 ring-[#25211b] ${isSignUp ? "bg-[#b8f7d4]" : "bg-[#ffc4df]"}`}
      >
        <p className="font-display text-4xl font-black leading-none tracking-[-0.04em]">
          {isSignUp ? "create account" : "log back in"}
        </p>
        <p className="mt-2 font-sans text-base font-bold leading-6 text-[#5c5145]">
          {isSignUp
            ? "Your name, email, and a password. That's all."
            : "Your canvas, notes, and visual explanations are saved here."}
        </p>
      </div>

      <Button
        type="button"
        onClick={signInWithGoogle}
        disabled={isPending}
        className="h-12 w-full rounded-full border-2 border-[#25211b] bg-white font-black text-[#25211b] shadow-[0_5px_0_#8ce8ff] hover:-translate-y-0.5 hover:bg-white"
      >
        <Chrome className="size-4" />
        Continue with Google
      </Button>

      <div className="my-6 flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#7a6b5c]">
        <span className="h-0.5 flex-1 bg-[#25211b]/20" />
        or email
        <span className="h-0.5 flex-1 bg-[#25211b]/20" />
      </div>

      {isSignUp ? (
        <SignUpForm
          isPending={isPending}
          onSuccess={() => router.push("/dashboard")}
        />
      ) : (
        <SignInForm
          isPending={isPending}
          onSuccess={() => router.push("/dashboard")}
        />
      )}

      <p className="mt-5 text-center text-sm font-semibold text-[#7a6b5c]">
        {isSignUp ? (
          <>
            Already have an account?{" "}
            <button
              onClick={() => onModeChange("signin")}
              className="font-black text-[#7c5cff] underline underline-offset-2 hover:opacity-75"
            >
              Sign in
            </button>
          </>
        ) : (
          <>
            No account yet?{" "}
            <button
              onClick={() => onModeChange("signup")}
              className="font-black text-[#7c5cff] underline underline-offset-2 hover:opacity-75"
            >
              Create one
            </button>
          </>
        )}
      </p>
    </motion.div>
  );
}
