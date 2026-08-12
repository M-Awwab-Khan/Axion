"""Cloudinary-backed object storage service.

Usage
-----
    from core.storage import storage
    result = storage.upload(raw_bytes, filename="photo.jpg")
    # result.url  — permanent HTTPS URL to the asset
    # result.public_id   — opaque identifier for later deletion
    # result.resource_type — "image" | "video" | "raw"

    storage.delete(result.public_id, resource_type=result.resource_type)
"""

import os
from dataclasses import dataclass
from functools import lru_cache

import cloudinary
import cloudinary.uploader
from core.logger import logger
from fastapi import HTTPException

# ── Result type ────────────────────────────────────────────────────────────────

@dataclass(frozen=True)
class UploadResult:
    url: str
    public_id: str
    resource_type: str


# ── Service ────────────────────────────────────────────────────────────────────

class CloudinaryStorage:
    """Thin, stateless wrapper around the Cloudinary SDK."""

    ALLOWED_MIME_PREFIXES = ("image/", "application/pdf", "video/")
    MAX_BYTES = 20 * 1024 * 1024  # 20 MB

    def __init__(self) -> None:
        missing = [
            k for k in ("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET")
            if not os.getenv(k)
        ]
        if missing:
            raise RuntimeError(
                f"Cloudinary not configured. Missing env vars: {', '.join(missing)}"
            )
        cloudinary.config(
            cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
            api_key=os.getenv("CLOUDINARY_API_KEY"),
            api_secret=os.getenv("CLOUDINARY_API_SECRET"),
            secure=True,
        )
        logger.info("CloudinaryStorage configured (cloud=%s)", os.getenv("CLOUDINARY_CLOUD_NAME"))

    # ── Public methods ─────────────────────────────────────────────────────────

    def upload(
        self,
        data: bytes,
        *,
        filename: str,
        folder: str = "axion",
    ) -> UploadResult:
        """Upload raw bytes to Cloudinary and return a permanent URL."""
        if len(data) > self.MAX_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the {self.MAX_BYTES // 1024 // 1024} MB limit.",
            )

        logger.debug("Uploading %s (%d bytes) to folder '%s'", filename, len(data), folder)
        try:
            result = cloudinary.uploader.upload(
                data,
                folder=folder,
                resource_type="auto",
                use_filename=True,
                unique_filename=True,
                overwrite=False,
            )
        except Exception as exc:
            logger.error("Cloudinary upload failed for '%s': %s", filename, exc)
            raise HTTPException(status_code=502, detail="Storage upload failed.") from exc

        logger.info(
            "Uploaded '%s' → %s (type=%s)",
            result["public_id"],
            result["secure_url"],
            result["resource_type"],
        )
        return UploadResult(
            url=result["secure_url"],
            public_id=result["public_id"],
            resource_type=result["resource_type"],
        )

    def delete(self, public_id: str, *, resource_type: str = "image") -> None:
        """Delete an asset from Cloudinary by its public_id."""
        logger.debug("Deleting Cloudinary asset '%s' (type=%s)", public_id, resource_type)
        try:
            cloudinary.uploader.destroy(public_id, resource_type=resource_type)
        except Exception as exc:
            logger.error("Cloudinary delete failed for '%s': %s", public_id, exc)
            raise HTTPException(status_code=502, detail="Storage delete failed.") from exc

    def upload_agent_screenshot(self, data: bytes, *, filename: str) -> UploadResult:
        """Upload a transient canvas screenshot for a model request."""
        if len(data) > self.MAX_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the {self.MAX_BYTES // 1024 // 1024} MB limit.",
            )

        try:
            result = cloudinary.uploader.upload(
                data,
                folder="axion/agent-screenshots",
                resource_type="image",
                use_filename=False,
                unique_filename=True,
                overwrite=False,
            )
        except Exception as exc:
            logger.error("Agent screenshot upload failed for '%s': %s", filename, exc)
            raise HTTPException(status_code=502, detail="Screenshot upload failed.") from exc

        return UploadResult(
            url=result["secure_url"],
            public_id=result["public_id"],
            resource_type=result["resource_type"],
        )

    def delete_agent_screenshot(self, public_id: str) -> None:
        """Delete only the transient screenshots this application owns."""
        if not public_id.startswith("axion/agent-screenshots/"):
            raise HTTPException(status_code=400, detail="Invalid agent screenshot ID.")
        self.delete(public_id, resource_type="image")


# ── Dependency factory ─────────────────────────────────────────────────────────

@lru_cache(maxsize=1)
def _build_storage() -> CloudinaryStorage:
    return CloudinaryStorage()


def get_storage() -> CloudinaryStorage:
    """FastAPI dependency — returns the module-level singleton."""
    return _build_storage()
