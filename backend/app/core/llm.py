"""Provider-agnostic LLM client for the diagramming agent.

Usage
-----
    from core.llm import get_llm_client
    actions = llm.generate_actions(
        system_prompt="...",
        messages=[{"role": "user", "content": "draw a flowchart"}],
        tools=AGENT_TOOLS,
    )

Backed by `litellm`, which normalises OpenAI-style function calling across
Anthropic, OpenAI, Google Gemini, and other providers — switching models is a
one-line env var change (`LLM_MODEL`), not a code change.
"""

import json
import os
from functools import lru_cache

import litellm
import openai
from core.logger import logger
from fastapi import HTTPException
from schemas.agent import expand_tool_call

# Some providers/models don't support every optional param we might pass
# (e.g. `reasoning_effort` on a non-reasoning model). Drop unsupported ones
# instead of raising, since this client is meant to work with whatever
# LLM_MODEL is configured.
litellm.drop_params = True

# Maps a litellm model-string provider prefix to the env var litellm expects
# to find the API key in. Used only for an early, friendly startup check —
# litellm itself is what actually reads the key at call time.
_PROVIDER_KEY_ENV = {
    "anthropic": "ANTHROPIC_API_KEY",
    "openai": "OPENAI_API_KEY",
    "gemini": "GEMINI_API_KEY",
    "vertex_ai": "GOOGLE_APPLICATION_CREDENTIALS",
    "azure": "AZURE_API_KEY",
    "cohere": "COHERE_API_KEY",
    "mistral": "MISTRAL_API_KEY",
}

DEFAULT_MODEL = "anthropic/claude-opus-4-8"

# Generous headroom: for "thinking"/reasoning-capable models (e.g. Gemini
# 3.x), thinking tokens are drawn from the SAME max_tokens budget as the
# actual response — too low a cap can silently truncate the response before
# it ever gets to emit a tool call (finish_reason="length", zero tool_calls).
MAX_TOKENS = 16000

_LOG_TRUNCATE = 800


def _truncate(value: str, limit: int = _LOG_TRUNCATE) -> str:
    return value if len(value) <= limit else f"{value[:limit]}… [{len(value)}chars total]"


class LLMClient:
    """Thin, provider-agnostic wrapper around `litellm.completion`."""

    def __init__(self) -> None:
        self.model = os.getenv("LLM_MODEL", DEFAULT_MODEL)
        provider = self.model.split("/", 1)[0] if "/" in self.model else ""
        key_env = _PROVIDER_KEY_ENV.get(provider)
        if key_env and not os.getenv(key_env):
            raise RuntimeError(
                f"LLM not configured. Model '{self.model}' requires env var {key_env}."
            )
        logger.info("LLMClient configured (model=%s)", self.model)

    def generate_actions(
        self,
        *,
        system_prompt: str,
        messages: list[dict],
        tools: list[dict],
    ) -> list[dict]:
        """Call the model with a set of small, single-purpose tools and return
        the flat (unvalidated) list of action dicts across every tool call the
        model made this turn — the model may call several different tools
        (and call a batch tool with several items) in one response."""
        full_messages = [{"role": "system", "content": system_prompt}, *messages]

        logger.info(
            "── agent LLM request ── model=%s tools=%s max_tokens=%s",
            self.model,
            [t["function"]["name"] for t in tools],
            MAX_TOKENS,
        )
        for m in full_messages:
            logger.info("  [%s] %s", m["role"], _truncate(str(m["content"])))

        try:
            response = litellm.completion(
                model=self.model,
                messages=full_messages,
                tools=tools,
                # "required" forces at least one tool call without pinning to
                # a single tool name — the model picks which (possibly
                # several) of the small tools apply. litellm maps this to
                # each provider's native "must call a tool" mode (e.g.
                # Gemini/Vertex FunctionCallingConfig(mode="ANY")).
                tool_choice="required",
                max_tokens=MAX_TOKENS,
                # This is a structured-extraction task, not a reasoning task —
                # ask reasoning-capable models (Gemini 3.x, o-series, Claude
                # extended thinking) to spend as little of the token budget as
                # possible on internal thinking. Dropped automatically
                # (litellm.drop_params=True above) on models that don't
                # support it.
                reasoning_effort="disable",
                vertex_location="global",
            )
        except openai.APIError as exc:
            logger.error("LLM request failed (model=%s): %s", self.model, exc)
            raise HTTPException(status_code=502, detail="Diagram agent request failed.") from exc

        choice = response.choices[0]
        usage = getattr(response, "usage", None)
        reasoning_tokens = None
        if usage is not None and getattr(usage, "completion_tokens_details", None) is not None:
            reasoning_tokens = usage.completion_tokens_details.reasoning_tokens
        logger.info(
            "── agent LLM response ── finish_reason=%s usage=%s reasoning_tokens=%s",
            choice.finish_reason,
            usage,
            reasoning_tokens,
        )
        if choice.message.content:
            logger.info("  message.content=%s", _truncate(str(choice.message.content)))

        tool_calls = choice.message.tool_calls
        if not tool_calls:
            logger.error(
                "LLM response had no tool call (model=%s, finish_reason=%s). "
                "content=%s",
                self.model,
                choice.finish_reason,
                _truncate(str(choice.message.content or "")),
            )
            if choice.finish_reason == "length":
                logger.error(
                    "finish_reason='length' — the model ran out of tokens (max_tokens=%s) "
                    "before emitting a tool call, likely spent on internal reasoning/thinking.",
                    MAX_TOKENS,
                )
            raise HTTPException(
                status_code=502, detail="Model did not return a structured action list."
            )

        actions: list[dict] = []
        for call in tool_calls:
            logger.info(
                "  tool_call: %s(%s)", call.function.name, _truncate(call.function.arguments)
            )
            try:
                arguments = json.loads(call.function.arguments)
            except (json.JSONDecodeError, TypeError) as exc:
                logger.error(
                    "Tool call '%s' had non-JSON arguments: %s", call.function.name, exc
                )
                continue
            expanded = expand_tool_call(call.function.name, arguments)
            logger.info("    → expanded to %d action(s)", len(expanded))
            actions.extend(expanded)

        if not actions:
            logger.error("No usable actions extracted from tool calls (model=%s)", self.model)
            raise HTTPException(status_code=502, detail="Model returned malformed actions.")

        logger.info("── agent LLM result ── %d total action(s)", len(actions))
        return actions


@lru_cache(maxsize=1)
def _build_llm_client() -> LLMClient:
    return LLMClient()


def get_llm_client() -> LLMClient:
    """FastAPI dependency — returns the module-level singleton."""
    return _build_llm_client()
