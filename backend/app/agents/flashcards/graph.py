from collections.abc import Iterator
from typing import Protocol

from agents.canvas.placement import block_position
from agents.flashcards.llm import get_flashcard_model
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from schemas.block import FlashcardSetBlockContent

FLASHCARD_WIDTH = 320.0
FLASHCARD_HEIGHT = 220.0


class FlashcardContentModel(Protocol):
    def generate(self, body: AgentPromptRequest) -> FlashcardSetBlockContent: ...


class FlashcardAgent:
    def __init__(self, model: FlashcardContentModel | None = None) -> None:
        self.model = model or get_flashcard_model()

    def stream(self, body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Generating flashcards"})
        try:
            content = self.model.generate(body)
        except Exception as exc:
            yield AgentStreamEvent(
                event="error", data={"message": f"Flashcard generation failed: {exc}"}
            )
            return
        yield AgentStreamEvent(
            event="block",
            data={
                "type": "flashcard_set",
                "source": "ai_generated",
                "content": content.model_dump(),
                "position": block_position(
                    body.viewport, offset, FLASHCARD_WIDTH, FLASHCARD_HEIGHT
                ),
                "size": {"width": FLASHCARD_WIDTH, "height": FLASHCARD_HEIGHT},
            },
        )
        yield AgentStreamEvent(
            event="action",
            data={"action": "message", "text": f"Created {len(content.cards)} flashcards."},
        )
