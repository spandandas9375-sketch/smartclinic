"""Razorpay payment gateway, idempotent booking, and N+1-free patient appointments endpoints."""

from datetime import date, datetime
import sqlite3

from fastapi import APIRouter, Depends, Header, HTTPException, Request

from audit import log_audit_event
from auth import require_role
from config import PAYMENT_RATE_LIMIT
from database import db_session
from payments import (
    create_gateway_order,
    get_payment_config,
    issue_sandbox_payment,
    verify_payment_signature,
)
from rate_limit import check_rate_limit, get_client_ip
from routers.doctors import _batch_rolling_avgs, get_or_default_availability
from schemas import (
    BookAppointmentRequest,
    CreatePaymentOrderRequest,
    SandboxPayRequest,
    VerifyPaymentRequest,
    parse_iso_date,
    validate_hhmm,
)
from services import compute_rolling_avg_consult_mins

router = APIRouter(prefix="/api", tags=["payments", "appointments"])


def _resolve_idempotency_key(header_key: str | None, body_key: str | None) -> str | None:
    raw = (header_key or body_key or "").strip()
    return raw[:100] if raw else None


def _validate_booking_slot(
    conn: sqlite3.Connection,
    patient_id: int,
    doctor_id: int,
    target_date: str,
    slot_time: str,
    booking_type: str,
) -> tuple[dict, dict, float]:
    parsed_date = parse_iso_date(target_date)
    if parsed_date < date.today():
        raise HTTPException(status_code=400, detail="Cannot book an appointment in the past")
    clean_slot = validate_hhmm(slot_time, "Slot time")

    doctor = conn.execute(
        "SELECT id, unique_code, full_name, specialty, city FROM users WHERE id = ? AND role = 'doctor'",
        (doctor_id,),
    ).fetchone()
    if not doctor:
        raise HTTPException(status_code=404, detail="Selected doctor not found")

    duplicate = conn.execute(
        """
        SELECT token_number FROM appointments
        WHERE patient_id = ? AND doctor_id = ? AND date = ?
          AND status IN ('booked', 'waiting', 'in_consultation', 'on_hold')
        """,
        (patient_id, doctor_id, target_date),
    ).fetchone()
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail=f"You already have an active queue token ({duplicate['token_number']}) with this doctor on {target_date}",
        )

    avail = get_or_default_availability(conn, doctor_id, target_date)
    if not avail or avail["is_open"] == 0:
        raise HTTPException(status_code=400, detail="Doctor is not accepting bookings on this date")

    if clean_slot > avail["available_until"]:
        raise HTTPException(
            status_code=400,
            detail=f"Slot must be on or before doctor's closing time ({avail['available_until']})",
        )

    if booking_type == "emergency":
        emg_booked = conn.execute(
            """
            SELECT COUNT(*) FROM appointments
            WHERE doctor_id = ? AND date = ? AND booking_type = 'emergency' AND status != 'cancelled'
            """,
            (doctor_id, target_date),
        ).fetchone()[0]
        if emg_booked >= avail["emergency_slots"]:
            raise HTTPException(status_code=400, detail="All emergency slots for this doctor are booked")
        fee_charged = float(avail["emergency_fee"])
    else:
        normal_booked = conn.execute(
            """
            SELECT COUNT(*) FROM appointments
            WHERE doctor_id = ? AND date = ? AND booking_type = 'normal' AND status != 'cancelled'
            """,
            (doctor_id, target_date),
        ).fetchone()[0]
        if normal_booked >= avail["max_patients"]:
            raise HTTPException(
                status_code=400,
                detail="Regular daily slots are full. Try an Emergency Priority slot if urgent.",
            )
        fee_charged = float(avail["advance_fee"])

    return dict(doctor), avail, fee_charged


