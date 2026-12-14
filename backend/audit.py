"""Structured audit logging for clinical, payment, auth, and inventory mutations."""

import json
import sqlite3
from typing import Any


def log_audit_event(
    conn: sqlite3.Connection,
    *,
    action: str,
    resource_type: str,
    resource_id: str | int | None = None,
    actor_user_id: int | None = None,
    actor_role: str | None = None,
    details: dict[str, Any] | None = None,
    request_id: str | None = None,
) -> None:
    """Persist an immutable audit row inside the caller's database transaction."""
    conn.execute(
        """
        INSERT INTO audit_logs
            (actor_user_id, actor_role, action, resource_type, resource_id, details_json, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            actor_user_id,
            actor_role,
            action,
            resource_type,
            str(resource_id) if resource_id is not None else None,
            json.dumps(details or {}, default=str),
            request_id,
        ),
    )
