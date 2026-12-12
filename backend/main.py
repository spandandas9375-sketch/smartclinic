"""FastAPI backend for SmartClinic (Pan-India): City Switching, Auth, Emergency Slots, Queue & Rx."""

from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
import json
import os
import sqlite3
from typing import Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from auth import create_access_token, get_current_user, require_role
from cities import INDIAN_CITIES
from database import DB_PATH, db_session, generate_unique_code, hash_password, verify_password
from seed import seed_database
from services import (
    DEFAULT_LAT,
    DEFAULT_LNG,
    cancel_reservation_and_restore,
    check_prescription_safety,
    compute_rolling_avg_consult_mins,
    expire_and_restore_reservations,
    find_nearest_city,
    recommend_stores_for_prescription,
)


_DB_READY = False


def _ensure_db_seeded() -> None:
    """Initialize schema and seed demo data once per server process (works even if lifespan is skipped)."""
    global _DB_READY
    if not _DB_READY:
        seed_database(force=False)
        _DB_READY = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure schema exists and seed Pan-India demo data automatically on first launch."""
    _ensure_db_seeded()
    yield


app = FastAPI(
    title="SmartClinic India API",
    description="Pan-India Doctor-Patient Virtual Queue, Emergency Slots, Digital Rx & Smart Pharmacy Finder",
    version="1.2.0",
    lifespan=lifespan,
)

_extra_origins = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", *_extra_origins],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def ensure_initialized_middleware(request: Request, call_next):
    """Guarantee SQLite schema and seed data exist on serverless cold starts."""
    _ensure_db_seeded()
    return await call_next(request)


@app.exception_handler(sqlite3.IntegrityError)
async def sqlite_integrity_handler(_request: Request, exc: sqlite3.IntegrityError):
    """Convert database constraint failures into clean HTTP 400 JSON responses."""
    return JSONResponse(status_code=400, content={"detail": f"Database constraint error: {exc}"})


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=4, max_length=120)
    phone: str = Field(min_length=6, max_length=20)
    password: str = Field(min_length=4, max_length=100)
    role: Literal["patient", "doctor", "pharmacy"] = "patient"
    specialty: Optional[str] = None
    city: str = Field(default="Bhubaneswar", min_length=2, max_length=60)
    allergies: str = ""


class UpdateCityRequest(BaseModel):
    city: str = Field(min_length=2, max_length=60)


class LoginRequest(BaseModel):
    identifier: Optional[str] = None
    email: Optional[str] = None
    password: str = Field(min_length=1)
    expected_role: Optional[Literal["patient", "doctor", "pharmacy"]] = None


class AvailabilityUpdateRequest(BaseModel):
    date: Optional[str] = None
    available_until: str = Field(pattern=r"^\d{2}:\d{2}$")
    max_patients: int = Field(ge=1, le=200)
    avg_consult_mins: int = Field(ge=3, le=60, default=10)
    advance_fee: float = Field(ge=0, le=10000, default=150.0)
    emergency_slots: int = Field(ge=0, le=50, default=3)
    emergency_fee: float = Field(ge=0, le=20000, default=350.0)
    is_open: bool = True


class BookAppointmentRequest(BaseModel):
    doctor_id: int
    date: str
    slot_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    booking_type: Literal["normal", "emergency"] = "normal"
    payment_method: str = "UPI Demo"
    symptoms: str = Field(min_length=2, max_length=500)
    duration: str = Field(min_length=1, max_length=100)
    known_allergies: str = ""
    vitals_note: str = ""


class QueueActionRequest(BaseModel):
    action: Literal["start", "hold", "priority", "complete", "cancel"]


class SafetyCheckRequest(BaseModel):
    appointment_id: int
    medicine_ids: list[int]


class PrescriptionItemInput(BaseModel):
    medicine_id: int
    dosage: str = Field(min_length=1, max_length=100)
    morning: bool = False
    afternoon: bool = False
    night: bool = False
    meal_rule: Literal["before_food", "after_food", "anytime"] = "after_food"
    duration_days: int = Field(ge=1, le=90, default=5)


class CreatePrescriptionRequest(BaseModel):
    appointment_id: int
    doctor_advice: str = Field(min_length=2, max_length=2000)
    diet_plan: str = Field(min_length=2, max_length=2000)
    attachment_note: str = ""
    attachment_data_url: Optional[str] = Field(default=None, max_length=3_000_000)
    items: list[PrescriptionItemInput] = Field(min_length=1)


class AdherenceMarkRequest(BaseModel):
    prescription_item_id: int
    dose_slot: Literal["morning", "afternoon", "night"]
    taken: bool = True


class StoreRecommendRequest(BaseModel):
    prescription_id: int
    latitude: float = DEFAULT_LAT
    longitude: float = DEFAULT_LNG
    city: Optional[str] = None


class ReserveStoreRequest(BaseModel):
    store_id: int
    prescription_id: int
    latitude: float = DEFAULT_LAT
    longitude: float = DEFAULT_LNG
    city: Optional[str] = None


class InventoryUpdateRequest(BaseModel):
    store_id: int
    medicine_id: int
    in_stock: bool
    price: float = Field(ge=1.0, le=50000.0)
    stock_qty: int = Field(ge=0, le=5000)


# ---------------------------------------------------------------------------
# Health, Cities & Auth
# ---------------------------------------------------------------------------


def _parse_iso_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Date must be formatted as YYYY-MM-DD") from exc


@app.get("/api/health")
def health_check():
    """Verify database connectivity and return summary counts across India."""
    with db_session() as conn:
        counts = {
            "doctors": conn.execute("SELECT COUNT(*) FROM users WHERE role = 'doctor'").fetchone()[0],
            "patients": conn.execute("SELECT COUNT(*) FROM users WHERE role = 'patient'").fetchone()[0],
            "medicines": conn.execute("SELECT COUNT(*) FROM medicines").fetchone()[0],
            "medical_stores": conn.execute("SELECT COUNT(*) FROM medical_stores").fetchone()[0],
            "cities": conn.execute("SELECT COUNT(DISTINCT city) FROM medical_stores").fetchone()[0],
            "appointments": conn.execute("SELECT COUNT(*) FROM appointments").fetchone()[0],
            "prescriptions": conn.execute("SELECT COUNT(*) FROM prescriptions").fetchone()[0],
        }
    return {"status": "ok", "country": "India", "database": DB_PATH.name, "counts": counts}


@app.get("/api/cities")
def list_cities(
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
):
    """Return supported Indian cities with doctor/store counts and optional nearest-city detection."""
    with db_session() as conn:
        doc_counts = dict(
            conn.execute(
                "SELECT city, COUNT(*) FROM users WHERE role = 'doctor' GROUP BY city"
            ).fetchall()
        )
        store_counts = dict(
            conn.execute("SELECT city, COUNT(*) FROM medical_stores GROUP BY city").fetchall()
        )

    enriched = []
    for city in INDIAN_CITIES:
        enriched.append(
            {
                **city,
                "doctor_count": doc_counts.get(city["name"], 0),
                "store_count": store_counts.get(city["name"], 0),
            }
        )

    nearest = find_nearest_city(lat, lng)["name"] if lat is not None and lng is not None else None
    return {"cities": enriched, "nearest_city": nearest}


@app.post("/api/auth/register", status_code=201)
def register_user(payload: RegisterRequest):
    """Register a patient, doctor, or pharmacy account and generate a unique login ID."""
    clean_email = payload.email.strip().lower()
    if payload.role == "doctor" and not (payload.specialty and payload.specialty.strip()):
        raise HTTPException(status_code=400, detail="Doctor specialty is required")

    with db_session(immediate=True) as conn:
        existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (clean_email,)).fetchone()
        if existing:
            raise HTTPException(status_code=400, detail="An account with this email already exists")

        unique_code = generate_unique_code(conn, payload.role)
        cur = conn.execute(
            """
            INSERT INTO users (unique_code, full_name, email, phone, password_hash, role, specialty, city, allergies)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                unique_code,
                payload.full_name.strip(),
                clean_email,
                payload.phone.strip(),
                hash_password(payload.password),
                payload.role,
                payload.specialty.strip() if payload.specialty else None,
                payload.city.strip(),
                payload.allergies.strip(),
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

        user = dict(
            conn.execute(
                "SELECT id, unique_code, full_name, email, phone, role, specialty, city, allergies FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        )

    token = create_access_token(user["id"], user["role"], user["unique_code"], user["email"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/api/auth/login")
def login_user(payload: LoginRequest):
    """Authenticate any user (Doctor, Patient, or Pharmacy) using Unique ID or Email + Password."""
    raw_identifier = (payload.identifier or payload.email or "").strip().lower()
    if not raw_identifier:
        raise HTTPException(status_code=400, detail="Unique ID or email is required")

    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(unique_code) = ? OR LOWER(email) = ?",
            (raw_identifier, raw_identifier),
        ).fetchone()

    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid Unique ID/email or password")

    if payload.expected_role and row["role"] != payload.expected_role:
        raise HTTPException(
            status_code=403,
            detail=f"This ID belongs to the {row['role'].title()} portal. Please sign in through the {row['role'].title()} card.",
        )

    user = {
        "id": row["id"],
        "unique_code": row["unique_code"],
        "full_name": row["full_name"],
        "email": row["email"],
        "phone": row["phone"],
        "role": row["role"],
        "specialty": row["specialty"],
        "city": row["city"],
        "allergies": row["allergies"],
    }
    token = create_access_token(user["id"], user["role"], user["unique_code"], user["email"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/api/auth/me")
def get_me(user: dict = Depends(get_current_user)):
    """Return the authenticated user's profile."""
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, unique_code, full_name, email, phone, role, specialty, city, allergies FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()
    return {"user": dict(row) if row else user}


@app.patch("/api/auth/city")
def update_my_city(
    payload: UpdateCityRequest,
    user: dict = Depends(get_current_user),
):
    """Persist the logged-in user's current city across sessions."""
    clean_city = payload.city.strip()
    with db_session() as conn:
        conn.execute("UPDATE users SET city = ? WHERE id = ?", (clean_city, user["id"]))
        updated = conn.execute(
            "SELECT id, unique_code, full_name, email, phone, role, specialty, city, allergies FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()
    return {"user": dict(updated), "message": f"Current city updated to {clean_city}"}


# ---------------------------------------------------------------------------
# Doctors & Availability (City-filtered + Regular & Emergency Slots)
# ---------------------------------------------------------------------------


def _get_or_default_availability(conn, doctor_id: int, target_date: str) -> dict | None:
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


@app.get("/api/doctors")
def list_doctors(
    target_date: Optional[str] = Query(default=None, description="YYYY-MM-DD"),
    city: Optional[str] = Query(default=None, description="Filter by Indian city or 'All'"),
    search: Optional[str] = Query(default=None, description="Filter by doctor name, specialty, or city"),
):
    """Return doctors in the chosen city (or across India) with normal & emergency slots."""
    query_date = target_date or date.today().isoformat()
    _parse_iso_date(query_date)

    with db_session() as conn:
        total_doctors_india = conn.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'doctor'"
        ).fetchone()[0]
        sql = "SELECT id, unique_code, full_name, email, phone, specialty, city FROM users WHERE role = 'doctor'"
        params = []
        if city and city.strip().lower() != "all":
            sql += " AND LOWER(city) = LOWER(?)"
            params.append(city.strip())
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            sql += " AND (full_name LIKE ? OR specialty LIKE ? OR city LIKE ?)"
            params.extend([pattern, pattern, pattern])
        sql += " ORDER BY city ASC, id ASC"
        doc_rows = conn.execute(sql, params).fetchall()

        doctors = []
        for doc in doc_rows:
            avail = _get_or_default_availability(conn, doc["id"], query_date) or {
                "available_until": "20:00",
                "max_patients": 20,
                "avg_consult_mins": 10,
                "advance_fee": 150.0,
                "emergency_slots": 3,
                "emergency_fee": 350.0,
                "is_open": 1,
            }
            normal_booked = conn.execute(
                """
                SELECT COUNT(*) FROM appointments
                WHERE doctor_id = ? AND date = ? AND booking_type = 'normal' AND status != 'cancelled'
                """,
                (doc["id"], query_date),
            ).fetchone()[0]
            emergency_booked = conn.execute(
                """
                SELECT COUNT(*) FROM appointments
                WHERE doctor_id = ? AND date = ? AND booking_type = 'emergency' AND status != 'cancelled'
                """,
                (doc["id"], query_date),
            ).fetchone()[0]
            waiting_count = conn.execute(
                """
                SELECT COUNT(*) FROM appointments
                WHERE doctor_id = ? AND date = ? AND status IN ('booked', 'waiting', 'on_hold')
                """,
                (doc["id"], query_date),
            ).fetchone()[0]
            serving = conn.execute(
                """
                SELECT token_number FROM appointments
                WHERE doctor_id = ? AND date = ? AND status = 'in_consultation'
                ORDER BY queue_position ASC LIMIT 1
                """,
                (doc["id"], query_date),
            ).fetchone()

            rolling_avg = compute_rolling_avg_consult_mins(conn, doc["id"], avail["avg_consult_mins"])
            slots_remaining = max(0, avail["max_patients"] - normal_booked) if avail["is_open"] else 0
            emergency_remaining = (
                max(0, avail["emergency_slots"] - emergency_booked) if avail["is_open"] else 0
            )

            doctors.append(
                {
                    "id": doc["id"],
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
                    "now_serving_token": serving["token_number"] if serving else None,
                }
            )

    return {
        "date": query_date,
        "city": city or "All",
        "total_doctors_india": total_doctors_india,
        "doctors": doctors,
    }


@app.put("/api/doctor/availability")
def update_doctor_availability(
    payload: AvailabilityUpdateRequest,
    doctor: dict = Depends(require_role("doctor")),
):
    """Set or update the logged-in doctor's normal and emergency slot capacities & fees."""
    target_date = payload.date or date.today().isoformat()
    _parse_iso_date(target_date)

    if payload.emergency_slots > 0 and payload.emergency_fee <= payload.advance_fee:
        raise HTTPException(
            status_code=400,
            detail="Emergency slot fee must be higher than the regular advance booking fee",
        )

    with db_session() as conn:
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
                payload.available_until,
                payload.max_patients,
                payload.avg_consult_mins,
                payload.advance_fee,
                payload.emergency_slots,
                payload.emergency_fee,
                1 if payload.is_open else 0,
            ),
        )

    return {"message": "Availability and emergency slots updated", "date": target_date}


@app.post("/api/doctor/close-day")
def close_doctor_day(
    target_date: Optional[str] = Query(default=None),
    doctor: dict = Depends(require_role("doctor")),
):
    """Close bookings for the day and mark unserved paid bookings as refund-eligible."""
    close_date = target_date or date.today().isoformat()
    _parse_iso_date(close_date)

    with db_session(immediate=True) as conn:
        avail = _get_or_default_availability(conn, doctor["id"], close_date) or {
            "available_until": "20:00",
            "max_patients": 20,
            "avg_consult_mins": 10,
            "advance_fee": 150.0,
            "emergency_slots": 3,
            "emergency_fee": 350.0,
        }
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
        cur = conn.execute(
            """
            UPDATE appointments
            SET status = 'cancelled',
                payment_status = CASE WHEN payment_status = 'paid' THEN 'refund_eligible' ELSE payment_status END
            WHERE doctor_id = ?
              AND date = ?
              AND status IN ('booked', 'waiting', 'on_hold')
            """,
            (doctor["id"], close_date),
        )
        affected = cur.rowcount

    return {
        "message": "Day closed. Unserved paid appointments flagged for advance refund/free reschedule.",
        "refund_flagged_count": affected,
    }


@app.get("/api/doctor/queue")
def get_doctor_queue(
    target_date: Optional[str] = Query(default=None),
    doctor: dict = Depends(require_role("doctor")),
):
    """Return KPIs and ordered queue (emergency priority first) for the logged-in doctor."""
    query_date = target_date or date.today().isoformat()
    _parse_iso_date(query_date)

    with db_session() as conn:
        avail = _get_or_default_availability(conn, doctor["id"], query_date)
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


@app.post("/api/doctor/queue/{appointment_id}/action")
def doctor_queue_action(
    appointment_id: int,
    payload: QueueActionRequest,
    doctor: dict = Depends(require_role("doctor")),
):
    """Advance queue: start consultation, hold/skip late patient (+2 slots), prioritize, complete, or cancel."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    with db_session(immediate=True) as conn:
        apt = conn.execute(
            "SELECT * FROM appointments WHERE id = ? AND doctor_id = ?",
            (appointment_id, doctor["id"]),
        ).fetchone()
        if not apt:
            raise HTTPException(status_code=404, detail="Appointment not found for this doctor")

        action = payload.action
        if action in ("start", "hold", "priority") and apt["status"] in ("completed", "cancelled"):
            raise HTTPException(status_code=400, detail="Cannot modify an already completed or cancelled visit")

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
            new_pos = apt["queue_position"] + 2
            conn.execute(
                "UPDATE appointments SET status = 'on_hold', queue_position = ?, is_priority = 0 WHERE id = ?",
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
            conn.execute(
                """
                UPDATE appointments
                SET status = 'cancelled',
                    payment_status = CASE WHEN payment_status = 'paid' THEN 'refund_eligible' ELSE payment_status END
                WHERE id = ?
                """,
                (appointment_id,),
            )

    return {"message": f"Appointment {apt['token_number']} updated ({payload.action})"}


# ---------------------------------------------------------------------------
# Patient Booking (Normal + Emergency Priority Slots), Intake & Live Queue
# ---------------------------------------------------------------------------


@app.post("/api/appointments/book")
def book_appointment(
    payload: BookAppointmentRequest,
    patient: dict = Depends(require_role("patient")),
):
    """Book a normal or emergency priority slot atomically, store intake, and issue a queue token."""
    parsed_date = _parse_iso_date(payload.date)
    if parsed_date < date.today():
        raise HTTPException(status_code=400, detail="Cannot book an appointment in the past")

    with db_session(immediate=True) as conn:
        doctor = conn.execute(
            "SELECT id, unique_code, full_name, specialty, city FROM users WHERE id = ? AND role = 'doctor'",
            (payload.doctor_id,),
        ).fetchone()
        if not doctor:
            raise HTTPException(status_code=404, detail="Selected doctor not found")

        duplicate = conn.execute(
            """
            SELECT token_number FROM appointments
            WHERE patient_id = ? AND doctor_id = ? AND date = ?
              AND status IN ('booked', 'waiting', 'in_consultation', 'on_hold')
            """,
            (patient["id"], payload.doctor_id, payload.date),
        ).fetchone()
        if duplicate:
            raise HTTPException(
                status_code=409,
                detail=f"You already have an active queue token ({duplicate['token_number']}) with this doctor on {payload.date}",
            )

        avail = _get_or_default_availability(conn, payload.doctor_id, payload.date)
        if not avail or avail["is_open"] == 0:
            raise HTTPException(status_code=400, detail="Doctor is not accepting bookings on this date")

        if payload.slot_time > avail["available_until"]:
            raise HTTPException(
                status_code=400,
                detail=f"Slot must be on or before doctor's closing time ({avail['available_until']})",
            )

        if payload.booking_type == "emergency":
            emg_booked = conn.execute(
                """
                SELECT COUNT(*) FROM appointments
                WHERE doctor_id = ? AND date = ? AND booking_type = 'emergency' AND status != 'cancelled'
                """,
                (payload.doctor_id, payload.date),
            ).fetchone()[0]
            if emg_booked >= avail["emergency_slots"]:
                raise HTTPException(status_code=400, detail="All emergency slots for this doctor are booked")

            emg_seq = conn.execute(
                "SELECT COUNT(*) FROM appointments WHERE doctor_id = ? AND date = ? AND booking_type = 'emergency'",
                (payload.doctor_id, payload.date),
            ).fetchone()[0]
            token_number = f"E-{emg_seq + 1:02d}"
            fee_charged = avail["emergency_fee"]
            is_priority = 1
            max_emg_pos = conn.execute(
                """
                SELECT COALESCE(MAX(queue_position), 0) FROM appointments
                WHERE doctor_id = ? AND date = ? AND is_priority = 1 AND status != 'cancelled'
                """,
                (payload.doctor_id, payload.date),
            ).fetchone()[0]
            queue_pos = max_emg_pos + 1
        else:
            normal_booked = conn.execute(
                """
                SELECT COUNT(*) FROM appointments
                WHERE doctor_id = ? AND date = ? AND booking_type = 'normal' AND status != 'cancelled'
                """,
                (payload.doctor_id, payload.date),
            ).fetchone()[0]
            if normal_booked >= avail["max_patients"]:
                raise HTTPException(
                    status_code=400,
                    detail="Regular daily slots are full. Try an Emergency Priority slot if urgent.",
                )

            normal_seq = conn.execute(
                "SELECT COUNT(*) FROM appointments WHERE doctor_id = ? AND date = ? AND booking_type = 'normal'",
                (payload.doctor_id, payload.date),
            ).fetchone()[0]
            token_number = f"T-{normal_seq + 1:02d}"
            fee_charged = avail["advance_fee"]
            is_priority = 0
            max_pos = conn.execute(
                "SELECT COALESCE(MAX(queue_position), 0) FROM appointments WHERE doctor_id = ? AND date = ?",
                (payload.doctor_id, payload.date),
            ).fetchone()[0]
            queue_pos = max_pos + 1

        cur = conn.execute(
            """
            INSERT INTO appointments
                (patient_id, doctor_id, date, slot_time, booking_type, advance_paid, payment_method, payment_status, token_number, queue_position, is_priority, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, 'waiting')
            """,
            (
                patient["id"],
                payload.doctor_id,
                payload.date,
                payload.slot_time,
                payload.booking_type,
                fee_charged,
                payload.payment_method,
                token_number,
                queue_pos,
                is_priority,
            ),
        )
        apt_id = cur.lastrowid

        conn.execute(
            """
            INSERT INTO intake_forms (appointment_id, symptoms, duration, known_allergies, vitals_note)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                apt_id,
                payload.symptoms.strip(),
                payload.duration.strip(),
                payload.known_allergies.strip(),
                payload.vitals_note.strip(),
            ),
        )

        rolling_avg = compute_rolling_avg_consult_mins(conn, payload.doctor_id, avail["avg_consult_mins"])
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
            (
                payload.doctor_id,
                payload.date,
                apt_id,
                is_priority,
                is_priority,
                queue_pos,
                is_priority,
                queue_pos,
                apt_id,
            ),
        ).fetchone()[0]

    return {
        "appointment_id": apt_id,
        "token_number": token_number,
        "booking_type": payload.booking_type,
        "doctor_name": doctor["full_name"],
        "doctor_city": doctor["city"],
        "date": payload.date,
        "slot_time": payload.slot_time,
        "advance_paid": fee_charged,
        "estimated_wait_mins": patients_ahead * rolling_avg,
    }


