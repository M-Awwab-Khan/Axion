from functools import lru_cache

from agents.canvas.json_output import parse_json_object, response_text, truncate_for_log
from agents.diagram.llm import _model_from_env
from agents.quiz.prompts import build_quiz_prompt
from core.logger import logger
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, field_validator
from schemas.agent import AgentPromptRequest
from schemas.block import QuizBlockContent, QuizQuestion


class QuizGeneration(BaseModel):
    questions: list[QuizQuestion]

    @field_validator("questions")
    @classmethod
    def _validate_questions(cls, questions: list[QuizQuestion]) -> list[QuizQuestion]:
        if not questions:
            raise ValueError("at least one question is required")
        for question in questions:
            if not question.question.strip():
                raise ValueError("question text cannot be empty")
            if not 2 <= len(question.options) <= 6:
                raise ValueError("each question must have 2-6 options")
            if question.correct_index < 0 or question.correct_index >= len(question.options):
                raise ValueError("correct_index is outside options")
            if any(not option.strip() for option in question.options):
                raise ValueError("options cannot be empty")
        return questions


class QuizModel:
    def __init__(self) -> None:
        self.model = _model_from_env()

    def generate(self, body: AgentPromptRequest) -> QuizBlockContent:
        prompt = build_quiz_prompt(body)
        logger.info(
            "── quiz model input ── message=%r prompt=%s",
            body.message,
            truncate_for_log(prompt),
        )
        response = self.model.invoke(
            [
                SystemMessage(content=prompt),
                HumanMessage(content=body.message),
            ]
        )
        logger.info("── quiz model raw output ── content=%s", truncate_for_log(response.content))
        text = response_text(response.content)
        logger.info("── quiz model text output ── text=%s", truncate_for_log(text))
        try:
            parsed = QuizGeneration.model_validate_json(text)
        except Exception as exc:
            logger.info("── quiz direct JSON parse failed ── error=%s", exc)
            parsed = QuizGeneration.model_validate(parse_json_object(text))
        return QuizBlockContent(type="quiz", questions=parsed.questions)


@lru_cache(maxsize=1)
def get_quiz_model() -> QuizModel:
    return QuizModel()
