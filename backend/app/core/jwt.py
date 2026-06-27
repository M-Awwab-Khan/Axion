import base64
import json
import time
from typing import Any

from cryptography.hazmat.primitives.asymmetric.ec import SECP256R1, EllipticCurvePublicNumbers
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from jose import jwt as jose_jwt

# ── JWT verification ──────────────────────────────────────────────────────────


def _b64url_decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _verify_eddsa(token: str, jwk: dict[str, Any]) -> dict[str, Any]:
    """Verify an EdDSA/Ed25519 JWT. python-jose doesn't support this algorithm."""
    header_b64, payload_b64, sig_b64 = token.split(".")
    public_key = Ed25519PublicKey.from_public_bytes(_b64url_decode(jwk["x"]))
    public_key.verify(_b64url_decode(sig_b64), f"{header_b64}.{payload_b64}".encode())
    payload: dict[str, Any] = json.loads(_b64url_decode(payload_b64))
    if "exp" in payload and payload["exp"] < time.time():
        raise ValueError("Token expired")
    return payload


def _verify_es256(token: str, jwk: dict[str, Any]) -> dict[str, Any]:
    """Verify an ES256/P-256 JWT. Converts the JWK to PEM first; python-jose
    can't handle EC JWK dicts directly."""
    nums = EllipticCurvePublicNumbers(
        x=int.from_bytes(_b64url_decode(jwk["x"]), "big"),
        y=int.from_bytes(_b64url_decode(jwk["y"]), "big"),
        curve=SECP256R1(),
    )
    pem = nums.public_key().public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo)
    return jose_jwt.decode(token, pem, algorithms=["ES256"], options={"verify_aud": False})
