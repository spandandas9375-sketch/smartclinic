"""Doctor discovery (N+1 batched), availability management, queue state machine, and public board."""

from datetime import date, datetime
import sqlite3
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from audit import log_audit_event
from auth import require_role
from database import db_session
from payments import attempt_gateway_refund
from schemas import AvailabilityUpdateRequest, QueueActionRequest, parse_iso_date, validate_hhmm
from services import compute_rolling_avg_consult_mins, is_legal_queue_transition

router = APIRouter(prefix="/api", tags=["doctors"])

DEFAULT_AVAILABILITY = {
    "available_until": "20:00",
    "max_patients": 20,
    "avg_consult_mins": 10,
    "advance_fee": 150.0,
    "emergency_slots": 3,
    "emergency_fee": 350.0,
    "is_open": 1,
}


def get_or_default_availability(conn: sqlite3.Connection, doctor_id: int, target_date: str) -> dict | None:
    row = conn.execute(
        "SELECT * FROM doctor_availability WHERE doctor_id = ? AND date = ?",
        (doctor_id, target_date),
    ).fetchone()
    if row:
        return dict(row)

    latest = conn.execute(
        "SELECT * FROM doctor_availability WHERE doctor_id = ? ORDER BY date DESC LIMIT 1",
        (doctor_id,),
    ).fetchone()
    if not latest:
        return None
    return {
        "doctor_id": doctor_id,
        "date": target_date,
        "available_until": latest["available_until"],
        "max_patients": latest["max_patients"],
        "avg_consult_mins": latest["avg_consult_mins"],
        "advance_fee": latest["advance_fee"],
        "emergency_slots": latest["emergency_slots"],
        "emergency_fee": latest["emergency_fee"],
        "is_open": 1,
    }


def _batch_rolling_avgs(conn: sqlite3.Connection, doc_ids: list[int]) -> dict[int, list[float]]:
    if not doc_ids:
        return {}
    placeholders = ",".join("?" for _ in doc_ids)
    rows = conn.execute(
        f"""
        SELECT doctor_id, started_at, completed_at
        FROM appointments
        WHERE doctor_id IN ({placeholders})
          AND status = 'completed'
          AND started_at IS NOT NULL
          AND completed_at IS NOT NULL
        ORDER BY completed_at DESC
        """,
        doc_ids,
    ).fetchall()
    by_doc: dict[int, list[float]] = {}
    for row in rows:
        bucket = by_doc.setdefault(row["doctor_id"], [])
        if len(bucket) >= 5:
            continue
        try:
            mins = (
                datetime.fromisoformat(row["completed_at"]) - datetime.fromisoformat(row["started_at"])
            ).total_seconds() / 60.0
            if 2.0 <= mins <= 45.0:
                bucket.append(mins)
        except ValueError:
            continue
    return by_doc


def flag_or_refund_appointment(conn: sqlite3.Connection, apt_row: sqlite3.Row) -> str:
    """Flag or refund a cancelled paid appointment and sync the payments table."""
    if apt_row["payment_status"] != "paid":
        return apt_row["payment_status"]
    amount_paise = int(round((apt_row["advance_paid"] or 0.0) * 100))
    refund_result = attempt_gateway_refund(
        apt_row["payment_id"],
        amount_paise,
        apt_row["payment_gateway"] or "razorpay_sandbox",
    )
    new_status = refund_result["status"]
    conn.execute(
        "UPDATE appointments SET status = 'cancelled', payment_status = ? WHERE id = ?",
        (new_status, apt_row["id"]),
    )
    conn.execute(
        """
        UPDATE payments
        SET status = ?, refund_id = COALESCE(?, refund_id)
        WHERE appointment_id = ?
        """,
        (new_status, refund_result["refund_id"], apt_row["id"]),
    )
    return new_status


