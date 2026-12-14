# SmartClinic India — Project Report, Synopsis, PPT Outline & Viva Guide

> **Repository:** https://github.com/spandandas9375-sketch/smartclinic
> **Live Deployment:** *(Paste your `https://<your-project>.vercel.app` URL after Vercel finishes deploying)*
> **Author:** Spandan Das (`spandandas9375-sketch`)

---

## Part 1: Engineering Project Report & Synopsis

### 1.1 Abstract
**SmartClinic India** is a full-stack healthcare workflow platform connecting **Patients**, **Doctors**, and **Medical Stores** across **23 Indian cities**. It addresses blind clinic waiting times, unorganized paper prescriptions, drug-availability dead ends, and emergency prioritization in one unified web application. Built with **React + Vite + Tailwind CSS + Leaflet** on the frontend and **FastAPI + SQLite** on the backend, the platform provides separated role-based portals with Unique ID authentication (`PAT-`, `DOC-`, `PHM-`), normal and emergency priority slot booking, live auto-polling virtual queues with rolling-average wait-time estimation, digital prescriptions with allergy and duplicate-composition safety checks, downloadable QR-verified PDFs, composition-based medicine alternatives, and a **Best-Choice** pharmacy recommender with 30-minute stock reservations.

---

### 1.2 Problem Statement
Outpatient visits at small clinics and hospital OPDs commonly suffer from four disconnected bottlenecks:
1. **Unpredictable Waiting:** Patients wait without knowing how many people are ahead or when a doctor closes for the day.
2. **No Structured Priority Lane:** Urgent patients lack a transparent reserved emergency slot mechanism distinct from normal tokens.
3. **Unreadable / Unchecked Prescriptions:** Paper slips cause timing confusion (*before food vs. after food*), lack structured diet plans, miss drug-allergy checks, and provide no adherence tracking.
4. **Pharmacy Stock Uncertainty:** Patients visit multiple medical stores looking for prescribed brands without knowing which nearby store carries the full prescription or an equivalent same-composition alternative.

---

### 1.3 Objectives
1. Build **separate role-based portals** (Patient, Doctor, Pharmacy) with unified **Unique ID / Email + Password** authentication enforced at the backend.
2. Support **Pan-India city discovery** (23 Indian cities seeded with 46 doctors and 72 pharmacies) plus browser GPS nearest-hub lookup.
3. Implement **normal (`T-xx`) and reserved emergency priority (`E-xx`) booking** with shift limits, cutoff validation, pre-visit symptom/allergy intake, and simulated advance payment with early-closure refund flags.
4. Deliver **live virtual queue management** with rolling-average ETA calibration and `start`, `hold (+2 slots)`, `priority`, `complete`, and `cancel` controls.
5. Enable **digital prescription publishing** with scanned image/PDF attachment upload, automatic **allergy conflict** and **duplicate active composition** warnings, daily **adherence tracking**, browser reminder notifications, and **1-click QR PDF export**.
6. Provide **composition-based alternative medicine matching** paired with a clear pharmacist-confirmation disclaimer.
7. Rank nearby pharmacies on an interactive **OpenStreetMap (Leaflet)** map using a **Best-Choice** fulfillment, distance, rating, and cost score, with **30-minute stock holds** and automatic expiry/cancel stock restoration.

---

### 1.4 Tech Stack & Justification

| Layer | Technology | Why Selected |
| :--- | :--- | :--- |
| **Frontend UI** | React 19 + Vite 6 + Tailwind CSS v4 | Component-driven state for live polling, dynamic medicine rows, modals, and responsive dashboards. |
| **Icons & Visuals** | Lucide React | Lightweight, consistent vector iconography. |
| **Maps** | Leaflet + OpenStreetMap | Free, open-source mapping with zero API key or billing barriers (uses custom `L.divIcon` pins). |
| **PDF & QR Export** | `jsPDF` + `qrcode` | Generates printable 1-page prescriptions with embedded verification QR codes directly in the browser. |
| **Backend API** | Python FastAPI + Pydantic | Strict input validation, high clarity, and automatic Swagger interactive documentation at `/docs`. |
| **Database** | SQLite (`sqlite3`) | Zero-configuration relational storage with foreign keys, indexes, `busy_timeout`, and `BEGIN IMMEDIATE` transactions. |
| **Authentication** | PBKDF2-HMAC-SHA256 + HS256 JWT | Standard-library password hashing (120,000 iterations, random salt) and stateless role-verified bearer tokens. |
| **Deployment** | Vercel Services (`vercel.json`) | Hosts both `frontend/` (Vite) and `backend/` (FastAPI) under a single domain with zero CORS friction. |

