# Local OpenAI-Compatible LangChain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Configure every backend LLM workflow to use the Docker-hosted, keyless OpenAI-compatible endpoint with `gpt-5.6-luna` as the default model.

**Architecture:** The shared LangChain factory in `agents.diagram.llm` will add OpenAI-compatible client parameters only for `openai/...` model strings. The existing LiteLLM wrapper will use the same environment-driven URL and a non-secret fallback key, preserving behavior for all other providers.

**Tech Stack:** Python 3.12, LangChain OpenAI, LiteLLM, pytest, Docker Compose.

## Global Constraints

- Keep the existing `langchain-openai>=1.3.3` dependency; do not add a second OpenAI client package.
- The Docker-reachable local endpoint is exactly `http://host.docker.internal:10531/v1`.
- The default model is exactly `openai/gpt-5.6-luna`.
- The endpoint requires no real API key; only a non-secret non-empty fallback is allowed for SDK validation.
- Preserve Anthropic, Gemini, and other provider behavior.
- Tests must mock model clients and never call the local endpoint.

---

### Task 1: Configure the shared LangChain OpenAI factory

**Files:**
- Modify: `backend/app/agents/diagram/llm.py:21-47`
- Create: `backend/app/tests/agents/test_diagram_llm.py`
- Modify: `backend/.env:9-10`

**Interfaces:**
- Consumes: `LLM_MODEL`, `OPENAI_BASE_URL`, and optional `OPENAI_API_KEY` environment variables.
- Produces: `_model_from_env(model_value: str | None = None, temperature: float = 0) -> ChatOpenAI | ChatAnthropic | ChatGoogleGenerativeAI`.

- [ ] **Step 1: Write the failing LangChain factory tests**

```python
from unittest.mock import patch

from agents.diagram.llm import _model_from_env


def test_openai_model_uses_local_base_url_and_fallback_key(monkeypatch):
    monkeypatch.setenv("OPENAI_BASE_URL", "http://host.docker.internal:10531/v1")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    with patch("agents.diagram.llm.ChatOpenAI") as chat_openai:
        _model_from_env("openai/gpt-5.6-luna")

    chat_openai.assert_called_once_with(
        model="gpt-5.6-luna",
        temperature=0,
        max_tokens=32000,
        base_url="http://host.docker.internal:10531/v1",
        api_key="local",
    )


def test_openai_model_keeps_explicit_api_key(monkeypatch):
    monkeypatch.setenv("OPENAI_BASE_URL", "http://host.docker.internal:10531/v1")
    monkeypatch.setenv("OPENAI_API_KEY", "configured-key")

    with patch("agents.diagram.llm.ChatOpenAI") as chat_openai:
        _model_from_env("openai/gpt-5.6-luna", temperature=0.2)

    assert chat_openai.call_args.kwargs["api_key"] == "configured-key"
    assert chat_openai.call_args.kwargs["base_url"] == "http://host.docker.internal:10531/v1"


def test_anthropic_model_does_not_receive_openai_settings(monkeypatch):
    monkeypatch.setenv("OPENAI_BASE_URL", "http://host.docker.internal:10531/v1")

    with patch("agents.diagram.llm.ChatAnthropic") as chat_anthropic:
        _model_from_env("anthropic/claude-opus-4-8")

    chat_anthropic.assert_called_once_with(
        model="claude-opus-4-8", temperature=0, max_tokens=32000
    )
```

- [ ] **Step 2: Run the new tests to verify they fail**

Run: `docker compose -f backend/docker-compose.yml run --rm app python -m pytest tests/agents/test_diagram_llm.py -q`

Expected: FAIL because the current `ChatOpenAI` constructor does not receive `base_url` or `api_key`.

- [ ] **Step 3: Add the minimal OpenAI-compatible client configuration**

Replace the OpenAI branch in `backend/app/agents/diagram/llm.py` with:

```python
    if provider == "openai":
        return ChatOpenAI(
            model=model_name,
            temperature=temperature,
            max_tokens=MAX_TOKENS,
            base_url=os.getenv("OPENAI_BASE_URL"),
            api_key=os.getenv("OPENAI_API_KEY", "local"),
        )
```

Update the active LLM configuration in `backend/.env` to:

```dotenv
LLM_MODEL=openai/gpt-5.6-luna
OPENAI_BASE_URL=http://host.docker.internal:10531/v1
```

- [ ] **Step 4: Run the factory tests to verify they pass**

Run: `docker compose -f backend/docker-compose.yml run --rm app python -m pytest tests/agents/test_diagram_llm.py -q`

Expected: PASS with three tests and no network activity.

- [ ] **Step 5: Commit the shared LangChain configuration**

