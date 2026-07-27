"""Central LangChain chat-model factory for backend agents."""

import os

from google.oauth2 import service_account
from langchain_anthropic import ChatAnthropic
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

DEFAULT_MODEL = "anthropic/claude-opus-4-8"
MAX_TOKENS = 32000


def create_chat_model(model_value: str | None = None, temperature: float = 0):
    """Create the configured LangChain chat model for a provider-prefixed name."""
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
            # The local OpenAI-compatible server requires no credential, but
            # the OpenAI SDK requires a non-empty key at client construction.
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
