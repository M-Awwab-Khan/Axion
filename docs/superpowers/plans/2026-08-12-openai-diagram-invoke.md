# OpenAI Diagram Invoke Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Use non-streaming LangChain invocation for every `openai/...` diagram model request.

**Architecture:** The diagram adapter branches by the configured provider after binding tools. The OpenAI branch invokes once and expands final tool calls; Anthropic and Gemini retain their streamed action path and stream fallback.

**Tech Stack:** Python 3.12, LangChain Core, LangChain OpenAI.

## Global Constraints

- `openai/...` diagram requests call `model.invoke(messages)` once and never call `model.stream(messages)`.
- Anthropic and Gemini streaming behavior remains unchanged.
- Preserve existing agent tool schema, action expansion, screenshot handling, and SSE event formats.
- No remote model request is required for verification.
- Automated tests are out of scope at the user's request.

---

### Task 1: Add the OpenAI direct-invocation path

**Files:**
- Modify: `backend/app/agents/diagram/llm.py:20-69`

**Interfaces:**
- Consumes: `LLM_MODEL` and the bound model’s `invoke(messages)` / `stream(messages)` methods.
- Produces: `LangChainActionModel.stream_actions(...)` emitting expanded tool action dictionaries.

- [ ] **Step 1: Add provider detection**

Add a helper:

```python
def _uses_openai_provider() -> bool:
    return os.getenv("LLM_MODEL", "").startswith("openai/")
```

- [ ] **Step 2: Invoke OpenAI models without streaming**

Immediately after binding tools, add:

```python
        if _uses_openai_provider():
            response = model.invoke(messages)
            tool_calls = getattr(response, "tool_calls", None) or []
            if not tool_calls:
                content = str(getattr(response, "content", ""))
                logger.warning(
                    "OpenAI diagram model returned no tool calls; content=%r",
                    content[:LOG_TRUNCATE],
                )
            for call in tool_calls:
                yield from _expand_tool_call(call, source="final")
            return
```

Leave the existing streaming code after this branch unchanged for non-OpenAI providers.

- [ ] **Step 3: Confirm OpenAI avoids streaming in source**

Run: `rg -n 'uses_openai_provider|model\.invoke|model\.stream' backend/app/agents/diagram/llm.py`

Expected: the OpenAI branch returns after `model.invoke`; `model.stream` remains only on the non-OpenAI path.

- [ ] **Step 4: Check Python syntax and whitespace**

Run: `docker exec app python -m compileall -q /app/agents/diagram/llm.py && git diff --check`

Expected: exit 0 and no output.

- [ ] **Step 5: Commit the provider-specific invocation**

```bash
git add backend/app/agents/diagram/llm.py
git commit -m "fix: invoke OpenAI diagram models directly"
```