def _insert_appointment_with_intake(
    conn: sqlite3.Connection,
    patient_id: int,
    doctor: dict,
    avail: dict,
    target_date: str,
    slot_time: str,
    booking_type: str,
    fee_charged: float,
    payment_method: str,
    payment_gateway: str,
    payment_order_id: str | None,
    payment_id: str | None,
    symptoms: str,
    duration: str,
    known_allergies: str,
    vitals_note: str,
    idempotency_key: str | None = None,
) -> dict:
    if booking_type == "emergency":
        emg_seq = conn.execute(
            "SELECT COUNT(*) FROM appointments WHERE doctor_id = ? AND date = ? AND booking_type = 'emergency'",
            (doctor["id"], target_date),
        ).fetchone()[0]
        token_number = f"E-{emg_seq + 1:02d}"
        is_priority = 1
        max_emg_pos = conn.execute(
            """
            SELECT COALESCE(MAX(queue_position), 0) FROM appointments
            WHERE doctor_id = ? AND date = ? AND is_priority = 1 AND status != 'cancelled'
            """,
            (doctor["id"], target_date),
        ).fetchone()[0]
        queue_pos = max_emg_pos + 1
    else:
        normal_seq = conn.execute(
            "SELECT COUNT(*) FROM appointments WHERE doctor_id = ? AND date = ? AND booking_type = 'normal'",
            (doctor["id"], target_date),
        ).fetchone()[0]
        token_number = f"T-{normal_seq + 1:02d}"
        is_priority = 0
        max_pos = conn.execute(
            "SELECT COALESCE(MAX(queue_position), 0) FROM appointments WHERE doctor_id = ? AND date = ?",
            (doctor["id"], target_date),
        ).fetchone()[0]
        queue_pos = max_pos + 1

    cur = conn.execute(
        """
        INSERT INTO appointments
            (patient_id, doctor_id, date, slot_time, booking_type, advance_paid, payment_method,
             payment_gateway, payment_order_id, payment_id, payment_status, token_number,
             queue_position, is_priority, status, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, 'waiting', ?)
        """,
        (
            patient_id,
            doctor["id"],
            target_date,
            slot_time,
            booking_type,
            fee_charged,
            payment_method,
            payment_gateway,
            payment_order_id,
            payment_id,
            token_number,
            queue_pos,
            is_priority,
            idempotency_key,
        ),
    )
    apt_id = cur.lastrowid

    conn.execute(
        """
        INSERT INTO intake_forms (appointment_id, symptoms, duration, known_allergies, vitals_note)
        VALUES (?, ?, ?, ?, ?)
        """,
        (apt_id, symptoms.strip(), duration.strip(), known_allergies.strip(), vitals_note.strip()),
    )

    rolling_avg = compute_rolling_avg_consult_mins(conn, doctor["id"], avail["avg_consult_mins"])
    patients_ahead = conn.execute(
        """
        SELECT COUNT(*) FROM appointments
        WHERE doctor_id = ? AND date = ? AND id != ?
          AND (
              status = 'in_consultation'
              OR (
                  status IN ('booked', 'waiting', 'on_hold')
                  AND (
                      is_priority > ?
                      OR (is_priority = ? AND queue_position < ?)
                      OR (is_priority = ? AND queue_position = ? AND id < ?)
                  )
              )
          )
        """,
        (doctor["id"], target_date, apt_id, is_priority, is_priority, queue_pos, is_priority, queue_pos, apt_id),
    ).fetchone()[0]

    return {
        "appointment_id": apt_id,
        "token_number": token_number,
        "booking_type": booking_type,
        "doctor_name": doctor["full_name"],
        "doctor_city": doctor["city"],
        "date": target_date,
        "slot_time": slot_time,
        "advance_paid": fee_charged,
        "payment_order_id": payment_order_id,
        "payment_id": payment_id,
        "payment_gateway": payment_gateway,
        "estimated_wait_mins": patients_ahead * rolling_avg,
    }


@router.get("/payments/config")
def payment_gateway_config():
    """Return client-safe Razorpay configuration (live keys if configured, else sandbox mode)."""
    return get_payment_config()