---

### 1.5 Seeded Platform Coverage (Demo Data)
- **23 Indian Cities:** Bhubaneswar, Cuttack, Puri, Rourkela, Bengaluru, Delhi, Mumbai, Hyderabad, Chennai, Kolkata, Pune, Ahmedabad, Jaipur, Lucknow, Kochi, Chandigarh, Patna, Guwahati, Indore, Visakhapatnam, Ranchi, Nagpur, Bhopal.
- **46 Specialist Doctors** (`DOC-101` to `DOC-146`), at least 2 per city, each with configurable normal and emergency priority slots.
- **72 Medical Stores** (6 detailed Bhubaneswar stores + 3 area stores in every other city) with GPS coordinates and varied stock/prices.
- **18 Medicines** mapped by exact active chemical composition (e.g., *Dolo 650*, *Calpol 650*, *Pacimol 650* → `Paracetamol 650mg`).
- **Demo Accounts** *(Password: `demo1234`)*: `PAT-101` (Penicillin allergy + sample Rx), `PAT-102`, `DOC-101` (Bhubaneswar), `DOC-103` (Bengaluru), `DOC-105` (Delhi), `PHM-101` (Apollo Care Pharmacy).

---

### 1.6 System Architecture

```mermaid
flowchart TD
    U["Browser (React 19 + Vite + Tailwind)"] --> L["Role Selection Landing Page"]
    L --> P["Patient Portal (/patient)"]
    L --> D["Doctor Portal (/doctor)"]
    L --> M["Pharmacy Portal (/pharmacy)"]

    P --> API["FastAPI Backend (backend/main.py)"]
    D --> API
    M --> API

    API --> AUTH["JWT & Role Guards (backend/auth.py)"]
    API --> SVC["Domain Services (backend/services.py)"]
    API --> CIT["23-City Registry (backend/cities.py)"]
    SVC --> DB[("SQLite DB (11 tables, BEGIN IMMEDIATE)")]
    AUTH --> DB
    P --> LEAF["Leaflet + OpenStreetMap Tiles"]
    P --> PDF["jsPDF + QRCode Generator"]
```

---

### 1.7 Database Entity–Relationship Diagram (11 Tables)

```mermaid
erDiagram
    users ||--o{ doctor_availability : sets
    users ||--o{ appointments : books_or_serves
    users ||--o{ medical_stores : owns
    users ||--o{ reservations : places
    users ||--o{ adherence_logs : tracks

    appointments ||--o| intake_forms : has
    appointments ||--o| prescriptions : produces

    prescriptions ||--|{ prescription_items : contains
    medicines ||--o{ prescription_items : prescribed_in
    prescription_items ||--o{ adherence_logs : logged_as

    medical_stores ||--o{ store_inventory : stocks
    medicines ||--o{ store_inventory : listed_in
    medical_stores ||--o{ reservations : holds
    prescriptions ||--o{ reservations : fulfilled_by
```

*(Defined in `backend/schema.sql` with `PRAGMA foreign_keys = ON` and composite/lookup indexes on `users(role, city)`, `appointments(doctor_id, date, status)`, `appointments(patient_id, date)`, `medical_stores(city)`, and `store_inventory(medicine_id, in_stock)`.)*

---

### 1.8 Core Algorithms & Engineering Logic (`backend/services.py`)

1. **Rolling Average Consultation ETA**
   - Averages duration (`completed_at - started_at`) across the doctor's **last 5 completed consultations** (accepting realistic visits between `2` and `45` minutes; minimum floor `3` minutes; falls back to doctor's configured default if none).
   - $\text{Estimated Wait Time} = \text{patients\_ahead} \times \text{rolling\_avg\_mins}$

