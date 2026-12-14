"""Database connection, WAL mode, transactional locking, migrations, and password/ID helpers."""

from contextlib import contextmanager
import hashlib
import secrets
import sqlite3
from typing import Iterator

from config import BASE_DIR, DB_PATH, IS_EPHEMERAL_STORAGE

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


# Precomputed dummy hash to equalize timing when a login identifier does not exist
DUMMY_PASSWORD_HASH = hash_password("smartclinic-timing-equalizer-dummy")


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


def _migrate_existing_schema(conn: sqlite3.Connection) -> None:
    """Safely add newer columns/indexes when upgrading an existing smartclinic.db file."""
    user_cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
    for col_name, ddl in [
        ("consent_given_at", "ALTER TABLE users ADD COLUMN consent_given_at TEXT"),
        ("privacy_notice_version", "ALTER TABLE users ADD COLUMN privacy_notice_version TEXT"),
    ]:
        if col_name not in user_cols:
            conn.execute(ddl)

    apt_cols = {row["name"] for row in conn.execute("PRAGMA table_info(appointments)").fetchall()}
    for col_name, ddl in [
        ("payment_gateway", "ALTER TABLE appointments ADD COLUMN payment_gateway TEXT NOT NULL DEFAULT 'razorpay_sandbox'"),
        ("payment_order_id", "ALTER TABLE appointments ADD COLUMN payment_order_id TEXT"),
        ("payment_id", "ALTER TABLE appointments ADD COLUMN payment_id TEXT"),
        ("idempotency_key", "ALTER TABLE appointments ADD COLUMN idempotency_key TEXT"),
    ]:
        if col_name not in apt_cols:
            conn.execute(ddl)

    pay_cols = {row["name"] for row in conn.execute("PRAGMA table_info(payments)").fetchall()}
    if pay_cols and "idempotency_key" not in pay_cols:
        conn.execute("ALTER TABLE payments ADD COLUMN idempotency_key TEXT")

    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_idemp "
        "ON appointments (patient_id, idempotency_key) WHERE idempotency_key IS NOT NULL"
    )
    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idemp "
        "ON payments (patient_id, idempotency_key) WHERE idempotency_key IS NOT NULL"
    )


def init_db() -> None:
    """Ensure all tables, WAL mode, indexes, and lightweight migrations exist."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with db_session() as conn:
        if not IS_EPHEMERAL_STORAGE:
            try:
                conn.execute("PRAGMA journal_mode = WAL;")
                conn.execute("PRAGMA synchronous = NORMAL;")
            except sqlite3.OperationalError:
                pass
        conn.executescript(schema_sql)
        _migrate_existing_schema(conn)