@router.get("/doctors")
def list_doctors(
    target_date: Optional[str] = Query(default=None, description="YYYY-MM-DD"),
    city: Optional[str] = Query(default=None, description="Filter by Indian city or 'All'"),
    search: Optional[str] = Query(default=None, description="Filter by doctor name, specialty, or city"),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    """Return doctors using batched aggregate queries (no N+1 loop)."""
    query_date = target_date or date.today().isoformat()
    parse_iso_date(query_date)

    with db_session() as conn:
        total_doctors_india = conn.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'doctor'"
        ).fetchone()[0]

        where_sql = " WHERE role = 'doctor'"
        params: list = []
        if city and city.strip().lower() != "all":
            where_sql += " AND LOWER(city) = LOWER(?)"
            params.append(city.strip())
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            where_sql += " AND (full_name LIKE ? OR specialty LIKE ? OR city LIKE ?)"
            params.extend([pattern, pattern, pattern])

        total_matched = conn.execute(f"SELECT COUNT(*) FROM users{where_sql}", params).fetchone()[0]
        doc_rows = conn.execute(
            f"""
            SELECT id, unique_code, full_name, email, phone, specialty, city
            FROM users{where_sql}
            ORDER BY city ASC, id ASC
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        ).fetchall()

        doc_ids = [d["id"] for d in doc_rows]
        avail_map: dict[int, dict] = {}
        stats_map: dict[int, dict] = {}
        serving_map: dict[int, str] = {}
        duration_map: dict[int, list[float]] = {}

        if doc_ids:
            placeholders = ",".join("?" for _ in doc_ids)

            # 1) Batched availability (exact date overrides latest previous date)
            latest_avails = conn.execute(
                f"""
                SELECT da.*
                FROM doctor_availability da
                JOIN (
                    SELECT doctor_id, MAX(date) AS max_date
                    FROM doctor_availability
                    WHERE doctor_id IN ({placeholders})
                    GROUP BY doctor_id
                ) m ON m.doctor_id = da.doctor_id AND m.max_date = da.date
                """,
                doc_ids,
            ).fetchall()
            for r in latest_avails:
                avail_map[r["doctor_id"]] = {**dict(r), "date": query_date, "is_open": 1}

            exact_avails = conn.execute(
                f"SELECT * FROM doctor_availability WHERE date = ? AND doctor_id IN ({placeholders})",
                [query_date, *doc_ids],
            ).fetchall()
            for r in exact_avails:
                avail_map[r["doctor_id"]] = dict(r)

            # 2) Batched booking & waiting counts
            agg_rows = conn.execute(
                f"""
                SELECT
                    doctor_id,
                    SUM(CASE WHEN booking_type = 'normal' AND status != 'cancelled' THEN 1 ELSE 0 END) AS normal_booked,
                    SUM(CASE WHEN booking_type = 'emergency' AND status != 'cancelled' THEN 1 ELSE 0 END) AS emergency_booked,
                    SUM(CASE WHEN status IN ('booked', 'waiting', 'on_hold') THEN 1 ELSE 0 END) AS waiting_count
                FROM appointments
                WHERE date = ? AND doctor_id IN ({placeholders})
                GROUP BY doctor_id
                """,
                [query_date, *doc_ids],
            ).fetchall()
            for r in agg_rows:
                stats_map[r["doctor_id"]] = dict(r)

            # 3) Batched now-serving token
            serving_rows = conn.execute(
                f"""
                SELECT doctor_id, token_number
                FROM appointments
                WHERE date = ? AND status = 'in_consultation' AND doctor_id IN ({placeholders})
                ORDER BY queue_position ASC, id ASC
                """,
                [query_date, *doc_ids],
            ).fetchall()
            for r in serving_rows:
                serving_map.setdefault(r["doctor_id"], r["token_number"])

            # 4) Batched recent durations for rolling average
            duration_map = _batch_rolling_avgs(conn, doc_ids)

    doctors = []
    for doc in doc_rows:
        did = doc["id"]
        avail = avail_map.get(did, DEFAULT_AVAILABILITY)
        agg = stats_map.get(did, {})
        normal_booked = agg.get("normal_booked") or 0
        emergency_booked = agg.get("emergency_booked") or 0
        waiting_count = agg.get("waiting_count") or 0
        durs = duration_map.get(did, [])
        rolling_avg = max(3, round(sum(durs) / len(durs))) if durs else avail["avg_consult_mins"]
        slots_remaining = max(0, avail["max_patients"] - normal_booked) if avail["is_open"] else 0
        emergency_remaining = max(0, avail["emergency_slots"] - emergency_booked) if avail["is_open"] else 0

        doctors.append(
            {
                "id": did,
                "unique_code": doc["unique_code"],
                "full_name": doc["full_name"],
                "email": doc["email"],
                "phone": doc["phone"],
                "specialty": doc["specialty"],
                "city": doc["city"],
                "date": query_date,
                "available_until": avail["available_until"],
                "max_patients": avail["max_patients"],
                "avg_consult_mins": rolling_avg,
                "configured_consult_mins": avail["avg_consult_mins"],
                "advance_fee": avail["advance_fee"],
                "emergency_slots": avail["emergency_slots"],
                "emergency_booked_count": emergency_booked,
                "emergency_slots_remaining": emergency_remaining,
                "emergency_fee": avail["emergency_fee"],
                "is_open": avail["is_open"],
                "booked_count": normal_booked,
                "total_booked_count": normal_booked + emergency_booked,
                "active_queue_count": waiting_count,
                "slots_remaining": slots_remaining,
                "estimated_wait_mins": waiting_count * rolling_avg,
                "now_serving_token": serving_map.get(did),
            }
        )

    return {
        "date": query_date,
        "city": city or "All",
        "total_doctors_india": total_doctors_india,
        "total_matched": total_matched,
        "limit": limit,
        "offset": offset,
        "doctors": doctors,
    }


@router.put("/doctor/availability")
def update_doctor_availability(
    payload: AvailabilityUpdateRequest,
    request: Request,
    doctor: dict = Depends(require_role("doctor")),
):
    """Set or update the logged-in doctor's normal and emergency slot capacities & fees."""
    target_date = payload.date or date.today().isoformat()
    parse_iso_date(target_date)
    available_until = validate_hhmm(payload.available_until, "Available until time")

    if payload.emergency_slots > 0 and payload.emergency_fee <= payload.advance_fee:
        raise HTTPException(
            status_code=400,
            detail="Emergency slot fee must be higher than the regular advance booking fee",
        )

    request_id = getattr(request.state, "request_id", None)
    with db_session(immediate=True) as conn:
        normal_booked = conn.execute(
            """
            SELECT COUNT(*) FROM appointments
            WHERE doctor_id = ? AND date = ? AND booking_type = 'normal' AND status != 'cancelled'
            """,
            (doctor["id"], target_date),
        ).fetchone()[0]
        emergency_booked = conn.execute(
            """
            SELECT COUNT(*) FROM appointments
            WHERE doctor_id = ? AND date = ? AND booking_type = 'emergency' AND status != 'cancelled'
            """,
            (doctor["id"], target_date),
        ).fetchone()[0]
        if payload.max_patients < normal_booked:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot set normal limit below already booked count ({normal_booked})",
            )
        if payload.emergency_slots < emergency_booked:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot set emergency slots below already booked count ({emergency_booked})",
            )

        conn.execute(
            """
            INSERT INTO doctor_availability
                (doctor_id, date, available_until, max_patients, avg_consult_mins, advance_fee, emergency_slots, emergency_fee, is_open)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (doctor_id, date) DO UPDATE SET
                available_until = excluded.available_until,
                max_patients = excluded.max_patients,
                avg_consult_mins = excluded.avg_consult_mins,
                advance_fee = excluded.advance_fee,
                emergency_slots = excluded.emergency_slots,
                emergency_fee = excluded.emergency_fee,
                is_open = excluded.is_open
            """,
            (
                doctor["id"],
                target_date,
                available_until,
                payload.max_patients,
                payload.avg_consult_mins,
                payload.advance_fee,
                payload.emergency_slots,
                payload.emergency_fee,
                1 if payload.is_open else 0,
            ),
        )
        log_audit_event(
            conn,
            actor_user_id=doctor["id"],
            actor_role="doctor",
            action="doctor.availability_updated",
            resource_type="doctor_availability",
            resource_id=f"{doctor['unique_code']}:{target_date}",
            details={
                "available_until": available_until,
                "max_patients": payload.max_patients,
                "emergency_slots": payload.emergency_slots,
                "is_open": payload.is_open,
            },
            request_id=request_id,
        )

    return {"message": "Availability and emergency slots updated", "date": target_date}


