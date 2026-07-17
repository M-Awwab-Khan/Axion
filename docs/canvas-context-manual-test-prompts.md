# Canvas context manual test prompts

Use a fresh canvas for each section unless a prompt says otherwise. For prompts
that refer to selected content, select the stated item or items before sending
the message. The expected result describes behavior, not exact wording.

## Before testing

- Start the backend and web app.
- Confirm the replacement-provenance migration has been applied.
- Wait for any uploaded documents to reach `ready` before asking questions that
  need document content.
- Keep browser developer tools open. A failed agent request should show an SSE
  or API error rather than silently changing the canvas.

## 1. No selection

These guard against a regression in normal intent routing.

### Diagram

Prompt:

```text
Create a simple flowchart for making tea: boil water, steep the tea, then serve it.
```

Expected:

- The diagram agent creates editable native shapes and arrows.
- No quiz, flashcards, video, or visualizer block is created.

### Chat

Prompt:

```text
Explain why the sky looks blue in two short paragraphs.
```

Expected:

- A chat answer appears.
- The canvas does not change.

### Quiz and flashcards

Prompt:

```text
Make a 4-question quiz about photosynthesis.
```

Expected:

- One quiz block is created.

Prompt:

```text
Make 6 flashcards about photosynthesis.
```

Expected:

- One flashcard-set block is created.

### Visualizer

Prompt:

```text
Create an interactive queue visualizer with enqueue and dequeue controls.
```

Expected:

- A visualizer block is created when visualizers are enabled.
- The request must not be routed to the diagram agent merely because it uses
  action words such as "enqueue" and "dequeue".

### Video

Prompt:

```text
Create a short animated explanation of binary search.
```

Expected:

- A video placeholder and generation job are created.
- The video updates when the external job completes.

## 2. Selected native shapes

Create a small diagram with three rectangles and arrows, then select the three
rectangles.

### Layout change

Prompt:

```text
Align these shapes vertically and add more space between them.
```

Expected:

- Only the selected native shapes move.
- The request routes to the diagram/layout path.
- No generated block replaces a selected rectangle.

### Explain selected shapes

Prompt:

```text
Explain what this flow represents.
```

Expected:

- The assistant should use the selected shapes as context.
- A chat answer is acceptable; it should not mutate the diagram unless asked.

## 3. One selected quiz

Create a quiz, select it, then run these prompts one at a time.

### Regenerate

Prompt:

```text
Make this quiz harder and focus on application questions instead of definitions.
```

Expected:

- A replacement quiz is generated at the selected quiz's position and size.
- The original quiz stays visible while the replacement is being created.
- After successful creation, the original quiz disappears.
- The new quiz has harder, scenario-based questions.

### Explain without mutation

Prompt:

```text
Explain why the answer to question 2 is correct.
```

Expected:

- A chat answer explains the selected quiz.
- The quiz is not replaced.

## 4. Multiple selected flashcard sets

Create two flashcard sets on the same topic. Select both.

Prompt:

```text
Make these cards shorter and more suitable for quick revision.
```

Expected:

- Each selected flashcard set gets its own replacement.
- Replacements keep the original locations.
- A failure for one set must not remove or prevent the other set.
- The request must not route to the diagram agent.

## 5. Selected visualizers

Create two visualizer blocks, then select both.

Prompt:

```text
Compare these visualizations. What does each one help a learner understand?
```

Expected:

- The response is chat text.
- Neither visualizer is replaced.
- The answer refers to their titles or accessibility summaries where available.

Select one visualizer and send:

```text
Regenerate this with a darker color scheme and simpler labels.
```

Expected:

- A new visualizer replaces the selected one.
- The agent uses the selected visualizer's safe summary/context, not raw widget HTML.

## 6. Selected video

Create a completed video, select it, then send:

```text
Regenerate this as a shorter explanation for a beginner.
```

Expected:

- A new video placeholder appears at the original video's position.
- The original video remains until the new generation completes.
- On completion, the original video is removed and the replacement remains.
- If generation fails, the original video remains.

## 7. Mixed selection used as evidence

Put a text note, a diagram, and a PDF on the canvas. Select all three.

Prompt:

```text
Create 8 flashcards from these materials. Prefer concepts that appear in more than one source.
```

Expected:

- One new flashcard set is created.
- The selected note, diagram, and PDF are evidence; none is replaced.
- The result should not be a diagram edit.
- If the PDF maps to a ready document-library asset, its content can be retrieved.

## 8. Mixed selection that needs clarification

Select one quiz and one video.

Prompt:

```text
Improve these.
```

Expected:

- The assistant asks a focused question about the desired change.
- It does not arbitrarily regenerate one item.
- It does not send the request to the diagram agent.

## 9. PDFs, images, embeds, and unknown blocks

### PDF

Select a PDF block and send:

```text
Summarize the main argument in this document.
```

Expected:

- A chat answer is returned.
- If the linked document is ready, the answer uses retrieval and shows document citations.
- The raw PDF is never placed in an agent prompt as unbounded text.

### Image

Select an image with alt text and send:

```text
What does this image appear to be about?
```

Expected:

- The answer uses the image title or alt text when available.
- The image is not sent as an arbitrary remote URL or modified in place.

### Embed or unknown block

Select an embed or a block type the context system does not recognize.

Prompt:

```text
Explain this and turn it into a diagram.
```

Expected:

- The assistant may use safe metadata as reference.
- It must not inspect arbitrary embed source or execute embedded content.
- It should create related content or ask a clarification, rather than trying
  to edit the unsupported item directly.

## 10. Context limits

Select nine or more generated artifacts of the same type.

Prompt:

```text
Make all of these harder.
```

Expected:

- The assistant asks you to narrow the selection for batch regeneration.
- It must not silently regenerate only an arbitrary subset.

Select twelve mixed artifacts and send:

```text
Compare these.
```

Expected:

- The assistant either compares a bounded summary or asks you to narrow the
  selection.
- It must not fail with a malformed request or route to diagram by default.

## 11. Security and replacement checks

These checks use browser developer tools only if you are comfortable doing so.

1. Start regenerating a selected quiz.
2. Inspect the block-create request when the replacement is created.
3. Confirm it includes a `replacement_claim`.
4. Repeat the same request after it succeeds.

Expected:

- The repeated claim is rejected because claims are one-time and expire after
  five minutes.
- Supplying a claim for a different canvas, user, source block, or target type
  is rejected.
- A failed replacement creation never removes the original block.

## What to report if something fails

Include these details in a bug report:

```text
Prompt:
Selected block types and count:
Expected result:
Actual result:
Browser console error:
Backend log/traceback:
Whether the document was ready:
Whether a replacement source disappeared too early:
```
