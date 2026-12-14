PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unique_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('patient', 'doctor', 'pharmacy')),
    specialty TEXT,
    city TEXT NOT NULL DEFAULT 'Bhubaneswar',
    allergies TEXT NOT NULL DEFAULT '',
    consent_given_at TEXT,
    privacy_notice_version TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_role_city ON users (role, city);

CREATE TABLE IF NOT EXISTS doctor_availability (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    available_until TEXT NOT NULL,
    max_patients INTEGER NOT NULL CHECK (max_patients > 0),
    avg_consult_mins INTEGER NOT NULL DEFAULT 10,
    advance_fee REAL NOT NULL DEFAULT 150.0,
    emergency_slots INTEGER NOT NULL DEFAULT 3 CHECK (emergency_slots >= 0),
    emergency_fee REAL NOT NULL DEFAULT 350.0 CHECK (emergency_fee >= 0),
    is_open INTEGER NOT NULL DEFAULT 1,
    UNIQUE (doctor_id, date)
);

CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doctor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    slot_time TEXT NOT NULL,
    booking_type TEXT NOT NULL DEFAULT 'normal'
        CHECK (booking_type IN ('normal', 'emergency')),
    advance_paid REAL NOT NULL DEFAULT 0.0,
    payment_method TEXT NOT NULL DEFAULT 'UPI',
    payment_gateway TEXT NOT NULL DEFAULT 'razorpay_sandbox',
    payment_order_id TEXT,
    payment_id TEXT,
    payment_status TEXT NOT NULL DEFAULT 'paid'
        CHECK (payment_status IN ('pending', 'paid', 'refund_eligible', 'refunded')),
    token_number TEXT NOT NULL,
    queue_position INTEGER NOT NULL,
    is_priority INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'waiting'
        CHECK (status IN ('booked', 'waiting', 'in_consultation', 'on_hold', 'completed', 'cancelled')),
    started_at TEXT,
    completed_at TEXT,
    idempotency_key TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_appointments_doc_date ON appointments (doctor_id, date, status);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments (patient_id, date);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL UNIQUE,
    payment_id TEXT,
    signature TEXT,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doctor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    appointment_id INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
    appointment_date TEXT NOT NULL,
    slot_time TEXT NOT NULL,
    booking_type TEXT NOT NULL CHECK (booking_type IN ('normal', 'emergency')),
    amount_inr REAL NOT NULL CHECK (amount_inr >= 0),
    amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    gateway TEXT NOT NULL CHECK (gateway IN ('razorpay', 'razorpay_sandbox')),
    method TEXT NOT NULL DEFAULT 'UPI',
    status TEXT NOT NULL DEFAULT 'created'
        CHECK (status IN ('created', 'paid', 'failed', 'refund_eligible', 'refunded')),
    refund_id TEXT,
    idempotency_key TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    verified_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_payments_patient ON payments (patient_id, created_at);

CREATE TABLE IF NOT EXISTS intake_forms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
    symptoms TEXT NOT NULL,
    duration TEXT NOT NULL,
    known_allergies TEXT NOT NULL DEFAULT '',
    vitals_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS prescriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
    doctor_advice TEXT NOT NULL,
    diet_plan TEXT NOT NULL,
    attachment_note TEXT NOT NULL DEFAULT '',
    attachment_data_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_name TEXT NOT NULL UNIQUE,
    composition TEXT NOT NULL,
    category TEXT NOT NULL,
    approx_price REAL NOT NULL,
    unit_label TEXT NOT NULL DEFAULT '10 tablets'
);

CREATE TABLE IF NOT EXISTS prescription_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    medicine_id INTEGER NOT NULL REFERENCES medicines(id),
    dosage TEXT NOT NULL,
    morning INTEGER NOT NULL DEFAULT 0,
    afternoon INTEGER NOT NULL DEFAULT 0,
    night INTEGER NOT NULL DEFAULT 0,
    meal_rule TEXT NOT NULL DEFAULT 'after_food'
        CHECK (meal_rule IN ('before_food', 'after_food', 'anytime')),
    duration_days INTEGER NOT NULL DEFAULT 5
);

CREATE TABLE IF NOT EXISTS medical_stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_user_id INTEGER REFERENCES users(id),
    name TEXT NOT NULL UNIQUE,
    city TEXT NOT NULL DEFAULT 'Bhubaneswar',
    address TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    open_until TEXT NOT NULL,
    rating REAL NOT NULL DEFAULT 4.2
);

CREATE INDEX IF NOT EXISTS idx_stores_city ON medical_stores (city);

CREATE TABLE IF NOT EXISTS store_inventory (
    store_id INTEGER NOT NULL REFERENCES medical_stores(id) ON DELETE CASCADE,
    medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
    in_stock INTEGER NOT NULL DEFAULT 1,
    price REAL NOT NULL,
    stock_qty INTEGER NOT NULL DEFAULT 20,
    PRIMARY KEY (store_id, medicine_id)
);

CREATE INDEX IF NOT EXISTS idx_store_inventory_med ON store_inventory (medicine_id, in_stock);

CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    store_id INTEGER NOT NULL REFERENCES medical_stores(id) ON DELETE CASCADE,
    prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'picked_up', 'expired', 'cancelled')),
    reserved_summary TEXT NOT NULL DEFAULT '[]',
    total_estimated_cost REAL NOT NULL DEFAULT 0.0,
    stock_restored INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS adherence_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_item_id INTEGER NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dose_slot TEXT NOT NULL CHECK (dose_slot IN ('morning', 'afternoon', 'night')),
    taken_date TEXT NOT NULL,
    taken_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (prescription_item_id, dose_slot, taken_date)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_role TEXT,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details_json TEXT NOT NULL DEFAULT '{}',
    request_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_user_id, action);