@router.post("/doctor/close-day")
def close_doctor_day(
    request: Request,
    target_date: Optional[str] = Query(default=None),
    doctor: dict = Depends(require_role("doctor")),
):
    """Close bookings for the day and mark/refund unserved paid bookings."""
    close_date = target_date or date.today().isoformat()
    parse_iso_date(close_date)
    request_id = getattr(request.state, "request_id", None)

    with db_session(immediate=True) as conn:
        avail = get_or_default_availability(conn, doctor["id"], close_date) or DEFAULT_AVAILABILITY
        conn.execute(
            """
            INSERT INTO doctor_availability
                (doctor_id, date, available_until, max_patients, avg_consult_mins, advance_fee, emergency_slots, emergency_fee, is_open)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
            ON CONFLICT (doctor_id, date) DO UPDATE SET is_open = 0
            """,
            (
                doctor["id"],
                close_date,
                avail["available_until"],
                avail["max_patients"],
                avail["avg_consult_mins"],
                avail["advance_fee"],
                avail["emergency_slots"],
                avail["emergency_fee"],
            ),
        )
        to_cancel = conn.execute(
            """
            SELECT * FROM appointments
            WHERE doctor_id = ?
              AND date = ?
              AND status IN ('booked', 'waiting', 'on_hold')
            """,
            (doctor["id"], close_date),
        ).fetchall()
        for apt_row in to_cancel:
            if apt_row["payment_status"] == "paid":
                flag_or_refund_appointment(conn, apt_row)
            else:
                conn.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", (apt_row["id"],))

        affected = len(to_cancel)
        log_audit_event(
            conn,
            actor_user_id=doctor["id"],
            actor_role="doctor",
            action="doctor.day_closed",
            resource_type="doctor_availability",
            resource_id=f"{doctor['unique_code']}:{close_date}",
            details={"refund_flagged_count": affected},
            request_id=request_id,
        )

    return {
        "message": "Day closed. Unserved paid appointments flagged for advance refund/free reschedule.",
        "refund_flagged_count": affected,
    }


