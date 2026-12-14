# Changelog

## 1.3.0 (2026-12-14)

### Security & Authorization
- Removed hardcoded JWT secret fallback; production/Vercel startup now fails fast when `SMARTCLINIC_SECRET` is unset or weak.
- Enforced strict pharmacy store ownership on `GET /api/pharmacy/dashboard` (pharmacy role only, owned stores only) and `PATCH /api/pharmacy/inventory` (`403` otherwise).
- Auto-creates an owned starter store when a new pharmacy account registers.
- Enforced strict PNG/JPEG/WEBP/PDF allowlist, decoded 2 MB cap, and magic-byte verification for prescription attachments (blocking SVG/HTML/spoofed files).
- Replaced wildcard `*.vercel.app` CORS regex with exact allowlisted origins.
- Added sliding-window rate limiting (`429` + `Retry-After`) and anti-enumeration uniform `401` login responses.
- Upgraded `jspdf` to `4.2.1` (`npm audit`: 0 vulnerabilities).
- Escaped dynamic strings in Leaflet popup/marker HTML and switched attachment downloads to Blob URLs.
- Added immutable `audit_logs` table for auth, queue, payment, Rx, reservation, and inventory mutations.
- Added DPDP Act 2023 consent capture, `GET /api/auth/export`, and `DELETE /api/auth/account` + Privacy modal.

### Architecture, Reliability & UX
- Split monolithic `backend/main.py` into `config.py`, `audit.py`, `rate_limit.py`, `schemas.py`, and domain routers (`routers/`).
- Batched N+1 queries in `/api/doctors` and `/api/appointments/my`, and added `limit`/`offset` pagination on list endpoints.
- Enabled SQLite WAL mode, explicit queue state-machine transitions (`hold` now preserves `is_priority`), and `Idempotency-Key` support on booking/payment orders.
- Gated demo seeding behind `SMARTCLINIC_AUTO_SEED` and added `/api/ready` + `X-Request-ID` structured request logging.
- Integrated Razorpay Checkout + HMAC-SHA256 sandbox fallback, `payments` table, refund sync, and Payments receipt tab.
- Fixed GPS auto-switching so detected city updates TopBar, Doctors list, and Pharmacy map while locking exact GPS coordinates.
- Split `PatientDashboard.jsx` into focused components, lazy-loaded dashboards/Leaflet/jsPDF, added `ErrorBoundary`, toast notifications, modal Escape/ARIA handling, and `prefers-reduced-motion`.
- Added automated backend & frontend tests, pinned `requirements.txt`, `Dockerfile` + `docker-compose.yml`, GitHub Actions CI, `LICENSE`, `CONTRIBUTING.md`, and refreshed `README.md`.

## 1.2.0 (2026-12-12)
- Expanded pan-India coverage to 23 cities, 46 doctors, and 72 mapped medical stores with Vercel Services deployment config.