2. **Emergency Priority Queue Ordering**
   - Regular slots issue `T-xx` tokens (`is_priority = 0`); Emergency Priority slots issue `E-xx` tokens (`is_priority = 1`, separate reserved cap, higher fee enforced: `emergency_fee > advance_fee`).
   - Queue sorts by: `in_consultation` first → `waiting/booked` → `on_hold` → `completed`, and within waiting tokens by `is_priority DESC, queue_position ASC, id ASC`.
   - `hold` marks a late patient `on_hold`, clears priority, and moves `queue_position` back by `+2`.

3. **Clinical Safety Guardrail**
   - Combines patient profile allergies (`users.allergies`) and appointment intake allergies (`intake_forms.known_allergies`).
   - Checks both direct substring matches and drug-class synonyms (`penicillin`, `sulfa`, `nsaid`, `macrolide`) — e.g., flagging *Augmentin 625 Duo* (`Amoxicillin 500mg + Clavulanic Acid 125mg`) for a *Penicillin*-allergic patient.
   - Detects duplicate active compositions across prescribed items (e.g., *Dolo 650* + *Calpol 650*).

4. **Haversine Distance Calculation**
   - Computes great-circle distance in km between patient coordinates and every store (or city center for nearest-hub detection):
   $$d = 2R \arcsin\left(\sqrt{\sin^2\frac{\Delta\phi}{2} + \cos\phi_1\cos\phi_2\sin^2\frac{\Delta\lambda}{2}}\right), \quad R = 6371\text{ km}$$

5. **Best-Choice Store Scoring Formula**
   - For each prescribed medicine, checks for an in-stock **exact brand** first; if unavailable, selects the **cheapest in-stock same-composition alternative**.
   - Scores every candidate store so 100% prescription fulfillment always outranks partial stores, then favors exact brand matches, closer distance, higher store rating, and lower total cost:
   $$\text{Score} = (1000 \times \text{fulfillment\_ratio}) + (12 \times \text{exact\_count}) - (18 \times \text{distance\_km}) + (5 \times \text{rating}) - (0.03 \times \text{total\_cost})$$

6. **Idempotent 30-Minute Reservations & Concurrency Safety**
   - Critical writes (`book_appointment`, `reserve_at_store`, `cancel_reservation`, `doctor_queue_action`, `create_prescription`, `close_doctor_day`) run inside SQLite `BEGIN IMMEDIATE` transactions with `PRAGMA busy_timeout = 5000`.
   - `reservations.stock_restored` ensures held stock is restored **exactly once** whether a hold expires automatically or is cancelled manually by the patient.

---

### 1.9 REST API Summary (27 Endpoints in `backend/main.py`)

