"""Shared Pydantic request schemas and field validators for SmartClinic API."""

from datetime import date
import re
from typing import Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from cities import INDIAN_CITIES
from services import DEFAULT_LAT, DEFAULT_LNG

_CITY_MAP = {c["name"].lower(): c["name"] for c in INDIAN_CITIES}
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def parse_iso_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Date must be formatted as YYYY-MM-DD") from exc


def validate_hhmm(value: str, label: str = "Time") -> str:
    try:
        hour, minute = value.split(":")
        h, m = int(hour), int(minute)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"{label} must be formatted as HH:MM") from exc
    if not (0 <= h <= 23 and 0 <= m <= 59):
        raise HTTPException(status_code=400, detail=f"{label} must be between 00:00 and 23:59")
    return f"{h:02d}:{m:02d}"


def validate_email(value: str) -> str:
    clean = value.strip().lower()
    if not _EMAIL_RE.match(clean):
        raise HTTPException(status_code=400, detail="Please enter a valid email address")
    return clean


def normalize_city(value: str, allow_all: bool = False) -> str:
    clean = value.strip()
    if allow_all and clean.lower() == "all":
        return "All"
    canonical = _CITY_MAP.get(clean.lower())
    if not canonical:
        raise HTTPException(status_code=400, detail=f"Unsupported city '{clean}'. Choose a city from /api/cities.")
    return canonical


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=4, max_length=120)
    phone: str = Field(min_length=6, max_length=20)
    password: str = Field(min_length=6, max_length=100)
    role: Literal["patient", "doctor", "pharmacy"] = "patient"
    specialty: Optional[str] = None
    city: str = Field(default="Bhubaneswar", min_length=2, max_length=60)
    allergies: str = ""
    consent_accepted: bool = False


class UpdateCityRequest(BaseModel):
    city: str = Field(min_length=2, max_length=60)


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1)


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
    payment_method: str = "UPI"
    payment_order_id: Optional[str] = None
    idempotency_key: Optional[str] = Field(default=None, max_length=100)
    symptoms: str = Field(min_length=2, max_length=500)
    duration: str = Field(min_length=1, max_length=100)
    known_allergies: str = ""
    vitals_note: str = ""


class CreatePaymentOrderRequest(BaseModel):
    doctor_id: int
    date: str
    slot_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    booking_type: Literal["normal", "emergency"] = "normal"
    idempotency_key: Optional[str] = Field(default=None, max_length=100)
    symptoms: str = Field(min_length=2, max_length=500)
    duration: str = Field(min_length=1, max_length=100)
    known_allergies: str = ""
    vitals_note: str = ""


class SandboxPayRequest(BaseModel):
    order_id: str
    method: Literal["UPI", "Card", "Netbanking", "Wallet"] = "UPI"


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    method: str = "UPI"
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
