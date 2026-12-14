"""Medicines catalog, alternatives, pharmacy ranking/holds, and ownership-enforced pharmacy portal."""

from datetime import datetime, timedelta
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from audit import log_audit_event
from auth import get_current_user, require_role
from database import db_session
from schemas import InventoryUpdateRequest, ReserveStoreRequest, StoreRecommendRequest
from services import (
    cancel_reservation_and_restore,
    expire_and_restore_reservations,
    recommend_stores_for_prescription,
)

router = APIRouter(prefix="/api", tags=["medicines", "stores", "pharmacy"])


@router.get("/medicines")
def list_medicines(
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    """List medicines optionally filtered by brand name, composition, or category."""
    where_sql = " WHERE 1=1"
    params: list = []
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        where_sql += " AND (brand_name LIKE ? OR composition LIKE ? OR category LIKE ?)"
        params.extend([pattern, pattern, pattern])

    with db_session() as conn:
        total = conn.execute(f"SELECT COUNT(*) FROM medicines{where_sql}", params).fetchone()[0]
        rows = conn.execute(
            f"""
            SELECT id, brand_name, composition, category, approx_price, unit_label
            FROM medicines{where_sql}
            ORDER BY composition, approx_price ASC
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        ).fetchall()
    return {"medicines": [dict(r) for r in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/medicines/{medicine_id}/alternatives")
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


@router.get("/stores")
def list_stores(
    city: Optional[str] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    """List medical stores optionally filtered by city with aggregate inventory counts."""
    with db_session() as conn:
        if city and city.strip().lower() != "all":
            total = conn.execute(
                "SELECT COUNT(*) FROM medical_stores WHERE LOWER(city) = LOWER(?)",
                (city.strip(),),
            ).fetchone()[0]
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
                LIMIT ? OFFSET ?
                """,
                (city.strip(), limit, offset),
            ).fetchall()
        else:
            total = conn.execute("SELECT COUNT(*) FROM medical_stores").fetchone()[0]
            rows = conn.execute(
                """
                SELECT ms.*,
                       SUM(CASE WHEN si.in_stock = 1 AND si.stock_qty > 0 THEN 1 ELSE 0 END) AS in_stock_count,
                       COUNT(si.medicine_id) AS total_catalog_count
                FROM medical_stores ms
                LEFT JOIN store_inventory si ON si.store_id = ms.id
                GROUP BY ms.id
                ORDER BY ms.city ASC, ms.rating DESC
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            ).fetchall()
    return {
        "city": city or "All",
        "total": total,
        "limit": limit,
        "offset": offset,
        "stores": [dict(r) for r in rows],
    }


@router.post("/stores/recommend")
def recommend_stores(
    payload: StoreRecommendRequest,
    user: dict = Depends(get_current_user),
):
    """Score medical stores in the selected city (or nearest across India) for a prescription."""
    with db_session() as conn:
        rx = conn.execute(
            """
            SELECT p.id, a.patient_id
            FROM prescriptions p
            JOIN appointments a ON a.id = p.appointment_id
            WHERE p.id = ?
            """,
            (payload.prescription_id,),
        ).fetchone()
        if not rx:
            raise HTTPException(status_code=404, detail="Prescription not found")
        if user["role"] == "patient" and rx["patient_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="You can only query recommendations for your own prescriptions")
        return recommend_stores_for_prescription(
            conn, payload.prescription_id, payload.latitude, payload.longitude, payload.city
        )


@router.post("/stores/reserve")
def reserve_at_store(
    payload: ReserveStoreRequest,
    request: Request,
    patient: dict = Depends(require_role("patient")),
):
    """Hold available prescription medicines at the selected medical store for 30 minutes."""
    expires_at = (datetime.now() + timedelta(minutes=30)).isoformat(timespec="seconds")
    request_id = getattr(request.state, "request_id", None)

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
                upd = conn.execute(
                    """
                    UPDATE store_inventory
                    SET stock_qty = stock_qty - 1,
                        in_stock = CASE WHEN stock_qty - 1 <= 0 THEN 0 ELSE in_stock END
                    WHERE store_id = ? AND medicine_id = ? AND stock_qty > 0
                    """,
                    (payload.store_id, item["available_medicine_id"]),
                )
                if upd.rowcount == 0:
                    raise HTTPException(
                        status_code=409,
                        detail=f"Stock changed for {item['available_brand']}. Please refresh store availability.",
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
        log_audit_event(
            conn,
            actor_user_id=patient["id"],
            actor_role="patient",
            action="store.reserved",
            resource_type="reservation",
            resource_id=res_id,
            details={"store_id": payload.store_id, "prescription_id": payload.prescription_id},
            request_id=request_id,
        )

    return {
        "reservation_id": res_id,
        "store_name": store_match["name"],
        "expires_at": expires_at,
        "total_estimated_cost": store_match["total_estimated_cost"],
        "message": "Medicines reserved for 30 minutes",
    }


@router.post("/stores/reservations/{reservation_id}/cancel")
def cancel_reservation(
    reservation_id: int,
    request: Request,
    patient: dict = Depends(require_role("patient")),
):
    """Cancel an active 30-minute store hold and restore stock immediately."""
    request_id = getattr(request.state, "request_id", None)
    with db_session(immediate=True) as conn:
        ok = cancel_reservation_and_restore(conn, reservation_id, patient["id"])
        if not ok:
            raise HTTPException(status_code=404, detail="Active reservation not found")
        log_audit_event(
            conn,
            actor_user_id=patient["id"],
            actor_role="patient",
            action="store.reservation_cancelled",
            resource_type="reservation",
            resource_id=reservation_id,
            request_id=request_id,
        )
    return {"message": "Reservation cancelled and stock restored"}


@router.get("/stores/reservations/my")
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


@router.get("/pharmacy/dashboard")
def get_pharmacy_dashboard(
    store_id: Optional[int] = Query(default=None),
    user: dict = Depends(require_role("pharmacy")),
):
    """Return ONLY stores owned by the logged-in pharmacy account, its inventory, and holds."""
    with db_session(immediate=True) as conn:
        expire_and_restore_reservations(conn)
        owned_stores = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, owner_user_id, name, city, address, open_until, rating
                FROM medical_stores
                WHERE owner_user_id = ?
                ORDER BY city, id
                """,
                (user["id"],),
            ).fetchall()
        ]
        owned_ids = {s["id"] for s in owned_stores}

        if store_id is not None and store_id not in owned_ids:
            raise HTTPException(
                status_code=403,
                detail="Access denied: you can only view medical stores owned by your pharmacy account.",
            )

        selected_store_id = store_id if store_id is not None else (owned_stores[0]["id"] if owned_stores else None)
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
        "stores": owned_stores,
        "selected_store_id": selected_store_id,
        "inventory": inventory,
        "reservations": reservations,
    }


