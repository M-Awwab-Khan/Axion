import uuid

from core.auth import CurrentUser, get_current_user
from core.database import get_db
from core.logger import logger
from core.storage import CloudinaryStorage, get_storage
from fastapi import APIRouter, Depends, UploadFile, status
from schemas.document import DocumentAssetRead, DocumentUploadResponse
from services.document import DocumentService
from sqlalchemy.orm import Session

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    storage: CloudinaryStorage = Depends(get_storage),
) -> DocumentUploadResponse:
    data = await file.read()
    logger.info(
        "Document upload from user=%s: filename=%s size=%d",
        current_user.id,
        file.filename,
        len(data),
    )
    asset, duplicate = DocumentService(db).upload_and_enqueue(
        current_user.id,
        data,
        file.filename or "document",
        file.content_type or "application/octet-stream",
        storage,
    )
    response = DocumentUploadResponse.model_validate(asset)
    response.duplicate = duplicate
    return response


@router.get("", response_model=list[DocumentAssetRead])
def list_documents(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DocumentAssetRead]:
    return DocumentService(db).list_library(current_user.id)


@router.get("/{document_id}", response_model=DocumentAssetRead)
def get_document(
    document_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentAssetRead:
    return DocumentService(db).get_owned_asset(document_id, current_user.id)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: uuid.UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    storage: CloudinaryStorage = Depends(get_storage),
) -> None:
    DocumentService(db).delete_asset(document_id, current_user.id, storage)
