# Learning Canvas Landing Page Design

Date: 2026-06-20
Status: Approved for implementation planning

## Goal

Build a landing page for the AI-powered interactive learning canvas described in `docs/learning_canvas_requirements.md`. The page should explain the product to students and self-learners, show the value of a shared-context learning workspace, and drive users toward account creation or the dashboard.

## Audience

Primary users are high school students, college students, and self-learners studying mathematics or conceptual subjects. They care about understanding difficult ideas without switching between notes, PDFs, videos, diagrams, quizzes, and isolated chatbot sessions.

Secondary readers may include educators or technical evaluators, but the landing page should not read like an architecture document.

## Use Case

The page should drive one main action: start using the learning canvas. For authenticated users this should point to the dashboard; for unauthenticated users it should point to the login or signup flow already present in the app.

## Tone

Technical, slightly atmospheric, and learner-friendly. The page should feel like a precise learning instrument, not a generic AI SaaS template. Copy should be direct and specific, avoiding inflated claims, fabricated metrics, testimonials, or logo walls.

## Design Approach

Use a Hallmark Workbench macrostructure: product UI and workflow are the primary story. Instead of leading with abstract marketing claims, the page should show a composed canvas mockup that demonstrates notes, uploads, context-aware chat, live generation progress, diagrams, and generated animation output.

The visual system should preserve the existing project stack:

- Next.js app router in `frontend/apps/web`.
- Tailwind v4 token setup from `@axion/ui/globals.css`.
- Existing Geist and Geist Mono font variables from the root layout.
- Shared `@axion/ui` components where useful.

The landing page may add page-local tokens/classes where needed, but should not introduce a separate design system or new dependency.

## Structure

The page should contain these sections in order:

1. Navigation: detached floating pill with product links and a primary action.
2. Hero workbench: a large canvas-style product mockup paired with a concise headline and CTA.
3. Context proof: explain that the AI uses the whole canvas, not just the latest prompt.
4. Generation pipeline: show live status stages for animation, diagram, and Q&A. Do not present quiz or flashcard generation as available in the MVP.
5. Learning outputs: show text notes, PDF ingestion, diagrams, generated videos, and contextual explanations as canvas blocks.
6. Phase 1 scope: clarify what the MVP supports now: text blocks, uploads, chat, context-aware responses, animation generation, Mermaid diagrams, progress streaming, auth, and persistence.
7. Final CTA: one clear invitation to start learning.
8. Footer: statement-style footer with minimal links, not a generic multi-column sitemap.

## Content Rules

- Do not invent metrics, customer logos, or testimonials.
- Mention animation generation and live progress streaming because they are key Phase 1 differentiators.
- Mention PDF/image passive ingestion carefully: extraction and context use, not active vision reasoning.
- Do not market Phase 2 features such as voice input/output, flashcards, spaced repetition, or active image understanding as currently available.
- Use concrete copy: canvas, notes, PDFs, diagrams, generated animations, status stream, context.

## Interaction And Responsiveness

The implementation should be responsive at mobile widths. The canvas mockup should stack cleanly, avoid horizontal scroll, and keep clickable labels/buttons on one line where possible. Motion should be CSS-only, subtle, and disabled or simplified for `prefers-reduced-motion`.

Interactive elements should include visible hover and focus states. Navigation links and CTAs must remain keyboard-accessible.

## Files Expected To Change

Expected implementation changes are limited to:

- `frontend/apps/web/src/app/page.tsx` for the landing page markup.
- `frontend/apps/web/src/app/layout.tsx` only if metadata needs to be updated.
- `frontend/apps/web/src/components/header.tsx` only if the global header conflicts with the landing page structure.
- `frontend/packages/ui/src/styles/globals.css` only if global overflow or page-safe base styles are needed.

No production files should be deleted. No new dependencies should be added unless implementation reveals a concrete need.

## Verification

After implementation, run the relevant frontend checks:

- `pnpm -C frontend build`

If a lighter project-specific check exists by then, run it as well. Manual review should confirm the page renders correctly on desktop and mobile widths and does not expose invented product claims.

## Open Decisions

The current app has a global `Header` rendered in `layout.tsx`. During implementation, decide whether to restyle that header for the landing page or keep the page content compatible with it. Prefer the smallest correct change.
