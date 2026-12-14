"""Razorpay payment gateway helper (supports live/test keys and HMAC-signed sandbox fallback)."""

import base64
import hashlib
import hmac
import json
import secrets
import urllib.error
import urllib.request

from fastapi import HTTPException

from config import get_razorpay_credentials, get_secret_key

RAZORPAY_API_BASE = "https://api.razorpay.com/v1"


def is_live_razorpay_configured() -> bool:
    """True when real Razorpay API keys are configured in environment variables."""
    key_id, key_secret = get_razorpay_credentials()
    return bool(key_id and key_secret)


def get_payment_config() -> dict:
    """Expose safe client-side payment gateway config (never exposes key secret)."""
    key_id, _secret = get_razorpay_credentials()
    live = is_live_razorpay_configured()
    return {
        "gateway": "razorpay" if live else "razorpay_sandbox",
        "is_live_keys": live,
        "key_id": key_id if live else None,
        "currency": "INR",
    }


def _razorpay_post(path: str, payload: dict) -> dict:
    key_id, key_secret = get_razorpay_credentials()
    auth_token = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    req = urllib.request.Request(
        f"{RAZORPAY_API_BASE}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Basic {auth_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        raise HTTPException(
            status_code=502,
            detail=f"Razorpay API error ({exc.code}): {detail[:200]}",
        ) from exc
    except urllib.error.URLError as exc:
        raise HTTPException(
            status_code=502,
            detail="Could not reach Razorpay API. Check internet connectivity.",
        ) from exc


def create_gateway_order(amount_paise: int, receipt: str, notes: dict) -> dict:
    """Create a real Razorpay order when keys are configured, or an HMAC-signed sandbox order."""
    if is_live_razorpay_configured():
        data = _razorpay_post(
            "/orders",
            {
                "amount": amount_paise,
                "currency": "INR",
                "receipt": receipt[:40],
                "notes": notes,
            },
        )
        return {
            "order_id": data["id"],
            "gateway": "razorpay",
            "key_id": get_razorpay_credentials()[0],
            "amount_paise": data.get("amount", amount_paise),
            "currency": data.get("currency", "INR"),
        }

    order_id = f"order_SC{secrets.token_hex(7).upper()}"
    return {
        "order_id": order_id,
        "gateway": "razorpay_sandbox",
        "key_id": None,
        "amount_paise": amount_paise,
        "currency": "INR",
    }


def compute_payment_signature(order_id: str, payment_id: str, gateway: str) -> str:
    """Compute Razorpay HMAC-SHA256 signature over '<order_id>|<payment_id>'."""
    secret = get_razorpay_credentials()[1] if gateway == "razorpay" else get_secret_key()
    message = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def verify_payment_signature(order_id: str, payment_id: str, signature: str, gateway: str) -> bool:
    """Verify payment signature using constant-time HMAC-SHA256 comparison."""
    if not order_id or not payment_id or not signature:
        return False
    expected = compute_payment_signature(order_id, payment_id, gateway)
    return hmac.compare_digest(expected, signature)


def issue_sandbox_payment(order_id: str) -> dict:
    """Create a signed sandbox payment ID and HMAC signature for local/demo verification."""
    payment_id = f"pay_SC{secrets.token_hex(7).upper()}"
    signature = compute_payment_signature(order_id, payment_id, "razorpay_sandbox")
    return {
        "razorpay_order_id": order_id,
        "razorpay_payment_id": payment_id,
        "razorpay_signature": signature,
    }


def attempt_gateway_refund(payment_id: str | None, amount_paise: int, gateway: str) -> dict:
    """Trigger a real Razorpay refund when live keys are active; otherwise flag for refund."""
    if gateway == "razorpay" and payment_id and is_live_razorpay_configured():
        try:
            data = _razorpay_post(f"/payments/{payment_id}/refund", {"amount": amount_paise})
            return {"status": "refunded", "refund_id": data.get("id")}
        except HTTPException:
            return {"status": "refund_eligible", "refund_id": None}
    return {"status": "refund_eligible", "refund_id": None}
