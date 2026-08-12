from core.auth import CurrentUser, get_current_user
from core.logger import logger
from core.storage import CloudinaryStorage, get_storage
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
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


@router.post("/agent-screenshot", response_model=UploadResponse, status_code=200)
async def upload_agent_screenshot(
    file: UploadFile,
    current_user: CurrentUser = Depends(get_current_user),
    storage: CloudinaryStorage = Depends(get_storage),
) -> UploadResponse:
    """Upload a temporary canvas screenshot for an agent model request."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=415, detail="Agent screenshots must be images.")
    result = storage.upload_agent_screenshot(await file.read(), filename=file.filename or "canvas.jpg")
    logger.info("Agent screenshot uploaded for user=%s: %s", current_user.id, result.public_id)
    return UploadResponse(
        url=result.url,
        public_id=result.public_id,
        resource_type=result.resource_type,
    )


@router.delete("/agent-screenshot/{public_id:path}", status_code=204)
def delete_agent_screenshot(
    public_id: str,
    current_user: CurrentUser = Depends(get_current_user),
    storage: CloudinaryStorage = Depends(get_storage),
) -> Response:
    """Remove a temporary canvas screenshot after its agent request completes."""
    storage.delete_agent_screenshot(public_id)
    logger.info("Agent screenshot deleted for user=%s: %s", current_user.id, public_id)
    return Response(status_code=204)
