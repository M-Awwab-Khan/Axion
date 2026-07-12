# Chat Tray Redesign

## Goal

Replace the narrow docked canvas chat sidebar with a wider floating study tray
that preserves canvas width and supports richer learning conversations.

## Placement

The desktop chat is a floating tray anchored to the lower-right of the canvas.
It is about 440px wide, overlays rather than resizes the canvas, and avoids
tldraw controls. The closed state is a labeled `Ask Axion` pill. A focus-mode
button opens a centered, larger conversation surface for long reading.

On mobile, the tray becomes a bottom sheet with a drag handle and near-full
width. It must not create horizontal scrolling at 320px, 375px, 414px, or 768px.

## Visual Language

Preserve Axion's playful ink border, offset shadow, Baloo heading, and Nunito
body type. Reduce saturated header surfaces, increase whitespace, and use a
calmer reading surface for long assistant responses. The composer stays docked
at the bottom of the tray while messages scroll independently.

## Conversations

Chats are frontend-only session state scoped to the mounted canvas workspace.
Each `ChatSession` contains an ID, title, messages, local context files,
selection attachments, and `updatedAt`.

The tray header includes a compact chat switcher. Its history sheet supports
switching, creating, renaming, and deleting sessions. New sessions receive the
welcome message and no copied local files. Session titles start as `New chat`
and derive from the first user prompt through local truncation. Refreshing the
canvas discards sessions intentionally; the state shape remains ready for
future persistence.

## Messages And Canvas Export

Assistant messages have compact hover actions for copy and `Add to canvas`.
The latter creates the existing markdown/text block at the current viewport
center with the exact assistant Markdown. It does not modify the source message.

Messages must support Markdown, GFM, syntax highlighting, and KaTeX. Assistant
content uses a wide readable measure inside the tray.

## Follow-ups

The backend adds optional structured `follow_ups: string[]` to assistant message
events. The chat state stores them on the assistant message. The tray renders
two to four short follow-up chips under the latest assistant answer; selecting a
chip immediately sends it as the next user prompt. Existing agents can omit the
field without changing normal message delivery.

## Context And Files

Canvas-selection attachments and composer-local files are displayed separately.
Selection attachments remain derived from the active tldraw selection. The
composer supports a file picker and drag/drop; local files display removable
chips with file name, type, and size. They are frontend-only in this release:
they are neither uploaded nor sent to the backend.

## Voice Input

The composer includes a microphone icon. When browser Speech Recognition is
available, it inserts the recognized transcript into the input and exposes
listening, error, and idle states. Unsupported browsers retain the icon in a
disabled state with an explanatory tooltip.

## Constraints

- Keep canvas chat transport and agent message events compatible with existing
  diagram, visualizer, quiz, flashcard, video, and educational chat agents.
- Do not persist sessions or locally selected files in this release.
- Do not introduce a new block type for exporting assistant content; reuse the
  existing markdown/text block path.
- Do not permanently consume canvas width on desktop.
