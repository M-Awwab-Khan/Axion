# Landing page refresh implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the root landing page into a product walkthrough for Axion's document-grounded, context-aware learning canvas while preserving the existing page at `/classic`.

**Architecture:** Move the current root page unchanged into a new static `/classic` route. Rebuild the root route as one self-contained client component with hand-built product compositions, existing fonts/components, and reduced-motion-safe Framer Motion. No backend, auth, dashboard, or canvas behavior changes are required.

**Tech Stack:** Next.js 16 App Router, React, TypeScript, Tailwind CSS, Framer Motion, Lucide React, `@axion/ui` Button.

## Global constraints

- Preserve the complete current root-page implementation and make it reachable at `/classic`.
- Do not invent user counts, testimonials, customer logos, performance claims, or unsupported product behavior.
- Use product language users can understand: document library, attached documents, citations, canvas selection, diagrams, visualizers, quizzes, flashcards, and video.
- Do not show pgvector, queues, signed claims, raw HTML, or other implementation internals.
- Use existing Baloo 2, Nunito, Geist, existing `Button`, `Link`, Lucide icons, and Framer Motion.
- Do not add dependencies or change non-landing product behavior.
- Use `useReducedMotion` for every nonessential animation.
- Preserve mobile layouts with no horizontal overflow at 320, 375, 414, and 768 px.
- Do not add automated tests. Verify with `pnpm check-types` and `pnpm --filter web build` only.
- Do not commit unless the user explicitly requests it.

---

## File structure

| Path | Responsibility |
|---|---|
| `frontend/apps/web/src/app/classic/page.tsx` | Preserved copy of the current playful early-MVP landing page. |
| `frontend/apps/web/src/app/page.tsx` | New product-walkthrough landing page and small presentational subcomponents. |

### Task 1: Preserve the current landing page at `/classic`

**Files:**
- Create: `frontend/apps/web/src/app/classic/page.tsx`
- Modify: `frontend/apps/web/src/app/page.tsx` only after the preserved copy exists

**Interfaces:**
- Produces a working `GET /classic` route that renders the exact prior landing page.
- The new root page can link to `/classic` from its footer.

- [ ] **Step 1: Create the preserved route**

Copy the complete current `frontend/apps/web/src/app/page.tsx` source into
`frontend/apps/web/src/app/classic/page.tsx`, including:

```tsx
"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
```

Keep the existing `Home` default export, `StudyCanvas` helper, copy, CTAs,
animation logic, and Hallmark stamp unchanged. Do not redirect `/classic` to
`/` and do not share a mutable component with the new page.

- [ ] **Step 2: Confirm the route is independently reachable**

Run the web app and open `http://localhost:3001/classic`.

Expected: the existing paper-canvas landing page appears, including its
"turn confusing lessons" hero and existing CTAs.

### Task 2: Build the root product walkthrough

**Files:**
- Modify: `frontend/apps/web/src/app/page.tsx`

**Interfaces:**
- Consumes only `Link`, Framer Motion, Lucide icons, and `Button`.
- Produces the root `GET /` landing page with working `#walkthrough`, `/login`,
  `/dashboard`, and `/classic` links.

- [ ] **Step 1: Replace the root page data model and imports**

Use icon imports that match the new story:

```tsx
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
```

Define three small, local content arrays above `Home`:

```tsx
const sources = [
  { label: "Lecture notes", detail: "key ideas, questions, margins", tone: "lemon" },
  { label: "Cell transport.pdf", detail: "attached to this chat", tone: "sky" },
  { label: "Lab diagram", detail: "selected on the canvas", tone: "mint" },
] as const;

const outputs = [
  { title: "See the relationship", body: "Build a diagram when the pieces need a shape.", icon: GitBranch, tone: "violet" },
  { title: "Try the idea", body: "Use an interactive visual when a concept needs controls.", icon: WandSparkles, tone: "sky" },
  { title: "Practice the recall", body: "Turn the material into a quiz or flashcards.", icon: BookOpenCheck, tone: "lemon" },
  { title: "Replay the explanation", body: "Generate a short animated study video.", icon: Play, tone: "pink" },
] as const;

const loop = ["Collect", "Ask", "Practice", "Return"] as const;
```

Use these labels exactly. They are grounded in current product behavior and do
not imply unsupported results.

- [ ] **Step 2: Build the hero and source shelf**

Create a two-column hero that uses the existing warm paper/ink/pastel visual
language, but avoid repeating the old thick-shadow card grid. Required copy:

```text
Eyebrow: A learning canvas with memory
Headline: Bring the messy material. Leave with something you can study.
Body: Add notes and documents, ask in context, then turn what you understand into something you can revisit.
Primary CTA: Start learning
Secondary CTA: See a study session
```

The primary CTA renders `<Link href="/login" />`. The secondary CTA uses
`href="#walkthrough"`.

Place a hand-built `SessionCanvas` visual beside the copy. It must show a
source shelf, a selected outline on one source, a chat response with a visible
citation-style filename, and a compact generated quiz card. Use ordinary divs,
labels, and icons, not a mocked browser/IDE window.

