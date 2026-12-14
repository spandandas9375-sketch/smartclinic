"""Domain services: rolling ETA, safety guardrails, reservations, and Pan-India store ranking."""

import base64
import binascii
from datetime import datetime
import json
import math
import sqlite3

from fastapi import HTTPException

from cities import INDIAN_CITIES

DEFAULT_LAT = 20.2961
DEFAULT_LNG = 85.8245
MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024  # 2 MB decoded

ALLOWED_ATTACHMENT_PREFIXES = {
    "data:image/png;base64,": "image/png",
    "data:image/jpeg;base64,": "image/jpeg",
    "data:image/webp;base64,": "image/webp",
    "data:application/pdf;base64,": "application/pdf",
}

LEGAL_QUEUE_TRANSITIONS: dict[str, set[str]] = {
    "booked": {"start", "hold", "priority", "complete", "cancel"},
    "waiting": {"start", "hold", "priority", "complete", "cancel"},
    "on_hold": {"start", "hold", "priority", "complete", "cancel"},
    "in_consultation": {"hold", "complete", "cancel"},
    "completed": set(),
    "cancelled": set(),
}


def validate_attachment_data_url(data_url: str | None) -> str | None:
    """Restrict uploads to PNG/JPEG/WEBP/PDF base64 data URLs and verify file magic bytes."""
    if not data_url:
        return None

    mime = None
    b64_payload = ""
    for prefix, allowed_mime in ALLOWED_ATTACHMENT_PREFIXES.items():
        if data_url.startswith(prefix):
            mime = allowed_mime
            b64_payload = data_url[len(prefix):]
            break

    if not mime:
        raise HTTPException(
            status_code=400,
            detail="Only PNG, JPEG, WEBP images or PDF documents are accepted (SVG/HTML/other types rejected).",
        )

    try:
        raw = base64.b64decode(b64_payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Attachment contains invalid base64 data") from exc

    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="Attachment file is empty")
    if len(raw) > MAX_ATTACHMENT_BYTES:
        raise HTTPException(status_code=400, detail="Attachment exceeds the 2 MB maximum size")

    valid_magic = (
        (mime == "image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n"))
        or (mime == "image/jpeg" and raw.startswith(b"\xff\xd8\xff"))
        or (mime == "image/webp" and len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")
        or (mime == "application/pdf" and raw.startswith(b"%PDF-"))
    )
    if not valid_magic:
        raise HTTPException(
            status_code=400,
            detail=f"Attachment file content does not match declared type ({mime}).",
        )

    return data_url


def is_legal_queue_transition(current_status: str, action: str) -> bool:
    """Check whether a doctor queue action is legal for the current appointment state."""
    return action in LEGAL_QUEUE_TRANSITIONS.get(current_status, set())

