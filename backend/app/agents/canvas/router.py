import uuid
from collections.abc import Iterator

from agents.canvas.intent import classify_agent_intents
from agents.diagram.graph import DiagramAgent
from agents.diagram.llm import get_action_model
from agents.flashcards.graph import FlashcardAgent
from agents.quiz.graph import QuizAgent
from agents.video.graph import VideoAgent
from agents.visualizer.graph import VisualizerAgent
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from sqlalchemy.orm import Session


def _without_done(events: Iterator[AgentStreamEvent]) -> Iterator[AgentStreamEvent]:
    for event in events:
        if event.event == "done":
            continue
        yield event


class CanvasAgentRouter:
    def __init__(
        self,
        diagram_agent: DiagramAgent | None = None,
        quiz_agent: QuizAgent | None = None,
        flashcard_agent: FlashcardAgent | None = None,
        video_agent: VideoAgent | None = None,
        visualizer_agent: VisualizerAgent | None = None,
    ) -> None:
        self.diagram_agent = diagram_agent or DiagramAgent(model=get_action_model())
        self.quiz_agent = quiz_agent or QuizAgent()
        self.flashcard_agent = flashcard_agent or FlashcardAgent()
        self.video_agent = video_agent or VideoAgent()
        self.visualizer_agent = visualizer_agent or VisualizerAgent()

    def stream(
        self,
        body: AgentPromptRequest,
        *,
        canvas_id: uuid.UUID,
        user_id: str,
        db: Session,
    ) -> Iterator[AgentStreamEvent]:
        intents = classify_agent_intents(body.message, has_selection=bool(body.selection))
        if intents == ["clarify"]:
            yield AgentStreamEvent(
                event="action",
                data={
                    "action": "message",
                    "text": "Do you want a quiz, flashcards, or a visual diagram for this topic?",
                },
            )
            yield AgentStreamEvent(event="done", data={})
            return

        block_offset = 0
        for intent in intents:
            if intent == "diagram":
                yield from _without_done(self.diagram_agent.stream(body))
            elif intent == "quiz":
                yield from _without_done(self.quiz_agent.stream(body, offset=block_offset))
                block_offset += 1
            elif intent == "flashcard_set":
                yield from _without_done(self.flashcard_agent.stream(body, offset=block_offset))
                block_offset += 1
            elif intent == "video":
                yield from _without_done(
                    self.video_agent.stream(
                        body,
                        canvas_id=canvas_id,
                        user_id=user_id,
                        db=db,
                        offset=block_offset,
                    )
                )
                block_offset += 1
            elif intent == "visualizer":
                yield from _without_done(self.visualizer_agent.stream(body, offset=block_offset))
                block_offset += 1

        yield AgentStreamEvent(event="done", data={})