@app.get("/api/appointments/my")
def get_my_appointments(patient: dict = Depends(require_role("patient"))):
    """Return the logged-in patient's appointments with live queue ETA and status updates."""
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

        enriched = []
        for row in rows:
            item = dict(row)
            avail = _get_or_default_availability(conn, item["doctor_id"], item["date"])
            rolling_avg = compute_rolling_avg_consult_mins(
                conn, item["doctor_id"], avail["avg_consult_mins"] if avail else 10
            )
            serving = conn.execute(
                """
                SELECT token_number FROM appointments
                WHERE doctor_id = ? AND date = ? AND status = 'in_consultation'
                ORDER BY queue_position ASC LIMIT 1
                """,
                (item["doctor_id"], item["date"]),
            ).fetchone()

            if item["status"] in ("booked", "waiting", "on_hold"):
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
                    (
                        item["doctor_id"],
                        item["date"],
                        item["id"],
                        item["is_priority"],
                        item["is_priority"],
                        item["queue_position"],
                        item["is_priority"],
                        item["queue_position"],
                        item["id"],
                    ),
                ).fetchone()[0]
                eta_mins = patients_ahead * rolling_avg
            else:
                patients_ahead = 0
                eta_mins = 0

            item["now_serving_token"] = serving["token_number"] if serving else None
            item["patients_ahead"] = patients_ahead
            item["estimated_wait_mins"] = eta_mins
            item["rolling_avg_mins"] = rolling_avg
            enriched.append(item)

    return {"appointments": enriched}


