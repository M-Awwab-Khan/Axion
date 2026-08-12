import json
import os
from collections.abc import Iterator
from functools import lru_cache
from typing import Any

from agents.diagram.tool_logger import agent_tool_logger
from core.llm import create_chat_model
from core.logger import logger
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from schemas.agent import AGENT_TOOLS, AgentPromptRequest, expand_tool_call

LOG_TRUNCATE = 1200
MAX_OPENAI_TOOL_TURNS = 8


class LangChainActionModel:
    def __init__(self) -> None:
        self.model = create_chat_model()

    def stream_actions(self, *, system_prompt: str, body: AgentPromptRequest) -> Iterator[dict]:
        messages = [SystemMessage(content=system_prompt)]
        for item in body.history:
            message = (
                HumanMessage(content=item.text)
                if item.role == "user"
                else AIMessage(content=item.text)
            )
            messages.append(message)

        messages.append(HumanMessage(content=_user_content(body, supports_data_images=_supports_data_images())))
        model = self.model.bind_tools(
            _agent_tools(allow_delete=_allows_delete(body)), tool_choice="required"
        )

        if _uses_openai_provider():
            yield from _invoke_openai_tool_turns(model, messages)
            return

        chunk_buffers: dict[str, dict[str, Any]] = {}
        emitted_chunk_keys: set[str] = set()
        final_tool_calls: list[dict] = []
        emitted_actions = False

        for chunk in model.stream(messages):
            final_tool_calls = getattr(chunk, "tool_calls", None) or final_tool_calls
            for action in _actions_from_tool_call_chunks(chunk, chunk_buffers, emitted_chunk_keys):
                emitted_actions = True
                yield action

        for call in final_tool_calls:
            key = _tool_call_key(call)
            if key in emitted_chunk_keys:
                continue
            for action in _expand_tool_call(call, source="final"):
                emitted_actions = True
                yield action

        if emitted_actions:
            return

        # Some OpenAI-compatible servers omit tool calls from streamed chunks
        # but include them in the completed response.
        logger.warning("Diagram model stream had no tool calls; retrying without streaming.")
        response = model.invoke(messages)
        fallback_tool_calls = getattr(response, "tool_calls", None) or []
        if not fallback_tool_calls:
            content = str(getattr(response, "content", ""))
            logger.warning(
                "Diagram model fallback returned no tool calls; content=%r",
                content[:LOG_TRUNCATE],
            )
        for call in fallback_tool_calls:
            yield from _expand_tool_call(call, source="fallback")


def _supports_data_images() -> bool:
    """OpenAI-compatible proxies commonly require image URLs instead of data URIs."""
    return not os.getenv("LLM_MODEL", "").startswith("openai/")


def _uses_openai_provider() -> bool:
    return os.getenv("LLM_MODEL", "").startswith("openai/")


def _invoke_openai_tool_turns(model: Any, messages: list[Any]) -> Iterator[dict]:
    """Continue OpenAI-compatible tool turns until the model ends its diagram work."""
    for turn in range(MAX_OPENAI_TOOL_TURNS):
        response = model.invoke(messages)
        tool_calls = getattr(response, "tool_calls", None) or []
        if not tool_calls:
            content = str(getattr(response, "content", ""))
            logger.warning(
                "OpenAI diagram model returned no tool calls; turn=%d content=%r",
                turn + 1,
                content[:LOG_TRUNCATE],
            )
            return

        messages.append(response)
        should_continue = False
        for call in tool_calls:
            name = _tool_call_name(call)
            actions = list(_expand_tool_call(call, source="final"))
            yield from actions
            messages.append(
                ToolMessage(
                    content="Applied. Continue creating the requested diagram, or call request_review/finish_review when it is complete.",
                    tool_call_id=str(call.get("id", "")),
                )
            )
            should_continue = should_continue or name not in {"request_review", "finish_review"}

        if not should_continue:
            return

    logger.warning("OpenAI diagram model reached the %d tool-turn limit.", MAX_OPENAI_TOOL_TURNS)


