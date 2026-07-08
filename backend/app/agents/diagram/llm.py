import json
import os
from collections.abc import Iterator
from functools import lru_cache

from google.oauth2 import service_account
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI
from schemas.agent import AGENT_TOOLS, AgentPromptRequest, expand_tool_call

DEFAULT_MODEL = "anthropic/claude-opus-4-8"
MAX_TOKENS = 16000

credentials = service_account.Credentials.from_service_account_file(
    os.getenv("GOOGLE_APPLICATION_CREDENTIALS"),
    scopes=["https://www.googleapis.com/auth/cloud-platform"],
)


def _model_from_env():
    model = os.getenv("LLM_MODEL", DEFAULT_MODEL)
    provider, _, model_name = model.partition("/")
    if provider == "anthropic":
        return ChatAnthropic(model=model_name, temperature=0, max_tokens=MAX_TOKENS)
    if provider == "openai":
        return ChatOpenAI(model=model_name, temperature=0, max_tokens=MAX_TOKENS)
    if provider == "gemini":
        return ChatGoogleGenerativeAI(
            model=model_name,
            temperature=0,
            max_output_tokens=MAX_TOKENS,
            credentials=credentials,
            project=os.getenv("GOOGLE_CLOUD_PROJECT"),
        )
    raise RuntimeError(f"Unsupported LLM_MODEL provider for LangChain: {model}")


class LangChainActionModel:
    def __init__(self) -> None:
        self.model = _model_from_env().bind_tools(AGENT_TOOLS, tool_choice="required")

    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest) -> Iterator[dict]:
        messages = [SystemMessage(content=system_prompt)]
        for item in body.history:
            message = (
                HumanMessage(content=item.text)
                if item.role == "user"
                else AIMessage(content=item.text)
            )
            messages.append(message)
        messages.append(HumanMessage(content=body.message))

        response = self.model.invoke(messages)
        for call in getattr(response, "tool_calls", []) or []:
            name = call.get("name")
            args = call.get("args")
            if isinstance(args, str):
                args = json.loads(args)
            if not name or not isinstance(args, dict):
                continue
            yield from expand_tool_call(name, args)


@lru_cache(maxsize=1)
def get_action_model() -> LangChainActionModel:
    return LangChainActionModel()