@router.post("/payments/create-order")
def create_payment_order(
    payload: CreatePaymentOrderRequest,
    request: Request,
    idempotency_header: str | None = Header(default=None, alias="Idempotency-Key"),
    patient: dict = Depends(require_role("patient")),
):
    """Validate slot capacity and create an idempotent Razorpay or HMAC-signed sandbox order."""
    ip = get_client_ip(request)
    check_rate_limit(f"pay:order:{ip}:{patient['id']}", PAYMENT_RATE_LIMIT)

    clean_slot = validate_hhmm(payload.slot_time, "Slot time")
    idemp_key = _resolve_idempotency_key(idempotency_header, payload.idempotency_key)
    request_id = getattr(request.state, "request_id", None)

    with db_session(immediate=True) as conn:
        if idemp_key:
            existing = conn.execute(
                """
                SELECT p.*, d.full_name AS doctor_name, d.city AS doctor_city
                FROM payments p
                JOIN users d ON d.id = p.doctor_id
                WHERE p.patient_id = ? AND p.idempotency_key = ?
                """,
                (patient["id"], idemp_key),
            ).fetchone()
            if existing:
                return {
                    "requires_payment": existing["amount_paise"] > 0,
                    "order_id": existing["order_id"],
                    "gateway": existing["gateway"],
                    "is_live_keys": existing["gateway"] == "razorpay",
                    "key_id": get_payment_config()["key_id"] if existing["gateway"] == "razorpay" else None,
                    "amount_inr": existing["amount_inr"],
                    "amount_paise": existing["amount_paise"],
                    "currency": existing["currency"],
                    "doctor_name": existing["doctor_name"],
                    "doctor_city": existing["doctor_city"],
                    "idempotent_replay": True,
                }

        doctor, _avail, fee_inr = _validate_booking_slot(
            conn, patient["id"], payload.doctor_id, payload.date, clean_slot, payload.booking_type
        )
        amount_paise = int(round(fee_inr * 100))
        if amount_paise <= 0:
            return {
                "requires_payment": False,
                "amount_inr": 0.0,
                "amount_paise": 0,
                "currency": "INR",
                "doctor_name": doctor["full_name"],
                "doctor_city": doctor["city"],
            }

        receipt = f"sc_{patient['id']}_{int(datetime.now().timestamp())}"
        order = create_gateway_order(
            amount_paise=amount_paise,
            receipt=receipt,
            notes={
                "patient_code": patient["unique_code"],
                "doctor_code": doctor["unique_code"],
                "booking_type": payload.booking_type,
                "date": payload.date,
            },
        )
        conn.execute(
            """
            INSERT INTO payments
                (order_id, patient_id, doctor_id, appointment_date, slot_time, booking_type,
                 amount_inr, amount_paise, currency, gateway, status, idempotency_key)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?)
            """,
            (
                order["order_id"],
                patient["id"],
                payload.doctor_id,
                payload.date,
                clean_slot,
                payload.booking_type,
                fee_inr,
                order["amount_paise"],
                order["currency"],
                order["gateway"],
                idemp_key,
            ),
        )
        log_audit_event(
            conn,
            actor_user_id=patient["id"],
            actor_role="patient",
            action="payment.order_created",
            resource_type="payment",
            resource_id=order["order_id"],
            details={"amount_inr": fee_inr, "gateway": order["gateway"], "doctor_id": payload.doctor_id},
            request_id=request_id,
        )

    return {
        "requires_payment": True,
        "order_id": order["order_id"],
        "gateway": order["gateway"],
        "is_live_keys": order["gateway"] == "razorpay",
        "key_id": order["key_id"],
        "amount_inr": fee_inr,
        "amount_paise": order["amount_paise"],
        "currency": order["currency"],
        "doctor_name": doctor["full_name"],
        "doctor_city": doctor["city"],
    }


@router.post("/payments/sandbox-pay")
def complete_sandbox_payment(
    payload: SandboxPayRequest,
    patient: dict = Depends(require_role("patient")),
):
    """Issue a signed test payment for a sandbox order (disabled for live Razorpay orders)."""
    with db_session() as conn:
        pay_row = conn.execute(
            "SELECT * FROM payments WHERE order_id = ? AND patient_id = ?",
            (payload.order_id, patient["id"]),
        ).fetchone()
        if not pay_row:
            raise HTTPException(status_code=404, detail="Payment order not found")
        if pay_row["gateway"] != "razorpay_sandbox":
            raise HTTPException(status_code=400, detail="Use live Razorpay Checkout for this order")
        if pay_row["status"] != "created":
            raise HTTPException(status_code=409, detail="Payment order has already been processed")

        signed = issue_sandbox_payment(pay_row["order_id"])
        conn.execute("UPDATE payments SET method = ? WHERE id = ?", (payload.method, pay_row["id"]))

    return {**signed, "method": payload.method}


