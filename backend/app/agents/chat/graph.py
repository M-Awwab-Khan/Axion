from collections.abc import Iterator

from agents.canvas.json_output import response_text
from agents.diagram.llm import _model_from_env
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from schemas.agent import AgentPromptRequest, AgentStreamEvent

_SYSTEM_PROMPT = """You are Axion's learning assistant. Answer the user's question directly and
accurately in a clear teaching style. Use the prior conversation when it matters.
Do not create canvas content unless the user explicitly asks for a diagram, widget,
quiz, flashcards, or video. When a question is ambiguous, ask one focused follow-up.
Keep answers concise by default, but include a small example when it makes the idea
easier to understand."""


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
            response = self.model.invoke(messages)
            text = response_text(response.content)
            yield AgentStreamEvent(event="action", data={"action": "message", "text": text})
        except Exception as exc:
            yield AgentStreamEvent(
                event="error", data={"message": f"Answer generation failed: {exc}"}
            )
