# SmartClinic India

Full-stack **Pan-India Doctor–Patient Virtual Queue, Emergency Priority Slots, Digital Prescription (with File Attachments & QR PDF), Composition Alternative Engine & Smart Pharmacy Map** built with **FastAPI + SQLite** and **React + Vite + Tailwind CSS + Leaflet**.

## Supported Indian Cities (Switch Live Anytime)
- **Bhubaneswar** (Odisha)
- **Bengaluru** (Karnataka)
- **Delhi** (Delhi NCR)
- **Mumbai** (Maharashtra)
- **Hyderabad** (Telangana)
- **Chennai** (Tamil Nadu)
- **Kolkata** (West Bengal)
- **Pune** (Maharashtra)

Patients can also click **Use My Current GPS** to locate nearby doctors and medical stores automatically.

## Quick Start

### Option A: One Command
```bash
cd ~/Desktop/SMARTCLINIC
./start.sh
```

### Option B: Two Terminals
- **Backend:** `cd ~/Desktop/SMARTCLINIC/backend && .venv/bin/uvicorn main:app --reload`
- **Frontend:** `cd ~/Desktop/SMARTCLINIC/frontend && npm run dev`

Open **`http://localhost:5173`** (or **`http://localhost:8000/docs`** for Swagger API docs).

## Unified Unique ID + Password Demo Accounts (Password: `demo1234`)

- **Patients:** `PAT-101` (Aarav Patel — Penicillin allergy + sample Rx), `PAT-102` (Priya Nair)
- **Doctors:** `DOC-101` & `DOC-102` (Bhubaneswar), `DOC-103` & `DOC-104` (Bengaluru), `DOC-105` & `DOC-106` (Delhi), `DOC-107` & `DOC-108` (Mumbai), `DOC-109` (Hyderabad), `DOC-110` (Chennai), `DOC-111` (Kolkata), `DOC-112` (Pune)
- **Pharmacy:** `PHM-101` (Apollo Care Pharmacy)

## Reset Demo Data Anytime

```bash
cd ~/Desktop/SMARTCLINIC/backend
.venv/bin/python seed.py
```

## Deploy Everything on Vercel

The repository includes `vercel.json`, `api/index.py`, and root `requirements.txt` for single-project deployment on Vercel:
1. Push `SMARTCLINIC` to GitHub.
2. On **vercel.com**, import the repository keeping **Root Directory** as `./` (the repo root).
3. Add Environment Variable `SMARTCLINIC_SECRET` (any strong random string).
4. Click **Deploy**.
   - **Note:** On Vercel serverless functions (`VERCEL=1`), SQLite runs in `/tmp/smartclinic.db` and automatically re-seeds demo data on cold starts, so new bookings/stock changes do not persist permanently across serverless resets unless you connect an external database later.
