"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  HelpCircle,
  ImageIcon,
  PenLine,
  Play,
  Sparkles,
} from "lucide-react";

import { Button } from "@axion/ui/components/button";

const steps = [
  {
    label: "Drop in what you have",
    text: "Class notes, a worksheet, a screenshot, or the one sentence that never made sense.",
    color: "bg-[#ffe38a]",
  },
  {
    label: "Ask like you would ask a friend",
    text: "No perfect prompt needed. Point at the canvas and ask for the next small explanation.",
    color: "bg-[#b8f7d4]",
  },
  {
    label: "Watch it turn visual",
    text: "Axion can answer in plain language, sketch a concept, or make a short visual explanation.",
    color: "bg-[#ffc4df]",
  },
] as const;

const cards = [
  {
    icon: PenLine,
    title: "Messy notes",
    text: "Keep the rough work. The canvas remembers it.",
  },
  {
    icon: ImageIcon,
    title: "Uploaded pages",
    text: "Use worksheets and images as study context.",
  },
  {
    icon: Play,
    title: "Tiny animations",
    text: "Turn abstract math into motion you can replay.",
  },
  {
    icon: HelpCircle,
    title: "Follow-up questions",
    text: "Ask again without starting from zero.",
  },
] as const;

const floatTransition = {
  duration: 4,
  repeat: Infinity,
  repeatType: "mirror" as const,
  ease: "easeInOut" as const,
};