@router.post("/payments/verify")
def verify_payment_and_book(
    payload: VerifyPaymentRequest,
    request: Request,
    patient: dict = Depends(require_role("patient")),
):
    """Verify Razorpay/Sandbox HMAC-SHA256 signature and confirm the appointment & queue token."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    request_id = getattr(request.state, "request_id", None)
    sig_failed = False
    booking = None

    with db_session(immediate=True) as conn:
        pay_row = conn.execute(
            "SELECT * FROM payments WHERE order_id = ? AND patient_id = ?",
            (payload.razorpay_order_id, patient["id"]),
        ).fetchone()
        if not pay_row:
            raise HTTPException(status_code=404, detail="Payment order not found")
        if pay_row["status"] != "created":
            raise HTTPException(status_code=409, detail="This payment order has already been verified")

        if not verify_payment_signature(
            payload.razorpay_order_id,
            payload.razorpay_payment_id,
            payload.razorpay_signature,
            pay_row["gateway"],
        ):
            conn.execute("UPDATE payments SET status = 'failed' WHERE id = ?", (pay_row["id"],))
            log_audit_event(
                conn,
                actor_user_id=patient["id"],
                actor_role="patient",
                action="payment.failed",
                resource_type="payment",
                resource_id=pay_row["order_id"],
                details={"reason": "signature_mismatch"},
                request_id=request_id,
            )
            sig_failed = True
        else:
            doctor, avail, fee_charged = _validate_booking_slot(
                conn,
                patient["id"],
                pay_row["doctor_id"],
                pay_row["appointment_date"],
                pay_row["slot_time"],
                pay_row["booking_type"],
            )

            booking = _insert_appointment_with_intake(
                conn=conn,
                patient_id=patient["id"],
                doctor=doctor,
                avail=avail,
                target_date=pay_row["appointment_date"],
                slot_time=pay_row["slot_time"],
                booking_type=pay_row["booking_type"],
                fee_charged=fee_charged,
                payment_method=payload.method or pay_row["method"],
                payment_gateway=pay_row["gateway"],
                payment_order_id=pay_row["order_id"],
                payment_id=payload.razorpay_payment_id,
                symptoms=payload.symptoms,
                duration=payload.duration,
                known_allergies=payload.known_allergies,
                vitals_note=payload.vitals_note,
            )

            conn.execute(
                """
                UPDATE payments
                SET payment_id = ?,
                    signature = ?,
                    method = ?,
                    appointment_id = ?,
                    status = 'paid',
                    verified_at = ?
                WHERE id = ?
                """,
                (
                    payload.razorpay_payment_id,
                    payload.razorpay_signature,
                    payload.method or pay_row["method"],
                    booking["appointment_id"],
                    now_iso,
                    pay_row["id"],
                ),
            )
            log_audit_event(
                conn,
                actor_user_id=patient["id"],
                actor_role="patient",
                action="payment.verified",
                resource_type="appointment",
                resource_id=booking["appointment_id"],
                details={
                    "order_id": pay_row["order_id"],
                    "payment_id": payload.razorpay_payment_id,
                    "token": booking["token_number"],
                },
                request_id=request_id,
            )

    if sig_failed:
        raise HTTPException(status_code=400, detail="Invalid payment signature verification failed")

    return {**booking, "message": "Payment verified and queue token issued"}


@router.get("/payments/my")
def get_my_payments(patient: dict = Depends(require_role("patient"))):
    """Return payment history and receipt metadata for the logged-in patient."""
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT p.id, p.order_id, p.payment_id, p.appointment_id, p.appointment_date, p.slot_time,
                   p.booking_type, p.amount_inr, p.currency, p.gateway, p.method, p.status, p.refund_id,
                   p.created_at, p.verified_at,
                   d.full_name AS doctor_name, d.city AS doctor_city,
                   a.token_number
            FROM payments p
            JOIN users d ON d.id = p.doctor_id
            LEFT JOIN appointments a ON a.id = p.appointment_id
            WHERE p.patient_id = ?
            ORDER BY p.id DESC
            """,
            (patient["id"],),
        ).fetchall()
    return {"payments": [dict(r) for r in rows]}


