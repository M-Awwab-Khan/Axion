"""Provider-agnostic LLM client for the diagramming agent.

Usage
-----
    from core.llm import get_llm_client
    actions = llm.generate_actions(
        system_prompt="...",
        messages=[{"role": "user", "content": "draw a flowchart"}],
        tool_schema=AGENT_ACTION_TOOL_SCHEMA,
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

TOOL_NAME = "emit_diagram_actions"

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
        tool_schema: dict,
    ) -> list[dict]:
        """Call the model with a forced tool call and return the raw (unvalidated)
        'actions' list from the tool call's arguments."""
        full_messages = [{"role": "system", "content": system_prompt}, *messages]
        tools = [
            {
                "type": "function",
                "function": {
                    "name": TOOL_NAME,
                    "description": (
                        "Emit a batch of canvas actions (create/update/move/delete "
                        "shapes, batch operations, or a conversational message)."
                    ),
                    "parameters": tool_schema,
                },
            }
        ]
        try:
            response = litellm.completion(
                model=self.model,
                messages=full_messages,
                tools=tools,
                tool_choice={"type": "function", "function": {"name": TOOL_NAME}},
                max_tokens=8000,
                vertex_location="global",
            )
        except openai.APIError as exc:
            logger.error("LLM request failed (model=%s): %s", self.model, exc)
            raise HTTPException(status_code=502, detail="Diagram agent request failed.") from exc

        tool_calls = response.choices[0].message.tool_calls
        logger.info(response.choices[0].message)
        if not tool_calls:
            logger.error("LLM response had no tool call (model=%s)", self.model)
            raise HTTPException(
                status_code=502, detail="Model did not return a structured action list."
            )

        call = next((c for c in tool_calls if c.function.name == TOOL_NAME), tool_calls[0])
        logger.info("call.function.arguments: %s", call.function.arguments)
        try:
            arguments = json.loads(call.function.arguments)
        except (json.JSONDecodeError, TypeError) as exc:
            logger.error("LLM tool call arguments were not valid JSON: %s", exc)
            raise HTTPException(
                status_code=502, detail="Model returned malformed actions."
            ) from exc

        actions = arguments.get("actions")
        if not isinstance(actions, list):
            raise HTTPException(status_code=502, detail="Model returned malformed actions.")
        return actions


@lru_cache(maxsize=1)
def _build_llm_client() -> LLMClient:
    return LLMClient()


def get_llm_client() -> LLMClient:
    """FastAPI dependency — returns the module-level singleton."""
    return _build_llm_client()
