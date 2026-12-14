"""Seed realistic Pan-India starter data across all 23 Indian cities for SmartClinic."""

from datetime import date, datetime, timedelta

from cities import INDIAN_CITIES
from database import db_session, hash_password, init_db

# Keep signature demo users first (DOC-101..DOC-112, PAT-101..PAT-102, PHM-101)
CORE_DOCTORS = [
    ("DOC-101", "Dr. Ananya Sharma", "doctor1@smartclinic.local", "9876500001", "General Physician", "Bhubaneswar"),
    ("DOC-102", "Dr. Rohan Verma", "doctor2@smartclinic.local", "9876500002", "ENT & Pediatrics", "Bhubaneswar"),
    ("DOC-103", "Dr. Kavya Nair", "doctor3@smartclinic.local", "9876500003", "Internal Medicine", "Bengaluru"),
    ("DOC-104", "Dr. Arjun Rao", "doctor4@smartclinic.local", "9876500004", "Dermatology & Allergy", "Bengaluru"),
    ("DOC-105", "Dr. Vikram Malhotra", "doctor5@smartclinic.local", "9876500005", "General Physician", "Delhi"),
    ("DOC-106", "Dr. Neha Kapoor", "doctor6@smartclinic.local", "9876500006", "Pediatrics", "Delhi"),
    ("DOC-107", "Dr. Siddharth Joshi", "doctor7@smartclinic.local", "9876500007", "Cardiology & General", "Mumbai"),
    ("DOC-108", "Dr. Meera Kulkarni", "doctor8@smartclinic.local", "9876500008", "ENT Specialist", "Mumbai"),
    ("DOC-109", "Dr. Karthik Reddy", "doctor9@smartclinic.local", "9876500009", "General Medicine", "Hyderabad"),
    ("DOC-110", "Dr. Divya Subramanian", "doctor10@smartclinic.local", "9876500010", "General Physician", "Chennai"),
    ("DOC-111", "Dr. Subhojit Chatterjee", "doctor11@smartclinic.local", "9876500011", "Pulmonology & General", "Kolkata"),
    ("DOC-112", "Dr. Sneha Deshmukh", "doctor12@smartclinic.local", "9876500012", "Family Physician", "Pune"),
]

EXTRA_CITY_DOCTORS = [
    ("Cuttack", "Dr. Biswajit Mohanty", "General Physician", "Dr. Lipika Swain", "Pediatrics"),
    ("Puri", "Dr. Jagannath Panda", "General Medicine", "Dr. Swati Mishra", "ENT & Allergy"),
    ("Rourkela", "Dr. Rajesh Tripathy", "Internal Medicine", "Dr. Sunita Behera", "Family Physician"),
    ("Hyderabad", "Dr. Anusha Goud", "Pediatrics", None, None),
    ("Chennai", "Dr. Arvind Krishnan", "Cardiology & General", None, None),
    ("Kolkata", "Dr. Rituparna Sen", "Dermatology & Allergy", None, None),
    ("Pune", "Dr. Omkar Patwardhan", "ENT Specialist", None, None),
    ("Ahmedabad", "Dr. Harsh Patel", "General Physician", "Dr. Kruti Shah", "Pediatrics"),
    ("Jaipur", "Dr. Aditya Rathore", "Internal Medicine", "Dr. Pooja Sharma", "ENT Specialist"),
    ("Lucknow", "Dr. Faizan Siddiqui", "General Physician", "Dr. Shreya Tiwari", "Family Physician"),
    ("Kochi", "Dr. Nithin Menon", "Pulmonology & General", "Dr. Lakshmi Pillai", "Pediatrics"),
    ("Chandigarh", "Dr. Gurpreet Singh", "General Medicine", "Dr. Simran Kaur", "Dermatology & Allergy"),
    ("Patna", "Dr. Rajeev Ranjan", "General Physician", "Dr. Anjali Verma", "Pediatrics"),
    ("Guwahati", "Dr. Pranab Baruah", "Internal Medicine", "Dr. Monisha Das", "ENT Specialist"),
    ("Indore", "Dr. Vivek Joshi", "General Physician", "Dr. Nidhi Jain", "Family Physician"),
    ("Visakhapatnam", "Dr. Srinivas Naidu", "General Medicine", "Dr. Madhavi Devi", "Pediatrics"),
    ("Ranchi", "Dr. Alok Oraon", "General Physician", "Dr. Priyanka Sinha", "ENT Specialist"),
    ("Nagpur", "Dr. Nikhil Deshpande", "Internal Medicine", "Dr. Pallavi Gadkari", "Pediatrics"),
    ("Bhopal", "Dr. Abhishek Dubey", "General Physician", "Dr. Sakshi Saxena", "Family Physician"),
]

