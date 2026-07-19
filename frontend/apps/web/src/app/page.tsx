"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpenCheck,
  FileText,
  FolderOpen,
  GitBranch,
  MessageCircleMore,
  Play,
  Quote,
  Sparkles,
  WandSparkles,
} from "lucide-react";

import { Button } from "@axion/ui/components/button";

const sources = [
  {
    label: "Lecture notes",
    detail: "key ideas, questions, margins",
    tone: "bg-[#ffe38a]",
  },
  {
    label: "Cell transport.pdf",
    detail: "attached to this chat",
    tone: "bg-[#bfeaff]",
  },
  {
    label: "Lab diagram",
    detail: "selected on the canvas",
    tone: "bg-[#b8f7d4]",
  },
] as const;

const outputs = [
  {
    title: "See the relationship",
    body: "Build a diagram when the pieces need a shape.",
    icon: GitBranch,
    tone: "bg-[#7c5cff] text-white",
  },
  {
    title: "Try the idea",
    body: "Use an interactive visual when a concept needs controls.",
    icon: WandSparkles,
    tone: "bg-[#8ce8ff]",
  },
  {
    title: "Practice the recall",
    body: "Turn the material into a quiz or flashcards.",
    icon: BookOpenCheck,
    tone: "bg-[#ffe38a]",
  },
  {
    title: "Replay the explanation",
    body: "Generate a short animated study video.",
    icon: Play,
    tone: "bg-[#ffc4df]",
  },
] as const;

const loop = [
  ["Collect", "Keep notes, PDFs, and visual references together."],
  ["Ask", "Follow the thread with a question grounded in the work."],
  ["Practice", "Make a quiz, cards, diagram, visualizer, or video."],
  ["Return", "Pick up the same canvas when the next question arrives."],
] as const;

const ease = [0.22, 1, 0.36, 1] as const;

type MotionPreference = boolean | null;

