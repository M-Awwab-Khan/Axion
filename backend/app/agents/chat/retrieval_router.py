import os
from functools import lru_cache
from typing import Literal

from agents.canvas.json_output import parse_json_object, response_text
from agents.diagram.llm import _model_from_env
from core.logger import logger
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field

_ROUTER_PROMPT = """You decide whether a chat turn in Axion needs to consult documents the
user has attached to this chat.

Return JSON only: {"needs_retrieval": bool, "mode": "targeted" | "whole_document",
"rewritten_query": "..."}.

Attached documents for this chat: __FILENAMES__

Rules:
- Many turns in a chat with documents attached are still general
  conversation unrelated to those documents — set needs_retrieval to false
  for those (small talk, questions about something else entirely, requests
  to create canvas content). Do not force retrieval just because documents
  are attached.
- Set needs_retrieval to true only when the user is plausibly asking about
  the content of the attached document(s).
- mode "whole_document" is for requests about the document as a whole:
  "summarize this", "what is this document about", "give me an overview",
  "what are the key points". mode "targeted" is for a specific question a
  particular passage would answer.
- rewritten_query: a standalone, coreference-resolved version of the
  question using the recent conversation (e.g. "what does it say about
  refunds" -> "What does the document say about refunds?"). Empty string if
  needs_retrieval is false.
"""


class RetrievalDecision(BaseModel):
    needs_retrieval: bool
    mode: Literal["targeted", "whole_document"] = "targeted"
    rewritten_query: str = Field(default="")


@lru_cache(maxsize=1)
def _router_model():
    model_name = os.getenv("RAG_ROUTER_MODEL") or os.getenv("CANVAS_INTENT_CLASSIFIER_MODEL")
    return _model_from_env(model_name, temperature=0)


def classify_retrieval(
    message: str, history_text: str, filenames: list[str]
) -> RetrievalDecision:
    """Only call this when at least one document is attached to the chat —
    it costs one LLM call, so callers should short-circuit on an empty
    attachment list rather than relying on this always returning False."""
    logger.info(
        "── retrieval:router ── classifying message_chars=%d against %d attached filename(s): %s",
        len(message),
        len(filenames),
        filenames,
    )
    try:
        prompt = _ROUTER_PROMPT.replace("__FILENAMES__", ", ".join(filenames))
        user_content = f"{history_text}\n\nCurrent message: {message}" if history_text else message
        response = _router_model().invoke(
            [SystemMessage(content=prompt), HumanMessage(content=user_content)]
        )
        output = response_text(response.content)
        try:
            decision = RetrievalDecision.model_validate_json(output)
        except Exception:
            decision = RetrievalDecision.model_validate(parse_json_object(output))
        logger.info(
            "── retrieval:router ── decision: needs_retrieval=%s mode=%s rewritten_query=%r",
            decision.needs_retrieval,
            decision.mode,
            decision.rewritten_query,
        )
        return decision
    except Exception:
        logger.exception("── retrieval:router ── classification failed, defaulting to no retrieval")
        return RetrievalDecision(needs_retrieval=False)
