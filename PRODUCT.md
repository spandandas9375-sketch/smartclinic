# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Patients in India visiting local clinics, plus the doctors and pharmacies serving them.
- **Patients:** Find available doctors in their current Indian city (or via GPS), book normal or emergency priority slots, track their live waiting line (queue) token and estimated wait time, read digital prescriptions with medicine schedules and diet advice, compare equivalent brands by chemical composition, locate the best nearby medical store, and reserve medicines for 30 minutes.
- **Doctors:** Set daily shift capacity, hours, normal and emergency slot fees, manage the live consultation queue (start, hold with priority preserved, prioritize, complete, cancel), check allergy and duplicate-composition safety warnings, and publish digital prescriptions with verified image/PDF attachments.
- **Pharmacies:** Maintain live stock status, prices, and quantities strictly for stores they own, and review active 30-minute patient reservations.

## Product Purpose

SmartClinic India replaces fragmented, wait-heavy local clinic visits with a single connected web flow from booking and live queue tracking through digital prescriptions and medicine fulfillment across India.

## Positioning

A single end-to-end flow connecting:
1. City-aware and GPS-switched doctor discovery across 23 Indian cities.
2. Live virtual queue tracking with reserved emergency priority (`E-xx`) slots and rolling wait-time estimates.
3. Digital prescriptions with safety checks, dosage adherence tracking, PDF + QR export, and verified scan attachments.
4. Composition-based medicine alternatives, ranked nearby pharmacy map, and 30-minute stock reservations.

## Operating Context

- Three separate role-based portals entered via a role selection landing page: Patient (`PAT-xxx`), Doctor (`DOC-xxx`), and Pharmacy (`PHM-xxx`).
- Used on both desktop and mobile web browsers (patients on phones at home/clinic; doctors and pharmacy staff on clinic/counter screens).
- Runs locally (FastAPI + SQLite WAL + React/Vite) and as a Vercel Services demo deployment (`https://smartclinic-green.vercel.app/`).

## Capabilities and Constraints

- **Platform scope:** Web application covering 23 Indian cities, 46 seeded specialist doctors, 72 mapped medical stores, and 18 indexed medicines.
- **Separate portals & demo accounts:** Keep Patient, Doctor, and Pharmacy portals distinct and preserve demo accounts (`PAT-101`, `PAT-102`, `DOC-101`–`DOC-146`, `PHM-101`, password `demo1234`) when auto-seeding is enabled.
- **Payments:** Runs in Razorpay Test Sandbox mode by default (no real money charged) unless `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are supplied.
- **Privacy & security:** Explicit DPDP Act 2023 consent on registration, data export and account erasure endpoints, owner-scoped pharmacy access, strict PNG/JPEG/WEBP/PDF magic-byte attachment checks, and audit logging.
- **Undecided / future scope:** Managed persistent PostgreSQL hosting, live payment credentials, WebRTC video consultations, WhatsApp/SMS reminders, ABHA/ABDM integration, and multilingual UI.

## Brand Commitments

- **Name:** SmartClinic India.
- **Existing identity note:** Uses separate role-selection cards (`Patient`, `Doctor`, `Pharmacy`) leading into portal-specific sign-in and account-creation flows.

## Evidence on Hand

- Live React + FastAPI codebase under `frontend/` and `backend/`.
- Seeded Pan-India demo dataset in `backend/seed.py` and `backend/cities.py` (no real patient records, testimonials, or clinical claims; never fabricate reviews or efficacy metrics).
- Printable prescription QR PDF generator (`frontend/src/utils/prescriptionPdf.js`).
- Project documentation and viva notes in `README.md` and `PROJECT_REPORT_AND_VIVA.md`.

## Product Principles

1. **One connected clinic flow:** Keep booking, queue wait visibility, prescription clarity, and medicine pickup linked without dead ends.
2. **Transparent wait and cost state:** Always surface real-time queue position, emergency vs normal fees, sandbox payment status, and store stock availability clearly.
3. **Clear role boundaries:** Keep Patient, Doctor, and Pharmacy tasks separated and enforce store ownership strictly.
4. **Honest demo framing:** Clearly label sandbox payments, one-shot reminder tests, and ephemeral demo storage when active.

## Accessibility & Inclusion

- Supports keyboard dialog dismissal (`Escape`), semantic dialog/tab roles, labeled form controls, readable contrast, and reduced-motion preferences (`prefers-reduced-motion`).
