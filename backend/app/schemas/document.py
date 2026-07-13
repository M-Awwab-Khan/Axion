import uuid
from datetime import datetime

from pydantic import BaseModel, Field

# Statuses the document-worker service owns transitions through — see
# docs/document-worker-service-spec.md Section 4 and
# models/document_asset.py.
DocumentStatus = str


class DocumentAssetRead(BaseModel):
    id: uuid.UUID
    filename: str
    byte_size: int
    mime_type: str
    # Cloudinary URL of the original upload — same trust model as
    # PdfBlockContent.file_url on canvas blocks (owner-only, authenticated
    # read); needed so the frontend can add a library document to the
    # canvas as a block without re-uploading it.
    storage_url: str
    status: str
    status_detail: str | None = None
    error_message: str | None = None
    page_count: int | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DocumentUploadResponse(DocumentAssetRead):
    # True when the upload matched an existing (user_id, content_hash) row —
    # no new Cloudinary upload or ingestion job was created.
    duplicate: bool = False


class AttachDocumentsRequest(BaseModel):
    document_ids: list[uuid.UUID] = Field(min_length=1)


class ChatDocumentAttachmentRead(BaseModel):
    document: DocumentAssetRead
    attached_at: datetime