@app.get("/api/queue/live/{doctor_id}")
def get_live_queue_board(doctor_id: int, target_date: Optional[str] = Query(default=None)):
    """Privacy-safe public token queue board (exposes only token numbers, never patient names)."""
    query_date = target_date or date.today().isoformat()
    _parse_iso_date(query_date)

    with db_session() as conn:
        avail = _get_or_default_availability(conn, doctor_id, query_date)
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


# ---------------------------------------------------------------------------
# Digital Prescriptions, Safety Checks & Adherence
# ---------------------------------------------------------------------------


@app.post("/api/prescriptions/check-safety")
def preview_prescription_safety(
    payload: SafetyCheckRequest,
    _doctor: dict = Depends(require_role("doctor")),
):
    """Run live allergy and duplicate-composition safety checks before prescribing."""
    with db_session() as conn:
        return check_prescription_safety(
            conn, payload.medicine_ids, appointment_id=payload.appointment_id
        )


@app.post("/api/prescriptions")
def create_prescription(
    payload: CreatePrescriptionRequest,
    doctor: dict = Depends(require_role("doctor")),
):
    """Validate medicines & optional file attachment, save digital Rx, and complete consultation."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    med_ids = [item.medicine_id for item in payload.items]

    if payload.attachment_data_url and not payload.attachment_data_url.startswith("data:"):
        raise HTTPException(status_code=400, detail="Attachment must be a valid base64 data URL")

    with db_session(immediate=True) as conn:
        apt = conn.execute(
            "SELECT * FROM appointments WHERE id = ? AND doctor_id = ?",
            (payload.appointment_id, doctor["id"]),
        ).fetchone()
        if not apt:
            raise HTTPException(status_code=404, detail="Appointment not found for this doctor")

        placeholders = ",".join("?" for _ in set(med_ids))
        valid_count = conn.execute(
            f"SELECT COUNT(*) FROM medicines WHERE id IN ({placeholders})",
            list(set(med_ids)),
        ).fetchone()[0]
        if valid_count != len(set(med_ids)):
            raise HTTPException(status_code=400, detail="One or more selected medicines do not exist")

        existing = conn.execute(
            "SELECT id FROM prescriptions WHERE appointment_id = ?", (payload.appointment_id,)
        ).fetchone()
        if existing:
            conn.execute("DELETE FROM prescriptions WHERE id = ?", (existing["id"],))

        rx_cur = conn.execute(
            """
            INSERT INTO prescriptions (appointment_id, doctor_advice, diet_plan, attachment_note, attachment_data_url)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                payload.appointment_id,
                payload.doctor_advice.strip(),
                payload.diet_plan.strip(),
                payload.attachment_note.strip(),
                payload.attachment_data_url,
            ),
        )
        rx_id = rx_cur.lastrowid

        for item in payload.items:
            conn.execute(
                """
                INSERT INTO prescription_items
                    (prescription_id, medicine_id, dosage, morning, afternoon, night, meal_rule, duration_days)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rx_id,
                    item.medicine_id,
                    item.dosage.strip(),
                    1 if item.morning else 0,
                    1 if item.afternoon else 0,
                    1 if item.night else 0,
                    item.meal_rule,
                    item.duration_days,
                ),
            )

        conn.execute(
            """
            UPDATE appointments
            SET status = 'completed',
                started_at = COALESCE(started_at, ?),
                completed_at = COALESCE(completed_at, ?)
            WHERE id = ?
            """,
            (now_iso, now_iso, payload.appointment_id),
        )

        safety = check_prescription_safety(conn, med_ids, appointment_id=payload.appointment_id)

    return {"prescription_id": rx_id, "message": "Digital prescription published", "safety": safety}


@app.get("/api/prescriptions/my")
def get_my_prescriptions(patient: dict = Depends(require_role("patient"))):
    """Return all prescriptions for the logged-in patient with medicine timings and today's adherence."""
    today_iso = date.today().isoformat()
    with db_session() as conn:
        rx_rows = conn.execute(
            """
            SELECT
                p.id, p.appointment_id, p.doctor_advice, p.diet_plan, p.attachment_note,
                p.attachment_data_url, p.created_at,
                a.date AS visit_date, a.token_number, a.booking_type,
                d.full_name AS doctor_name, d.unique_code AS doctor_code, d.specialty AS doctor_specialty,
                d.city AS doctor_city
            FROM prescriptions p
            JOIN appointments a ON a.id = p.appointment_id
            JOIN users d ON d.id = a.doctor_id
            WHERE a.patient_id = ?
            ORDER BY p.id DESC
            """,
            (patient["id"],),
        ).fetchall()

        prescriptions = []
        for rx in rx_rows:
            rx_dict = dict(rx)
            item_rows = conn.execute(
                """
                SELECT
                    pi.*, m.brand_name, m.composition, m.category, m.approx_price, m.unit_label
                FROM prescription_items pi
                JOIN medicines m ON m.id = pi.medicine_id
                WHERE pi.prescription_id = ?
                ORDER BY pi.id ASC
                """,
                (rx["id"],),
            ).fetchall()

            items = []
            for item in item_rows:
                item_dict = dict(item)
                taken_rows = conn.execute(
                    """
                    SELECT dose_slot FROM adherence_logs
                    WHERE prescription_item_id = ? AND patient_id = ? AND taken_date = ?
                    """,
                    (item["id"], patient["id"], today_iso),
                ).fetchall()
                taken_set = {t["dose_slot"] for t in taken_rows}
                item_dict["taken_today"] = {
                    "morning": "morning" in taken_set,
                    "afternoon": "afternoon" in taken_set,
                    "night": "night" in taken_set,
                }
                items.append(item_dict)

            safety = check_prescription_safety(
                conn, [i["medicine_id"] for i in items], appointment_id=rx["appointment_id"]
            )
            rx_dict["items"] = items
            rx_dict["safety"] = safety
            prescriptions.append(rx_dict)

    return {"prescriptions": prescriptions}


@app.post("/api/adherence/mark")
def mark_adherence(
    payload: AdherenceMarkRequest,
    patient: dict = Depends(require_role("patient")),
):
    """Toggle today's Taken status for a prescribed medicine dose slot."""
    today_iso = date.today().isoformat()
    with db_session() as conn:
        owner = conn.execute(
            """
            SELECT a.patient_id
            FROM prescription_items pi
            JOIN prescriptions p ON p.id = pi.prescription_id
            JOIN appointments a ON a.id = p.appointment_id
            WHERE pi.id = ?
            """,
            (payload.prescription_item_id,),
        ).fetchone()
        if not owner or owner["patient_id"] != patient["id"]:
            raise HTTPException(status_code=404, detail="Prescription item not found")

        if payload.taken:
            conn.execute(
                """
                INSERT OR IGNORE INTO adherence_logs (prescription_item_id, patient_id, dose_slot, taken_date)
                VALUES (?, ?, ?, ?)
                """,
                (payload.prescription_item_id, patient["id"], payload.dose_slot, today_iso),
            )
        else:
            conn.execute(
                """
                DELETE FROM adherence_logs
                WHERE prescription_item_id = ? AND patient_id = ? AND dose_slot = ? AND taken_date = ?
                """,
                (payload.prescription_item_id, patient["id"], payload.dose_slot, today_iso),
            )

    return {"message": "Adherence updated", "taken": payload.taken}


# ---------------------------------------------------------------------------
# Medicines, Composition Alternatives, Map Ranking & Pharmacy Portal
# ---------------------------------------------------------------------------


@app.get("/api/medicines")
def list_medicines(search: Optional[str] = Query(default=None)):
    """List medicines optionally filtered by brand name, composition, or category."""
    sql = "SELECT id, brand_name, composition, category, approx_price, unit_label FROM medicines WHERE 1=1"
    params = []
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        sql += " AND (brand_name LIKE ? OR composition LIKE ? OR category LIKE ?)"
        params.extend([pattern, pattern, pattern])
    sql += " ORDER BY composition, approx_price ASC"

    with db_session() as conn:
        rows = conn.execute(sql, params).fetchall()
    return {"medicines": [dict(r) for r in rows]}


@app.get("/api/medicines/{medicine_id}/alternatives")
def get_medicine_alternatives(medicine_id: int):
    """Return equivalent brands sharing the exact same active chemical composition."""
    with db_session() as conn:
        target = conn.execute(
            "SELECT id, brand_name, composition, category, approx_price, unit_label FROM medicines WHERE id = ?",
            (medicine_id,),
        ).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Medicine not found")

        alternatives = conn.execute(
            """
            SELECT id, brand_name, composition, category, approx_price, unit_label
            FROM medicines
            WHERE composition = ? AND id != ?
            ORDER BY approx_price ASC
            """,
            (target["composition"], medicine_id),
        ).fetchall()

    return {
        "prescribed": dict(target),
        "alternatives": [dict(a) for a in alternatives],
        "disclaimer": "Composition match for reference only. Confirm with a licensed pharmacist before substituting.",
    }


@app.get("/api/stores")
def list_stores(city: Optional[str] = Query(default=None)):
    """List medical stores optionally filtered by city with aggregate inventory counts."""
    with db_session() as conn:
        if city and city.strip().lower() != "all":
            rows = conn.execute(
                """
                SELECT ms.*,
                       SUM(CASE WHEN si.in_stock = 1 AND si.stock_qty > 0 THEN 1 ELSE 0 END) AS in_stock_count,
                       COUNT(si.medicine_id) AS total_catalog_count
                FROM medical_stores ms
                LEFT JOIN store_inventory si ON si.store_id = ms.id
                WHERE LOWER(ms.city) = LOWER(?)
                GROUP BY ms.id
                ORDER BY ms.rating DESC
                """,
                (city.strip(),),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT ms.*,
                       SUM(CASE WHEN si.in_stock = 1 AND si.stock_qty > 0 THEN 1 ELSE 0 END) AS in_stock_count,
                       COUNT(si.medicine_id) AS total_catalog_count
                FROM medical_stores ms
                LEFT JOIN store_inventory si ON si.store_id = ms.id
                GROUP BY ms.id
                ORDER BY ms.city ASC, ms.rating DESC
                """
            ).fetchall()
    return {"city": city or "All", "stores": [dict(r) for r in rows]}


@app.post("/api/stores/recommend")
def recommend_stores(payload: StoreRecommendRequest):
    """Score medical stores in the selected city (or nearest across India) for a prescription."""
    with db_session() as conn:
        rx = conn.execute("SELECT id FROM prescriptions WHERE id = ?", (payload.prescription_id,)).fetchone()
        if not rx:
            raise HTTPException(status_code=404, detail="Prescription not found")
        return recommend_stores_for_prescription(
            conn, payload.prescription_id, payload.latitude, payload.longitude, payload.city
        )


@app.post("/api/stores/reserve")
def reserve_at_store(
    payload: ReserveStoreRequest,
    patient: dict = Depends(require_role("patient")),
):
    """Hold available prescription medicines at the selected medical store for 30 minutes."""
    expires_at = (datetime.now() + timedelta(minutes=30)).isoformat(timespec="seconds")
    with db_session(immediate=True) as conn:
        expire_and_restore_reservations(conn)

        rx_owner = conn.execute(
            """
            SELECT a.patient_id
            FROM prescriptions p
            JOIN appointments a ON a.id = p.appointment_id
            WHERE p.id = ?
            """,
            (payload.prescription_id,),
        ).fetchone()
        if not rx_owner or rx_owner["patient_id"] != patient["id"]:
            raise HTTPException(status_code=404, detail="Prescription not found for this patient")

        active_existing = conn.execute(
            """
            SELECT id FROM reservations
            WHERE patient_id = ? AND prescription_id = ? AND status = 'active'
            """,
            (patient["id"], payload.prescription_id),
        ).fetchone()
        if active_existing:
            raise HTTPException(
                status_code=409,
                detail="You already have an active reservation for this prescription. Cancel it first to switch stores.",
            )

        recommendation = recommend_stores_for_prescription(
            conn, payload.prescription_id, payload.latitude, payload.longitude, payload.city
        )
        store_match = next(
            (s for s in recommendation["stores"] if s["store_id"] == payload.store_id), None
        )
        if not store_match or store_match["fulfilled_count"] == 0:
            raise HTTPException(status_code=400, detail="No matching medicines are in stock at this store")

        for item in store_match["items"]:
            if item["available_medicine_id"] is not None:
                conn.execute(
                    """
                    UPDATE store_inventory
                    SET stock_qty = MAX(0, stock_qty - 1),
                        in_stock = CASE WHEN stock_qty - 1 <= 0 THEN 0 ELSE in_stock END
                    WHERE store_id = ? AND medicine_id = ?
                    """,
                    (payload.store_id, item["available_medicine_id"]),
                )

        cur = conn.execute(
            """
            INSERT INTO reservations
                (patient_id, store_id, prescription_id, status, reserved_summary, total_estimated_cost, stock_restored, expires_at)
            VALUES (?, ?, ?, 'active', ?, ?, 0, ?)
            """,
            (
                patient["id"],
                payload.store_id,
                payload.prescription_id,
                json.dumps(store_match["items"]),
                store_match["total_estimated_cost"],
                expires_at,
            ),
        )
        res_id = cur.lastrowid

    return {
        "reservation_id": res_id,
        "store_name": store_match["name"],
        "expires_at": expires_at,
        "total_estimated_cost": store_match["total_estimated_cost"],
        "message": "Medicines reserved for 30 minutes",
    }


@app.post("/api/stores/reservations/{reservation_id}/cancel")
def cancel_reservation(
    reservation_id: int,
    patient: dict = Depends(require_role("patient")),
):
    """Cancel an active 30-minute store hold and restore stock immediately."""
    with db_session(immediate=True) as conn:
        ok = cancel_reservation_and_restore(conn, reservation_id, patient["id"])
        if not ok:
            raise HTTPException(status_code=404, detail="Active reservation not found")
    return {"message": "Reservation cancelled and stock restored"}


@app.get("/api/stores/reservations/my")
def get_my_reservations(patient: dict = Depends(require_role("patient"))):
    """List the patient's store reservations and automatically expire elapsed holds."""
    with db_session(immediate=True) as conn:
        expire_and_restore_reservations(conn)
        rows = conn.execute(
            """
            SELECT r.*, ms.name AS store_name, ms.city AS store_city, ms.address AS store_address
            FROM reservations r
            JOIN medical_stores ms ON ms.id = r.store_id
            WHERE r.patient_id = ?
            ORDER BY r.id DESC
            """,
            (patient["id"],),
        ).fetchall()

    results = []
    for row in rows:
        item = dict(row)
        item["items"] = json.loads(item["reserved_summary"] or "[]")
        results.append(item)
    return {"reservations": results}


@app.get("/api/pharmacy/dashboard")
def get_pharmacy_dashboard(
    store_id: Optional[int] = Query(default=None),
    user: dict = Depends(require_role("pharmacy", "doctor")),
):
    """Return store list across India, live inventory for selected store, and active reservations."""
    with db_session(immediate=True) as conn:
        expire_and_restore_reservations(conn)
        stores = [
            dict(r)
            for r in conn.execute(
                "SELECT id, owner_user_id, name, city, address, open_until, rating FROM medical_stores ORDER BY city, id"
            ).fetchall()
        ]
        owned = next((s["id"] for s in stores if s["owner_user_id"] == user["id"]), None)
        selected_store_id = store_id or owned or (stores[0]["id"] if stores else None)
        inventory = []
        reservations = []
        if selected_store_id is not None:
            inventory = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT si.store_id, si.medicine_id, si.in_stock, si.price, si.stock_qty,
                           m.brand_name, m.composition, m.category, m.unit_label
                    FROM store_inventory si
                    JOIN medicines m ON m.id = si.medicine_id
                    WHERE si.store_id = ?
                    ORDER BY m.brand_name ASC
                    """,
                    (selected_store_id,),
                ).fetchall()
            ]
            res_rows = conn.execute(
                """
                SELECT r.*, u.full_name AS patient_name, u.unique_code AS patient_code, u.phone AS patient_phone
                FROM reservations r
                JOIN users u ON u.id = r.patient_id
                WHERE r.store_id = ?
                ORDER BY r.id DESC
                """,
                (selected_store_id,),
            ).fetchall()
            for r in res_rows:
                entry = dict(r)
                entry["items"] = json.loads(entry["reserved_summary"] or "[]")
                reservations.append(entry)

    return {
        "stores": stores,
        "selected_store_id": selected_store_id,
        "inventory": inventory,
        "reservations": reservations,
    }


@app.patch("/api/pharmacy/inventory")
def update_pharmacy_inventory(
    payload: InventoryUpdateRequest,
    _user: dict = Depends(require_role("pharmacy")),
):
    """Toggle stock availability or update unit price/quantity for a medical store item."""
    with db_session() as conn:
        cur = conn.execute(
            """
            UPDATE store_inventory
            SET in_stock = ?, price = ?, stock_qty = ?
            WHERE store_id = ? AND medicine_id = ?
            """,
            (
                1 if payload.in_stock and payload.stock_qty > 0 else 0,
                payload.price,
                payload.stock_qty,
                payload.store_id,
                payload.medicine_id,
            ),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Inventory item not found for this store")

    return {"message": "Inventory updated"}
