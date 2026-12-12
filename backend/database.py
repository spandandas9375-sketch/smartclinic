"""Database connection, transactional locking, schema setup, and password/ID helpers."""

from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import secrets
import sqlite3
from typing import Iterator

BASE_DIR = Path(__file__).resolve().parent
_IS_EPHEMERAL = bool(os.environ.get("VERCEL")) or not os.access(BASE_DIR, os.W_OK)
DEFAULT_DB_PATH = Path("/tmp/smartclinic.db") if _IS_EPHEMERAL else BASE_DIR / "smartclinic.db"
DB_PATH = Path(os.environ.get("SMARTCLINIC_DB_PATH", DEFAULT_DB_PATH))
SCHEMA_PATH = BASE_DIR / "schema.sql"

ROLE_PREFIX = {
    "doctor": "DOC",
    "patient": "PAT",
    "pharmacy": "PHM",
}


def hash_password(password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored salt$hash value."""
    salt, expected = stored_hash.split("$", 1)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return secrets.compare_digest(digest.hex(), expected)


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection configured with row dicts, foreign keys, and busy timeout."""
    conn = sqlite3.connect(DB_PATH, timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    return conn


@contextmanager
def db_session(immediate: bool = False) -> Iterator[sqlite3.Connection]:
    """Yield a transactional SQLite connection and commit or rollback automatically."""
    conn = get_connection()
    try:
        if immediate:
            conn.execute("BEGIN IMMEDIATE;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def generate_unique_code(conn: sqlite3.Connection, role: str) -> str:
    """Generate the next sequential role-based Unique ID (e.g., DOC-101, PAT-101, PHM-101)."""
    prefix = ROLE_PREFIX.get(role, "USR")
    rows = conn.execute(
        "SELECT unique_code FROM users WHERE unique_code LIKE ?",
        (f"{prefix}-%",),
    ).fetchall()
    max_num = 100
    for row in rows:
        try:
            num = int(row["unique_code"].split("-", 1)[1])
            max_num = max(max_num, num)
        except (IndexError, ValueError):
            continue
    return f"{prefix}-{max_num + 1}"


def init_db() -> None:
    """Ensure all database tables and indexes exist according to schema.sql."""
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with db_session() as conn:
        conn.executescript(schema_sql)
