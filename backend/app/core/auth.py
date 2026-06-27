import os
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

BETTER_AUTH_URL = os.getenv("BETTER_AUTH_URL", "http://localhost:3001")
_JWKS_URL = f"{BETTER_AUTH_URL}/api/auth/jwks"

_bearer = HTTPBearer(auto_error=True)

# Simple in-process JWKS cache — refreshed on first request and on key-not-found
_jwks_cache: dict[str, Any] | None = None


@dataclass
class CurrentUser:
    id: str
    email: str | None = None
    name: str | None = None


def _fetch_jwks() -> dict[str, Any]:
    global _jwks_cache
    response = httpx.get(_JWKS_URL, timeout=10)
    response.raise_for_status()
    _jwks_cache = response.json()
    return _jwks_cache


def _get_jwks() -> dict[str, Any]:
    return _jwks_cache if _jwks_cache is not None else _fetch_jwks()


def _find_key(jwks: dict[str, Any], kid: str | None) -> dict[str, Any] | None:
    for key in jwks.get("keys", []):
        if kid is None or key.get("kid") == kid:
            return key
    return None


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
) -> CurrentUser:
    token = credentials.credentials

    try:
        header = jwt.get_unverified_header(token)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    kid = header.get("kid")
    alg = header.get("alg", "ES256")

    # Try cached JWKS first; on key miss, refresh once and retry
    for attempt in range(2):
        jwks = _get_jwks()
        key = _find_key(jwks, kid)
        if key:
            break
        if attempt == 0:
            _fetch_jwks()  # refresh cache
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No matching signing key",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = jwt.decode(
            token,
            key,
            algorithms=[alg],
            options={"verify_aud": False},
        )
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    sub: str | None = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing sub claim",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return CurrentUser(id=sub, email=payload.get("email"), name=payload.get("name"))
