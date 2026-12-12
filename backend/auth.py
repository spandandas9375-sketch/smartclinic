"""Stateless HMAC-SHA256 JWT token utilities and role dependencies for SmartClinic."""

import base64
import hashlib
import hmac
import json
import os
import time
from typing import Callable

from fastapi import Depends, Header, HTTPException

from database import db_session

SECRET_KEY = os.environ.get("SMARTCLINIC_SECRET", "smartclinic-local-dev-secret-change-me")
TOKEN_TTL_SECONDS = 60 * 60 * 24  # 24 hours


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def create_access_token(user_id: int, role: str, unique_code: str, email: str) -> str:
    """Create a signed HS256 JWT token containing user ID, role, and unique code."""
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": user_id,
                "role": role,
                "code": unique_code,
                "email": email,
                "exp": int(time.time()) + TOKEN_TTL_SECONDS,
            }
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    signature = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(signature)}"


def decode_access_token(token: str) -> dict:
    """Validate signature and expiry of a bearer token and return its claims."""
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Invalid authentication token format")

    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()

    try:
        provided_sig = _b64url_decode(sig_b64)
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Malformed authentication token") from exc

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise HTTPException(status_code=401, detail="Invalid authentication signature")

    if payload.get("exp", 0) < int(time.time()):
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")

    return payload


def get_current_user(authorization: str | None = Header(default=None)) -> dict:
    """Resolve the logged-in user from the Authorization: Bearer <token> header."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")

    token = authorization.removeprefix("Bearer ").strip()
    claims = decode_access_token(token)

    with db_session() as conn:
        user = conn.execute(
            """
            SELECT id, unique_code, full_name, email, phone, role, specialty, allergies
            FROM users
            WHERE id = ?
            """,
            (claims["sub"],),
        ).fetchone()

    if not user:
        raise HTTPException(status_code=401, detail="User account no longer exists")

    return dict(user)


def require_role(*allowed_roles: str) -> Callable:
    """Return a FastAPI dependency that restricts access to specific user roles."""

    def _checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail=f"Access restricted to {', '.join(allowed_roles)} accounts",
            )
        return user

    return _checker
