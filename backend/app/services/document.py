import hashlib
import uuid

from core.logger import logger
from core.storage import CloudinaryStorage
from fastapi import HTTPException
from models.document_asset import DocumentAsset
from models.ingestion_job import DocumentIngestionJob
from sqlalchemy.orm import Session


def _guess_resource_type(mime_type: str) -> str:
    # The shared document_assets schema (see
    # docs/document-worker-service-spec.md Section 3) has no resource_type
    # column, so this is a best-effort guess for Cloudinary cleanup — same
    # gap already exists for blocks (BlockService.delete_block doesn't clean
    # up Cloudinary either). Cloudinary historically buckets PDFs under
    # "image", everything else it doesn't recognize as image/video under "raw".
    if mime_type == "application/pdf":
        return "image"
    return "raw"


class DocumentService:
    """Document library: per-user dedup-aware upload + enqueue, and
    list/get/delete. Owns `document_assets` row creation and the
    backend-owned columns (see docs/document-worker-service-spec.md
    Section 3) — never touches the worker-owned columns
    (page_count/parsed_markdown/status/status_detail/error_message) once a
    job exists."""

    def __init__(self, db: Session):
        self.db = db

    def upload_and_enqueue(
        self,
        user_id: str,
        file_bytes: bytes,
        filename: str,
        content_type: str,
        storage: CloudinaryStorage,
    ) -> tuple[DocumentAsset, bool]:
        content_hash = hashlib.sha256(file_bytes).hexdigest()

        existing = (
            self.db.query(DocumentAsset)
            .filter(DocumentAsset.user_id == user_id, DocumentAsset.content_hash == content_hash)
            .first()
        )
        if existing:
            return existing, True

        result = storage.upload(file_bytes, filename=filename, folder="axion/documents")

        asset = DocumentAsset(
            user_id=user_id,
            filename=filename,
            content_hash=content_hash,
            byte_size=len(file_bytes),
            mime_type=content_type,
            storage_url=result.url,
            storage_public_id=result.public_id,
            status="queued",
        )
        self.db.add(asset)
        self.db.flush()  # assign asset.id before the job row references it

        job = DocumentIngestionJob(
            document_asset_id=asset.id, status="queued", attempt=0, max_attempts=3
        )
        self.db.add(job)
        self.db.commit()
        self.db.refresh(asset)
        return asset, False

    def list_library(self, user_id: str) -> list[DocumentAsset]:
        return (
            self.db.query(DocumentAsset)
            .filter(DocumentAsset.user_id == user_id)
            .order_by(DocumentAsset.created_at.desc())
            .all()
        )

    def get_owned_asset(self, document_id: uuid.UUID, user_id: str) -> DocumentAsset:
        asset = self.db.query(DocumentAsset).filter(DocumentAsset.id == document_id).first()
        if not asset:
            raise HTTPException(status_code=404, detail="Document not found")
        if asset.user_id != user_id:
            raise HTTPException(status_code=403, detail="Access denied")
        return asset

    def delete_asset(
        self, document_id: uuid.UUID, user_id: str, storage: CloudinaryStorage
    ) -> None:
        asset = self.get_owned_asset(document_id, user_id)
        if asset.storage_public_id:
            try:
                storage.delete(
                    asset.storage_public_id, resource_type=_guess_resource_type(asset.mime_type)
                )
            except Exception:
                # Best-effort cleanup — don't block removing the library
                # entry (and cascading its chunks/summaries/attachments) on
                # a storage-side failure.
                logger.exception(
                    "Cloudinary cleanup failed for document asset %s (public_id=%s)",
                    asset.id,
                    asset.storage_public_id,
                )
        self.db.delete(asset)
        self.db.commit()