export default function Home() {
  const reduceMotion = useReducedMotion();

  return (
    <main className="min-h-svh overflow-x-clip bg-[#fff7df] text-[#25211b] selection:bg-[#8ce8ff]">
      <PageBackdrop reduceMotion={reduceMotion} />

      <nav
        aria-label="Primary"
        className="sticky top-0 z-50 mx-auto w-full px-3 pt-3 sm:px-5"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between rounded-full border-2 border-[#25211b] bg-[#fff7df]/90 px-3 py-2 shadow-[0_5px_0_#25211b] backdrop-blur-md sm:px-4">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-full pr-2 text-sm font-black focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8ce8ff]"
          >
            <span className="grid size-9 place-items-center rounded-full bg-[#7c5cff] text-white">
              A
            </span>
            Axion
          </Link>

          <div className="hidden items-center gap-7 text-sm font-bold md:flex">
            <a
              href="#walkthrough"
              className="rounded-full px-2 py-1 transition-colors hover:text-[#7c5cff] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8ce8ff]"
            >
              How it works
            </a>
            <a
              href="#outputs"
              className="rounded-full px-2 py-1 transition-colors hover:text-[#7c5cff] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8ce8ff]"
            >
              Study outputs
            </a>
          </div>

          <Button
            render={<Link href="/login" />}
            className="whitespace-nowrap rounded-full bg-[#25211b] px-4 text-white shadow-[0_3px_0_#ff8bb3] transition-transform hover:-translate-y-0.5 hover:bg-[#3a3128]"
          >
            Start learning
          </Button>
        </div>
      </nav>

      <section className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:items-center lg:gap-14 lg:px-8 lg:pb-28 lg:pt-24">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 22 }}
          animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease }}
          className="relative z-10 min-w-0"
        >
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-[#25211b] bg-[#b8f7d4] px-4 py-2 text-sm font-black shadow-[3px_3px_0_#25211b]">
            <Sparkles className="size-4" />
            A learning canvas with memory
          </p>

          <h1 className="mt-7 max-w-[11ch] font-[var(--font-baloo)] text-5xl font-black leading-[0.94] tracking-[-0.055em] [overflow-wrap:anywhere] sm:text-6xl lg:text-[4.65rem]">
            Bring the messy material. Leave with something you can study.
          </h1>

          <p className="mt-6 max-w-xl font-[var(--font-nunito)] text-lg font-semibold leading-8 text-[#5c5145] sm:text-xl">
            Add notes and documents, ask in context, then turn what you
            understand into something you can revisit.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              render={<Link href="/login" />}
              size="lg"
              className="group whitespace-nowrap rounded-full bg-[#7c5cff] px-6 text-white shadow-[0_6px_0_#25211b] transition-transform hover:-translate-y-1 hover:bg-[#674bf2]"
            >
              Start learning
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Button>
            <Button
              render={<Link href="#walkthrough" />}
              size="lg"
              variant="outline"
              className="whitespace-nowrap rounded-full border-2 border-[#25211b] bg-white px-6 shadow-[0_4px_0_#ffd166] transition-transform hover:-translate-y-0.5"
            >
              See a study session
            </Button>
          </div>
        </motion.div>

        <StudyWorkspace reduceMotion={reduceMotion} />
      </section>

      <section className="relative mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <SectionIntro
          eyebrow="Start from what you already have"
          title="Your sources have a home before they have an answer."
          body="Upload once to your document library. Attach it when the conversation needs it."
        />

        <div className="relative mt-10 grid gap-5 md:grid-cols-3 md:gap-0">
          <div className="pointer-events-none absolute left-[16.5%] right-[16.5%] top-16 hidden h-0.5 bg-[#25211b] md:block" />
          {sources.map((source, index) => (
            <motion.article
              key={source.label}
              initial={reduceMotion ? false : { opacity: 0, y: 26 }}
              whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.5, delay: index * 0.09, ease }}
              className="relative min-w-0 md:px-3"
            >
              <div
                className={`${source.tone} relative h-full min-h-64 overflow-hidden rounded-[2rem] border-2 border-[#25211b] p-6 shadow-[0_7px_0_#25211b] transition-transform duration-300 md:hover:-translate-y-2`}
              >
                <span className="absolute right-5 top-5 font-[var(--font-baloo)] text-6xl font-black leading-none text-[#25211b]/10">
                  0{index + 1}
                </span>
                <div className="grid size-12 place-items-center rounded-2xl border-2 border-[#25211b] bg-white">
                  <FileText className="size-6" />
                </div>
                <h3 className="mt-16 max-w-[12ch] text-2xl font-black [overflow-wrap:anywhere]">
                  {source.label}
                </h3>
                <p className="mt-2 font-[var(--font-nunito)] font-bold leading-6 text-[#51483f]">
                  {source.detail}
                </p>
                {index === 1 && (
                  <span className="mt-5 inline-flex rounded-full border border-[#25211b] bg-white px-3 py-1 text-sm font-black">
                    Attached
                  </span>
                )}
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      <section
        id="walkthrough"
        className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
      >
        <div className="relative overflow-hidden rounded-[2.75rem] border-2 border-[#25211b] bg-[#25211b] p-5 text-white shadow-[0_12px_0_#7c5cff] sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full border-[42px] border-[#7c5cff]/20" />
          <div className="pointer-events-none absolute -bottom-14 left-1/3 size-40 rotate-12 rounded-[2rem] bg-[#ffe38a]/10" />

          <div className="relative grid gap-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:items-center">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, x: -20 }}
              whileInView={reduceMotion ? undefined : { opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.55, ease }}
            >
              <p className="font-bold text-[#ffe38a]">
                The useful part is knowing what “this” means
              </p>
              <h2 className="mt-3 max-w-[10ch] font-[var(--font-baloo)] text-4xl font-black leading-[0.96] tracking-[-0.045em] sm:text-5xl">
                Ask the page you are already studying.
              </h2>
              <p className="mt-5 max-w-md font-[var(--font-nunito)] text-lg font-semibold leading-8 text-white/70">
                Select a note, diagram, quiz, or document. Axion uses that
                material, plus attached sources, to understand the next
                question.
              </p>
            </motion.div>

            <ContextWorkspace reduceMotion={reduceMotion} />
          </div>
        </div>
      </section>

      <section
        id="outputs"
        className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
      >
        <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
          <div className="lg:sticky lg:top-32">
            <p className="font-bold text-[#7c5cff]">
              When an answer needs another form
            </p>
            <h2 className="mt-2 max-w-[12ch] font-[var(--font-baloo)] text-4xl font-black leading-[0.96] tracking-[-0.045em] sm:text-5xl">
              Make the explanation useful after the chat ends.
            </h2>
            <p className="mt-4 max-w-lg font-[var(--font-nunito)] text-lg font-semibold leading-7 text-[#6b5d4f]">
              Refine selected quizzes and flashcard sets without starting the
              study session over.
            </p>
          </div>

          <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            {outputs.map((output, index) => {
              const Icon = output.icon;
              return (
                <motion.article
                  key={output.title}
                  initial={reduceMotion ? false : { opacity: 0, y: 28 }}
                  whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.35 }}
                  whileHover={reduceMotion ? undefined : { y: -7, rotate: index % 2 ? 0.5 : -0.5 }}
                  transition={{ duration: 0.45, delay: index * 0.06, ease }}
                  className={`${output.tone} group relative min-h-72 min-w-0 overflow-hidden rounded-[2rem] border-2 border-[#25211b] p-6 shadow-[0_7px_0_#25211b] sm:p-7 ${
                    index === 0 ? "sm:col-span-2 sm:min-h-64" : ""
                  }`}
                >
                  <span className="absolute -right-7 -top-8 font-[var(--font-baloo)] text-[9rem] font-black leading-none opacity-[0.08]">
                    {index + 1}
                  </span>
                  <div className="grid size-14 place-items-center rounded-2xl border-2 border-current bg-white/85 text-[#25211b] transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105">
                    <Icon className="size-7" />
                  </div>
                  <div className="relative mt-16">
                    <h3 className="font-[var(--font-baloo)] text-3xl font-black leading-[0.98] tracking-[-0.04em]">
                      {output.title}
                    </h3>
                    <p className="mt-4 max-w-md font-[var(--font-nunito)] text-lg font-bold leading-7 opacity-80">
                      {output.body}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="relative overflow-hidden rounded-[2.5rem] border-2 border-[#25211b] bg-white p-5 shadow-[0_10px_0_#ffe38a] sm:p-8">
          <div className="pointer-events-none absolute left-8 right-8 top-[5.25rem] hidden h-0.5 bg-[#25211b] md:block" />
          <div className="grid min-w-0 gap-5 md:grid-cols-4">
            {loop.map(([title, body], index) => (
              <motion.div
                key={title}
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.4, delay: index * 0.08, ease }}
                className="relative min-w-0 rounded-[1.5rem] border-2 border-[#25211b] bg-[#fff7df] p-5 md:border-0 md:bg-transparent md:p-3"
              >
                <span className="relative z-10 grid size-12 place-items-center rounded-full border-2 border-[#25211b] bg-[#7c5cff] font-[var(--font-baloo)] text-xl font-black text-white shadow-[3px_3px_0_#25211b]">
                  0{index + 1}
                </span>
                <h3 className="mt-5 text-xl font-black">{title}</h3>
                <p className="mt-2 font-[var(--font-nunito)] font-bold leading-6 text-[#6b5d4f]">
                  {body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-6 lg:px-8 lg:pb-14">
        <div className="relative overflow-hidden rounded-[2.75rem] border-2 border-[#25211b] bg-[#7c5cff] p-6 text-white shadow-[0_10px_0_#25211b] sm:p-9 lg:p-12">
          <motion.div
            aria-hidden="true"
            animate={
              reduceMotion
                ? undefined
                : { rotate: [0, 8, 0], scale: [1, 1.04, 1] }
            }
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -right-12 -top-16 size-52 rounded-[3rem] border-[28px] border-[#ffe38a]/35"
          />

          <div className="relative flex flex-col gap-9 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="max-w-3xl font-[var(--font-baloo)] text-4xl font-black leading-[0.95] tracking-[-0.045em] sm:text-5xl lg:text-6xl">
                Make the hard part visible. Then make it stick.
              </p>
              <Link
                href="/classic"
                className="mt-6 inline-block rounded-sm text-sm font-bold text-white/75 underline decoration-[#ffe38a] decoration-2 underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8ce8ff]"
              >
                Classic landing page
              </Link>
            </div>

            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
              <Button
                render={<Link href="/login" />}
                className="whitespace-nowrap rounded-full bg-[#25211b] px-5 text-white shadow-[0_4px_0_#ff8bb3] transition-transform hover:-translate-y-0.5 hover:bg-[#3a3128]"
              >
                Start learning
              </Button>
              <Button
                render={<Link href="/dashboard" />}
                variant="outline"
                className="whitespace-nowrap rounded-full border-2 border-[#25211b] bg-white px-5 text-[#25211b] shadow-[0_4px_0_#ffe38a] transition-transform hover:-translate-y-0.5"
              >
                Open dashboard
              </Button>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}

function PageBackdrop({ reduceMotion }: { reduceMotion: MotionPreference }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#25211b0d_1px,transparent_1px),linear-gradient(to_bottom,#25211b0d_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:linear-gradient(to_bottom,black,transparent_82%)]" />
      <motion.div
        animate={
          reduceMotion
            ? undefined
            : { x: [0, 18, 0], y: [0, -12, 0], rotate: [0, 3, 0] }
        }
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -left-24 top-24 size-72 rounded-full bg-[#ffc4df]/65 blur-2xl"
      />
      <motion.div
        animate={
          reduceMotion
            ? undefined
            : { x: [0, -16, 0], y: [0, 16, 0], rotate: [0, -4, 0] }
        }
        transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -right-20 top-[28rem] size-80 rounded-full bg-[#b8f7d4]/60 blur-2xl"
      />
    </div>
  );
}

function SectionIntro({
  eyebrow,
  title,
  body,
}: {
  eyebrow: string;
  title: string;
  body: string;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_0.45fr] lg:items-end">
      <div>
        <p className="font-bold text-[#7c5cff]">{eyebrow}</p>
        <h2 className="mt-2 max-w-[17ch] font-[var(--font-baloo)] text-4xl font-black leading-[0.98] tracking-[-0.045em] sm:text-5xl">
          {title}
        </h2>
      </div>
      <p className="max-w-md font-[var(--font-nunito)] text-lg font-semibold leading-7 text-[#6b5d4f] lg:justify-self-end">
        {body}
      </p>
    </div>
  );
}

function StudyWorkspace({ reduceMotion }: { reduceMotion: MotionPreference }) {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, scale: 0.96, rotate: 1.5 }}
      animate={reduceMotion ? undefined : { opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: 0.7, delay: 0.08, ease }}
      className="relative mx-auto w-full max-w-[42rem]"
    >
      <div className="relative overflow-hidden rounded-[2.4rem] border-2 border-[#25211b] bg-white p-3 shadow-[0_12px_0_#25211b] sm:p-5">
        <div className="flex items-center justify-between border-b-2 border-[#25211b] px-1 pb-3">
          <div className="flex items-center gap-2 text-sm font-black text-[#6b5d4f]">
            <FolderOpen className="size-4 text-[#7c5cff]" />
            Study session
          </div>
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-[#ffc4df] ring-1 ring-[#25211b]" />
            <span className="size-2.5 rounded-full bg-[#ffe38a] ring-1 ring-[#25211b]" />
            <span className="size-2.5 rounded-full bg-[#b8f7d4] ring-1 ring-[#25211b]" />
          </div>
        </div>

        <div className="grid gap-4 pt-4 lg:grid-cols-[0.72fr_1.28fr]">
          <div className="grid gap-3">
            <WorkspaceSource
              tone="bg-[#ffe38a]"
              label="Lecture notes"
              detail="membrane transport"
            />
            <WorkspaceSource
              tone="bg-[#b8f7d4]"
              label="Lab diagram"
              detail="concentration gradient"
              selected
              reduceMotion={reduceMotion}
            />
            <WorkspaceSource
              tone="bg-[#bfeaff]"
              label="Cell transport.pdf"
              detail="Attached to this chat"
            />
          </div>

          <div className="relative rounded-[1.75rem] border-2 border-[#25211b] bg-[#25211b] p-5 text-white shadow-[0_7px_0_#7c5cff] sm:p-6">
            <motion.div
              aria-hidden="true"
              animate={reduceMotion ? undefined : { scale: [1, 1.18, 1], rotate: [0, 8, 0] }}
              transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
              className="absolute right-4 top-4 text-[#ffe38a]"
            >
              <Sparkles className="size-5" />
            </motion.div>

            <div className="flex items-center gap-2 text-sm font-bold text-[#ffe38a]">
              <MessageCircleMore className="size-4" />
              Ask Axion
            </div>
            <p className="mt-5 max-w-[12ch] font-[var(--font-baloo)] text-3xl font-black leading-none tracking-[-0.035em]">
              Why does active transport need energy?
            </p>
            <div className="mt-6 rounded-2xl bg-white p-4 font-[var(--font-nunito)] text-sm font-bold leading-6 text-[#25211b]">
              It moves particles against a concentration gradient, so the cell
              must supply energy to push them uphill.
              <p className="mt-3 flex items-center gap-1 text-xs font-black text-[#7c5cff]">
                <Quote className="size-3" />
                Cell transport.pdf · p. 4
              </p>
            </div>
          </div>
        </div>

        <motion.div
          animate={reduceMotion ? undefined : { boxShadow: ["0 0 0 0 #7c5cff00", "0 0 0 5px #7c5cff25", "0 0 0 0 #7c5cff00"] }}
          transition={{ duration: 3.2, repeat: Infinity }}
          className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-[#25211b] bg-[#ffc4df] p-4"
        >
          <BookOpenCheck className="size-5 shrink-0" />
          <p className="text-sm font-black">
            Use the answer to make a quiz, flashcards, a diagram, or a
            visualizer.
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}

function WorkspaceSource({
  tone,
  label,
  detail,
  selected = false,
  reduceMotion,
}: {
  tone: string;
  label: string;
  detail: string;
  selected?: boolean;
  reduceMotion?: MotionPreference;
}) {
  return (
    <motion.div
      animate={
        selected && !reduceMotion
          ? { x: [0, 3, 0], boxShadow: ["0 0 0 0 #7c5cff", "0 0 0 5px #7c5cff35", "0 0 0 0 #7c5cff"] }
          : undefined
      }
      transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
      className={`${tone} rounded-2xl border-2 ${
        selected ? "border-[#7c5cff]" : "border-[#25211b]"
      } p-4`}
    >
      <div className="flex items-center justify-between gap-2 text-sm font-black">
        <span>{label}</span>
        {selected && (
          <span className="rounded-full border border-[#25211b] bg-white px-2 py-1 text-[0.65rem] leading-none">
            Selected
          </span>
        )}
      </div>
      <p className="mt-1 text-sm font-bold text-[#43535a]">{detail}</p>
    </motion.div>
  );
}

function ContextWorkspace({ reduceMotion }: { reduceMotion: MotionPreference }) {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, x: 18 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.55, ease }}
      className="relative grid min-w-0 gap-4 rounded-[2rem] border-2 border-white/15 bg-white/5 p-3 backdrop-blur-sm sm:grid-cols-[0.72fr_minmax(0,1.28fr)] sm:p-4"
    >
      <div className="rounded-[1.5rem] bg-white p-4 text-[#25211b]">
        <p className="text-sm font-black">
          <FolderOpen className="mr-2 inline size-4 text-[#7c5cff]" />
          Document library
        </p>
        <motion.div
          animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
          className="mt-5 rounded-2xl border-2 border-[#25211b] bg-[#bfeaff] p-3 text-sm font-bold shadow-[3px_3px_0_#25211b]"
        >
          Cell transport.pdf
          <span className="mt-2 block text-xs text-[#43535a]">Attached</span>
        </motion.div>
      </div>

      <div className="relative overflow-hidden rounded-[1.5rem] bg-[#fff7df] p-5 text-[#25211b]">
        <div className="absolute bottom-0 left-5 top-0 w-px bg-[#ff8bb3]/45" />
        <div className="relative pl-3">
          <p className="text-sm font-black text-[#7c5cff]">Selected quiz</p>
          <p className="mt-3 font-bold">Why is question 2 correct?</p>
          <div className="mt-4 rounded-2xl border-2 border-[#25211b] bg-white p-4 font-[var(--font-nunito)] text-sm font-bold shadow-[4px_4px_0_#ffe38a]">
            The answer matches the concentration gradient in the diagram.
            <p className="mt-3 text-xs font-black text-[#7c5cff]">
              Cell transport.pdf · p. 4
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
