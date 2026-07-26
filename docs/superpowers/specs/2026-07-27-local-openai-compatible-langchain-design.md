# Local OpenAI-Compatible LangChain Setup

## Goal

Run every backend LLM workflow against the local OpenAI-compatible service,
using `gpt-5.6-luna` as the default model. The backend runs in Docker, so it
must reach the host service through Docker's host gateway rather than its own
loopback interface.

## Configuration

The backend environment will set:

```dotenv
LLM_MODEL=openai/gpt-5.6-luna
OPENAI_BASE_URL=http://host.docker.internal:10531/v1
```

The local service requires no credential. Client construction will supply a
non-secret placeholder API key only where the OpenAI SDK or its wrappers
require a non-empty value. No real API key is stored or required.

`host.docker.internal` is already mapped to the Docker host by
`backend/docker-compose.yml`, so no compose networking change is needed.

## Implementation

`agents.diagram.llm._model_from_env` is the shared LangChain model factory for
diagram, chat, quiz, flashcard, canvas, retrieval-routing, and visualizer
workflows. For `openai/...` models it will construct `ChatOpenAI` with the
configured base URL and local placeholder key.

`core.llm.LLMClient` remains compatible with the same local service by passing
the configured base URL and placeholder key to LiteLLM when the selected model
uses the `openai` provider. Its startup validation will allow the local,
keyless configuration.

Provider behavior for Anthropic, Gemini, and other supported model prefixes is
unchanged. Existing specialist model override environment variables continue
to work when they use an `openai/...` model string.

## Error Handling

Missing `OPENAI_BASE_URL` for an `openai/...` local configuration will retain
the normal OpenAI default endpoint behavior. Connection failures and invalid
model responses remain surfaced through the existing LangChain and LiteLLM
error paths.

## Tests

Add isolated tests that mock client construction and assert:

- `openai/gpt-5.6-luna` selects `ChatOpenAI` with the configured host-gateway
  base URL and a non-empty placeholder key.
- The LiteLLM path receives the same base URL and works without a real
  `OPENAI_API_KEY`.
- Non-OpenAI providers retain their existing construction behavior.

The tests must not make network requests to the local model service.
