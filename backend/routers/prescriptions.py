"""Digital prescription creation (with magic-byte validation), safety check, and adherence."""

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Request

from audit import log_audit_event
from auth import require_role
from database import db_session
from schemas import AdherenceMarkRequest, CreatePrescriptionRequest, SafetyCheckRequest
from services import check_prescription_safety, validate_attachment_data_url

router = APIRouter(prefix="/api", tags=["prescriptions"])


@router.post("/prescriptions/check-safety")
def preview_prescription_safety(
    payload: SafetyCheckRequest,
    doctor: dict = Depends(require_role("doctor")),
):
    """Run live allergy and duplicate-composition safety checks before prescribing."""
    with db_session() as conn:
        apt = conn.execute(
            "SELECT id FROM appointments WHERE id = ? AND doctor_id = ?",
            (payload.appointment_id, doctor["id"]),
        ).fetchone()
        if not apt:
            raise HTTPException(status_code=404, detail="Appointment not found for this doctor")
        return check_prescription_safety(
            conn, payload.medicine_ids, appointment_id=payload.appointment_id
        )


@router.post("/prescriptions")
def create_prescription(
    payload: CreatePrescriptionRequest,
    request: Request,
    doctor: dict = Depends(require_role("doctor")),
):
    """Validate medicines & attachment magic bytes, save digital Rx, and complete consultation."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    med_ids = [item.medicine_id for item in payload.items]
    request_id = getattr(request.state, "request_id", None)

    safe_attachment = validate_attachment_data_url(payload.attachment_data_url)

    with db_session(immediate=True) as conn:
        apt = conn.execute(
            "SELECT * FROM appointments WHERE id = ? AND doctor_id = ?",
            (payload.appointment_id, doctor["id"]),
        ).fetchone()
        if not apt:
            raise HTTPException(status_code=404, detail="Appointment not found for this doctor")
        if apt["status"] == "cancelled":
            raise HTTPException(status_code=400, detail="Cannot publish a prescription for a cancelled visit")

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
                safe_attachment,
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
        log_audit_event(
            conn,
            actor_user_id=doctor["id"],
            actor_role="doctor",
            action="prescription.created",
            resource_type="prescription",
            resource_id=rx_id,
            details={"appointment_id": payload.appointment_id, "item_count": len(payload.items)},
            request_id=request_id,
        )

    return {"prescription_id": rx_id, "message": "Digital prescription published", "safety": safety}


@router.get("/prescriptions/my")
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


@router.post("/adherence/mark")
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