| Method | Endpoint | Auth / Role | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check & live DB counts across India |
| `GET` | `/api/cities` | Public | 23 Indian cities with doctor/store counts & optional nearest-city lookup |
| `POST` | `/api/auth/register` | Public | Register account & auto-generate `PAT-`/`DOC-`/`PHM-` Unique ID |
| `POST` | `/api/auth/login` | Public | Login via Unique ID or email + password with optional `expected_role` check |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile |
| `PATCH` | `/api/auth/city` | Authenticated | Persist user's selected city |
| `GET` | `/api/doctors` | Public | List doctors (filter by `target_date`, `city`, `search`) |
| `PUT` | `/api/doctor/availability` | Doctor | Set shift end time, normal/emergency capacities & fees |
| `POST` | `/api/doctor/close-day` | Doctor | Close shift early & flag unserved paid bookings `refund_eligible` |
| `GET` | `/api/doctor/queue` | Doctor | Queue KPIs + ordered queue with pre-visit intake & allergies |
| `POST` | `/api/doctor/queue/{appointment_id}/action` | Doctor | `start`, `hold`, `priority`, `complete`, or `cancel` token |
| `POST` | `/api/appointments/book` | Patient | Atomic normal/emergency booking + intake + simulated payment + token |
| `GET` | `/api/appointments/my` | Patient | Patient appointments with live `patients_ahead` & rolling ETA |
| `GET` | `/api/queue/live/{doctor_id}` | Public | Privacy-safe token-only live queue board |
| `POST` | `/api/prescriptions/check-safety` | Doctor | Preview allergy & duplicate-composition warnings |
| `POST` | `/api/prescriptions` | Doctor | Publish Rx, diet plan & optional base64 scan; complete visit |
| `GET` | `/api/prescriptions/my` | Patient | Fetch patient Rx items, safety notes & today's adherence status |
| `POST` | `/api/adherence/mark` | Patient | Toggle today's `morning`/`afternoon`/`night` dose taken |
| `GET` | `/api/medicines` | Public | Search medicines by brand, composition, or category |
| `GET` | `/api/medicines/{medicine_id}/alternatives` | Public | Same-composition generic/brand equivalents + disclaimer |
| `GET` | `/api/stores` | Public | List stores (optionally filtered by `city`) |
| `POST` | `/api/stores/recommend` | Public | Rank stores by Rx fulfillment, distance, rating & cost |
| `POST` | `/api/stores/reserve` | Patient | Reserve available Rx items for 30 minutes (decrements stock) |
| `POST` | `/api/stores/reservations/{reservation_id}/cancel` | Patient | Cancel active hold & restore stock immediately |
| `GET` | `/api/stores/reservations/my` | Patient | List patient holds (auto-expires elapsed holds) |
| `GET` | `/api/pharmacy/dashboard` | Pharmacy / Doctor | Store selector, inventory list & 30-min patient reservations |
| `PATCH` | `/api/pharmacy/inventory` | Pharmacy | Toggle stock availability, update price & quantity |

---

### 1.10 Security, Privacy & Testing
- **Password & Token Security:** Salted PBKDF2-HMAC-SHA256 hashing (`120,000` rounds), constant-time verification (`secrets.compare_digest` / `hmac.compare_digest`), 24-hour signed HS256 JWT tokens, and strict backend role guards (`403 Forbidden` on cross-role API calls or mismatched portal logins).
- **Queue Privacy:** `/api/queue/live/{doctor_id}` exposes only token numbers (`T-02`, `E-01`), never patient names or symptoms.
- **Verification Completed:** Automated Python end-to-end API test suites verified Unique ID auth, `expected_role` enforcement (`403`), emergency fee validation (`400`), past-date rejection (`400`), duplicate booking guard (`409`), emergency priority queue ordering, emergency capacity enforcement (`400`), allergy & duplicate composition detection, base64 scan upload/retrieval, 23-city filtering, `PATCH /api/auth/city` persistence, Best-Choice store ranking, reservation stock decrement + cancellation restoration, and early day-close refund flagging. Frontend compiled cleanly with `vite build`.

---

### 1.11 Limitations & Future Scope
1. **Simulated Payments:** Uses `UPI Demo` / `Card Test Mode` rather than a live Razorpay/Stripe gateway (avoids merchant KYC during academic demo).
2. **Serverless SQLite Persistence:** On Vercel serverless functions, SQLite runs inside ephemeral `/tmp/smartclinic.db` and re-seeds demo data on cold starts; migrating to **Neon PostgreSQL** or **Turso** enables permanent cloud persistence.
3. **Seeded Pharmacy Inventory:** Real retail pharmacies lack free public live-stock APIs; solved here with a live `/pharmacy` stock-toggle portal for demonstrations.
4. **Notification Delivery:** Uses browser `Notification` API while the tab is open; future scope adds background SMS/WhatsApp/email cron reminders.

---

## Part 2: 10-Slide PPT Presentation Outline

