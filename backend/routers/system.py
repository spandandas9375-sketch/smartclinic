"""Health, readiness, and Pan-India city discovery endpoints."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from cities import INDIAN_CITIES
from config import DB_PATH, DEMO_MODE, IS_EPHEMERAL_STORAGE, PRIVACY_NOTICE_VERSION
from database import db_session
from services import find_nearest_city_with_distance

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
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
    return {
        "status": "ok",
        "country": "India",
        "database": DB_PATH.name,
        "demo_mode": DEMO_MODE,
        "ephemeral_storage": IS_EPHEMERAL_STORAGE,
        "privacy_notice_version": PRIVACY_NOTICE_VERSION,
        "counts": counts,
    }


@router.get("/ready")
def readiness_check():
    """Lightweight DB readiness probe for container orchestrators and uptime monitors."""
    with db_session() as conn:
        conn.execute("SELECT 1").fetchone()
    return {"ready": True, "ephemeral_storage": IS_EPHEMERAL_STORAGE}


@router.get("/cities")
def list_cities(
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
):
    """Return supported Indian cities with doctor/store counts and nearest-city GPS lookup."""
    with db_session() as conn:
        doc_counts = {
            row[0].lower(): row[1]
            for row in conn.execute(
                "SELECT city, COUNT(*) FROM users WHERE role = 'doctor' GROUP BY city"
            ).fetchall()
        }
        store_counts = {
            row[0].lower(): row[1]
            for row in conn.execute("SELECT city, COUNT(*) FROM medical_stores GROUP BY city").fetchall()
        }

    enriched = []
    for city in INDIAN_CITIES:
        key = city["name"].lower()
        enriched.append(
            {
                **city,
                "doctor_count": doc_counts.get(key, 0),
                "store_count": store_counts.get(key, 0),
            }
        )

    nearest_name = None
    nearest_distance_km = None
    if lat is not None and lng is not None:
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
            raise HTTPException(status_code=400, detail="Invalid GPS latitude or longitude")
        nearest_obj, nearest_distance_km = find_nearest_city_with_distance(lat, lng)
        nearest_name = nearest_obj["name"]

    return {
        "cities": enriched,
        "nearest_city": nearest_name,
        "nearest_distance_km": nearest_distance_km,
    }