@router.patch("/pharmacy/inventory")
def update_pharmacy_inventory(
    payload: InventoryUpdateRequest,
    request: Request,
    user: dict = Depends(require_role("pharmacy")),
):
    """Toggle stock availability or update price/qty strictly for a store owned by the caller."""
    request_id = getattr(request.state, "request_id", None)
    with db_session(immediate=True) as conn:
        store = conn.execute(
            "SELECT id, owner_user_id, name FROM medical_stores WHERE id = ?",
            (payload.store_id,),
        ).fetchone()
        if not store:
            raise HTTPException(status_code=404, detail="Medical store not found")
        if store["owner_user_id"] != user["id"]:
            raise HTTPException(
                status_code=403,
                detail="Access denied: you can only update inventory for your own pharmacy store.",
            )

        effective_in_stock = 1 if payload.in_stock and payload.stock_qty > 0 else 0
        cur = conn.execute(
            """
            UPDATE store_inventory
            SET in_stock = ?, price = ?, stock_qty = ?
            WHERE store_id = ? AND medicine_id = ?
            """,
            (
                effective_in_stock,
                payload.price,
                payload.stock_qty,
                payload.store_id,
                payload.medicine_id,
            ),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Inventory item not found for this store")

        log_audit_event(
            conn,
            actor_user_id=user["id"],
            actor_role="pharmacy",
            action="inventory.updated",
            resource_type="store_inventory",
            resource_id=f"{payload.store_id}:{payload.medicine_id}",
            details={
                "in_stock": bool(effective_in_stock),
                "price": payload.price,
                "stock_qty": payload.stock_qty,
            },
            request_id=request_id,
        )

    return {"message": "Inventory updated"}
