# Learning Canvas Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the placeholder home page with a polished, responsive landing page for the AI-powered interactive learning canvas.

**Architecture:** Implement the landing page as a single focused Next.js page in `frontend/apps/web/src/app/page.tsx`, using local data arrays and small local presentational helpers inside that file. Preserve the existing shared UI system, global layout, Geist fonts, Tailwind v4 tokens, and authentication routes. Update metadata only if needed.

**Tech Stack:** Next.js 16 app router, React, TypeScript, Tailwind CSS v4, `@axion/ui` button component, existing Geist / Geist Mono fonts.

## Global Constraints

- Preserve the existing Next.js app router structure in `frontend/apps/web`.
- Preserve the Tailwind v4 token setup from `@axion/ui/globals.css`.
- Preserve the existing Geist and Geist Mono font variables from the root layout.
- Do not introduce new dependencies.
- Do not delete production files.
- Do not invent metrics, customer logos, or testimonials.
- Do not market Phase 2 features such as voice input/output, flashcards, spaced repetition, or active image understanding as currently available.
- Mention animation generation and live progress streaming as Phase 1 differentiators.
- Mention PDF/image passive ingestion as extraction and context use, not active vision reasoning.
- Use the Workbench macrostructure: product UI and workflow are the primary story.
- Main action: start using the learning canvas via the existing login/dashboard flow.
- Commits are not part of execution unless the user explicitly requests them.

---

## File Structure

- Modify: `frontend/apps/web/src/app/page.tsx`
  - Responsibility: complete public landing page markup, local content arrays, and local presentational helpers for the workbench mockup and sections.
- Modify: `frontend/apps/web/src/app/layout.tsx`
  - Responsibility: metadata title and description only.
- Modify only if implementation requires it: `frontend/packages/ui/src/styles/globals.css`
  - Responsibility: page-safe `overflow-x: clip` base style if horizontal scroll appears during verification.

The plan keeps the landing page in one file because the current app is small and the page-specific mockup components are not reused elsewhere. Split only if the file becomes difficult to review during implementation.

---

### Task 1: Metadata And Landing Page Shell

**Files:**
- Modify: `frontend/apps/web/src/app/layout.tsx`
- Modify: `frontend/apps/web/src/app/page.tsx`

**Interfaces:**
- Consumes: existing `Button` export from `@axion/ui/components/button`.
- Produces: exported default `Home()` React component with semantic landing page regions and stable copy anchors used by later tasks.

- [ ] **Step 1: Write the failing source contract check**

Run this command before editing `page.tsx`:

```bash
node -e "const fs=require('fs'); const page=fs.readFileSync('frontend/apps/web/src/app/page.tsx','utf8'); const layout=fs.readFileSync('frontend/apps/web/src/app/layout.tsx','utf8'); const required=['AI learning canvas','Start learning','whole canvas as context','Live generation']; for (const text of required) { if (!page.includes(text)) { console.error('missing page copy: '+text); process.exit(1); } } if (!layout.includes('AI Learning Canvas')) { console.error('missing metadata title'); process.exit(1); }"
```

Expected: FAIL with `missing page copy: AI learning canvas` or `missing metadata title`.

- [ ] **Step 2: Replace metadata in `frontend/apps/web/src/app/layout.tsx`**

Change only the `metadata` object:

```tsx
export const metadata: Metadata = {
  title: "AI Learning Canvas | Axion",
  description:
    "A context-aware learning workspace for notes, files, diagrams, generated animations, and AI explanations.",
};
```

- [ ] **Step 3: Replace `frontend/apps/web/src/app/page.tsx` with the landing shell**

Use this complete starting implementation:

