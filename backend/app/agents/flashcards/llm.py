from functools import lru_cache

from agents.canvas.json_output import parse_json_object, response_text, truncate_for_log
from agents.diagram.llm import _model_from_env
from agents.flashcards.prompts import build_flashcard_prompt
from core.logger import logger
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, field_validator
from schemas.agent import AgentPromptRequest
from schemas.block import Flashcard, FlashcardSetBlockContent


class FlashcardGeneration(BaseModel):
    cards: list[Flashcard]

    @field_validator("cards")
    @classmethod
    def _validate_cards(cls, cards: list[Flashcard]) -> list[Flashcard]:
        if not cards:
            raise ValueError("at least one flashcard is required")
        for card in cards:
            if not card.front.strip() or not card.back.strip():
                raise ValueError("flashcard front and back cannot be empty")
        return cards


class FlashcardModel:
    def __init__(self) -> None:
        self.model = _model_from_env()

    def generate(self, body: AgentPromptRequest) -> FlashcardSetBlockContent:
        prompt = build_flashcard_prompt(body)
        logger.info(
            "── flashcard model input ── message=%r prompt=%s",
            body.message,
            truncate_for_log(prompt),
        )
        response = self.model.invoke(
            [
                SystemMessage(content=prompt),
                HumanMessage(content=body.message),
            ]
        )
        logger.info(
            "── flashcard model raw output ── content=%s",
            truncate_for_log(response.content),
        )
        text = response_text(response.content)
        logger.info("── flashcard model text output ── text=%s", truncate_for_log(text))
        try:
            parsed = FlashcardGeneration.model_validate_json(text)
        except Exception as exc:
            logger.info("── flashcard direct JSON parse failed ── error=%s", exc)
            parsed = FlashcardGeneration.model_validate(parse_json_object(text))
        return FlashcardSetBlockContent(type="flashcard_set", cards=parsed.cards)


@lru_cache(maxsize=1)
def get_flashcard_model() -> FlashcardModel:
    return FlashcardModel()
