import os
from dataclasses import dataclass
from typing import Any

from cryptography.exceptions import InvalidSignature
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from jose import jwt as jose_jwt

from .jwks import _get_signing_key
from .jwt import _verify_eddsa, _verify_es256

_bearer = HTTPBearer(auto_error=True)


@dataclass
class CurrentUser:
    id: str
    email: str | None = None
    name: str | None = None


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
) -> CurrentUser:
    token = credentials.credentials

    try:
        header = jose_jwt.get_unverified_header(token)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    alg = header.get("alg", "EdDSA")
    jwk = _get_signing_key(header.get("kid"))

    try:
        payload = _verify_eddsa(token, jwk) if alg == "EdDSA" else _verify_es256(token, jwk)
    except (JWTError, ValueError, InvalidSignature) as exc:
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