| Slide | Title | Key Points to Put on Slide | Visual / Screenshot |
| :---: | :--- | :--- | :--- |
| **1** | **SmartClinic India** | Tagline (*Care Across India Without Waiting*), Name, Roll No., Branch, Guide, Live Vercel URL & GitHub link | Clean hero screenshot of Role Selection page |
| **2** | **Problem Statement** | Blind clinic wait times, missing urgent priority slots, unchecked paper prescriptions, multi-store pharmacy hunting | 4 simple pain-point icons |
| **3** | **Proposed Solution** | Unified Patient–Doctor–Pharmacy platform across 23 Indian cities; end-to-end digital flow from booking to pickup | 4-step flow strip: Book → Consult → Rx → Pickup |
| **4** | **System Architecture** | React 19 + Vite frontend, FastAPI backend, SQLite (11 tables), Leaflet/OSM, Vercel Services single-domain routing | Mermaid architecture diagram |
| **5** | **Role-Based Portals & Auth** | Separate Patient (`PAT-`), Doctor (`DOC-`), Pharmacy (`PHM-`) portals; PBKDF2 + HS256 JWT; `expected_role` guard | Screenshot of Role Cards & Login screen |
| **6** | **Smart Booking & Emergency Queue** | Regular (`T-xx`) vs Emergency Priority (`E-xx`) slots; pre-visit symptom/allergy intake; rolling ETA; `Hold (+2)` & early-close refunds | Side-by-side Patient Queue Banner & Doctor Queue |
| **7** | **Digital Rx, Safety & Adherence** | Allergy synonym guardrail (*Penicillin* → *Amoxicillin*); duplicate-composition alerts; scan upload; PDF + QR; browser reminders | Screenshot of Allergy Warning + downloaded PDF |
| **8** | **Composition Alternatives & Best-Choice Map** | Exact active-ingredient matching + disclaimer; Haversine formula; Best-Choice weighted score; 30-min reserve & live `/pharmacy` toggle | Screenshot of Leaflet map with `BEST CHOICE` pin |
| **9** | **Database Design & Testing** | 11 normalized tables, `BEGIN IMMEDIATE` locking, 27 REST APIs, automated end-to-end API verification results | ER diagram + pass checklist |
| **10** | **Limitations, Future Scope & Demo** | Cloud Postgres (Neon/Turso), Razorpay live gateway, WhatsApp/SMS reminder cron, real pharmacy onboarding | Thank You + QR code to live Vercel link |

---

## Part 3: 5-Minute Live Demo Script

1. **Portal Security (30s):** Show the Role Selection landing page → click **Doctor**, enter Patient ID `PAT-101` (`demo1234`) → show the `403` portal mismatch warning.
2. **Pan-India Discovery & Emergency Booking (60s):** Open **Patient** portal with `PAT-101` → click city pills (`Bhubaneswar` → `Delhi` → `Bengaluru` → `All India`) → select `Dr. Ananya Sharma (DOC-101)` and book an **Emergency Priority** slot (`E-01`) with symptoms & allergy.
3. **Doctor Queue & Safety Guardrail (90s):** In an Incognito window, sign into **Doctor** with `DOC-101` (`demo1234`) → show `E-01` sitting ahead of normal waiting tokens → click **Call In** → add **Augmentin 625 Duo** to trigger the live **Penicillin Allergy Alert** → replace with safe medicines, attach a small image, add diet plan, and click **Publish Digital Prescription**.
4. **Patient Rx, PDF & Reminder (45s):** Back in Patient tab → open **Prescriptions & Reminders** → click **Mark Taken**, **Alternatives**, **Test Medicine Reminder**, and **Download PDF + QR**.
5. **Pharmacy Map & Live Stock Toggle (45s):** Open **Pharmacy Map** → show **BEST CHOICE** store & reserve for 30 mins (countdown starts) → optionally flip a drug *Out of Stock* inside **Pharmacy** (`PHM-101`) and recalculate.

---

## Part 4: 15 Likely Viva Questions & Answers

1. **Q: Why did you choose FastAPI over Flask or Node.js/Express?**
   - **A:** FastAPI enforces request validation automatically with Pydantic, generates interactive Swagger docs at `/docs`, has clean async/ASGI support for Vercel Services, and lets Python express math/ranking logic (Haversine, rolling ETA) clearly.
2. **Q: How does your login prevent a Patient from opening the Doctor dashboard?**
   - **A:** Two layers: (1) `POST /api/auth/login` checks `expected_role` against the user's database role (`403` on mismatch), and (2) every protected endpoint uses `require_role(...)` reading the server-signed HS256 JWT token—not frontend state alone.
