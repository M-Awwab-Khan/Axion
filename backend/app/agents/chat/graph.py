from collections.abc import Iterator

from agents.canvas.json_output import parse_json_object, response_text
from agents.diagram.llm import _model_from_env
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from pydantic import BaseModel, Field
from schemas.agent import AgentPromptRequest, AgentStreamEvent

_SYSTEM_PROMPT = """You are Axion's learning assistant. Answer the user's question directly and
accurately in a clear teaching style. Use the prior conversation when it matters.
Do not create canvas content unless the user explicitly asks for a diagram, widget,
quiz, flashcards, or video. When a question is ambiguous, ask one focused follow-up.
Keep answers concise by default, but include a small example when it makes the idea
easier to understand."""


class ChatResponse(BaseModel):
    answer: str
    follow_ups: list[str] = Field(default_factory=list, max_length=4)


class ChatAgent:
    def __init__(self) -> None:
        self.model = _model_from_env()

    def stream(self, body: AgentPromptRequest) -> Iterator[AgentStreamEvent]:
        yield AgentStreamEvent(event="status", data={"text": "Thinking"})
        messages = [SystemMessage(content=_SYSTEM_PROMPT)]
        for item in body.history:
            messages.append(
                HumanMessage(content=item.text)
                if item.role == "user"
                else AIMessage(content=item.text)
            )
        messages.append(HumanMessage(content=body.message))
        try:
            messages[0] = SystemMessage(
                content=(
                    f"{_SYSTEM_PROMPT}\n\nReturn JSON only: "
                    '{"answer":"...","follow_ups":["..."]}. '
                    "Give two to four short, useful next questions when a follow-up would help."
                )
            )
            response = self.model.invoke(messages)
            output = response_text(response.content)
            try:
                result = ChatResponse.model_validate_json(output)
            except Exception:
                result = ChatResponse.model_validate(parse_json_object(output))
            yield AgentStreamEvent(
                event="action",
                data={"action": "message", "text": result.answer, "follow_ups": result.follow_ups},
            )
        except Exception as exc:
            yield AgentStreamEvent(
                event="error", data={"message": f"Answer generation failed: {exc}"}
            )