def _user_content(
    body: AgentPromptRequest, *, supports_data_images: bool
) -> str | list[dict[str, Any]]:
    if not body.screenshot or not supports_data_images:
        return body.message
    return [
        {"type": "text", "text": body.message},
        {"type": "image_url", "image_url": {"url": body.screenshot}},
    ]


def _actions_from_tool_call_chunks(
    chunk: Any,
    chunk_buffers: dict[str, dict[str, Any]],
    emitted_chunk_keys: set[str],
) -> Iterator[dict]:
    for tool_chunk in getattr(chunk, "tool_call_chunks", None) or []:
        key = _tool_call_key(tool_chunk)
        state = chunk_buffers.setdefault(key, {"name": None, "args": ""})
        name = _tool_call_name(tool_chunk)
        if name:
            state["name"] = name
        state["args"] += _tool_call_args_fragment(tool_chunk)

        if not state["name"] or key in emitted_chunk_keys:
            continue
        try:
            args = json.loads(state["args"])
        except json.JSONDecodeError:
            continue

        emitted_chunk_keys.add(key)
        name = state["name"]
        agent_tool_logger.tool_call(source="stream", name=name, args=args)
        actions = list(expand_tool_call(name, args))
        agent_tool_logger.expanded_actions(name=name, actions=actions)
        yield from actions


def _expand_tool_call(call: dict, *, source: str) -> Iterator[dict]:
    name = _tool_call_name(call)
    args = call.get("args") or call.get("arguments")
    if isinstance(args, str):
        try:
            args = json.loads(args)
        except json.JSONDecodeError:
            logger.warning("Tool call arguments were not JSON: name=%s args=%r", name, args)
            return
    if not name or not isinstance(args, dict):
        return
    agent_tool_logger.tool_call(source=source, name=name, args=args)
    actions = list(expand_tool_call(name, args))
    agent_tool_logger.expanded_actions(name=name, actions=actions)
    yield from actions


def _tool_call_key(call: dict) -> str:
    return str(call.get("id") or call.get("index") or call.get("name") or id(call))


def _tool_call_name(call: dict) -> str | None:
    function = call.get("function")
    function_name = function.get("name") if isinstance(function, dict) else None
    return call.get("name") or function_name


def _tool_call_args_fragment(call: dict) -> str:
    function = call.get("function")
    function_args = function.get("arguments") if isinstance(function, dict) else None
    args = call.get("args") or call.get("arguments") or function_args
    if isinstance(args, str):
        return args
    if isinstance(args, dict):
        return json.dumps(args)
    return ""


def _agent_tools(*, allow_delete: bool) -> list[dict]:
    tools = (
        AGENT_TOOLS
        if allow_delete
        else [
            tool for tool in AGENT_TOOLS if tool.get("function", {}).get("name") != "delete_shapes"
        ]
    )
    return [
        *tools,
        _tool(
            "request_review",
            "Ask the frontend to capture the updated canvas and send another review request.",
            {
                "type": "object",
                "properties": {
                    "reason": {"type": "string"},
                    "message": {"type": "string"},
                },
            },
        ),
        _tool(
            "finish_review",
            "Stop the review loop because the diagram looks good.",
            {
                "type": "object",
                "properties": {
                    "message": {"type": "string"},
                },
            },
        ),
        _tool(
            "update_todo",
            "Update the currently executing todo shown in the chat loading bubble.",
            {
                "type": "object",
                "required": ["id", "text", "status"],
                "properties": {
                    "id": {"type": "string"},
                    "text": {"type": "string"},
                    "status": {"type": "string", "enum": ["todo", "in-progress", "done"]},
                },
            },
        ),
    ]


def _tool(name: str, description: str, parameters: dict) -> dict:
    return {
        "type": "function",
        "function": {"name": name, "description": description, "parameters": parameters},
    }


def _allows_delete(body: AgentPromptRequest) -> bool:
    text = body.message.lower()
    delete_phrases = (
        "delete",
        "remove",
        "clear",
        "erase",
        "discard",
        "get rid of",
        "wipe",
    )
    return any(phrase in text for phrase in delete_phrases)


@lru_cache(maxsize=1)
def get_action_model() -> LangChainActionModel:
    return LangChainActionModel()
