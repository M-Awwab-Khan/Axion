# Central LangChain LLM Factory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove LiteLLM and centralize all backend LangChain chat-model construction in `core.llm`.

**Architecture:** Replace the dead LiteLLM wrapper in `core/llm.py` with `create_chat_model`, which parses provider-prefixed model strings and builds Anthropic, OpenAI-compatible, or Gemini LangChain clients. Every agent imports this factory; the diagram module retains only diagram streaming and action logic.

**Tech Stack:** Python 3.12, LangChain Core, LangChain Anthropic, LangChain OpenAI, LangChain Google GenAI, uv.

## Global Constraints

- `core.llm.create_chat_model(model_value: str | None = None, temperature: float = 0)` is the only backend chat-model constructor.
- `LLM_MODEL` is the default authority; do not hard-code a model name.
- Preserve provider-specific behavior for Anthropic, OpenAI-compatible, and Gemini models.
- The OpenAI-compatible endpoint remains `http://host.docker.internal:10531/v1` through `OPENAI_BASE_URL`.
- The local OpenAI-compatible service uses the non-secret fallback API key `local` only for SDK validation.
- Remove LiteLLM from active source, dependencies, lockfile, and current configuration documentation.
- Preserve historical specs and plans that mention LiteLLM.
- Automated tests are out of scope at the user's request.

---

### Task 1: Replace the dead LiteLLM wrapper with the central factory

**Files:**
- Modify: `backend/app/core/llm.py`

**Interfaces:**
- Consumes: `LLM_MODEL`, `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT`, and `GOOGLE_CLOUD_LOCATION`.
- Produces: `create_chat_model(model_value: str | None = None, temperature: float = 0)` for all backend agent modules.

- [ ] **Step 1: Replace `backend/app/core/llm.py` with the provider factory**

```python
import os

from google.oauth2 import service_account
from langchain_anthropic import ChatAnthropic
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

DEFAULT_MODEL = "anthropic/claude-opus-4-8"
MAX_TOKENS = 32000


def create_chat_model(model_value: str | None = None, temperature: float = 0):
    model = model_value or os.getenv("LLM_MODEL", DEFAULT_MODEL)
    provider, _, model_name = model.partition("/")

    if provider == "anthropic":
        return ChatAnthropic(model=model_name, temperature=temperature, max_tokens=MAX_TOKENS)
    if provider == "openai":
        return ChatOpenAI(
            model=model_name,
            temperature=temperature,
            max_tokens=MAX_TOKENS,
            base_url=os.getenv("OPENAI_BASE_URL"),
            api_key=os.getenv("OPENAI_API_KEY", "local"),
        )
    if provider == "gemini":
        credentials_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        credentials = (
            service_account.Credentials.from_service_account_file(
                credentials_path,
                scopes=["https://www.googleapis.com/auth/cloud-platform"],
            )
            if credentials_path
            else None
        )
        return ChatGoogleGenerativeAI(
            model=model_name,
            temperature=temperature,
            max_output_tokens=MAX_TOKENS,
            credentials=credentials,
            project=os.getenv("GOOGLE_CLOUD_PROJECT"),
            location=os.getenv("GOOGLE_CLOUD_LOCATION"),
        )
    raise RuntimeError(f"Unsupported LLM_MODEL provider for LangChain: {model}")
```

- [ ] **Step 2: Confirm no LiteLLM implementation remains in the central module**

Run: `rg -n -i 'litellm|LLMClient|get_llm_client' backend/app/core/llm.py`

Expected: no output.

- [ ] **Step 3: Commit the central factory**

```bash
git add backend/app/core/llm.py
git commit -m "refactor: centralize LangChain model factory"
```

### Task 2: Move every agent to the central factory

**Files:**
- Modify: `backend/app/agents/diagram/llm.py`
- Modify: `backend/app/agents/canvas/intent.py`
- Modify: `backend/app/agents/canvas/planner.py`
- Modify: `backend/app/agents/chat/graph.py`
- Modify: `backend/app/agents/chat/retrieval_router.py`
- Modify: `backend/app/agents/flashcards/llm.py`
- Modify: `backend/app/agents/quiz/llm.py`
- Modify: `backend/app/agents/visualizer/llm.py`

**Interfaces:**
- Consumes: `core.llm.create_chat_model(model_value: str | None = None, temperature: float = 0)`.
- Produces: all agent model instances through the same central constructor.

- [ ] **Step 1: Remove model-construction code from the diagram module**

