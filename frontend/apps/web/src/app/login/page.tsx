"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";

import { AuthCard } from "./_components/auth-card";
import { LeftPanel } from "./_components/left-panel";

type Mode = "signin" | "signup";

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("signin");

  return (
    <main className="relative grid min-h-svh overflow-x-clip bg-[#fff7df] px-4 py-6 text-[#25211b] selection:bg-[#ff8bb3]/40 sm:px-6 lg:px-8">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_12%_10%,#ffb4d1_0_10rem,transparent_23rem),radial-gradient(circle_at_88%_18%,#8ce8ff_0_11rem,transparent_25rem),radial-gradient(circle_at_48%_92%,#b5f7a8_0_11rem,transparent_26rem)] opacity-80" />

      <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-sm font-black shadow-[0_5px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
        >
          <ArrowLeft className="size-4" />
          Back to home
        </Link>
      </div>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-8 py-8 lg:grid-cols-[0.95fr_1.05fr]">
        <LeftPanel isSignUp={mode === "signup"} />
        <AuthCard mode={mode} onModeChange={setMode} />
      </section>
    </main>
  );
}
