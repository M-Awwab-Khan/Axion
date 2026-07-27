# Central LangChain LLM Factory

## Goal

Remove LiteLLM and its dead wrapper. Establish `backend/app/core/llm.py` as
the only location that constructs LangChain chat models for backend agents.

## Central Factory

`core.llm` will expose `create_chat_model(model_value: str | None = None,
temperature: float = 0)`. It reads `LLM_MODEL` when no model override is
provided, parses the provider-prefixed model string, and creates the matching
LangChain chat model.

The factory owns all provider configuration:

- Anthropic model name and maximum tokens.
- OpenAI-compatible model name, `OPENAI_BASE_URL`, and the non-secret
  placeholder key required by the SDK for the keyless local service.
- Gemini credentials, project, location, and maximum output tokens.

`LLM_MODEL` remains the default authority. The factory must not hard-code a
model name, so specialist model environment overrides continue to work.

## Agent Boundaries

Every agent that needs a chat model imports `create_chat_model` from
`core.llm`. `agents/diagram/llm.py` retains only diagram-specific streaming,
tool binding, and action expansion. It no longer contains provider imports,
model defaults, or environment-driven model construction.

## LiteLLM Removal

Delete the dead LiteLLM client implementation currently in `core/llm.py` as
part of replacing that file with the factory. Remove LiteLLM from backend
dependency declarations and regenerate `uv.lock` to remove its resolution.

Update live comments and configuration documentation that describe LiteLLM.
Historical plans and specifications are preserved because they record past
architecture rather than active behavior.

## Validation

The refactor will confirm that no active backend source, dependency manifest,
lockfile, or current configuration documentation references LiteLLM. Existing
agent behavior continues to route through the shared factory. Automated tests
are intentionally out of scope at the user's request.
