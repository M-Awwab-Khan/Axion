# Landing page refresh design

**Date:** 2026-07-15

## Goal

Replace Axion's early MVP landing page with a product walkthrough that shows how
documents, canvas context, chat, and generated learning artifacts work together.
The primary action is to start a learning canvas. The existing landing page is
preserved at `/classic`.

## Audience and voice

The page speaks to students and independent learners who start with messy
material: notes, PDFs, screenshots, incomplete explanations, and questions.
The voice stays playful and direct, but presents Axion as a capable workspace
instead of a novelty visual-learning tool.

The existing Baloo 2/Nunito display pairing, paper-like palette, rounded
surfaces, and restrained Framer Motion remain. The new page must use named
Tailwind/CSS tokens or existing project classes where practical; it should not
introduce a second visual system.

## Information architecture

The root route becomes a guided study session rather than a feature grid.

1. **Hero: source material becomes a study space**
   - Headline: "Bring the messy material. Leave with something you can study."
   - Supporting copy connects notes, documents, questions, and visual work.
   - Primary CTA: `Start learning` → `/login`.
   - Secondary CTA scrolls to the walkthrough.
   - Hero visual is a hand-built canvas composition showing source cards,
     selected artifact state, and a focused assistant response. It is not fake
     browser chrome.

2. **Source shelf: add what you already have**
   - Shows a note, PDF, and attached document as source materials.
   - Explains the user-wide document library in plain language: upload once,
     attach to a conversation when needed.
   - States that answers can cite attached documents. Do not claim invented
     accuracy, file limits, processing speed, or user counts.

3. **Context scene: ask in context**
   - A full-width canvas mockup shows an active selection, chat prompt, cited
     answer, and follow-up questions.
   - Copy explains that selecting a note, quiz, diagram, or document tells
     Axion what the request refers to.
   - Emphasize that context can be combined across selected items and attached
     source material.

4. **Study outputs: turn understanding into practice**
   - An asymmetric sequence of four artifact tiles: diagram, interactive
     visualizer, quiz/flashcards, and animated video.
   - Each tile explains a concrete outcome, not an implementation detail.
   - Include replacement language: refine a selected quiz or flashcard set
     without recreating the study session from scratch.

5. **Learning loop: collect, ask, practice, revisit**
   - A compact four-step strip tying the page together.
   - Copy: collect source material, ask a question, create an artifact, revisit
     it on the same canvas.

6. **Closing CTA and footer**
   - Closing line: "Make the hard part visible. Then make it stick."
   - `Start learning` → `/login`; `Open dashboard` → `/dashboard`.
   - Footer includes an unobtrusive `Classic landing page` link → `/classic`.

## Route preservation

- Move the current `frontend/apps/web/src/app/page.tsx` implementation to
  `frontend/apps/web/src/app/classic/page.tsx` without deleting its contents.
- The refreshed landing implementation becomes
  `frontend/apps/web/src/app/page.tsx`.
- `/classic` is intentionally reachable but is not promoted in the primary
  navigation. The footer link is sufficient.

## Visual direction

- Retain the warm paper background, ink outlines, pastel source cards, and
  rounded, slightly tactile surfaces.
- Reduce the current page's repeated thick-shadow card rhythm. The page should
  alternate between wide scenes, narrow annotated shelves, and compact output
  tiles.
- The hero and context scene are illustrative product compositions, not exact
  screenshots or fake app/browser frames.
- Use color to distinguish source material, selected context, and generated
  outputs. Do not use color as the only way to communicate state.
- Motion is optional supporting polish: reveal on scroll, a small selection
  pulse, and one subtle artifact transition. Respect `useReducedMotion`.
- The layout must work without horizontal scroll at 320, 375, 414, and 768 px.
  CTAs and navigation links must remain single-line clickable targets.

## Content constraints

- Do not invent testimonials, customer logos, adoption counts, performance
  metrics, or unsupported claims.
- Do not expose technical internals such as pgvector, HMAC tokens, worker
  queues, or raw widget HTML.
- Use real product language: document library, attached documents, citations,
  canvas selection, diagrams, visualizers, quizzes, flashcards, and video.
- Make source material and generated output visibly different.

## Implementation boundaries

- Modify only the root landing page and add the preserved `/classic` route.
- Do not change authentication, dashboard, canvas, API, or product behavior.
- Use existing `Button`, `Link`, Lucide icons, Framer Motion, and the fonts
  already loaded in `layout.tsx`.

## Acceptance criteria

- `/` tells the current product story from sources through learning outputs.
- `/classic` renders the original landing page unchanged in behavior and copy.
- Root-page CTAs work: login, walkthrough scroll, dashboard, classic page.
- The page clearly communicates document grounding, selected-context requests,
  and generated learning artifacts without claiming unsupported outcomes.
- Desktop and mobile layouts have no horizontal overflow and retain legible,
  tappable CTAs.
- `prefers-reduced-motion` disables nonessential animation.