@router.post("/appointments/book")
def book_appointment(
    payload: BookAppointmentRequest,
    request: Request,
    idempotency_header: str | None = Header(default=None, alias="Idempotency-Key"),
    patient: dict = Depends(require_role("patient")),
):
    """Book a free slot directly (with idempotency key support), or require a verified Razorpay order."""
    clean_slot = validate_hhmm(payload.slot_time, "Slot time")
    idemp_key = _resolve_idempotency_key(idempotency_header, payload.idempotency_key)
    request_id = getattr(request.state, "request_id", None)

    with db_session(immediate=True) as conn:
        if idemp_key:
            existing = conn.execute(
                """
                SELECT a.*, d.full_name AS doctor_name, d.city AS doctor_city
                FROM appointments a
                JOIN users d ON d.id = a.doctor_id
                WHERE a.patient_id = ? AND a.idempotency_key = ?
                """,
                (patient["id"], idemp_key),
            ).fetchone()
            if existing:
                return {
                    "appointment_id": existing["id"],
                    "token_number": existing["token_number"],
                    "booking_type": existing["booking_type"],
                    "doctor_name": existing["doctor_name"],
                    "doctor_city": existing["doctor_city"],
                    "date": existing["date"],
                    "slot_time": existing["slot_time"],
                    "advance_paid": existing["advance_paid"],
                    "payment_order_id": existing["payment_order_id"],
                    "payment_id": existing["payment_id"],
                    "payment_gateway": existing["payment_gateway"],
                    "estimated_wait_mins": 0,
                    "idempotent_replay": True,
                }

        doctor, avail, fee_charged = _validate_booking_slot(
            conn, patient["id"], payload.doctor_id, payload.date, clean_slot, payload.booking_type
        )

        if fee_charged > 0:
            if not payload.payment_order_id:
                raise HTTPException(
                    status_code=402,
                    detail="Payment required. Call POST /api/payments/create-order and verify via /api/payments/verify first.",
                )
            pay_row = conn.execute(
                "SELECT * FROM payments WHERE order_id = ? AND patient_id = ? AND status = 'paid' AND appointment_id IS NULL",
                (payload.payment_order_id, patient["id"]),
            ).fetchone()
            if not pay_row:
                raise HTTPException(status_code=402, detail="Verified unused payment order not found")
            gateway = pay_row["gateway"]
            order_id = pay_row["order_id"]
            payment_id = pay_row["payment_id"]
        else:
            gateway = "free"
            order_id = None
            payment_id = None

        booking = _insert_appointment_with_intake(
            conn=conn,
            patient_id=patient["id"],
            doctor=doctor,
            avail=avail,
            target_date=payload.date,
            slot_time=clean_slot,
            booking_type=payload.booking_type,
            fee_charged=fee_charged,
            payment_method=payload.payment_method,
            payment_gateway=gateway,
            payment_order_id=order_id,
            payment_id=payment_id,
            symptoms=payload.symptoms,
            duration=payload.duration,
            known_allergies=payload.known_allergies,
            vitals_note=payload.vitals_note,
            idempotency_key=idemp_key,
        )
        if order_id:
            conn.execute(
                "UPDATE payments SET appointment_id = ? WHERE order_id = ?",
                (booking["appointment_id"], order_id),
            )
        log_audit_event(
            conn,
            actor_user_id=patient["id"],
            actor_role="patient",
            action="appointment.booked",
            resource_type="appointment",
            resource_id=booking["appointment_id"],
            details={"token": booking["token_number"], "booking_type": payload.booking_type},
            request_id=request_id,
        )
    return booking


