import os
from typing import Any

import httpx
from fastapi import HTTPException, status

BETTER_AUTH_URL = os.getenv("BETTER_AUTH_URL", "http://localhost:3001")
_JWKS_URL = f"{BETTER_AUTH_URL}/api/auth/jwks"

_jwks_cache: dict[str, Any] | None = None
# ── JWKS cache ────────────────────────────────────────────────────────────────


def _refresh_jwks() -> None:
    global _jwks_cache
    _jwks_cache = httpx.get(_JWKS_URL, timeout=10).raise_for_status().json()


def _find_in_jwks(kid: str | None) -> dict[str, Any] | None:
    for key in (_jwks_cache or {}).get("keys", []):
        if kid is None or key.get("kid") == kid:
            return key
    return None


def _get_signing_key(kid: str | None) -> dict[str, Any]:
    """Return the matching JWK, refreshing the cache once on miss."""
    if _jwks_cache is None:
        _refresh_jwks()
    key = _find_in_jwks(kid)
    if key is None:
        _refresh_jwks()
        key = _find_in_jwks(kid)
    if key is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No matching signing key",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return key
