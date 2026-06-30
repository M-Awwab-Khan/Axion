from fastapi import APIRouter, Depends, UploadFile

from core.auth import CurrentUser, get_current_user
from core.logger import logger
from core.storage import CloudinaryStorage, get_storage
from schemas.upload import UploadResponse

router = APIRouter(prefix="/upload", tags=["upload"])


@router.post("", response_model=UploadResponse, status_code=200)
async def upload_file(
    file: UploadFile,
    current_user: CurrentUser = Depends(get_current_user),
    storage: CloudinaryStorage = Depends(get_storage),
) -> UploadResponse:
    """Upload a file to Cloudinary and return its permanent URL."""
    data = await file.read()
    logger.info(
        "Upload request from user=%s: filename=%s size=%d",
        current_user.id,
        file.filename,
        len(data),
    )
    result = storage.upload(data, filename=file.filename or "upload")
    return UploadResponse(
        url=result.url,
        public_id=result.public_id,
        resource_type=result.resource_type,
    )
