import uuid
from typing import List

from core.logger import logger
from fastapi import HTTPException
from models.block import Block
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
        )
        self.db.add(block)
        self.db.commit()
        self.db.refresh(block)
        logger.info("Created %s block %s on canvas %s", data.type, block.id, canvas_id)
        return block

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
