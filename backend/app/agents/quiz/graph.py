from collections.abc import Iterator
from typing import Protocol

from agents.canvas.placement import block_position
from agents.quiz.llm import get_quiz_model
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from schemas.block import QuizBlockContent

QUIZ_WIDTH = 340.0
QUIZ_HEIGHT = 280.0


class QuizContentModel(Protocol):
    def generate(self, body: AgentPromptRequest) -> QuizBlockContent: ...


class QuizAgent:
    def __init__(self, model: QuizContentModel | None = None) -> None:
        self.model = model or get_quiz_model()

    def stream(self, body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Generating quiz"})
        try:
            content = self.model.generate(body)
        except Exception as exc:
            yield AgentStreamEvent(
                event="error", data={"message": f"Quiz generation failed: {exc}"}
            )
            return
        yield AgentStreamEvent(
            event="block",
            data={
                "type": "quiz",
                "source": "ai_generated",
                "content": content.model_dump(),
                "position": block_position(body.viewport, offset, QUIZ_WIDTH, QUIZ_HEIGHT),
                "size": {"width": QUIZ_WIDTH, "height": QUIZ_HEIGHT},
            },
        )
        yield AgentStreamEvent(
            event="action",
            data={
                "action": "message",
                "text": f"Created a {len(content.questions)}-question quiz.",
            },
        )