@router.get("/doctor/queue")
def get_doctor_queue(
    target_date: Optional[str] = Query(default=None),
    doctor: dict = Depends(require_role("doctor")),
):
    """Return KPIs and ordered queue (emergency priority first) for the logged-in doctor."""
    query_date = target_date or date.today().isoformat()
    parse_iso_date(query_date)

    with db_session() as conn:
        avail = get_or_default_availability(conn, doctor["id"], query_date)
        rows = conn.execute(
            """
            SELECT
                a.id, a.patient_id, a.date, a.slot_time, a.booking_type, a.advance_paid, a.payment_status,
                a.token_number, a.queue_position, a.is_priority, a.status, a.started_at, a.completed_at,
                u.full_name AS patient_name, u.unique_code AS patient_code, u.phone AS patient_phone,
                u.allergies AS profile_allergies,
                i.symptoms, i.duration, i.known_allergies, i.vitals_note,
                p.id AS prescription_id
            FROM appointments a
            JOIN users u ON u.id = a.patient_id
            LEFT JOIN intake_forms i ON i.appointment_id = a.id
            LEFT JOIN prescriptions p ON p.appointment_id = a.id
            WHERE a.doctor_id = ? AND a.date = ?
            ORDER BY
                CASE a.status
                    WHEN 'in_consultation' THEN 0
                    WHEN 'waiting' THEN 1
                    WHEN 'booked' THEN 1
                    WHEN 'on_hold' THEN 2
                    WHEN 'completed' THEN 3
                    ELSE 4
                END,
                a.is_priority DESC,
                a.queue_position ASC,
                a.id ASC
            """,
            (doctor["id"], query_date),
        ).fetchall()

        rolling_avg = compute_rolling_avg_consult_mins(
            conn, doctor["id"], avail["avg_consult_mins"] if avail else 10
        )

    items = [dict(r) for r in rows]
    normal_booked = sum(1 for x in items if x["status"] != "cancelled" and x["booking_type"] == "normal")
    emergency_booked = sum(1 for x in items if x["status"] != "cancelled" and x["booking_type"] == "emergency")
    waiting_count = sum(1 for x in items if x["status"] in ("booked", "waiting", "on_hold"))
    in_consult_count = sum(1 for x in items if x["status"] == "in_consultation")
    completed_count = sum(1 for x in items if x["status"] == "completed")

    return {
        "date": query_date,
        "availability": avail,
        "stats": {
            "booked_count": normal_booked + emergency_booked,
            "normal_booked_count": normal_booked,
            "emergency_booked_count": emergency_booked,
            "waiting_count": waiting_count,
            "in_consultation_count": in_consult_count,
            "completed_count": completed_count,
            "rolling_avg_mins": rolling_avg,
        },
        "queue": items,
    }


