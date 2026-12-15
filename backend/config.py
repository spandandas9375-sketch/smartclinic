"""Centralized environment configuration, secret validation, and CORS origins for SmartClinic."""

import logging
import os
from pathlib import Path
import secrets

logger = logging.getLogger("smartclinic.config")

BASE_DIR = Path(__file__).resolve().parent
INSECURE_DEV_SECRETS = {
    "smartclinic-local-dev-secret-change-me",
    "changeme",
    "secret",
    "dev-secret",
}


def _load_dotenv_file(env_path: Path) -> None:
    """Minimal stdlib .env loader so local dev works without python-dotenv."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, val)


_load_dotenv_file(BASE_DIR / ".env")


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


IS_VERCEL = bool(os.environ.get("VERCEL"))
APP_ENV = os.environ.get("SMARTCLINIC_ENV", "production" if IS_VERCEL else "development").strip().lower()
IS_PRODUCTION = IS_VERCEL or APP_ENV == "production"
IS_EPHEMERAL_STORAGE = IS_VERCEL or not os.access(BASE_DIR, os.W_OK)

DEFAULT_DB_PATH = Path("/tmp/smartclinic.db") if IS_EPHEMERAL_STORAGE else BASE_DIR / "smartclinic.db"
DB_PATH = Path(os.environ.get("SMARTCLINIC_DB_PATH", str(DEFAULT_DB_PATH)))

# Default-seed in local dev and ephemeral Vercel demo deployments (opt out via SMARTCLINIC_AUTO_SEED=false).
# Non-Vercel production servers with persistent storage still keep AUTO_SEED=false by default.
AUTO_SEED = _parse_bool(os.environ.get("SMARTCLINIC_AUTO_SEED"), default=(not IS_PRODUCTION or IS_VERCEL))
DEMO_MODE = _parse_bool(os.environ.get("SMARTCLINIC_DEMO_MODE"), default=AUTO_SEED)

TOKEN_TTL_SECONDS = int(os.environ.get("SMARTCLINIC_TOKEN_TTL_SECONDS", str(60 * 60 * 12)))

_EPHEMERAL_DEV_SECRET: str | None = None


def get_secret_key() -> str:
    """Return signing secret; fail startup in production if missing or weak."""
    global _EPHEMERAL_DEV_SECRET
    configured = os.environ.get("SMARTCLINIC_SECRET", "").strip()
    if configured:
        if IS_PRODUCTION and (len(configured) < 16 or configured.lower() in INSECURE_DEV_SECRETS):
            raise RuntimeError(
                "SMARTCLINIC_SECRET is too weak for production. Provide a random string of at least 16 characters."
            )
        return configured

    if IS_PRODUCTION:
        raise RuntimeError(
            "SMARTCLINIC_SECRET must be set in production environments (min 16 characters)."
        )

    if _EPHEMERAL_DEV_SECRET is None:
        _EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(32)
        logger.warning(
            "SMARTCLINIC_SECRET is not set; using an ephemeral per-process dev secret. "
            "Set SMARTCLINIC_SECRET in backend/.env to keep sessions valid across restarts."
        )
    return _EPHEMERAL_DEV_SECRET


def get_allowed_origins() -> list[str]:
    """Return exact CORS allowlist without wildcard *.vercel.app matching."""
    origins: list[str] = []
    if not IS_PRODUCTION:
        origins.extend(["http://localhost:5173", "http://127.0.0.1:5173"])

    for env_key in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"):
        host = os.environ.get(env_key, "").strip()
        if host:
            url = host if host.startswith("http") else f"https://{host}"
            if url not in origins:
                origins.append(url)

    for raw in os.environ.get("ALLOWED_ORIGINS", "").split(","):
        origin = raw.strip().rstrip("/")
        if origin and origin != "*" and origin not in origins:
            origins.append(origin)

    return origins


def get_razorpay_credentials() -> tuple[str, str]:
    """Return Razorpay API Key ID and Secret (empty strings when running in sandbox mode)."""
    key_id = os.environ.get("RAZORPAY_KEY_ID", "").strip()
    key_secret = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()
    return key_id, key_secret


RATE_LIMIT_ENABLED = _parse_bool(os.environ.get("SMARTCLINIC_RATE_LIMIT"), default=True)
LOGIN_RATE_LIMIT = int(os.environ.get("SMARTCLINIC_LOGIN_RATE_LIMIT", "15"))
REGISTER_RATE_LIMIT = int(os.environ.get("SMARTCLINIC_REGISTER_RATE_LIMIT", "10"))
PAYMENT_RATE_LIMIT = int(os.environ.get("SMARTCLINIC_PAYMENT_RATE_LIMIT", "20"))
RATE_LIMIT_WINDOW_SECONDS = int(os.environ.get("SMARTCLINIC_RATE_WINDOW_SECONDS", "60"))

PRIVACY_NOTICE_VERSION = "2026.1-dpdp"
