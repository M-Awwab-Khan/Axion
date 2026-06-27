import uuid
from typing import List

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from core.logger import logger
from models.block import Block
from models.canvas import Canvas
from schemas.canvas import CanvasCreate, CanvasRename
from services.base import BaseService


class CanvasService(BaseService):
    def __init__(self, db: Session):
        super().__init__(db=db, model=Canvas)

    def _get_owned(self, canvas_id: uuid.UUID, user_id: str) -> Canvas:
        canvas = self.db.query(Canvas).filter(Canvas.id == canvas_id).first()
        if not canvas:
            raise HTTPException(status_code=404, detail="Canvas not found")
        if canvas.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied")
        return canvas

    def _attach_count(self, canvas: Canvas) -> Canvas:
        count = (
            self.db.query(func.count(Block.id))
            .filter(Block.canvas_id == canvas.id)
            .scalar()
        )
        canvas.block_count = count or 0
        return canvas

    def _attach_counts_bulk(self, canvases: List[Canvas]) -> List[Canvas]:
        if not canvases:
            return canvases
        ids = [c.id for c in canvases]
        rows = (
            self.db.query(Block.canvas_id, func.count(Block.id).label("cnt"))
            .filter(Block.canvas_id.in_(ids))
            .group_by(Block.canvas_id)
            .all()
        )
        count_map = {row.canvas_id: row.cnt for row in rows}
        for canvas in canvases:
            canvas.block_count = count_map.get(canvas.id, 0)
        return canvases

    def list_canvases(self, user_id: str) -> List[Canvas]:
        canvases = (
            self.db.query(Canvas)
            .filter(Canvas.user_id == user_id)
            .order_by(Canvas.updated_at.desc())
            .all()
        )
        logger.info(f"Listed {len(canvases)} canvas(es) for user {user_id}")
        return self._attach_counts_bulk(canvases)

    def get_canvas(self, canvas_id: uuid.UUID, user_id: str) -> Canvas:
        return self._attach_count(self._get_owned(canvas_id, user_id))

    def create_canvas(self, data: CanvasCreate, user_id: str) -> Canvas:
        canvas = Canvas(name=data.name, user_id=user_id)
        self.db.add(canvas)
        self.db.commit()
        self.db.refresh(canvas)
        canvas.block_count = 0
        logger.info(f"Created canvas {canvas.id} for user {user_id}")
        return canvas

    def rename_canvas(self, canvas_id: uuid.UUID, data: CanvasRename, user_id: str) -> Canvas:
        canvas = self._get_owned(canvas_id, user_id)
        canvas.name = data.name
        self.db.commit()
        self.db.refresh(canvas)
        return self._attach_count(canvas)

    def delete_canvas(self, canvas_id: uuid.UUID, user_id: str) -> None:
        canvas = self._get_owned(canvas_id, user_id)
        self.db.delete(canvas)
        self.db.commit()
        logger.info(f"Deleted canvas {canvas_id} for user {user_id}")