```tsx
import Link from "next/link";
import { ArrowRight, Blocks, Brain, FileText, PlayCircle } from "lucide-react";

import { Button } from "@axion/ui/components/button";

const proofPoints = [
  {
    label: "whole canvas as context",
    title: "The AI reads the workspace, not just the prompt.",
    body: "Notes, uploaded excerpts, diagrams, prior answers, and generated media all become part of the next response.",
  },
  {
    label: "Live generation",
    title: "Long-running work stays visible.",
    body: "Animation and diagram jobs stream status updates while the system plans, renders, narrates, and saves the result.",
  },
  {
    label: "Phase 1 focus",
    title: "Built around the MVP that matters.",
    body: "Text blocks, passive file ingestion, context-aware chat, Mermaid diagrams, generated animations, auth, and persistence.",
  },
] as const;

export default function Home() {
  return (
    <main className="min-h-svh overflow-x-clip bg-background text-foreground">
      <section className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
        <nav className="mx-auto flex w-full max-w-4xl items-center justify-between rounded-full border border-border/70 bg-background/85 px-3 py-2 shadow-sm backdrop-blur">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">A</span>
            Axion Canvas
          </Link>
          <div className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
            <a href="#context" className="hover:text-foreground">Context</a>
            <a href="#generation" className="hover:text-foreground">Generation</a>
            <a href="#mvp" className="hover:text-foreground">MVP</a>
          </div>
          <Button asChild size="sm" className="rounded-full px-4">
            <Link href="/login">Start learning</Link>
          </Button>
        </nav>

        <div className="grid items-center gap-10 lg:grid-cols-[0.82fr_1.18fr]">
          <div className="max-w-2xl">
            <p className="mb-5 font-mono text-xs uppercase tracking-[0.28em] text-muted-foreground">
              AI learning canvas
            </p>
            <h1 className="text-balance text-5xl font-semibold tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Learn with every note, file, and generated explanation in view.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">
              Axion gives students one workspace for math notes, uploaded material, visual explanations, diagrams, and a chat assistant that understands the whole canvas as context.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="rounded-full px-5">
                <Link href="/login">
                  Start learning <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="rounded-full px-5">
                <Link href="/dashboard">Open dashboard</Link>
              </Button>
            </div>
          </div>

          <div className="rounded-[2rem] border border-border bg-card p-3 shadow-2xl shadow-primary/10">
            <div className="rounded-[1.45rem] border border-border/70 bg-muted/30 p-4">
              <div className="grid gap-3 md:grid-cols-[1.1fr_0.9fr]">
                <div className="space-y-3">
                  <CanvasBlock icon={<FileText className="size-4" />} title="Calculus notes" text="Derivative rules, tangent intuition, and worked examples." />
                  <CanvasBlock icon={<PlayCircle className="size-4" />} title="Generated animation" text="Rendering: slope becomes motion across the curve." accent />
                  <CanvasBlock icon={<Blocks className="size-4" />} title="Mermaid diagram" text="Limits → derivative → local linear model." />
                </div>
                <div className="rounded-3xl border border-border bg-background p-4">
                  <div className="mb-4 flex items-center gap-2">
                    <Brain className="size-4 text-primary" />
                    <p className="text-sm font-medium">Canvas assistant</p>
                  </div>
                  <p className="rounded-2xl bg-muted p-3 text-sm leading-6 text-muted-foreground">
                    “Use my notes and the uploaded worksheet to explain why the derivative is a rate of change.”
                  </p>
                  <div className="mt-4 space-y-2 font-mono text-[0.7rem] uppercase tracking-[0.16em] text-muted-foreground">
                    <p>understanding context</p>
                    <p>planning animation</p>
                    <p>saving new canvas block</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="context" className="mx-auto grid w-full max-w-7xl gap-4 px-4 pb-20 sm:px-6 lg:grid-cols-3 lg:px-8">
        {proofPoints.map((point) => (
          <article key={point.label} className="rounded-3xl border border-border bg-card p-6">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.22em] text-muted-foreground">{point.label}</p>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight">{point.title}</h2>
            <p className="mt-3 leading-7 text-muted-foreground">{point.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}

function CanvasBlock({
  icon,
  title,
  text,
  accent = false,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  accent?: boolean;
}) {
  return (
    <article className={`rounded-3xl border p-4 ${accent ? "border-primary/30 bg-primary/10" : "border-border bg-background"}`}>
      <div className="mb-3 flex items-center gap-2 text-sm font-medium">
        {icon}
        {title}
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}
```

