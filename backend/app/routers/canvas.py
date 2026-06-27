import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from core.auth import CurrentUser, get_current_user
from core.database import get_db
from schemas.block import BlockCreate, BlockPatch, BlockRead
from schemas.canvas import CanvasCreate, CanvasRead, CanvasRename
from services.block import BlockService
from services.canvas import CanvasService

router = APIRouter(tags=["canvases"])


# ── Canvas endpoints ──────────────────────────────────────────────────────────

@router.get("/canvases", response_model=list[CanvasRead])
def list_canvases(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CanvasService(db).list_canvases(current_user.id)


@router.post("/canvases", response_model=CanvasRead, status_code=status.HTTP_201_CREATED)
def create_canvas(
    body: CanvasCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CanvasService(db).create_canvas(body, current_user.id)


@router.get("/canvases/{canvas_id}", response_model=CanvasRead)
def get_canvas(
    canvas_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CanvasService(db).get_canvas(canvas_id, current_user.id)


@router.patch("/canvases/{canvas_id}", response_model=CanvasRead)
def rename_canvas(
    canvas_id: uuid.UUID,
    body: CanvasRename,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CanvasService(db).rename_canvas(canvas_id, body, current_user.id)


@router.delete("/canvases/{canvas_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_canvas(
    canvas_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    CanvasService(db).delete_canvas(canvas_id, current_user.id)


# ── Block endpoints ───────────────────────────────────────────────────────────

@router.get("/canvases/{canvas_id}/blocks", response_model=list[BlockRead])
def list_blocks(
    canvas_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    blocks = BlockService(db).list_blocks(canvas_id, current_user.id)
    return [BlockRead.from_orm_block(b) for b in blocks]


@router.post(
    "/canvases/{canvas_id}/blocks",
    response_model=BlockRead,
    status_code=status.HTTP_201_CREATED,
)
def create_block(
    canvas_id: uuid.UUID,
    body: BlockCreate,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    block = BlockService(db).create_block(canvas_id, body, current_user.id)
    return BlockRead.from_orm_block(block)


@router.patch("/blocks/{block_id}", response_model=BlockRead)
def patch_block(
    block_id: uuid.UUID,
    body: BlockPatch,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    block = BlockService(db).patch_block(block_id, body, current_user.id)
    return BlockRead.from_orm_block(block)


@router.delete("/blocks/{block_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_block(
    block_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    BlockService(db).delete_block(block_id, current_user.id)
