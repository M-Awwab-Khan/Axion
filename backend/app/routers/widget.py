import base64
import hashlib
import hmac
import json
import os
import time
import uuid

from core.auth import CurrentUser, get_current_user
from core.database import get_db
from fastapi import APIRouter, Depends, HTTPException
from models.block import Block
from models.widget_storage import WidgetStorage
from schemas.block import VisualizerBlockContent
from sqlalchemy.orm import Session

router = APIRouter(prefix="/widgets", tags=["widgets"])
_TOKEN_TTL_SECONDS = 300


def _secret() -> bytes:
    value = os.getenv("WIDGET_DOCUMENT_SECRET")
    if not value:
        raise HTTPException(status_code=503, detail="Widget documents are not configured")
    return value.encode()


def _encode(payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":")).encode()
    signature = hmac.new(_secret(), raw, hashlib.sha256).digest()
    encoded_raw = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    encoded_signature = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    return f"{encoded_raw}.{encoded_signature}"


def _decode(token: str) -> dict:
    try:
        raw_part, signature_part = token.split(".", 1)
        raw = base64.urlsafe_b64decode(raw_part + "=" * (-len(raw_part) % 4))
        received = base64.urlsafe_b64decode(signature_part + "=" * (-len(signature_part) % 4))
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid widget token") from exc
    expected = hmac.new(_secret(), raw, hashlib.sha256).digest()
    if not hmac.compare_digest(received, expected):
        raise HTTPException(status_code=401, detail="Invalid widget token")
    payload = json.loads(raw)
    if payload.get("exp", 0) < time.time():
        raise HTTPException(status_code=401, detail="Widget token expired")
    return payload


def _owned_visualizer(widget_id: uuid.UUID, user_id: str, db: Session) -> Block:
    block = (
        db.query(Block)
        .filter(
            Block.type == "visualizer",
            Block.user_id == user_id,
            Block.content["widget_id"].astext == str(widget_id),
        )
        .first()
    )
    if not block:
        raise HTTPException(status_code=404, detail="Visualizer not found")
    return block


@router.post("/{widget_id}/document-url")
def document_url(
    widget_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _owned_visualizer(widget_id, current_user.id, db)
    expires_at = int(time.time()) + _TOKEN_TTL_SECONDS
    token = _encode({"widget_id": str(widget_id), "user_id": current_user.id, "exp": expires_at})
    origin = os.getenv("WIDGET_ORIGIN", "http://widgets.localhost:3001").rstrip("/")
    return {"url": f"{origin}/widgets/{widget_id}?token={token}", "expires_at": expires_at}


@router.get("/{widget_id}/payload")
def document_payload(widget_id: uuid.UUID, token: str, db: Session = Depends(get_db)):
    payload = _decode(token)
    if payload.get("widget_id") != str(widget_id):
        raise HTTPException(status_code=401, detail="Widget token does not match document")
    block = _owned_visualizer(widget_id, str(payload["user_id"]), db)
    content = VisualizerBlockContent.model_validate(block.content)
    return content.model_dump(mode="json")


@router.get("/{widget_id}/storage/{key}")
def get_storage(
    widget_id: uuid.UUID,
    key: str,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _owned_visualizer(widget_id, current_user.id, db)
    entry = (
        db.query(WidgetStorage)
        .filter_by(widget_id=widget_id, user_id=current_user.id, key=key)
        .first()
    )
    return {"value": entry.value if entry else None}


@router.put("/{widget_id}/storage/{key}")
def set_storage(
    widget_id: uuid.UUID,
    key: str,
    body: dict,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not key or len(key) > 128 or not isinstance(body.get("value"), str):
        raise HTTPException(
            status_code=422, detail="Widget storage requires a short string key and value"
        )
    _owned_visualizer(widget_id, current_user.id, db)
    entry = (
        db.query(WidgetStorage)
        .filter_by(widget_id=widget_id, user_id=current_user.id, key=key)
        .first()
    )
    if entry:
        entry.value = body["value"]
    else:
        entry = WidgetStorage(
            widget_id=widget_id, user_id=current_user.id, key=key, value=body["value"]
        )
        db.add(entry)
    db.commit()
    return {"value": entry.value}