```bash
git add backend/app/agents/diagram/llm.py backend/app/tests/agents/test_diagram_llm.py
git commit -m "feat: configure local OpenAI LangChain client"
```

### Task 2: Configure the LiteLLM compatibility path

**Files:**
- Modify: `backend/app/core/llm.py:61-116`
- Create: `backend/app/tests/core/test_llm.py`

**Interfaces:**
- Consumes: `LLM_MODEL`, `OPENAI_BASE_URL`, and optional `OPENAI_API_KEY` environment variables.
- Produces: `LLMClient()` that permits keyless `openai/...` models and invokes `litellm.completion` with `api_base` and `api_key` for that provider.

- [ ] **Step 1: Write the failing LiteLLM tests**

```python
from types import SimpleNamespace
from unittest.mock import patch

from core.llm import LLMClient


def test_local_openai_model_does_not_require_real_api_key(monkeypatch):
    monkeypatch.setenv("LLM_MODEL", "openai/gpt-5.6-luna")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    LLMClient()


def test_local_openai_request_passes_base_url_and_fallback_key(monkeypatch):
    monkeypatch.setenv("LLM_MODEL", "openai/gpt-5.6-luna")
    monkeypatch.setenv("OPENAI_BASE_URL", "http://host.docker.internal:10531/v1")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    response = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=None, tool_calls=[]))]
    )

    with patch("core.llm.litellm.completion", return_value=response) as completion:
        try:
            LLMClient().generate_actions(system_prompt="system", messages=[], tools=[])
        except Exception:
            pass

    assert completion.call_args.kwargs["api_base"] == "http://host.docker.internal:10531/v1"
    assert completion.call_args.kwargs["api_key"] == "local"
```

- [ ] **Step 2: Run the LiteLLM tests to verify they fail**

Run: `docker compose -f backend/docker-compose.yml run --rm app python -m pytest tests/core/test_llm.py -q`

Expected: FAIL because `LLMClient()` currently rejects an unset `OPENAI_API_KEY` before calling LiteLLM.

- [ ] **Step 3: Add provider-scoped LiteLLM parameters and validation exception**

Add this helper above `LLMClient` in `backend/app/core/llm.py`:

```python
def _openai_compatible_kwargs(model: str) -> dict[str, str]:
    if not model.startswith("openai/"):
        return {}
    kwargs = {"api_key": os.getenv("OPENAI_API_KEY", "local")}
    if base_url := os.getenv("OPENAI_BASE_URL"):
        kwargs["api_base"] = base_url
    return kwargs
```

Change the missing-key validation condition to:

```python
        if key_env and not os.getenv(key_env) and provider != "openai":
```

Pass the helper result to `litellm.completion`:

```python
                **_openai_compatible_kwargs(self.model),
```

Place the expansion after the explicit `vertex_location` argument. This keeps custom endpoint arguments scoped only to OpenAI-compatible local models.

- [ ] **Step 4: Run the LiteLLM tests to verify they pass**

Run: `docker compose -f backend/docker-compose.yml run --rm app python -m pytest tests/core/test_llm.py -q`

Expected: PASS with two tests and no local endpoint request.

- [ ] **Step 5: Commit the LiteLLM compatibility configuration**

```bash
git add backend/app/core/llm.py backend/app/tests/core/test_llm.py
git commit -m "feat: support keyless local OpenAI LiteLLM"
```

### Task 3: Run backend verification and validate the Docker configuration

**Files:**
- Modify: none

**Interfaces:**
- Consumes: completed Tasks 1 and 2.
- Produces: verified test suite and lint-clean backend configuration.

- [ ] **Step 1: Run the focused model-configuration tests**

Run: `docker compose -f backend/docker-compose.yml run --rm app python -m pytest tests/agents/test_diagram_llm.py tests/core/test_llm.py -q`

Expected: PASS.

- [ ] **Step 2: Run the backend test suite**

Run: `docker compose -f backend/docker-compose.yml run --rm app python -m pytest tests -q`

Expected: PASS. If an existing test fails, record its exact failure separately rather than changing unrelated behavior.

- [ ] **Step 3: Run the backend linter**

Run: `docker compose -f backend/docker-compose.yml run --rm app ruff check .`

Expected: `All checks passed!`

- [ ] **Step 4: Confirm the rendered Compose configuration uses the host gateway URL**

Run: `docker compose --env-file backend/.env -f backend/docker-compose.yml config`

Expected: the app service includes `OPENAI_BASE_URL=http://host.docker.internal:10531/v1` and `host.docker.internal:host-gateway`.

- [ ] **Step 5: Commit any verification-only documentation corrections, if needed**

```bash
git status --short
```

Expected: no tracked source changes beyond the two preceding commits. Do not create an empty commit.
