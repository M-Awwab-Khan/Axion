# OpenAI Diagram Invoke Path

## Goal

Avoid the failed streamed tool-call path for OpenAI-compatible diagram models.

## Behavior

`LangChainActionModel.stream_actions` determines the provider from
`LLM_MODEL`. For `openai/...` models, it calls the bound LangChain model with
`invoke(messages)` once, then expands final tool calls into existing diagram
actions.

Anthropic and Gemini models retain their current streamed tool-call behavior,
including the fallback non-stream invocation when the stream contains no
actions.

## Constraints

The change does not alter agent tools, action validation, screenshot handling,
or SSE event formats. OpenAI diagram actions are emitted after the model's
complete response rather than incrementally as stream chunks arrive.

## Validation

Confirm OpenAI configurations do not call `model.stream`, invoke exactly once,
and emit final tool-call actions through the existing expansion path. No remote
model request is required for this static change.