3. **Q: How are passwords stored securely?**
   - **A:** Never in plaintext. `hash_password` in `backend/database.py` uses `hashlib.pbkdf2_hmac("sha256", ..., 120_000)` with a random 16-byte per-user salt, verified using constant-time `secrets.compare_digest`.
4. **Q: Why did you use 4-second polling instead of WebSockets for the live queue?**
   - **A:** Polling works seamlessly over stateless HTTP on Vercel serverless functions (which don't hold persistent WebSocket connections easily) and is simple, reliable, and automatically recovers from temporary disconnects.
5. **Q: How is the Estimated Wait Time calculated?**
   - **A:** Using a rolling average of the doctor's last 5 completed visits (`completed_at - started_at`, filtered to `2–45 min`, floor `3 min`, fallback to default `avg_consult_mins`) multiplied by `patients_ahead`.
6. **Q: How do Emergency Priority slots avoid breaking normal bookings?**
   - **A:** `doctor_availability` tracks `max_patients` and `emergency_slots` separately, validates `emergency_fee > advance_fee`, issues distinct `E-xx` tokens with `is_priority = 1`, and orders them ahead of normal `T-xx` waiting tokens.
7. **Q: What prevents two patients from booking the last slot at the exact same moment?**
   - **A:** Write endpoints (`book_appointment`, `reserve_at_store`, `doctor_queue_action`) run inside SQLite `BEGIN IMMEDIATE` transactions with a 5-second `busy_timeout`, serializing concurrent capacity checks and inserts atomically.
8. **Q: How does your allergy checker catch Augmentin for a Penicillin allergy?**
   - **A:** `ALLERGY_CLASS_SYNONYMS` in `backend/services.py` maps drug families (e.g., `"penicillin"` → `["amoxicillin", "ampicillin", "clavulanic", "penicillin"]`) and scans both `brand_name` and `composition`, combining profile and intake allergies.
9. **Q: Is suggesting alternative medicines clinically safe?**
   - **A:** The engine only matches **identical active chemical composition and strength** from the database—never guesses across different drugs—and displays a mandatory disclaimer reminding patients to confirm with a licensed pharmacist before substituting.
10. **Q: How does the "Best Choice" pharmacy formula rank stores?**
    - **A:** `score = (1000 * fulfillment_ratio) + (12 * exact_count) - (18 * distance_km) + (5 * rating) - (0.03 * total_cost)`. Weighting `fulfillment_ratio` at `1000` guarantees a one-stop store carrying the entire prescription beats partial stores, with exact matches, distance, rating, and cost breaking ties.
11. **Q: How do you compute distance without paying for Google Maps API?**
    - **A:** Frontend renders free OpenStreetMap tiles via **Leaflet.js**, and backend calculates straight-line great-circle distance using the **Haversine formula** on latitude/longitude coordinates.
12. **Q: What happens if a patient reserves medicines and never picks them up?**
    - **A:** Every read of reservations or pharmacy dashboard calls `expire_and_restore_reservations()`, which marks holds past `expires_at` (30 mins) as `expired`, restores `stock_qty` back to `store_inventory`, and flips `stock_restored = 1` so stock is never double-restored.
13. **Q: How is patient privacy protected on the live queue screen?**
    - **A:** `/api/queue/live/{doctor_id}` returns only `token_number`, `booking_type`, `status`, and `queue_position`—no patient names, phone numbers, symptoms, or prescriptions.
14. **Q: Why did you configure SQLite to use `/tmp/smartclinic.db` on Vercel?**
    - **A:** Vercel's deployment bundle directory (`/var/task`) is read-only. Checking `VERCEL` and `os.access(BASE_DIR, os.W_OK)` automatically moves SQLite to `/tmp` so writes succeed; for long-term persistent production data, the DB layer can be swapped to Neon PostgreSQL or Turso.
15. **Q: How did you avoid missing Leaflet marker icons in Vite production builds?**
    - **A:** Instead of Leaflet's default PNG marker URLs (which break after Vite hashing), `StoreMap.jsx` renders custom HTML/CSS pill markers with `L.divIcon`, making pins color-coded by stock status and completely immune to asset-path errors.