@router.get("/appointments/my")
def get_my_appointments(patient: dict = Depends(require_role("patient"))):
    """Return the logged-in patient's appointments with batched live queue ETA (no N+1 loop)."""
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT
                a.*,
                d.full_name AS doctor_name,
                d.unique_code AS doctor_code,
                d.specialty AS doctor_specialty,
                d.city AS doctor_city,
                i.symptoms, i.duration, i.known_allergies, i.vitals_note,
                p.id AS prescription_id
            FROM appointments a
            JOIN users d ON d.id = a.doctor_id
            LEFT JOIN intake_forms i ON i.appointment_id = a.id
            LEFT JOIN prescriptions p ON p.appointment_id = a.id
            WHERE a.patient_id = ?
            ORDER BY a.date DESC, a.id DESC
            """,
            (patient["id"],),
        ).fetchall()

        items = [dict(r) for r in rows]
        if not items:
            return {"appointments": []}

        doc_ids = sorted({x["doctor_id"] for x in items})
        dates = sorted({x["date"] for x in items})
        d_placeholders = ",".join("?" for _ in doc_ids)
        dt_placeholders = ",".join("?" for _ in dates)

        # Batch availability defaults
        avail_map: dict[tuple[int, str], int] = {}
        latest_cfg: dict[int, int] = {}
        for r in conn.execute(
            f"""
            SELECT da.doctor_id, da.avg_consult_mins
            FROM doctor_availability da
            JOIN (
                SELECT doctor_id, MAX(date) AS max_date
                FROM doctor_availability WHERE doctor_id IN ({d_placeholders})
                GROUP BY doctor_id
            ) m ON m.doctor_id = da.doctor_id AND m.max_date = da.date
            """,
            doc_ids,
        ).fetchall():
            latest_cfg[r["doctor_id"]] = r["avg_consult_mins"]
        for r in conn.execute(
            f"SELECT doctor_id, date, avg_consult_mins FROM doctor_availability WHERE doctor_id IN ({d_placeholders}) AND date IN ({dt_placeholders})",
            [*doc_ids, *dates],
        ).fetchall():
            avail_map[(r["doctor_id"], r["date"])] = r["avg_consult_mins"]

        duration_map = _batch_rolling_avgs(conn, doc_ids)

        # Batch all active queue rows for relevant (doctor, date) pairs
        queue_by_doc_date: dict[tuple[int, str], list[dict]] = {}
        serving_map: dict[tuple[int, str], str] = {}
        for qrow in conn.execute(
            f"""
            SELECT id, doctor_id, date, token_number, status, is_priority, queue_position
            FROM appointments
            WHERE doctor_id IN ({d_placeholders})
              AND date IN ({dt_placeholders})
              AND status IN ('in_consultation', 'booked', 'waiting', 'on_hold')
            ORDER BY queue_position ASC, id ASC
            """,
            [*doc_ids, *dates],
        ).fetchall():
            key = (qrow["doctor_id"], qrow["date"])
            qdict = dict(qrow)
            queue_by_doc_date.setdefault(key, []).append(qdict)
            if qdict["status"] == "in_consultation" and key not in serving_map:
                serving_map[key] = qdict["token_number"]

    for item in items:
        key = (item["doctor_id"], item["date"])
        default_avg = avail_map.get(key, latest_cfg.get(item["doctor_id"], 10))
        durs = duration_map.get(item["doctor_id"], [])
        rolling_avg = max(3, round(sum(durs) / len(durs))) if durs else default_avg

        if item["status"] in ("booked", "waiting", "on_hold"):
            peers = queue_by_doc_date.get(key, [])
            patients_ahead = sum(
                1
                for p in peers
                if p["id"] != item["id"]
                and (
                    p["status"] == "in_consultation"
                    or (
                        p["is_priority"] > item["is_priority"]
                        or (p["is_priority"] == item["is_priority"] and p["queue_position"] < item["queue_position"])
                        or (
                            p["is_priority"] == item["is_priority"]
                            and p["queue_position"] == item["queue_position"]
                            and p["id"] < item["id"]
                        )
                    )
                )
            )
            eta_mins = patients_ahead * rolling_avg
        else:
            patients_ahead = 0
            eta_mins = 0

        item["now_serving_token"] = serving_map.get(key)
        item["patients_ahead"] = patients_ahead
        item["estimated_wait_mins"] = eta_mins
        item["rolling_avg_mins"] = rolling_avg

    return {"appointments": items}
