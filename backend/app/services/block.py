import base64
import hashlib
import hmac
import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import List

from core.logger import logger
from fastapi import HTTPException
from models.block import Block
from models.block_replacement_claim import BlockReplacementClaim
from models.canvas import Canvas
from schemas.block import BlockCreate, BlockPatch
from services.base import BaseService
from sqlalchemy.orm import Session


class BlockService(BaseService):
    def __init__(self, db: Session):
        super().__init__(db=db, model=Block)

    def _assert_canvas_owned(self, canvas_id: uuid.UUID, user_id: str) -> Canvas:
        canvas = self.db.query(Canvas).filter(Canvas.id == canvas_id).first()
        if not canvas:
            raise HTTPException(status_code=404, detail="Canvas not found")
        if canvas.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied")
        return canvas

    def _get_owned_block(self, block_id: uuid.UUID, user_id: str) -> Block:
        block = self.db.query(Block).filter(Block.id == block_id).first()
        if not block:
            raise HTTPException(status_code=404, detail="Block not found")
        if block.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied")
        return block

    def list_blocks(self, canvas_id: uuid.UUID, user_id: str) -> List[Block]:
        self._assert_canvas_owned(canvas_id, user_id)
        blocks = (
            self.db.query(Block)
            .filter(Block.canvas_id == canvas_id)
            .order_by(Block.created_at.asc())
            .all()
        )
        logger.info("Listed %d block(s) for canvas %s", len(blocks), canvas_id)
        return blocks

    def create_block(self, canvas_id: uuid.UUID, data: BlockCreate, user_id: str) -> Block:
        self._assert_canvas_owned(canvas_id, user_id)
        claim = self._consume_replacement_claim(data.replacement_claim, canvas_id, user_id, data.type)
        block = Block(
            canvas_id=canvas_id,
            user_id=user_id,
            type=data.type,
            source=data.source,
            content=data.content.model_dump(mode="json"),
            position_x=data.position.x,
            position_y=data.position.y,
            width=data.size.width,
            height=data.size.height,
            replaces_block_id=claim.source_block_id if claim else None,
            generation_context={"replacement": True} if claim else None,
        )
        self.db.add(block)
        self.db.commit()
        self.db.refresh(block)
        logger.info("Created %s block %s on canvas %s", data.type, block.id, canvas_id)
        return block

    def issue_replacement_claim(
        self,
        *,
        canvas_id: uuid.UUID,
        user_id: str,
        source_block_id: uuid.UUID,
        target_block_type: str,
    ) -> str:
        source = (
            self.db.query(Block)
            .filter(Block.id == source_block_id, Block.canvas_id == canvas_id, Block.user_id == user_id)
            .first()
        )
        if not source:
            raise HTTPException(status_code=404, detail="Replacement source not found")
        nonce = uuid.uuid4().hex
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)
        self.db.add(
            BlockReplacementClaim(
                nonce=nonce,
                canvas_id=canvas_id,
                user_id=user_id,
                source_block_id=source_block_id,
                target_block_type=target_block_type,
                expires_at=expires_at,
            )
        )
        self.db.commit()
        payload = {"nonce": nonce, "canvas_id": str(canvas_id), "user_id": user_id, "source_block_id": str(source_block_id), "target_block_type": target_block_type, "exp": int(expires_at.timestamp())}
        encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode().rstrip("=")
        signature = hmac.new(self._claim_secret(), encoded.encode(), hashlib.sha256).hexdigest()
        return f"{encoded}.{signature}"

    def _claim_secret(self) -> bytes:
        secret = os.getenv("BETTER_AUTH_SECRET")
        if not secret:
            raise RuntimeError("BETTER_AUTH_SECRET is required for replacement claims")
        return secret.encode()

    def _consume_replacement_claim(
        self, token: str | None, canvas_id: uuid.UUID, user_id: str, target_block_type: str
    ) -> BlockReplacementClaim | None:
        if not token:
            return None
        try:
            encoded, signature = token.rsplit(".", 1)
            expected = hmac.new(self._claim_secret(), encoded.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(signature, expected):
                raise ValueError("signature")
            payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
            nonce = payload["nonce"]
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid replacement claim") from exc
        claim = self.db.query(BlockReplacementClaim).filter(BlockReplacementClaim.nonce == nonce).with_for_update().first()
        now = datetime.now(timezone.utc)
        if not claim or claim.consumed_at or claim.expires_at <= now or claim.canvas_id != canvas_id or claim.user_id != user_id or claim.target_block_type != target_block_type:
            raise HTTPException(status_code=400, detail="Expired or invalid replacement claim")
        claim.consumed_at = now
        return claim

    def patch_block(self, block_id: uuid.UUID, data: BlockPatch, user_id: str) -> Block:
        block = self._get_owned_block(block_id, user_id)
        if data.position is not None:
            block.position_x = data.position.x
            block.position_y = data.position.y
        if data.size is not None:
            block.width = data.size.width
            block.height = data.size.height
        if data.content is not None:
            block.content = data.content
        self.db.commit()
        self.db.refresh(block)
        logger.debug("Patched block %s", block_id)
        return block

    def delete_block(self, block_id: uuid.UUID, user_id: str) -> None:
        block = self._get_owned_block(block_id, user_id)
        self.db.delete(block)
        self.db.commit()
        logger.info("Deleted block %s", block_id)