- [ ] **Step 4: Run the source contract check again**

Run:

```bash
node -e "const fs=require('fs'); const page=fs.readFileSync('frontend/apps/web/src/app/page.tsx','utf8'); const layout=fs.readFileSync('frontend/apps/web/src/app/layout.tsx','utf8'); const required=['AI learning canvas','Start learning','whole canvas as context','Live generation']; for (const text of required) { if (!page.includes(text)) { console.error('missing page copy: '+text); process.exit(1); } } if (!layout.includes('AI Learning Canvas')) { console.error('missing metadata title'); process.exit(1); }"
```

Expected: PASS with no output.

- [ ] **Step 5: Run the build**

Run:

```bash
pnpm -C frontend build
```

Expected: the `web` build completes without TypeScript or Next.js errors.

- [ ] **Step 6: Checkpoint**

Do not commit unless the user explicitly requested commits. Record changed files with:

```bash
git status --short
```

Expected: `frontend/apps/web/src/app/page.tsx` and `frontend/apps/web/src/app/layout.tsx` are modified.

---

### Task 2: Complete Workbench Sections

**Files:**
- Modify: `frontend/apps/web/src/app/page.tsx`

**Interfaces:**
- Consumes: `Home()` and `CanvasBlock()` from Task 1.
- Produces: additional local arrays named `pipelineStages`, `outputs`, and `mvpCapabilities`, rendered by the default `Home()` component.

- [ ] **Step 1: Write the failing source contract check**

Run:

```bash
node -e "const fs=require('fs'); const page=fs.readFileSync('frontend/apps/web/src/app/page.tsx','utf8'); const required=['id=\"generation\"','id=\"outputs\"','id=\"mvp\"','math_understanding','Passive PDF and image ingestion','Mermaid diagrams','No silent loading screen']; for (const text of required) { if (!page.includes(text)) { console.error('missing section contract: '+text); process.exit(1); } }"
```

Expected: FAIL with `missing section contract: id="generation"`.

- [ ] **Step 2: Add content arrays near `proofPoints` in `page.tsx`**

Insert this code after the `proofPoints` declaration:

```tsx
const pipelineStages = [
  ["math_understanding", "Plan the explanation from the prompt and canvas context."],
  ["tts_narration", "Write narration and synthesize audio for animation beats."],
  ["sandbox_executor", "Render Manim safely with retries and visible status."],
  ["block_created", "Save the generated result back onto the canvas."],
] as const;

const outputs = [
  "Context-aware explanations that reference the learner's own notes.",
  "Generated Manim animations with synchronized narration.",
  "Mermaid diagrams for flowcharts, concept maps, and structure.",
  "Passive PDF and image ingestion for extracted text and retrieval.",
] as const;

const mvpCapabilities = [
  "Text blocks with saved canvas positions",
  "Auth and multi-canvas persistence",
  "Context-aware chat over canvas blocks",
  "Animation generation with progress streaming",
  "Basic Mermaid diagram generation",
  "Object storage for generated media",
] as const;
```

- [ ] **Step 3: Add the generation, outputs, MVP, CTA, and footer sections**

Insert this JSX after the closing `</section>` for the context proof section and before `</main>`:

```tsx
      <section id="generation" className="border-y border-border bg-muted/35">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-20 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.28em] text-muted-foreground">No silent loading screen</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
              Students see the system work while it generates.
            </h2>
            <p className="mt-5 max-w-xl leading-8 text-muted-foreground">
              Animation generation can take time. Axion streams each major stage so the learner knows whether the system is planning, rendering, narrating, retrying, or saving the result.
            </p>
          </div>
          <div className="rounded-[2rem] border border-border bg-background p-4">
            <div className="space-y-3">
              {pipelineStages.map(([stage, detail], index) => (
                <div key={stage} className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[8rem_1fr]">
                  <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">{String(index + 1).padStart(2, "0")} · {stage}</p>
                  <p className="text-sm leading-6 text-muted-foreground">{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="outputs" className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:px-8">
        <div className="rounded-[2rem] border border-border bg-card p-6">
          <p className="font-mono text-xs uppercase tracking-[0.28em] text-muted-foreground">Learning outputs</p>
          <div className="mt-6 grid gap-3">
            {outputs.map((output) => (
              <div key={output} className="rounded-2xl border border-border bg-background p-4 text-sm leading-6 text-muted-foreground">
                {output}
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
            Every answer can become part of the next question.
          </h2>
          <p className="mt-5 leading-8 text-muted-foreground">
            Generated videos, diagrams, and text explanations are saved as canvas blocks. The next prompt can use them alongside the student's notes and uploaded materials.
          </p>
        </div>
      </section>

      <section id="mvp" className="mx-auto w-full max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] border border-border bg-primary p-6 text-primary-foreground sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.28em] opacity-70">Phase 1 MVP</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Focused on the canvas loop.</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {mvpCapabilities.map((capability) => (
                <div key={capability} className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/10 p-4 text-sm leading-6">
                  {capability}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
        <div className="grid gap-6 rounded-[2rem] border border-border bg-card p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.28em] text-muted-foreground">Start with one canvas</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em]">Bring the lesson, the files, and the question into the same space.</h2>
          </div>
          <Button asChild size="lg" className="rounded-full px-5">
            <Link href="/login">
              Start learning <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 pb-8 text-sm text-muted-foreground sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <p className="max-w-2xl text-lg leading-7 text-foreground">A learning canvas should remember what is already on the desk.</p>
        <div className="flex gap-4">
          <Link href="/login" className="hover:text-foreground">Sign in</Link>
          <Link href="/dashboard" className="hover:text-foreground">Dashboard</Link>
        </div>
      </footer>
```

- [ ] **Step 4: Run the source contract check again**

Run:

```bash
node -e "const fs=require('fs'); const page=fs.readFileSync('frontend/apps/web/src/app/page.tsx','utf8'); const required=['id=\"generation\"','id=\"outputs\"','id=\"mvp\"','math_understanding','Passive PDF and image ingestion','Mermaid diagrams','No silent loading screen']; for (const text of required) { if (!page.includes(text)) { console.error('missing section contract: '+text); process.exit(1); } }"
```

Expected: PASS with no output.

- [ ] **Step 5: Run the build**

Run:

```bash
pnpm -C frontend build
```

Expected: the `web` build completes without TypeScript or Next.js errors.

- [ ] **Step 6: Checkpoint**

Do not commit unless the user explicitly requested commits. Record changed files with:

```bash
git status --short
```

Expected: `frontend/apps/web/src/app/page.tsx` is modified.

---

### Task 3: Hallmark Polish, Responsiveness, And Verification

**Files:**
- Modify: `frontend/apps/web/src/app/page.tsx`
- Modify only if needed: `frontend/packages/ui/src/styles/globals.css`

**Interfaces:**
- Consumes: complete landing page from Tasks 1 and 2.
- Produces: final page with Hallmark stamp, responsive safeguards, accessibility-safe links/buttons, and verified build.

- [ ] **Step 1: Write the failing final contract check**

Run:

```bash
node -e "const fs=require('fs'); const page=fs.readFileSync('frontend/apps/web/src/app/page.tsx','utf8'); const forbidden=['trusted by','10x','10×','revolutionary','flashcard generation','voice input','active image understanding']; for (const text of forbidden) { if (page.toLowerCase().includes(text.toLowerCase())) { console.error('forbidden claim: '+text); process.exit(1); } } const required=['Hallmark · genre: atmospheric','overflow-x-clip','prefers-reduced-motion','aria-label']; for (const text of required) { if (!page.includes(text)) { console.error('missing polish contract: '+text); process.exit(1); } }"
```

Expected: FAIL with `missing polish contract: Hallmark · genre: atmospheric`.

- [ ] **Step 2: Add a Hallmark stamp and page-local ambient layer**