- [ ] **Step 3: Build the context walkthrough**

Add `id="walkthrough"` to a full-width section titled:

```text
Ask the page you are already studying.
```

Use a two-panel composition:

```text
Left panel: document library with “Cell transport.pdf” and an “Attached” state.
Right panel: a selected quiz card, the prompt “Why is question 2 correct?”,
and an answer row with “Cell transport.pdf · p. 4”.
```

Under the visual, explain that selected notes, diagrams, quizzes, and attached
documents give Axion the subject of the next request. State that the assistant
can combine selected canvas material with attached sources. Do not call this
"context engineering" on the marketing page.

- [ ] **Step 4: Build the output sequence and learning loop**

Render `outputs` as an asymmetric layout: one large featured tile followed by
three compact tiles at desktop, then one-column stack at small widths. Each tile
uses its local icon, title, and body.

Add a compact four-step strip using `loop`, with these descriptions:

```text
Collect: Keep notes, PDFs, and visual references together.
Ask: Follow the thread with a question grounded in the work.
Practice: Make a quiz, cards, diagram, visualizer, or video.
Return: Pick up the same canvas when the next question arrives.
```

Use the phrase "Refine selected quizzes and flashcard sets without starting the
study session over" in the output section. This describes current replacement
behavior without exposing its internal claim mechanism.

- [ ] **Step 5: Add navigation, closing CTA, and classic link**

Use a compact navigation with brand link, `How it works` anchor, `Study outputs`
anchor, and `Start learning` button. At mobile widths, retain only the brand and
single-line primary CTA; do not create a menu for this one-page route.

Close with:

```text
Make the hard part visible. Then make it stick.
```

Render `Start learning` → `/login`, `Open dashboard` → `/dashboard`, and a
muted text link `Classic landing page` → `/classic` in the footer.

### Task 3: Apply motion, accessibility, and responsive constraints

**Files:**
- Modify: `frontend/apps/web/src/app/page.tsx`

**Interfaces:**
- Consumes `const reduceMotion = useReducedMotion()` in `Home`.
- Produces a landing page that remains usable without animation or wide-screen
  layout space.

- [ ] **Step 1: Keep motion sparse and reduced-motion safe**

Use at most three visual motion patterns:

```tsx
const reveal = reduceMotion ? undefined : { opacity: 1, y: 0 };
const initial = reduceMotion ? false : { opacity: 0, y: 18 };
```

Use reveal motion for hero copy, one subtle selection-ring pulse in
`SessionCanvas`, and one output tile lift. Do not create perpetual floating
animations for every card. Every `motion.*` element must receive a reduced
motion fallback.

- [ ] **Step 2: Make the composition mobile-safe**

Apply these layout choices:

```tsx
<main className="min-h-svh overflow-x-clip ...">
<section className="... grid ... lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
<h1 className="... min-w-0 overflow-wrap-anywhere ...">
<div className="grid min-w-0 gap-4 md:grid-cols-2">
```

Use `flex-col` before `sm:flex-row` for CTA rows. Every button/link label must
remain a single clickable line. Do not use a bare `1fr` for a grid track that
contains the canvas composition.

- [ ] **Step 3: Check semantic markup and non-color state**

Use `<nav aria-label="Primary">`, `<main>`, sequential `<section>` elements,
one `<h1>`, and heading levels in order. The selected source state must include
the text `Selected` in addition to an outline color. The attached document
state must include the text `Attached` in addition to its icon/background.

### Task 4: Verify routes and production compilation

**Files:**
- Verify: `frontend/apps/web/src/app/page.tsx`
- Verify: `frontend/apps/web/src/app/classic/page.tsx`

**Interfaces:**
- `/` renders the product walkthrough.
- `/classic` renders the preserved previous page.

- [ ] **Step 1: Run type checking**

Run from `frontend/`:

```bash
pnpm check-types
```

Expected: successful monorepo type check.

- [ ] **Step 2: Run the web production build**

Run from `frontend/`:

```bash
pnpm --filter web build
```

Expected: Next.js completes compilation, TypeScript checking, and static page
generation without errors.

- [ ] **Step 3: Manual route and viewport check**

Open `/`, `/classic`, `/login`, and `/dashboard`. On `/`, check 320, 375, 414,
and 768 px widths for horizontal overflow, clipped source/quiz labels, and
wrapped CTA text. Enable reduced motion in the browser or OS and confirm
nonessential reveal/pulse movement stops.

## Plan self-review

- Spec coverage: Task 1 preserves the existing route. Task 2 implements the
  source-to-output product narrative and all required content sections. Task 3
  implements responsive, motion, semantic, and accessibility constraints. Task
  4 covers type/build and manual route verification.
- Scope: only the landing route and preserved route change. No product APIs,
  canvas behavior, authentication, dashboard, dependencies, or shared design
  system are modified.
- Type consistency: every route and component referenced in later tasks is
  defined in Task 1 or Task 2; no new external interfaces are introduced.
