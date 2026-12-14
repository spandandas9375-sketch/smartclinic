"""Authentication, profile city persistence, rate limiting, and DPDP data rights endpoints."""

from datetime import date, datetime
import json

from fastapi import APIRouter, Depends, HTTPException, Request

from audit import log_audit_event
from auth import create_access_token, get_current_user
from cities import INDIAN_CITIES
from config import LOGIN_RATE_LIMIT, PRIVACY_NOTICE_VERSION, REGISTER_RATE_LIMIT
from database import DUMMY_PASSWORD_HASH, db_session, generate_unique_code, hash_password, verify_password
from rate_limit import check_rate_limit, get_client_ip
from schemas import (
    DeleteAccountRequest,
    LoginRequest,
    RegisterRequest,
    UpdateCityRequest,
    normalize_city,
    validate_email,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_user(row) -> dict:
    return {
        "id": row["id"],
        "unique_code": row["unique_code"],
        "full_name": row["full_name"],
        "email": row["email"],
        "phone": row["phone"],
        "role": row["role"],
        "specialty": row["specialty"],
        "city": row["city"],
        "allergies": row["allergies"],
        "consent_given_at": row["consent_given_at"],
        "privacy_notice_version": row["privacy_notice_version"],
    }


def _create_owned_store_for_pharmacy(conn, owner_user_id: int, full_name: str, city: str) -> int:
    """Create a starter owned medical store for a newly registered pharmacy account."""
    city_obj = next((c for c in INDIAN_CITIES if c["name"] == city), INDIAN_CITIES[0])
    base_name = full_name.strip()
    store_name = base_name
    suffix = 2
    while conn.execute("SELECT 1 FROM medical_stores WHERE LOWER(name) = LOWER(?)", (store_name,)).fetchone():
        store_name = f"{base_name} ({suffix})"
        suffix += 1

    cur = conn.execute(
        """
        INSERT INTO medical_stores (owner_user_id, name, city, address, latitude, longitude, open_until, rating)
        VALUES (?, ?, ?, ?, ?, ?, '22:00', 4.5)
        """,
        (
            owner_user_id,
            store_name,
            city,
            f"{city_obj['areas'][0]['label']}, {city}, {city_obj['state']}",
            city_obj["latitude"],
            city_obj["longitude"],
        ),
    )
    store_id = cur.lastrowid

    meds = conn.execute("SELECT id, approx_price FROM medicines").fetchall()
    conn.executemany(
        """
        INSERT INTO store_inventory (store_id, medicine_id, in_stock, price, stock_qty)
        VALUES (?, ?, 1, ?, 20)
        """,
        [(store_id, m["id"], m["approx_price"]) for m in meds],
    )
    return store_id


@router.post("/register", status_code=201)
def register_user(payload: RegisterRequest, request: Request):
    """Register a patient, doctor, or pharmacy account with explicit DPDP privacy consent."""
    ip = get_client_ip(request)
    check_rate_limit(f"register:ip:{ip}", REGISTER_RATE_LIMIT)

    clean_email = validate_email(payload.email)
    canonical_city = normalize_city(payload.city, allow_all=(payload.role == "patient"))
    if payload.role == "doctor" and not (payload.specialty and payload.specialty.strip()):
        raise HTTPException(status_code=400, detail="Doctor specialty is required")
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=400,
            detail="Please accept the SmartClinic Privacy Notice (DPDP Act 2023) to create an account.",
        )

    now_iso = datetime.now().isoformat(timespec="seconds")
    request_id = getattr(request.state, "request_id", None)

    with db_session(immediate=True) as conn:
        existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (clean_email,)).fetchone()
        if existing:
            raise HTTPException(status_code=400, detail="An account with this email already exists")

        unique_code = generate_unique_code(conn, payload.role)
        cur = conn.execute(
            """
            INSERT INTO users (
                unique_code, full_name, email, phone, password_hash, role, specialty, city,
                allergies, consent_given_at, privacy_notice_version
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                unique_code,
                payload.full_name.strip(),
                clean_email,
                payload.phone.strip(),
                hash_password(payload.password),
                payload.role,
                payload.specialty.strip() if payload.specialty else None,
                canonical_city,
                payload.allergies.strip(),
                now_iso,
                PRIVACY_NOTICE_VERSION,
            ),
        )
        user_id = cur.lastrowid

        if payload.role == "doctor":
            conn.execute(
                """
                INSERT INTO doctor_availability
                    (doctor_id, date, available_until, max_patients, avg_consult_mins, advance_fee, emergency_slots, emergency_fee, is_open)
                VALUES (?, ?, '20:30', 20, 10, 150.0, 3, 350.0, 1)
                """,
                (user_id, date.today().isoformat()),
            )
        elif payload.role == "pharmacy":
            _create_owned_store_for_pharmacy(conn, user_id, payload.full_name, canonical_city)

        log_audit_event(
            conn,
            actor_user_id=user_id,
            actor_role=payload.role,
            action="auth.register",
            resource_type="user",
            resource_id=unique_code,
            details={"city": canonical_city, "consent_version": PRIVACY_NOTICE_VERSION},
            request_id=request_id,
        )

        user_row = conn.execute(
            """
            SELECT id, unique_code, full_name, email, phone, role, specialty, city, allergies,
                   consent_given_at, privacy_notice_version
            FROM users WHERE id = ?
            """,
            (user_id,),
        ).fetchone()
        user = _serialize_user(user_row)

    token = create_access_token(user["id"], user["role"], user["unique_code"], user["email"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/login")
def login_user(payload: LoginRequest, request: Request):
    """Authenticate any user using Unique ID/email + password with uniform anti-enumeration errors."""
    raw_identifier = (payload.identifier or payload.email or "").strip().lower()
    if not raw_identifier:
        raise HTTPException(status_code=400, detail="Unique ID or email is required")

    ip = get_client_ip(request)
    check_rate_limit(f"login:ip:{ip}", LOGIN_RATE_LIMIT)
    check_rate_limit(f"login:id:{raw_identifier}", max_requests=8)

    request_id = getattr(request.state, "request_id", None)
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(unique_code) = ? OR LOWER(email) = ?",
            (raw_identifier, raw_identifier),
        ).fetchone()

        password_ok = verify_password(payload.password, row["password_hash"] if row else DUMMY_PASSWORD_HASH)
        role_ok = bool(row and (not payload.expected_role or row["role"] == payload.expected_role))

        if not row or not password_ok or not role_ok:
            log_audit_event(
                conn,
                actor_user_id=row["id"] if row else None,
                actor_role=row["role"] if row else None,
                action="auth.login_failed",
                resource_type="user",
                resource_id=raw_identifier[:60],
                details={"reason": "invalid_credentials_or_portal", "expected_role": payload.expected_role},
                request_id=request_id,
            )
            fail = True
        else:
            fail = False
            user = _serialize_user(row)
            log_audit_event(
                conn,
                actor_user_id=user["id"],
                actor_role=user["role"],
                action="auth.login",
                resource_type="user",
                resource_id=user["unique_code"],
                request_id=request_id,
            )

    if fail:
        raise HTTPException(status_code=401, detail="Invalid credentials for this portal")

    token = create_access_token(user["id"], user["role"], user["unique_code"], user["email"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/me")
def get_me(user: dict = Depends(get_current_user)):
    """Return the authenticated user's profile."""
    return {"user": user}


@router.patch("/city")
def update_my_city(
    payload: UpdateCityRequest,
    user: dict = Depends(get_current_user),
):
    """Persist the logged-in user's current city across sessions."""
    clean_city = normalize_city(payload.city, allow_all=(user["role"] == "patient"))
    with db_session() as conn:
        conn.execute("UPDATE users SET city = ? WHERE id = ?", (clean_city, user["id"]))
        updated = conn.execute(
            """
            SELECT id, unique_code, full_name, email, phone, role, specialty, city, allergies,
                   consent_given_at, privacy_notice_version
            FROM users WHERE id = ?
            """,
            (user["id"],),
        ).fetchone()
    return {"user": _serialize_user(updated), "message": f"Current city updated to {clean_city}"}


@router.get("/export")
def export_my_data(user: dict = Depends(get_current_user)):
    """DPDP Act 2023 data portability export for the authenticated user."""
    with db_session() as conn:
        appointments = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM appointments WHERE patient_id = ? OR doctor_id = ? ORDER BY id DESC",
                (user["id"], user["id"]),
            ).fetchall()
        ]
        payments = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, order_id, payment_id, appointment_id, appointment_date, slot_time,
                       booking_type, amount_inr, currency, gateway, method, status, refund_id, created_at, verified_at
                FROM payments WHERE patient_id = ? OR doctor_id = ? ORDER BY id DESC
                """,
                (user["id"], user["id"]),
            ).fetchall()
        ]
        prescriptions = [
            dict(r)
            for r in conn.execute(
                """
                SELECT p.id, p.appointment_id, p.doctor_advice, p.diet_plan, p.attachment_note, p.created_at
                FROM prescriptions p
                JOIN appointments a ON a.id = p.appointment_id
                WHERE a.patient_id = ? OR a.doctor_id = ?
                ORDER BY p.id DESC
                """,
                (user["id"], user["id"]),
            ).fetchall()
        ]
        reservations = [
            {**dict(r), "items": json.loads(r["reserved_summary"] or "[]")}
            for r in conn.execute(
                "SELECT * FROM reservations WHERE patient_id = ? ORDER BY id DESC",
                (user["id"],),
            ).fetchall()
        ]
        stores = [
            dict(r)
            for r in conn.execute(
                "SELECT id, name, city, address, open_until, rating FROM medical_stores WHERE owner_user_id = ?",
                (user["id"],),
            ).fetchall()
        ]
        audit_events = [
            dict(r)
            for r in conn.execute(
                "SELECT action, resource_type, resource_id, created_at FROM audit_logs WHERE actor_user_id = ? ORDER BY id DESC LIMIT 100",
                (user["id"],),
            ).fetchall()
        ]

    return {
        "exported_at": datetime.now().isoformat(timespec="seconds"),
        "privacy_notice_version": PRIVACY_NOTICE_VERSION,
        "profile": user,
        "appointments": appointments,
        "payments": payments,
        "prescriptions": prescriptions,
        "reservations": reservations,
        "owned_stores": stores,
        "recent_audit_events": audit_events,
    }


@router.delete("/account")
def delete_my_account(
    payload: DeleteAccountRequest,
    request: Request,
    user: dict = Depends(get_current_user),
):
    """DPDP Act 2023 right-to-erasure endpoint after confirming the account password."""
    request_id = getattr(request.state, "request_id", None)
    with db_session(immediate=True) as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Password confirmation failed")

        log_audit_event(
            conn,
            actor_user_id=None,
            actor_role=user["role"],
            action="account.deleted",
            resource_type="user",
            resource_id=user["unique_code"],
            details={"email_domain": user["email"].split("@")[-1]},
            request_id=request_id,
        )
        conn.execute("UPDATE medical_stores SET owner_user_id = NULL WHERE owner_user_id = ?", (user["id"],))
        conn.execute("DELETE FROM users WHERE id = ?", (user["id"],))

    return {"message": "Your account and personal records have been permanently deleted."}