At the top of the returned `<main>` content, add a stamp comment and ambient background element. Because JSX comments cannot be the first line of the file, place the durable stamp as the first child inside `<main>`:

```tsx
    <main className="relative min-h-svh overflow-x-clip bg-background text-foreground">
      {/* Hallmark · genre: atmospheric · macrostructure: Workbench · theme: Lumen-inspired local tokens · enrichment: Tier-A CSS canvas mockup · nav: N5 floating pill · footer: Ft5 statement · pre-emit critique: P5 H4 E4 S5 R5 V4 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_12%,hsl(var(--primary)/0.10),transparent_28%),radial-gradient(circle_at_82%_2%,hsl(var(--muted-foreground)/0.12),transparent_24%)]" />
```

If Tailwind rejects `hsl(var(--primary)/...)` because project tokens are OKLCH variables, use this safe replacement instead:

```tsx
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_12%,var(--primary),transparent_28%)] opacity-[0.06]" />
```

- [ ] **Step 3: Add navigation accessibility labels**

Update the nav opening tag:

```tsx
        <nav aria-label="Primary" className="mx-auto flex w-full max-w-4xl items-center justify-between rounded-full border border-border/70 bg-background/85 px-3 py-2 shadow-sm backdrop-blur">
```

Update the footer links wrapper:

```tsx
        <div aria-label="Footer links" className="flex gap-4">
```

- [ ] **Step 4: Add reduced-motion handling without new dependencies**

Add a small inline style block near the top of `<main>`, after the ambient layer:

```tsx
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            scroll-behavior: auto !important;
            transition-duration: 0.01ms !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
          }
        }
      `}</style>
```

- [ ] **Step 5: Run the final contract check again**

Run:

```bash
node -e "const fs=require('fs'); const page=fs.readFileSync('frontend/apps/web/src/app/page.tsx','utf8'); const forbidden=['trusted by','10x','10×','revolutionary','flashcard generation','voice input','active image understanding']; for (const text of forbidden) { if (page.toLowerCase().includes(text.toLowerCase())) { console.error('forbidden claim: '+text); process.exit(1); } } const required=['Hallmark · genre: atmospheric','overflow-x-clip','prefers-reduced-motion','aria-label']; for (const text of required) { if (!page.includes(text)) { console.error('missing polish contract: '+text); process.exit(1); } }"
```

Expected: PASS with no output.

- [ ] **Step 6: Run the production build**

Run:

```bash
pnpm -C frontend build
```

Expected: the `web` build completes without TypeScript or Next.js errors.

- [ ] **Step 7: Manual responsive review**

Start the dev server:

```bash
pnpm -C frontend dev:web
```

Expected: Next.js starts the web app on port `3001`.

Review `/` at widths `320`, `375`, `414`, and `768` px. Confirm:

- No horizontal scrolling.
- Nav CTA remains on one line.
- Hero text wraps without clipping.
- Canvas mockup stacks cleanly.
- Buttons and links are keyboard focusable.

- [ ] **Step 8: Checkpoint**

Do not commit unless the user explicitly requested commits. Record final changed files with:

```bash
git status --short
```

Expected: modified landing page files plus the plan/spec docs.

---

## Self-Review

Spec coverage:

- Audience and use case are covered by Task 1 hero copy and CTAs.
- Workbench macrostructure is covered by Task 1 canvas mockup and Task 2 workflow/output sections.
- No fabricated metrics/testimonials/logos is enforced by Task 3 forbidden-claim check.
- Phase 1 feature scope is covered by Task 2 `mvpCapabilities` and content checks.
- Phase 2 exclusions are covered by Task 3 forbidden-claim check.
- Mobile responsiveness and motion safety are covered by Task 3 reduced-motion handling and manual width review.

Placeholder scan: no placeholders remain in implementation steps. The only conditional instruction is limited to a concrete Tailwind fallback if the arbitrary OKLCH-derived gradient class fails compilation.

Type consistency: local arrays use `as const`; `CanvasBlock` accepts `React.ReactNode`, `string`, and optional `boolean`; no later task changes that interface.
