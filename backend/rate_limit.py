"""Per-process sliding-window rate limiting and client IP helpers (zero external deps)."""

from collections import defaultdict, deque
import threading
import time

from fastapi import HTTPException, Request

from config import RATE_LIMIT_ENABLED, RATE_LIMIT_WINDOW_SECONDS

_lock = threading.Lock()
_buckets: dict[str, deque[float]] = defaultdict(deque)


def get_client_ip(request: Request) -> str:
    """Resolve client IP, honoring the first X-Forwarded-For hop behind a proxy."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def check_rate_limit(bucket_key: str, max_requests: int, window_seconds: int = RATE_LIMIT_WINDOW_SECONDS) -> None:
    """Enforce a sliding-window limit per key and raise HTTP 429 with Retry-After on excess."""
    if not RATE_LIMIT_ENABLED:
        return

    now = time.monotonic()
    cutoff = now - window_seconds
    with _lock:
        dq = _buckets[bucket_key]
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= max_requests:
            retry_after = max(1, int(window_seconds - (now - dq[0])) + 1)
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait a moment and try again.",
                headers={"Retry-After": str(retry_after)},
            )
        dq.append(now)


def reset_rate_limits() -> None:
    """Clear all in-memory rate-limit windows (used by automated tests)."""
    with _lock:
        _buckets.clear()