SEED_PATIENTS_AND_PHARMACY = [
    ("PAT-101", "Aarav Patel", "patient1@smartclinic.local", "9876500101", "demo1234", "patient", None, "All", "Penicillin"),
    ("PAT-102", "Priya Nair", "patient2@smartclinic.local", "9876500102", "demo1234", "patient", None, "All", ""),
    ("PHM-101", "Apollo Care Pharmacy", "store1@smartclinic.local", "9876500201", "demo1234", "pharmacy", None, "Bhubaneswar", ""),
]

SEED_MEDICINES = [
    ("Dolo 650", "Paracetamol 650mg", "Analgesic & Antipyretic", 34.0, "15 tablets"),
    ("Calpol 650", "Paracetamol 650mg", "Analgesic & Antipyretic", 31.0, "15 tablets"),
    ("Pacimol 650", "Paracetamol 650mg", "Analgesic & Antipyretic", 28.0, "15 tablets"),
    ("Augmentin 625 Duo", "Amoxicillin 500mg + Clavulanic Acid 125mg", "Antibiotic", 220.0, "10 tablets"),
    ("Moxikind-CV 625", "Amoxicillin 500mg + Clavulanic Acid 125mg", "Antibiotic", 185.0, "10 tablets"),
    ("Clavam 625", "Amoxicillin 500mg + Clavulanic Acid 125mg", "Antibiotic", 205.0, "10 tablets"),
    ("Azithral 500", "Azithromycin 500mg", "Antibiotic", 132.0, "5 tablets"),
    ("Azee 500", "Azithromycin 500mg", "Antibiotic", 118.0, "5 tablets"),
    ("Pan 40", "Pantoprazole 40mg", "Antacid / PPI", 155.0, "15 tablets"),
    ("Pantocid 40", "Pantoprazole 40mg", "Antacid / PPI", 142.0, "15 tablets"),
    ("Montair LC", "Montelukast 10mg + Levocetirizine 5mg", "Anti-allergic", 210.0, "10 tablets"),
    ("Montek LC", "Montelukast 10mg + Levocetirizine 5mg", "Anti-allergic", 178.0, "10 tablets"),
    ("Allegra 120", "Fexofenadine 120mg", "Anti-allergic", 215.0, "10 tablets"),
    ("Fexova 120", "Fexofenadine 120mg", "Anti-allergic", 160.0, "10 tablets"),
    ("Cetzine 10", "Cetirizine 10mg", "Anti-allergic", 22.0, "10 tablets"),
    ("Okacet", "Cetirizine 10mg", "Anti-allergic", 19.0, "10 tablets"),
    ("Electral ORS", "Oral Rehydration Salts (WHO Formula)", "Hydration", 22.0, "1 sachet"),
    ("Becosules", "Vitamin B-Complex + Vitamin C", "Supplement", 52.0, "20 capsules"),
]

# Bhubaneswar keeps its detailed 6-store catalog; every other Indian city gets 3 realistic area stores
BHUBANESWAR_STORES = [
    ("Apollo Care Pharmacy", "Bhubaneswar", "Plot 12, Janpath Road, Saheed Nagar, Bhubaneswar", 20.2915, 85.8435, "22:30", 4.7, 0.95, {"Dolo 650", "Azithral 500"}),
    ("MedPlus Health Hub", "Bhubaneswar", "Shop 4, Jayadev Vihar Square, IRC Village, Bhubaneswar", 20.2980, 85.8215, "23:00", 4.5, 0.92, set()),
    ("Jan Aushadhi Kendra BBSR", "Bhubaneswar", "Unit-4 Market Complex, Near Capital Hospital, Bhubaneswar", 20.2735, 85.8305, "21:00", 4.6, 0.72, {"Augmentin 625 Duo", "Allegra 120", "Pan 40"}),
    ("Kalinga 24x7 Medicals", "Bhubaneswar", "22 Nayapalli Main Road, Near CRP Square, Bhubaneswar", 20.2890, 85.8095, "23:59", 4.4, 1.00, set()),
    ("Utkal Care Chemist", "Bhubaneswar", "18 Bapuji Nagar Main Street, Bhubaneswar", 20.2675, 85.8390, "22:00", 4.1, 0.98, {"Montair LC", "Dolo 650", "Pan 40"}),
    ("GreenLeaf Pharmacy BBSR", "Bhubaneswar", "45 Gajapati Nagar, Near Apollo Hospital, Bhubaneswar", 20.3055, 85.8310, "21:30", 4.3, 0.94, {"Azithral 500", "Moxikind-CV 625"}),
]


