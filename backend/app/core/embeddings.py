"""Query-time embeddings for document retrieval.

Mirrors document-worker/app/ingestion/embedder.py::_build_client — the
retrieval query text must be embedded with the exact same model, dimension,
and auth surface the worker used for the chunks, or cosine similarity is
meaningless. This is intentional small duplication across two
independently-deployable services, not shared code: keep the two in sync by
hand if the embedding model config ever changes.

Uses `embed_query` (not `embed_documents`) — Gemini Embedding 2 distinguishes
query vs. document embeddings by task type; `VertexAIEmbeddings.embed_query`
defaults to `embeddings_task_type="RETRIEVAL_QUERY"` already, which is the
correct counterpart to the worker's document-side embedding calls.
"""

import os
from functools import lru_cache
from typing import Any


def _uses_vertex_embeddings() -> bool:
    return bool(os.getenv("GOOGLE_CLOUD_PROJECT"))


@lru_cache(maxsize=1)
def _client() -> Any:
    model = os.getenv("EMBEDDING_MODEL", "gemini-embedding-2")

    if _uses_vertex_embeddings():
        from langchain_google_vertexai import VertexAIEmbeddings

        credentials = None
        credentials_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        if credentials_path:
            from google.oauth2 import service_account

            credentials = service_account.Credentials.from_service_account_file(
                credentials_path,
                scopes=["https://www.googleapis.com/auth/cloud-platform"],
            )
        return VertexAIEmbeddings(
            model_name=model,
            project=os.getenv("GOOGLE_CLOUD_PROJECT"),
            location=os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1"),
            dimensions=embedding_dim(),
            credentials=credentials,
        )

    from langchain_google_genai import GoogleGenerativeAIEmbeddings

    return GoogleGenerativeAIEmbeddings(
        model=model,
        google_api_key=os.getenv("GEMINI_API_KEY"),
        output_dimensionality=embedding_dim(),
    )


def embedding_dim() -> int:
    return int(os.getenv("EMBEDDING_DIM", "1536"))


def embed_query(text: str) -> list[float]:
    if _uses_vertex_embeddings():
        return _client().embed_query(text, embeddings_task_type="RETRIEVAL_QUERY")
    return _client().embed_query(text, task_type="RETRIEVAL_QUERY")