@router.post("/doctor/queue/{appointment_id}/action")
def doctor_queue_action(
    appointment_id: int,
    payload: QueueActionRequest,
    request: Request,
    doctor: dict = Depends(require_role("doctor")),
):
    """Advance queue using explicit legal transitions; 'hold' preserves is_priority."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    request_id = getattr(request.state, "request_id", None)

    with db_session(immediate=True) as conn:
        apt = conn.execute(
            "SELECT * FROM appointments WHERE id = ? AND doctor_id = ?",
            (appointment_id, doctor["id"]),
        ).fetchone()
        if not apt:
            raise HTTPException(status_code=404, detail="Appointment not found for this doctor")

        action = payload.action
        if not is_legal_queue_transition(apt["status"], action):
            raise HTTPException(
                status_code=400,
                detail=f"Cannot perform '{action}' on an appointment in '{apt['status']}' state",
            )

        if action == "start":
            active = conn.execute(
                """
                SELECT id, token_number FROM appointments
                WHERE doctor_id = ? AND date = ? AND status = 'in_consultation' AND id != ?
                """,
                (doctor["id"], apt["date"], appointment_id),
            ).fetchone()
            if active:
                raise HTTPException(
                    status_code=400,
                    detail=f"Token {active['token_number']} is currently in consultation. Complete or hold them first.",
                )
            conn.execute(
                "UPDATE appointments SET status = 'in_consultation', started_at = COALESCE(started_at, ?) WHERE id = ?",
                (now_iso, appointment_id),
            )

        elif action == "hold":
            # Move 2 slots back while preserving the patient's priority flag (e.g., emergency slots)
            new_pos = apt["queue_position"] + 2
            conn.execute(
                "UPDATE appointments SET status = 'on_hold', queue_position = ? WHERE id = ?",
                (new_pos, appointment_id),
            )

        elif action == "priority":
            min_pos_row = conn.execute(
                """
                SELECT COALESCE(MIN(queue_position), 1) AS min_pos
                FROM appointments
                WHERE doctor_id = ? AND date = ? AND status IN ('booked', 'waiting', 'on_hold')
                """,
                (doctor["id"], apt["date"]),
            ).fetchone()
            new_pos = min_pos_row["min_pos"] - 1
            conn.execute(
                "UPDATE appointments SET status = 'waiting', is_priority = 1, queue_position = ? WHERE id = ?",
                (new_pos, appointment_id),
            )

        elif action == "complete":
            conn.execute(
                """
                UPDATE appointments
                SET status = 'completed',
                    started_at = COALESCE(started_at, ?),
                    completed_at = ?
                WHERE id = ?
                """,
                (now_iso, now_iso, appointment_id),
            )

        elif action == "cancel":
            if apt["payment_status"] == "paid":
                flag_or_refund_appointment(conn, apt)
            else:
                conn.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", (appointment_id,))

        log_audit_event(
            conn,
            actor_user_id=doctor["id"],
            actor_role="doctor",
            action="queue.action",
            resource_type="appointment",
            resource_id=appointment_id,
            details={"token": apt["token_number"], "from_status": apt["status"], "action": action},
            request_id=request_id,
        )

    return {"message": f"Appointment {apt['token_number']} updated ({payload.action})"}


@router.get("/queue/live/{doctor_id}")
def get_live_queue_board(doctor_id: int, target_date: Optional[str] = Query(default=None)):
    """Privacy-safe public token queue board (exposes only token numbers, never patient names)."""
    query_date = target_date or date.today().isoformat()
    parse_iso_date(query_date)

    with db_session() as conn:
        avail = get_or_default_availability(conn, doctor_id, query_date)
        rolling_avg = compute_rolling_avg_consult_mins(
            conn, doctor_id, avail["avg_consult_mins"] if avail else 10
        )
        rows = conn.execute(
            """
            SELECT token_number, booking_type, status, is_priority, queue_position
            FROM appointments
            WHERE doctor_id = ? AND date = ?
              AND status IN ('in_consultation', 'booked', 'waiting', 'on_hold')
            ORDER BY
                CASE status WHEN 'in_consultation' THEN 0 WHEN 'on_hold' THEN 2 ELSE 1 END,
                is_priority DESC,
                queue_position ASC,
                id ASC
            """,
            (doctor_id, query_date),
        ).fetchall()

    tokens = [dict(r) for r in rows]
    now_serving = next((t["token_number"] for t in tokens if t["status"] == "in_consultation"), None)
    waiting_tokens = [t for t in tokens if t["status"] != "in_consultation"]
    return {
        "doctor_id": doctor_id,
        "date": query_date,
        "now_serving_token": now_serving,
        "waiting_count": len(waiting_tokens),
        "rolling_avg_mins": rolling_avg,
        "tokens": tokens,
    }
