import ast
import json
from typing import Any

from core.logger import logger

LOG_TRUNCATE = 4000


def truncate_for_log(value: object) -> str:
    text = repr(value)
    if len(text) <= LOG_TRUNCATE:
        return text
    return f"{text[:LOG_TRUNCATE]}...<truncated>"


def response_text(content: Any) -> str:
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                parts.append(item["text"])
            elif isinstance(item, str):
                parts.append(item)
        if parts:
            return "\n".join(parts).strip()
        return json.dumps(content)
    if isinstance(content, dict):
        if isinstance(content.get("text"), str):
            return content["text"].strip()
        return json.dumps(content)
    return str(content).strip()


def parse_json_object(text: str) -> dict[str, Any]:
    try:
        value = json.loads(text)
        if isinstance(value, dict):
            return value
    except json.JSONDecodeError:
        pass

    snippet = extract_json_object(text)
    logger.info("── learning content extracted JSON ── text=%s", truncate_for_log(snippet))
    try:
        value = json.loads(snippet)
    except json.JSONDecodeError:
        # Some providers return Python-ish dict text when LangChain content blocks
        # are stringified. Accept that safely, but keep logging so prompts can be
        # tightened if it happens often.
        value = ast.literal_eval(snippet)
    if not isinstance(value, dict):
        raise ValueError("model response JSON root must be an object")
    return value


def extract_json_object(text: str) -> str:
    fenced = _extract_fenced_json(text)
    if fenced is not None:
        return fenced
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError("model response did not contain a JSON object")
    return text[start : end + 1]


def _extract_fenced_json(text: str) -> str | None:
    marker = "```"
    start = text.find(marker)
    if start == -1:
        return None
    body_start = start + len(marker)
    if text[body_start : body_start + 4].lower() == "json":
        body_start += 4
    end = text.find(marker, body_start)
    if end == -1:
        return None
    fenced = text[body_start:end].strip()
    return fenced or None
