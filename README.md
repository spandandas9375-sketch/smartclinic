# SmartClinic India

Full-stack **Pan-India Doctor–Patient Virtual Queue, Emergency Priority Slots, Razorpay Checkout, Digital Prescriptions (with verified attachments & QR PDFs), Composition Alternatives & Smart Pharmacy Map** built with **FastAPI + SQLite (WAL)** and **React 19 + Vite + Tailwind CSS 4 + Leaflet**.

> **Status & Deployment Caveat:** When deployed on Vercel serverless (`VERCEL=1`), SQLite runs in ephemeral `/tmp/smartclinic.db` and resets on cold starts. For durable production storage, deploy the backend with a persistent volume (`docker-compose.yml`, Fly.io, or Railway) or migrate to managed PostgreSQL (Neon/Supabase).

## Architecture

```mermaid
flowchart LR
    U[Browser / Mobile SPA] -->|HTTPS / JWT| FE[React 19 + Vite + Tailwind 4 + Leaflet]
    FE -->|/api/*| API[FastAPI Entrypoint]
    API --> R1[routers/system & auth]
    API --> R2[routers/doctors & queue]
    API --> R3[routers/payments & appointments]
    API --> R4[routers/prescriptions & stores]
    R1 & R2 & R3 & R4 --> DB[(SQLite WAL / audit_logs)]
    R3 -->|Orders, HMAC-SHA256, Refunds| RZP[Razorpay API / Sandbox]
```

## Coverage Across India
- **23 major Indian cities** (Bhubaneswar, Cuttack, Puri, Rourkela, Bengaluru, Delhi, Mumbai, Hyderabad, Chennai, Kolkata, Pune, Ahmedabad, Jaipur, Lucknow, Kochi, Chandigarh, Patna, Guwahati, Indore, Visakhapatnam, Ranchi, Nagpur, Bhopal)
- **46 specialist doctors** (`DOC-101`–`DOC-146`) with normal & emergency priority slots (`E-xx`)
- **72 mapped medical stores** and **18 medicines** matched by exact chemical composition
- **GPS Auto-Switching:** Clicking **Use My Current GPS** detects the nearest supported hub, switches the TopBar, Doctors list, and Pharmacy Map to that city, and keeps exact GPS coordinates for store distance ranking.

## Quick Start

### Option A: Docker Compose (persistent SQLite volume, one command)
```bash
docker compose up --build
```
Open **`http://localhost:8080`** (API docs at **`http://localhost:8000/docs`**).

### Option B: Local Development
1. Copy env templates:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
2. Install & run backend:
   ```bash
   cd backend
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   .venv/bin/uvicorn main:app --reload
   ```
3. Install & run frontend (in a second terminal):
   ```bash
   cd frontend
   npm ci
   npm run dev
   ```
   Open **`http://localhost:5173`** (`http://localhost:8000/docs` for Swagger API docs).

### Option C: Existing Local Script
```bash
./start.sh
```

## Demo Accounts (Password: `demo1234`)

Enabled when `SMARTCLINIC_AUTO_SEED=true` (default in local development; explicitly opt-in for production/Vercel).

| Portal | Unique IDs | Notes |
|---|---|---|
| Patient | `PAT-101`, `PAT-102` | `PAT-101` has Penicillin allergy + sample Rx |
| Doctor | `DOC-101`–`DOC-146` | e.g., `DOC-101` (Bhubaneswar), `DOC-103` (Bengaluru), `DOC-105` (Delhi) |
| Pharmacy | `PHM-101` | Owns Apollo Care Pharmacy (Bhubaneswar); edit permissions are strictly owner-scoped |

Reset local demo database:
```bash
cd backend && .venv/bin/python seed.py
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `SMARTCLINIC_ENV` | `development` (`production` on Vercel) | Controls fail-fast secret check & CORS localhost origins |
| `SMARTCLINIC_SECRET` | Ephemeral dev random (required in prod) | Min 16-char signing key for JWT & sandbox HMAC |
| `SMARTCLINIC_AUTO_SEED` | `true` (dev & Vercel), `false` (other prod) | Set `false` on Vercel to disable demo seeding |
| `SMARTCLINIC_DEMO_MODE` | Follows `SMARTCLINIC_AUTO_SEED` | Surfaces demo notice banner on the landing page |
| `SMARTCLINIC_DB_PATH` | `backend/smartclinic.db` (`/tmp/...` on Vercel) | SQLite database file path |
| `ALLOWED_ORIGINS` | Dev localhost / Vercel URL | Comma-separated exact CORS origins (no wildcard `*.vercel.app`) |
| `RAZORPAY_KEY_ID` | *(unset)* | Optional Razorpay Key ID (live or test) |
| `RAZORPAY_KEY_SECRET` | *(unset)* | Optional Razorpay Key Secret (enables live/test Razorpay Checkout) |
| `SMARTCLINIC_RATE_LIMIT` | `true` | Enables per-process sliding-window rate limits (`429`) |
| `VITE_API_URL` | `http://localhost:8000` (dev), `""` (prod) | Frontend API base URL |

> **Payment Mode:** Without `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`, SmartClinic runs in **Razorpay Test Sandbox Mode** — no real money is charged, while order creation, HMAC-SHA256 `order_id|payment_id` verification, idempotency, replay rejection, and refund sync mirror live Razorpay.

## Security & DPDP Act 2023 Readiness
- Strict store-ownership enforcement on pharmacy dashboard and inventory mutations (`403` otherwise)
- Strict PNG/JPEG/WEBP/PDF upload allowlist with decoded magic-byte validation (2 MB cap)
- Anti-enumeration uniform `401` login responses + timing equalization + sliding-window rate limits
- `audit_logs` table recording auth, queue, payment, Rx, hold, and inventory mutations
- Explicit registration consent capture + `GET /api/auth/export` + `DELETE /api/auth/account` (**Privacy & Data** modal in the TopBar)
- `jsPDF` upgraded to `4.2.1` (`npm audit`: 0 vulnerabilities), XSS-safe Leaflet popups, Blob URL attachment downloads

## Testing & CI
```bash
# Backend unit + integration suite (15+ security/queue/payment/DPDP checks)
cd backend && .venv/bin/python -m unittest discover -s tests -v

# Frontend utility tests & production build
cd frontend && npm test && npm run build && npm audit --audit-level=high
```
GitHub Actions workflow lives in `.github/workflows/ci.yml`.

## Deploy Your Own
- **Vercel Services (Demo):** Import repo root (uses `vercel.json`), set `SMARTCLINIC_SECRET` (random 32+ chars), set `SMARTCLINIC_AUTO_SEED=true` if you want seeded demo data on Vercel's ephemeral `/tmp` DB, and optionally add `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`.
- **Persistent SQLite Hosting:** Deploy `backend/Dockerfile` on Fly.io or Railway with a mounted `/data` volume (`SMARTCLINIC_DB_PATH=/data/smartclinic.db`, `SMARTCLINIC_AUTO_SEED=false` once initialized) and point `frontend` (`VITE_API_URL`) at it.

## License
[MIT](LICENSE)