export default function Home() {
  const reduceMotion = useReducedMotion();

  return (
    <main className="min-h-svh overflow-x-clip bg-[#fff7df] text-[#25211b] selection:bg-[#ff8bb3]/40">
      {/* Hallmark · genre: playful · macrostructure: Narrative Workflow · theme: Hum-inspired study desk · enrichment: Tier-A CSS paper canvas · nav: N12 banner-lite · footer: Ft5 statement · pre-emit critique: P5 H5 E4 S5 R4 V5 */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_10%_8%,#ffb4d1_0_12rem,transparent_24rem),radial-gradient(circle_at_86%_12%,#8ce8ff_0_10rem,transparent_23rem),radial-gradient(circle_at_50%_90%,#b5f7a8_0_12rem,transparent_28rem)] opacity-80" />

      <nav
        aria-label="Primary"
        className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8"
      >
        <Link
          href="/"
          className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-sm font-black shadow-[0_6px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
        >
          <span className="grid size-8 place-items-center rounded-full bg-[#7c5cff] text-white">
            A
          </span>
          Axion
        </Link>
        <div className="hidden rounded-full bg-white/70 px-4 py-2 text-sm font-bold shadow-sm ring-1 ring-[#25211b]/10 md:flex md:gap-5">
          <a href="#how" className="hover:text-[#7c5cff]">
            How it helps
          </a>
          <a href="#canvas" className="hover:text-[#7c5cff]">
            Canvas
          </a>
          <a href="#make" className="hover:text-[#7c5cff]">
            Make
          </a>
        </div>
        <Button
          render={<Link href="/login" />}
          className="rounded-full bg-[#25211b] px-4 text-white shadow-[0_5px_0_#ff8bb3] hover:bg-[#3a3128]"
        >
          Start learning
        </Button>
      </nav>

      <section className="mx-auto grid min-h-[calc(100svh-6rem)] w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_0.95fr] lg:px-8 lg:py-12">
        <div>
          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mb-5 inline-flex rounded-full bg-[#b8f7d4] px-4 py-2 text-sm font-black ring-2 ring-[#25211b]"
          >
            Study help that stays on the page
          </motion.p>
          <motion.h1
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="max-w-2xl font-[var(--font-baloo)] text-5xl font-black leading-[0.95] tracking-[-0.045em] text-[#25211b] sm:text-6xl lg:text-7xl"
          >
            turn confusing lessons into a canvas you can play with.
          </motion.h1>
          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16 }}
            className="mt-6 max-w-2xl font-[var(--font-nunito)] text-xl font-semibold leading-8 text-[#5c5145]"
          >
            Put notes, worksheets, questions, and visual explanations in one
            bright study space. Axion remembers what is already on your canvas,
            so every follow-up starts with context.
          </motion.p>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.24 }}
            className="mt-8 flex flex-col gap-3 sm:flex-row"
          >
            <Button
              render={<Link href="/login" />}
              size="lg"
              className="rounded-full bg-[#7c5cff] px-6 text-white shadow-[0_7px_0_#25211b] hover:-translate-y-0.5 hover:bg-[#674bf2]"
            >
              Start learning <ArrowRight className="size-4" />
            </Button>
            <Button
              render={<Link href="#canvas" />}
              size="lg"
              variant="outline"
              className="rounded-full border-2 border-[#25211b] bg-white/70 px-6 font-bold shadow-[0_5px_0_#ffd166] hover:-translate-y-0.5 hover:bg-white"
            >
              See the canvas
            </Button>
          </motion.div>
        </div>

        <StudyCanvas reduceMotion={reduceMotion} />
      </section>

      <section
        id="how"
        className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8"
      >
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="font-[var(--font-baloo)] text-4xl font-black leading-none tracking-[-0.04em] sm:text-5xl">
            study in three small moves
          </h2>
          <p className="max-w-md font-[var(--font-nunito)] text-lg font-semibold text-[#6b5d4f]">
            No dashboards full of jargon. Just a place to collect the lesson and
            ask what comes next.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <motion.article
              key={step.label}
              initial={
                reduceMotion
                  ? false
                  : { opacity: 0, y: 28, rotate: index === 1 ? 1 : -1 }
              }
              whileInView={
                reduceMotion
                  ? undefined
                  : { opacity: 1, y: 0, rotate: index === 1 ? -1 : 1 }
              }
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.5, delay: index * 0.08 }}
              className={`${step.color} min-h-64 rounded-[2rem] p-6 shadow-[0_10px_0_#25211b] ring-2 ring-[#25211b]`}
            >
              <p className="mb-8 font-[var(--font-baloo)] text-5xl font-black">
                0{index + 1}
              </p>
              <h3 className="text-2xl font-black tracking-tight">
                {step.label}
              </h3>
              <p className="mt-3 font-[var(--font-nunito)] text-lg font-semibold leading-7 text-[#51483f]">
                {step.text}
              </p>
            </motion.article>
          ))}
        </div>
      </section>

      <section
        id="canvas"
        className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8"
      >
        <div className="rounded-[2rem] bg-[#25211b] p-7 text-white shadow-[0_12px_0_#7c5cff]">
          <Sparkles className="mb-8 size-10 text-[#ffe38a]" />
          <h2 className="font-[var(--font-baloo)] text-5xl font-black leading-none tracking-[-0.04em]">
            your study mess finally has memory.
          </h2>
          <p className="mt-5 font-[var(--font-nunito)] text-lg font-semibold leading-8 text-white/75">
            The answer can use the note you wrote ten minutes ago, the worksheet
            you uploaded, and the visual explanation Axion just made. That is
            the difference between a chat box and a learning canvas.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((card, index) => {
            const Icon = card.icon;
            return (
              <motion.article
                key={card.title}
                whileHover={
                  reduceMotion
                    ? undefined
                    : { y: -8, rotate: index % 2 ? 1 : -1 }
                }
                className="rounded-[1.75rem] bg-white/85 p-6 shadow-[0_7px_0_#25211b] ring-2 ring-[#25211b]"
              >
                <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-[#ff8bb3] text-white ring-2 ring-[#25211b]">
                  <Icon className="size-6" />
                </div>
                <h3 className="text-2xl font-black tracking-tight">
                  {card.title}
                </h3>
                <p className="mt-2 font-[var(--font-nunito)] text-lg font-semibold leading-7 text-[#6b5d4f]">
                  {card.text}
                </p>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section
        id="make"
        className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="overflow-hidden rounded-[2.5rem] bg-[#8ce8ff] p-6 shadow-[0_12px_0_#25211b] ring-2 ring-[#25211b] sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[1fr_0.8fr] lg:items-center">
            <div>
              <p className="mb-4 inline-flex rounded-full bg-white px-4 py-2 text-sm font-black ring-2 ring-[#25211b]">
                Made for visual learners
              </p>
              <h2 className="font-[var(--font-baloo)] text-5xl font-black leading-none tracking-[-0.04em] sm:text-6xl">
                ask for the picture, not the textbook paragraph.
              </h2>
              <p className="mt-5 max-w-2xl font-[var(--font-nunito)] text-xl font-semibold leading-8 text-[#344b52]">
                When a concept feels too abstract, Axion can turn it into a
                sketch, a step-by-step explanation, or a short motion study you
                can replay while you work.
              </p>
            </div>
            <motion.div
              animate={
                reduceMotion
                  ? undefined
                  : { rotate: [-2, 2, -2], y: [0, -10, 0] }
              }
              transition={floatTransition}
              className="rounded-[2rem] bg-[#fff7df] p-5 shadow-[0_8px_0_#25211b] ring-2 ring-[#25211b]"
            >
              <div className="mb-4 flex items-center gap-2 text-sm font-black text-[#6b5d4f]">
                <BookOpen className="size-4" /> Today&apos;s aha moment
              </div>
              <div className="rounded-3xl bg-[#7c5cff] p-5 text-white">
                <p className="font-[var(--font-baloo)] text-3xl font-black leading-none">
                  slope is just speed for a curve.
                </p>
                <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/30">
                  <motion.div
                    className="h-full rounded-full bg-[#ffe38a]"
                    animate={
                      reduceMotion
                        ? undefined
                        : { width: ["25%", "78%", "45%"] }
                    }
                    transition={{
                      duration: 3.2,
                      repeat: Infinity,
                      repeatType: "mirror",
                    }}
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-10 pt-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <p className="max-w-xl font-[var(--font-baloo)] text-4xl font-black leading-none tracking-[-0.04em]">
          make the hard part visible.
        </p>
        <div className="flex gap-3">
          <Button
            render={<Link href="/login" />}
            className="rounded-full bg-[#25211b] px-5 text-white shadow-[0_6px_0_#ff8bb3]"
          >
            Start learning
          </Button>
          <Button
            render={<Link href="/dashboard" />}
            variant="outline"
            className="rounded-full border-2 border-[#25211b] bg-white/70 px-5 font-bold"
          >
            Dashboard
          </Button>
        </div>
      </footer>
    </main>
  );
}

function StudyCanvas({ reduceMotion }: { reduceMotion: boolean | null }) {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, scale: 0.96, rotate: 1 }}
      animate={reduceMotion ? undefined : { opacity: 1, scale: 1, rotate: -1 }}
      transition={{ duration: 0.65, delay: 0.18 }}
      className="relative min-h-[34rem] rounded-[2.5rem] bg-white/80 p-5 shadow-[0_14px_0_#25211b] ring-2 ring-[#25211b]"
    >
      <motion.div
        animate={reduceMotion ? undefined : { y: [0, -12, 0] }}
        transition={floatTransition}
        className="absolute left-5 top-6 w-52 rotate-[-5deg] rounded-[1.5rem] bg-[#ffe38a] p-5 shadow-[0_7px_0_#25211b] ring-2 ring-[#25211b]"
      >
        <p className="text-sm font-black uppercase tracking-wide">note</p>
        <p className="mt-3 font-[var(--font-baloo)] text-3xl font-black leading-none">
          why does x² get steeper?
        </p>
      </motion.div>
      <motion.div
        animate={reduceMotion ? undefined : { y: [0, 10, 0] }}
        transition={{ ...floatTransition, duration: 5 }}
        className="absolute right-5 top-12 w-56 rotate-[4deg] rounded-[1.5rem] bg-[#b8f7d4] p-5 shadow-[0_7px_0_#25211b] ring-2 ring-[#25211b]"
      >
        <p className="text-sm font-black uppercase tracking-wide">answer</p>
        <p className="mt-3 font-[var(--font-nunito)] text-lg font-black leading-6">
          Imagine walking faster as the curve climbs. The slope is your speed at
          that exact spot.
        </p>
      </motion.div>
      <motion.div
        animate={reduceMotion ? undefined : { rotate: [-3, 3, -3] }}
        transition={{ ...floatTransition, duration: 6 }}
        className="absolute bottom-8 left-8 w-64 rounded-[1.75rem] bg-[#ffc4df] p-5 shadow-[0_7px_0_#25211b] ring-2 ring-[#25211b]"
      >
        <p className="text-sm font-black uppercase tracking-wide">
          mini visual
        </p>
        <div className="mt-4 h-28 rounded-3xl bg-white/70 p-4 ring-2 ring-[#25211b]">
          <svg
            viewBox="0 0 180 80"
            className="h-full w-full"
            aria-hidden="true"
          >
            <path
              d="M10 65 C55 65 60 15 100 22 S135 70 170 18"
              fill="none"
              stroke="#7c5cff"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <motion.circle
              r="7"
              fill="#25211b"
              animate={
                reduceMotion
                  ? undefined
                  : { cx: [20, 92, 160], cy: [62, 24, 22] }
              }
              transition={{
                duration: 3,
                repeat: Infinity,
                repeatType: "mirror",
                ease: "easeInOut",
              }}
            />
          </svg>
        </div>
      </motion.div>
      <motion.div
        animate={reduceMotion ? undefined : { x: [0, 12, 0] }}
        transition={{ ...floatTransition, duration: 4.5 }}
        className="absolute bottom-16 right-8 w-48 rotate-[5deg] rounded-[1.5rem] bg-[#8ce8ff] p-5 shadow-[0_7px_0_#25211b] ring-2 ring-[#25211b]"
      >
        <p className="font-[var(--font-baloo)] text-2xl font-black leading-none">
          next question?
        </p>
        <p className="mt-2 font-[var(--font-nunito)] font-bold text-[#43535a]">
          Show me with a tangent line.
        </p>
      </motion.div>
    </motion.div>
  );
}