In `backend/app/agents/diagram/llm.py`, remove `os`, `service_account`, `ChatAnthropic`, `ChatGoogleGenerativeAI`, `ChatOpenAI`, `DEFAULT_MODEL`, `MAX_TOKENS`, and `_model_from_env`. Add:

```python
from core.llm import create_chat_model
```

Change the diagram model initialization to:

```python
        self.model = create_chat_model()
```

Keep `LOG_TRUNCATE`, streaming, tool binding, and action expansion unchanged.

- [ ] **Step 2: Replace every agent import and call site**

In each of the seven non-diagram agent modules, replace:

```python
from agents.diagram.llm import _model_from_env
```

with:

```python
from core.llm import create_chat_model
```

Replace each `_model_from_env(...)` invocation with `create_chat_model(...)`, preserving existing arguments exactly. For example:

```python
return create_chat_model(os.getenv("VISUALIZER_CLASSIFIER_MODEL"), temperature=0)
```

- [ ] **Step 3: Confirm the diagram agent is no longer the model factory**

Run: `rg -n '_model_from_env|ChatOpenAI|ChatAnthropic|ChatGoogleGenerativeAI|service_account' backend/app/agents`

Expected: no output.

- [ ] **Step 4: Commit the agent import refactor**

```bash
git add backend/app/agents
git commit -m "refactor: use central LangChain model factory"
```

### Task 3: Remove LiteLLM from live project metadata and documentation

**Files:**
- Modify: `backend/pyproject.toml`
- Modify: `backend/requirements.txt`
- Modify: `backend/uv.lock`
- Modify: `backend/docker-compose.yml`
- Modify: `backend/app/schemas/agent.py`
- Modify: `CLAUDE.md`
- Modify: `docs/document-worker-service-spec.md`

**Interfaces:**
- Consumes: the LangChain-only factory from Tasks 1 and 2.
- Produces: a backend whose active source, manifests, lockfile, and current configuration guidance contain no LiteLLM dependency or reference.

- [ ] **Step 1: Remove LiteLLM manifest entries and update live references**

Delete `"litellm[google]>=1.52.0",` from `backend/pyproject.toml` and `litellm[google]>=1.52.0` from `backend/requirements.txt`.

In `backend/docker-compose.yml`, change the Google credential mount comment to describe LangChain's Google provider. In `backend/app/schemas/agent.py`, remove the parenthetical reference to LiteLLM schema translation while preserving the explanation of Gemini's OpenAPI subset. In root `CLAUDE.md`, change the `LLM_MODEL` description from a LiteLLM model string to a provider-prefixed LangChain model string. In `docs/document-worker-service-spec.md`, replace the statement that names LiteLLM with an equivalent statement that the agents use native LangChain provider packages.

- [ ] **Step 2: Regenerate the uv lockfile after dependency removal**

Run: `uv lock --project backend`

Expected: `backend/uv.lock` is updated and no package named `litellm` remains.

- [ ] **Step 3: Confirm active LiteLLM removal**

Run: `rg -n -i 'litellm|LiteLLM' backend CLAUDE.md -g '!backend/uv.lock'`

Expected: no output. Then run: `rg -n -i 'litellm|LiteLLM' backend/uv.lock`

Expected: no output.

- [ ] **Step 4: Commit dependency and documentation cleanup**

```bash
git add backend/pyproject.toml backend/requirements.txt backend/uv.lock backend/docker-compose.yml backend/app/schemas/agent.py CLAUDE.md docs/document-worker-service-spec.md
git commit -m "refactor: remove LiteLLM dependency"
```

### Task 4: Verify the source tree and configuration without running tests

**Files:**
- Modify: none

**Interfaces:**
- Consumes: completed Tasks 1 through 3.
- Produces: static confirmation that every active agent uses `core.llm` and no active LiteLLM reference remains.

- [ ] **Step 1: Check every model factory consumer**

Run: `rg -n 'create_chat_model|_model_from_env' backend/app`

Expected: each agent consumer imports `create_chat_model` from `core.llm`; `_model_from_env` has no matches.

- [ ] **Step 2: Verify the configured OpenAI-compatible model is environment-driven**

Run: `rg -n 'LLM_MODEL|OPENAI_BASE_URL|gpt-5\.6-terra' backend/app/core/llm.py backend/.env`

Expected: `core.llm` reads `LLM_MODEL` and `OPENAI_BASE_URL`; the active `.env` selects the desired default; no hard-coded Terra model exists in Python source.

- [ ] **Step 3: Inspect the final working tree**

Run: `git diff --check && git status --short`

Expected: no whitespace errors. Do not run automated tests, lint, or a local model request because the user explicitly excluded test work.
