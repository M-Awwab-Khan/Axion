from core.database import get_db
from fastapi import APIRouter, Depends
from schemas.item import ItemCreate, ItemRead
from services.item import ItemService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/items", tags=["items"])


@router.post("/", response_model=ItemRead)
def create_item(item: ItemCreate, db: Session = Depends(get_db)):
    service = ItemService(db)
    return service.create_item(item)


@router.get("/{item_id}", response_model=ItemRead)
def read_item(item_id: int, db: Session = Depends(get_db)):
    service = ItemService(db)
    return service.get_item(item_id)
