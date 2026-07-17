import uuid
from collections.abc import Iterator

from agents.canvas.intent import classify_agent_intents
from agents.canvas.context import build_agent_context
from agents.canvas.planner import plan_operation
from agents.chat.graph import ChatAgent
from agents.diagram.graph import DiagramAgent
from agents.diagram.llm import get_action_model
from agents.flashcards.graph import FlashcardAgent
from agents.quiz.graph import QuizAgent
from agents.video.graph import VideoAgent
from agents.visualizer.graph import VisualizerAgent
from core.logger import logger
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from services.block import BlockService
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
        chat_agent: ChatAgent | None = None,
    ) -> None:
        self.diagram_agent = diagram_agent or DiagramAgent(model=get_action_model())
        self.quiz_agent = quiz_agent or QuizAgent()
        self.flashcard_agent = flashcard_agent or FlashcardAgent()
        self.video_agent = video_agent or VideoAgent()
        self.visualizer_agent = visualizer_agent or VisualizerAgent()
        self.chat_agent = chat_agent or ChatAgent()

    def stream(
        self,
        body: AgentPromptRequest,
        *,
        canvas_id: uuid.UUID,
        user_id: str,
        db: Session,
    ) -> Iterator[AgentStreamEvent]:
        if body.context.selection:
            context = build_agent_context(body, canvas_id=canvas_id, user_id=user_id, db=db)
            plan = plan_operation(body.message, context)
            body = body.model_copy(update={"resolved_context": context, "operation_plan": plan})
            logger.info(
                "canvas_context operation=%s intent=%s mode=%s selected=%d detailed=%d omitted=%d bytes=%d fallback=%s",
                plan.operation,
                plan.intent,
                plan.mode,
                len(context.selection_ids),
                len(context.artifacts),
                context.omitted_count,
                context.estimated_bytes,
                plan.used_fallback,
            )
            intents = [plan.intent]
        else:
            intents = classify_agent_intents(body.message)
        block_offset = 0
        for intent in intents:
            if intent == "diagram":
                yield from _without_done(self.diagram_agent.stream(body))
            elif intent == "quiz":
                yield from self._stream_blocks_with_replacements(
                    self.quiz_agent, body, canvas_id, user_id, db, block_offset
                )
                block_offset += max(1, len(body.operation_plan.source_shape_ids) if body.operation_plan else 1)
            elif intent == "flashcard_set":
                yield from self._stream_blocks_with_replacements(
                    self.flashcard_agent, body, canvas_id, user_id, db, block_offset
                )
                block_offset += max(1, len(body.operation_plan.source_shape_ids) if body.operation_plan else 1)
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
                yield from self._stream_blocks_with_replacements(
                    self.visualizer_agent, body, canvas_id, user_id, db, block_offset
                )
                block_offset += max(1, len(body.operation_plan.source_shape_ids) if body.operation_plan else 1)
            elif intent in {"chat", "clarify"}:
                yield from _without_done(
                    self.chat_agent.stream(body, db=db, user_id=user_id)
                )

        yield AgentStreamEvent(event="done", data={})

    def _stream_blocks_with_replacements(
        self, agent, body, canvas_id: uuid.UUID, user_id: str, db: Session, offset: int
    ) -> Iterator[AgentStreamEvent]:
        sources = []
        if body.operation_plan and body.operation_plan.target == "replacement" and body.resolved_context:
            sources = [
                artifact
                for artifact in body.resolved_context.artifacts
                if artifact.shape_id in body.operation_plan.source_shape_ids
            ]
        for index, source in enumerate(sources or [None]):
            scoped_body = body
            if source and body.resolved_context and body.operation_plan:
                scoped_body = body.model_copy(
                    update={
                        "resolved_context": body.resolved_context.model_copy(
                            update={"artifacts": [source], "selection_ids": [source.shape_id]}
                        ),
                        "operation_plan": body.operation_plan.model_copy(
                            update={"source_shape_ids": [source.shape_id], "mode": "single"}
                        ),
                    }
                )
            for event in _without_done(agent.stream(scoped_body, offset=offset + index)):
                if event.event == "block" and source and source.block_id:
                    claim = BlockService(db).issue_replacement_claim(
                        canvas_id=canvas_id,
                        user_id=user_id,
                        source_block_id=source.block_id,
                        target_block_type=event.data["type"],
                    )
                    event.data.update(
                        {
                            "source_shape_id": source.shape_id,
                            "replaces_block_id": str(source.block_id),
                            "replacement_mode": "replace",
                            "replacement_claim": claim,
                        }
                    )
                yield event