def _build_pan_india_stores() -> list[tuple]:
    stores = list(BHUBANESWAR_STORES)
    chains = [
        ("Apollo Pharmacy", "23:00", 4.6, 0.95, {"Dolo 650"}),
        ("MedPlus Care", "22:30", 4.5, 0.91, set()),
        ("Jan Aushadhi Kendra", "21:30", 4.7, 0.72, {"Pan 40", "Azithral 500"}),
    ]
    for city_obj in INDIAN_CITIES:
        if city_obj["name"] == "Bhubaneswar":
            continue
        areas = city_obj["areas"]
        for idx, (chain, close_time, rating, factor, missing) in enumerate(chains):
            area = areas[idx % len(areas)]
            lat = round(area["lat"] + (idx - 1) * 0.004, 4)
            lng = round(area["lng"] + (1 - idx) * 0.004, 4)
            store_name = f"{chain} ({city_obj['name']} - {area['label'].split('/')[0].strip()})"
            address = f"{area['label']}, {city_obj['name']}, {city_obj['state']}"
            stores.append((store_name, city_obj["name"], address, lat, lng, close_time, rating, factor, missing))
    return stores


def seed_database(force: bool = False) -> dict:
    """Populate Pan-India demo data across 23 Indian cities if empty (or reset when force=True)."""
    init_db()
    today = date.today().isoformat()

    all_doctors = list(CORE_DOCTORS)
    next_doc_num = 113
    for city_name, name1, spec1, name2, spec2 in EXTRA_CITY_DOCTORS:
        all_doctors.append(
            (f"DOC-{next_doc_num}", name1, f"doctor{next_doc_num - 100}@smartclinic.local", f"9876500{next_doc_num}", spec1, city_name)
        )
        next_doc_num += 1
        if name2:
            all_doctors.append(
                (f"DOC-{next_doc_num}", name2, f"doctor{next_doc_num - 100}@smartclinic.local", f"9876500{next_doc_num}", spec2, city_name)
            )
            next_doc_num += 1

    all_stores = _build_pan_india_stores()

    with db_session(immediate=True) as conn:
        existing_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if existing_users > 0 and not force:
            return {"seeded": False, "message": "Database already contains data."}

        if force:
            for table in (
                "audit_logs",
                "adherence_logs",
                "reservations",
                "store_inventory",
                "medical_stores",
                "prescription_items",
                "prescriptions",
                "intake_forms",
                "payments",
                "appointments",
                "doctor_availability",
                "medicines",
                "users",
            ):
                conn.execute(f"DELETE FROM {table}")

        pw_hash = hash_password("demo1234")
        user_ids = {}
        doctor_ids = []

        for unique_code, full_name, email, phone, specialty, city in all_doctors:
            cur = conn.execute(
                """
                INSERT INTO users (unique_code, full_name, email, phone, password_hash, role, specialty, city, allergies)
                VALUES (?, ?, ?, ?, ?, 'doctor', ?, ?, '')
                """,
                (unique_code, full_name, email, phone, pw_hash, specialty, city),
            )
            uid = cur.lastrowid
            user_ids[unique_code] = uid
            doctor_ids.append((uid, unique_code))

        for unique_code, full_name, email, phone, _raw_pw, role, specialty, city, allergies in SEED_PATIENTS_AND_PHARMACY:
            cur = conn.execute(
                """
                INSERT INTO users (unique_code, full_name, email, phone, password_hash, role, specialty, city, allergies)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (unique_code, full_name, email, phone, pw_hash, role, specialty, city, allergies),
            )
            user_ids[unique_code] = cur.lastrowid

        avail_rows = []
        for idx, (doc_id, _code) in enumerate(doctor_ids):
            avail_rows.append(
                (
                    doc_id,
                    today,
                    "21:30" if idx % 2 == 0 else "20:30",
                    20 if idx % 2 == 0 else 15,
                    10 if idx % 2 == 0 else 12,
                    150.0 if idx % 2 == 0 else 200.0,
                    3 if idx % 2 == 0 else 2,
                    350.0 if idx % 2 == 0 else 450.0,
                    1,
                )
            )

        conn.executemany(
            """
            INSERT INTO doctor_availability
                (doctor_id, date, available_until, max_patients, avg_consult_mins, advance_fee, emergency_slots, emergency_fee, is_open)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            avail_rows,
        )

        med_ids = {}
        for brand_name, composition, category, approx_price, unit_label in SEED_MEDICINES:
            cur = conn.execute(
                """
                INSERT INTO medicines (brand_name, composition, category, approx_price, unit_label)
                VALUES (?, ?, ?, ?, ?)
                """,
                (brand_name, composition, category, approx_price, unit_label),
            )
            med_ids[brand_name] = cur.lastrowid

        store_owner_id = user_ids["PHM-101"]
        inventory_rows = []
        for idx, (name, city, address, lat, lng, open_until, rating, factor, missing) in enumerate(all_stores):
            owner = store_owner_id if idx == 0 else None
            cur = conn.execute(
                """
                INSERT INTO medical_stores (owner_user_id, name, city, address, latitude, longitude, open_until, rating)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (owner, name, city, address, lat, lng, open_until, rating),
            )
            s_id = cur.lastrowid
            for brand_name, _comp, _cat, base_price, _unit in SEED_MEDICINES:
                m_id = med_ids[brand_name]
                in_stock = 0 if brand_name in missing else 1
                qty = 0 if not in_stock else 24
                inventory_rows.append((s_id, m_id, in_stock, round(base_price * factor, 2), qty))

        conn.executemany(
            """
            INSERT INTO store_inventory (store_id, medicine_id, in_stock, price, stock_qty)
            VALUES (?, ?, ?, ?, ?)
            """,
            inventory_rows,
        )

        doc1_id = user_ids["DOC-101"]
        pat1_id = user_ids["PAT-101"]
        pat2_id = user_ids["PAT-102"]

        now = datetime.now()
        cur1 = conn.execute(
            """
            INSERT INTO appointments
                (patient_id, doctor_id, date, slot_time, booking_type, advance_paid, payment_method, payment_status, token_number, queue_position, is_priority, status, started_at, completed_at)
            VALUES (?, ?, ?, ?, 'normal', ?, 'UPI Demo', 'paid', 'T-01', 1, 0, 'completed', ?, ?)
            """,
            (
                pat1_id,
                doc1_id,
                today,
                "10:00",
                150.0,
                (now - timedelta(minutes=25)).isoformat(timespec="seconds"),
                (now - timedelta(minutes=15)).isoformat(timespec="seconds"),
            ),
        )
        apt1_id = cur1.lastrowid

        cur2 = conn.execute(
            """
            INSERT INTO appointments
                (patient_id, doctor_id, date, slot_time, booking_type, advance_paid, payment_method, payment_status, token_number, queue_position, is_priority, status, started_at)
            VALUES (?, ?, ?, ?, 'normal', ?, 'UPI Demo', 'paid', 'T-02', 2, 0, 'in_consultation', ?)
            """,
            (pat2_id, doc1_id, today, "10:15", 150.0, (now - timedelta(minutes=6)).isoformat(timespec="seconds")),
        )
        apt2_id = cur2.lastrowid

        conn.execute(
            """
            INSERT INTO intake_forms (appointment_id, symptoms, duration, known_allergies, vitals_note)
            VALUES (?, ?, ?, ?, ?)
            """,
            (apt1_id, "Mild fever and throat irritation", "2 days", "Penicillin", "Temp 100.4 F"),
        )
        conn.execute(
            """
            INSERT INTO intake_forms (appointment_id, symptoms, duration, known_allergies, vitals_note)
            VALUES (?, ?, ?, ?, ?)
            """,
            (apt2_id, "Seasonal cold and mild headache", "1 day", "", "BP normal"),
        )

        rx_cur = conn.execute(
            """
            INSERT INTO prescriptions (appointment_id, doctor_advice, diet_plan, attachment_note)
            VALUES (?, ?, ?, ?)
            """,
            (
                apt1_id,
                "Rest well, monitor temperature twice daily, and avoid cold drinks for 4 days.",
                "Warm water, khichdi/soup, steamed vegetables, and plenty of fluids.",
                "Routine OPD Assessment",
            ),
        )
        rx_id = rx_cur.lastrowid

        conn.executemany(
            """
            INSERT INTO prescription_items (prescription_id, medicine_id, dosage, morning, afternoon, night, meal_rule, duration_days)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (rx_id, med_ids["Dolo 650"], "1 tablet", 1, 0, 1, "after_food", 3),
                (rx_id, med_ids["Pan 40"], "1 tablet", 1, 0, 0, "before_food", 5),
                (rx_id, med_ids["Electral ORS"], "1 sachet in 1L water", 0, 1, 0, "anytime", 3),
            ],
        )

    return {
        "seeded": True,
        "message": f"Seeded SmartClinic Pan-India demo database ({len(all_doctors)} doctors, {len(all_stores)} stores across {len(INDIAN_CITIES)} cities).",
    }


if __name__ == "__main__":
    print(seed_database(force=True)["message"])