ALLERGY_CLASS_SYNONYMS = {
    "penicillin": ["amoxicillin", "ampicillin", "clavulanic", "penicillin"],
    "sulfa": ["sulfamethoxazole", "sulfasalazine", "sulfa"],
    "nsaid": ["ibuprofen", "diclofenac", "naproxen", "aspirin"],
    "macrolide": ["azithromycin", "erythromycin", "clarithromycin"],
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return great-circle distance between two GPS coordinates in kilometers."""
    radius_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(radius_km * c, 2)


def find_nearest_city_with_distance(lat: float, lng: float) -> tuple[dict, float]:
    """Return the closest supported Indian city and its distance in kilometers."""
    scored = [(c, haversine_km(lat, lng, c["latitude"], c["longitude"])) for c in INDIAN_CITIES]
    return min(scored, key=lambda item: item[1])


def find_nearest_city(lat: float, lng: float) -> dict:
    """Identify the closest supported Indian city center to the given GPS coordinates."""
    city, _dist = find_nearest_city_with_distance(lat, lng)
    return city


def compute_rolling_avg_consult_mins(
    conn: sqlite3.Connection, doctor_id: int, default_mins: int = 10
) -> int:
    """Estimate consult pace using the last 5 completed visits when timestamps exist."""
    rows = conn.execute(
        """
        SELECT started_at, completed_at
        FROM appointments
        WHERE doctor_id = ?
          AND status = 'completed'
          AND started_at IS NOT NULL
          AND completed_at IS NOT NULL
        ORDER BY completed_at DESC
        LIMIT 5
        """,
        (doctor_id,),
    ).fetchall()

    durations = []
    for row in rows:
        try:
            start = datetime.fromisoformat(row["started_at"])
            end = datetime.fromisoformat(row["completed_at"])
            mins = (end - start).total_seconds() / 60.0
            if 2.0 <= mins <= 45.0:
                durations.append(mins)
        except ValueError:
            continue

    if not durations:
        return default_mins
    return max(3, round(sum(durations) / len(durations)))


def parse_allergy_terms(*raw_strings: str) -> list[str]:
    """Split comma/semicolon-separated allergy descriptions into normalized terms."""
    terms = []
    for raw in raw_strings:
        if not raw:
            continue
        for chunk in raw.replace(";", ",").split(","):
            clean = chunk.strip().lower()
            if clean and clean not in terms:
                terms.append(clean)
    return terms


def check_prescription_safety(
    conn: sqlite3.Connection,
    medicine_ids: list[int],
    patient_id: int | None = None,
    appointment_id: int | None = None,
) -> dict:
    """Check selected medicines for allergy conflicts and duplicate active compositions."""
    if not medicine_ids:
        return {"allergy_warnings": [], "duplicate_warnings": [], "has_warnings": False}

    placeholders = ",".join("?" for _ in medicine_ids)
    med_rows = conn.execute(
        f"SELECT id, brand_name, composition FROM medicines WHERE id IN ({placeholders})",
        medicine_ids,
    ).fetchall()
    med_map = {row["id"]: dict(row) for row in med_rows}

    allergy_sources = []
    if patient_id is not None:
        user_row = conn.execute("SELECT allergies FROM users WHERE id = ?", (patient_id,)).fetchone()
        if user_row:
            allergy_sources.append(user_row["allergies"])

    if appointment_id is not None:
        intake_row = conn.execute(
            """
            SELECT i.known_allergies, u.allergies
            FROM appointments a
            JOIN users u ON u.id = a.patient_id
            LEFT JOIN intake_forms i ON i.appointment_id = a.id
            WHERE a.id = ?
            """,
            (appointment_id,),
        ).fetchone()
        if intake_row:
            allergy_sources.extend([intake_row["known_allergies"] or "", intake_row["allergies"] or ""])

    allergy_terms = parse_allergy_terms(*allergy_sources)
    allergy_warnings = []

    for mid in medicine_ids:
        med = med_map.get(mid)
        if not med:
            continue
        haystack = f"{med['brand_name']} {med['composition']}".lower()
        for term in allergy_terms:
            related_keywords = ALLERGY_CLASS_SYNONYMS.get(term, [term])
            if any(kw in haystack for kw in related_keywords):
                allergy_warnings.append(
                    f"Allergy Alert: {med['brand_name']} ({med['composition']}) may conflict with patient allergy '{term}'."
                )
                break

    by_comp: dict[str, list[str]] = {}
    for mid in medicine_ids:
        med = med_map.get(mid)
        if not med:
            continue
        by_comp.setdefault(med["composition"].lower(), []).append(med["brand_name"])

    duplicate_warnings = [
        f"Duplicate Composition: {', '.join(brands)} share the same active ingredient."
        for brands in by_comp.values()
        if len(brands) > 1
    ]

    return {
        "allergy_warnings": allergy_warnings,
        "duplicate_warnings": duplicate_warnings,
        "has_warnings": bool(allergy_warnings or duplicate_warnings),
    }


def _restore_inventory_for_reservation(conn: sqlite3.Connection, store_id: int, summary_json: str) -> None:
    """Return reserved units back to store_inventory when a hold expires or is cancelled."""
    try:
        items = json.loads(summary_json or "[]")
    except json.JSONDecodeError:
        return
    for item in items:
        med_id = item.get("available_medicine_id")
        if med_id is None:
            continue
        conn.execute(
            """
            UPDATE store_inventory
            SET stock_qty = stock_qty + 1,
                in_stock = 1
            WHERE store_id = ? AND medicine_id = ?
            """,
            (store_id, med_id),
        )


def expire_and_restore_reservations(conn: sqlite3.Connection) -> None:
    """Expire elapsed active reservations and safely restore held stock once."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    expired_rows = conn.execute(
        """
        SELECT id, store_id, reserved_summary
        FROM reservations
        WHERE status = 'active' AND expires_at < ? AND stock_restored = 0
        """,
        (now_iso,),
    ).fetchall()

    for row in expired_rows:
        _restore_inventory_for_reservation(conn, row["store_id"], row["reserved_summary"])
        conn.execute(
            "UPDATE reservations SET status = 'expired', stock_restored = 1 WHERE id = ?",
            (row["id"],),
        )


