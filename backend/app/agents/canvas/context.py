import json
import re
import uuid
from collections.abc import Iterable
from typing import Any

from models.block import Block
from schemas.agent import (
    AgentContext,
    AgentPromptRequest,
    ArtifactBounds,
    ResolvedArtifact,
)
from sqlalchemy.orm import Session

MAX_ARTIFACTS = 8
MAX_ARTIFACT_CHARS = 1200
MAX_CONTEXT_CHARS = 4000


def _truncate(value: object, limit: int) -> str:
    text = str(value or "").strip()
    return text if len(text) <= limit else f"{text[: limit - 1]}…"


def _bounded(value: dict[str, Any]) -> dict[str, Any]:
    encoded = json.dumps(value, ensure_ascii=True)
    if len(encoded) <= MAX_ARTIFACT_CHARS:
        return value
    if isinstance(value.get("questions"), list) and value["questions"]:
        # The projection puts an explicitly requested question first.
        return {"question_count": value.get("question_count"), "questions": value["questions"][:1]}
    if isinstance(value.get("cards"), list) and value["cards"]:
        return {"card_count": value.get("card_count"), "cards": value["cards"][:2]}
    return {"summary": _truncate(value.get("summary") or value.get("text"), MAX_ARTIFACT_CHARS)}


def _content_projection(
    block: Block, question_number: int | None = None
) -> tuple[str, str | None, str | None, dict[str, Any], list[str]]:
    content = block.content if isinstance(block.content, dict) else {}
    block_type = block.type
    if block_type == "text":
        text = _truncate(content.get("text"), MAX_ARTIFACT_CHARS)
        return "text", text.split("\n", 1)[0][:80] or "Text note", text, {"text": text}, ["reference", "compare", "derive", "regenerate"]
    if block_type == "quiz":
        questions = content.get("questions") if isinstance(content.get("questions"), list) else []
        if question_number and 1 <= question_number <= len(questions):
            questions = [questions[question_number - 1], *questions[: question_number - 1], *questions[question_number:]]
        projected = [
            {
                "question": _truncate(item.get("question"), 180),
                "options": [_truncate(option, 80) for option in item.get("options", [])[:4]],
                "correct_index": item.get("correct_index"),
            }
            for item in questions[:5]
            if isinstance(item, dict)
        ]
        return "quiz", f"Quiz ({len(questions)} questions)", None, {"question_count": len(questions), "questions": projected}, ["reference", "compare", "derive", "regenerate"]
    if block_type == "flashcard_set":
        cards = content.get("cards") if isinstance(content.get("cards"), list) else []
        projected = [{"front": _truncate(item.get("front"), 240), "back": _truncate(item.get("back"), 240)} for item in cards[:8] if isinstance(item, dict)]
        return "flashcard_set", f"Flashcards ({len(cards)} cards)", None, {"card_count": len(cards), "cards": projected}, ["reference", "compare", "derive", "regenerate"]
    if block_type == "visualizer":
        title = _truncate(content.get("title"), 160) or "Visualizer"
        summary = _truncate(content.get("accessibility_summary"), MAX_ARTIFACT_CHARS)
        return "visualizer", title, summary, {"category": content.get("category"), "accessibility_summary": summary}, ["reference", "compare", "derive", "regenerate"]
    if block_type == "video":
        title = _truncate(content.get("title"), 160) or "Video"
        return "video", title, None, {"title": title, "duration_seconds": content.get("duration_seconds")}, ["reference", "compare", "derive", "regenerate"]
    if block_type == "diagram":
        source = _truncate(content.get("source_code"), 3000)
        return "diagram", "Diagram", source, {"format": content.get("format"), "source": source}, ["reference", "compare", "derive", "regenerate"]
    if block_type == "pdf":
        name = _truncate(content.get("filename"), 160) or "PDF"
        return "pdf", name, None, {"filename": name}, ["reference", "compare", "derive"]
    if block_type == "image":
        alt = _truncate(content.get("alt_text"), MAX_ARTIFACT_CHARS)
        return "image", alt or "Image", alt or None, {"alt_text": alt}, ["reference", "compare", "derive"]
    if block_type == "icon":
        label = _truncate(content.get("label") or content.get("icon_id"), 160)
        return "icon", label, None, {"icon_id": content.get("icon_id"), "label": label}, ["reference", "compare", "derive", "layout_edit", "diagram_edit"]
    if block_type == "tldraw_shape":
        tldraw_type = str(content.get("tldraw_type") or "native_shape")
        props = content.get("props") if isinstance(content.get("props"), dict) else {}
        text = _truncate(props.get("text") or props.get("richText"), MAX_ARTIFACT_CHARS)
        caps = ["reference", "compare", "derive", "layout_edit", "diagram_edit"]
        return "native_shape", tldraw_type, text or None, {"tldraw_type": tldraw_type, "text": text}, caps
    if block_type == "embed":
        return "embed", "Embed", None, {"host": str(content.get("url", "")).split("/")[2:3]}, ["reference"]
    return "unknown", block_type, None, {"type": block_type}, ["reference"]


def _by_id(blocks: Iterable[Block]) -> dict[uuid.UUID, Block]:
    return {block.id: block for block in blocks}


def build_agent_context(
    body: AgentPromptRequest, *, canvas_id: uuid.UUID, user_id: str, db: Session
) -> AgentContext:
    selected = sorted(body.context.selection, key=lambda item: item.order)
    question_match = re.search(r"\bquestion\s+(\d+)\b", body.message, re.IGNORECASE)
    question_number = int(question_match.group(1)) if question_match else None
    requested_ids = [item.block_id for item in selected if item.block_id]
    blocks = []
    if requested_ids:
        blocks = db.query(Block).filter(Block.canvas_id == canvas_id, Block.user_id == user_id, Block.id.in_(requested_ids)).all()
    block_by_id = _by_id(blocks)
    artifacts: list[ResolvedArtifact] = []
    warnings: list[str] = []
    total_chars = 0
    for item in selected[:MAX_ARTIFACTS]:
        block = block_by_id.get(item.block_id) if item.block_id else None
        if not block:
            warnings.append(f"Selected item {item.shape_id} is unavailable.")
            artifacts.append(ResolvedArtifact(shape_id=item.shape_id, block_id=None, kind="unknown", capabilities=["reference"], bounds=item.bounds))
            continue
        kind, title, summary, semantic, capabilities = _content_projection(block, question_number)
        semantic = _bounded(semantic)
        semantic_text = json.dumps(semantic, ensure_ascii=True)
        remaining = MAX_CONTEXT_CHARS - total_chars
        if remaining <= 0:
            semantic = {"summary": "Detailed content omitted due to selection context limit."}
        elif len(semantic_text) > remaining:
            semantic = {"summary": _truncate(summary or title, remaining)}
        total_chars += len(json.dumps(semantic, ensure_ascii=True))
        artifacts.append(ResolvedArtifact(shape_id=item.shape_id, block_id=block.id, kind=kind, title=title, summary=summary, semantic_content=semantic, capabilities=capabilities, bounds=item.bounds, source={"generated_by": block.source}))
    selected_ids = [item.shape_id for item in selected]
    neighborhood = [shape for shape in body.shapes if shape.id in selected_ids][:24]
    return AgentContext(artifacts=artifacts, selection_ids=selected_ids, neighborhood=neighborhood, omitted_count=max(0, len(selected) - MAX_ARTIFACTS), estimated_bytes=total_chars, warnings=warnings)