def cancel_reservation_and_restore(conn: sqlite3.Connection, reservation_id: int, patient_id: int) -> bool:
    """Cancel an active patient reservation and restore inventory immediately."""
    row = conn.execute(
        """
        SELECT id, store_id, reserved_summary, status, stock_restored
        FROM reservations
        WHERE id = ? AND patient_id = ?
        """,
        (reservation_id, patient_id),
    ).fetchone()
    if not row or row["status"] != "active":
        return False

    if row["stock_restored"] == 0:
        _restore_inventory_for_reservation(conn, row["store_id"], row["reserved_summary"])
    conn.execute(
        "UPDATE reservations SET status = 'cancelled', stock_restored = 1 WHERE id = ?",
        (reservation_id,),
    )
    return True


def recommend_stores_for_prescription(
    conn: sqlite3.Connection,
    prescription_id: int,
    patient_lat: float = DEFAULT_LAT,
    patient_lng: float = DEFAULT_LNG,
    city: str | None = None,
) -> dict:
    """Rank medical stores in the selected city (or nearest across India) by Rx fulfillment, distance & price."""
    rx_items = conn.execute(
        """
        SELECT pi.id AS item_id, pi.medicine_id, m.brand_name, m.composition, m.unit_label
        FROM prescription_items pi
        JOIN medicines m ON m.id = pi.medicine_id
        WHERE pi.prescription_id = ?
        """,
        (prescription_id,),
    ).fetchall()

    if not rx_items:
        return {"prescription_id": prescription_id, "stores": []}

    if city and city.strip().lower() != "all":
        stores = conn.execute(
            "SELECT id, name, city, address, latitude, longitude, open_until, rating FROM medical_stores WHERE LOWER(city) = LOWER(?)",
            (city.strip(),),
        ).fetchall()
    else:
        stores = conn.execute(
            "SELECT id, name, city, address, latitude, longitude, open_until, rating FROM medical_stores"
        ).fetchall()

    inv_rows = conn.execute(
        """
        SELECT si.store_id, si.medicine_id, si.in_stock, si.price, si.stock_qty,
               m.brand_name, m.composition
        FROM store_inventory si
        JOIN medicines m ON m.id = si.medicine_id
        """
    ).fetchall()

    inv_by_store: dict[int, list[dict]] = {}
    for row in inv_rows:
        inv_by_store.setdefault(row["store_id"], []).append(dict(row))

    ranked = []
    for store in stores:
        store_inv = inv_by_store.get(store["id"], [])
        distance_km = haversine_km(patient_lat, patient_lng, store["latitude"], store["longitude"])

        item_matches = []
        fulfilled_count = 0
        exact_count = 0
        alt_count = 0
        total_cost = 0.0

        for rx in rx_items:
            exact_match = next(
                (i for i in store_inv if i["medicine_id"] == rx["medicine_id"] and i["in_stock"] == 1 and i["stock_qty"] > 0),
                None,
            )
            if exact_match:
                fulfilled_count += 1
                exact_count += 1
                total_cost += exact_match["price"]
                item_matches.append(
                    {
                        "prescribed_brand": rx["brand_name"],
                        "composition": rx["composition"],
                        "match_type": "exact",
                        "available_brand": exact_match["brand_name"],
                        "available_medicine_id": exact_match["medicine_id"],
                        "price": exact_match["price"],
                    }
                )
                continue

            alt_candidates = [
                i
                for i in store_inv
                if i["composition"].lower() == rx["composition"].lower()
                and i["in_stock"] == 1
                and i["stock_qty"] > 0
            ]
            alt_candidates.sort(key=lambda x: x["price"])
            if alt_candidates:
                best_alt = alt_candidates[0]
                fulfilled_count += 1
                alt_count += 1
                total_cost += best_alt["price"]
                item_matches.append(
                    {
                        "prescribed_brand": rx["brand_name"],
                        "composition": rx["composition"],
                        "match_type": "alternative",
                        "available_brand": best_alt["brand_name"],
                        "available_medicine_id": best_alt["medicine_id"],
                        "price": best_alt["price"],
                    }
                )
            else:
                item_matches.append(
                    {
                        "prescribed_brand": rx["brand_name"],
                        "composition": rx["composition"],
                        "match_type": "unavailable",
                        "available_brand": None,
                        "available_medicine_id": None,
                        "price": None,
                    }
                )

        total_items = len(rx_items)
        fulfillment_ratio = fulfilled_count / total_items
        score = (
            (fulfillment_ratio * 1000.0)
            + (exact_count * 12.0)
            - (distance_km * 18.0)
            + (store["rating"] * 5.0)
            - (total_cost * 0.03)
        )

        ranked.append(
            {
                "store_id": store["id"],
                "name": store["name"],
                "city": store["city"],
                "address": store["address"],
                "latitude": store["latitude"],
                "longitude": store["longitude"],
                "open_until": store["open_until"],
                "rating": store["rating"],
                "distance_km": distance_km,
                "fulfilled_count": fulfilled_count,
                "exact_count": exact_count,
                "alternative_count": alt_count,
                "total_items": total_items,
                "is_full_match": fulfilled_count == total_items,
                "total_estimated_cost": round(total_cost, 2),
                "score": round(score, 2),
                "is_best_choice": False,
                "reason_badge": "",
                "items": item_matches,
            }
        )

    ranked.sort(key=lambda s: s["score"], reverse=True)
    # In All-India GPS mode, keep closest 8 stores so the list & map stay focused
    if not city or city.strip().lower() == "all":
        ranked_by_dist = sorted(ranked, key=lambda s: s["distance_km"])[:8]
        ranked_by_dist.sort(key=lambda s: s["score"], reverse=True)
        ranked = ranked_by_dist

    if ranked and ranked[0]["fulfilled_count"] > 0:
        winner = ranked[0]
        winner["is_best_choice"] = True
        if winner["is_full_match"] and winner["alternative_count"] == 0:
            winner["reason_badge"] = f"Best Choice • All {winner['total_items']} exact items • {winner['distance_km']} km"
        elif winner["is_full_match"]:
            winner["reason_badge"] = (
                f"Best Choice • Full Rx (incl. {winner['alternative_count']} composition alt) • {winner['distance_km']} km"
            )
        else:
            winner["reason_badge"] = f"Best Available • {winner['fulfilled_count']}/{winner['total_items']} items"

    return {"prescription_id": prescription_id, "city": city or "All", "stores": ranked}
