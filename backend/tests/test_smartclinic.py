"""End-to-end backend test suite covering security, authz, queue state machine, payments & DPDP.

Runs with both stdlib `python -m unittest` and `pytest`.
"""

import base64
import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _valid_png_data_url() -> str:
    # Minimal valid 1x1 PNG bytes
    png_bytes = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/j0sAAAAASUVORK5CYII="
    )
    return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")


class SmartClinicUnitTests(unittest.TestCase):
    def test_production_secret_fails_when_missing(self):
        script = (
            "import os, sys; sys.path.insert(0, '.'); "
            "os.environ['VERCEL']='1'; os.environ.pop('SMARTCLINIC_SECRET', None); "
            "import config; config.get_secret_key()"
        )
        res = subprocess.run([sys.executable, "-c", script], cwd=BACKEND_DIR, capture_output=True, text=True)
        self.assertNotEqual(res.returncode, 0)
        self.assertIn("SMARTCLINIC_SECRET", res.stderr + res.stdout)

    def test_production_cors_excludes_wildcard_vercel_origins(self):
        script = (
            "import os, sys, json; sys.path.insert(0, '.'); "
            "os.environ['SMARTCLINIC_ENV']='production'; "
            "os.environ['SMARTCLINIC_SECRET']='a-strong-random-test-secret-123456'; "
            "os.environ['ALLOWED_ORIGINS']='https://smartclinic-green.vercel.app'; "
            "import config; print(json.dumps(config.get_allowed_origins()))"
        )
        res = subprocess.run([sys.executable, "-c", script], cwd=BACKEND_DIR, capture_output=True, text=True, check=True)
        origins = json.loads(res.stdout.strip())
        self.assertEqual(origins, ["https://smartclinic-green.vercel.app"])
        self.assertNotIn("http://localhost:5173", origins)

    def test_auto_seed_defaults(self):
        cases = [
            ({"VERCEL": "1"}, True),
            ({"VERCEL": "1", "SMARTCLINIC_AUTO_SEED": "false"}, False),
            ({"SMARTCLINIC_ENV": "production"}, False),
        ]
        for overrides, expected in cases:
            env = os.environ.copy()
            env.pop("VERCEL", None)
            env.pop("SMARTCLINIC_ENV", None)
            env.pop("SMARTCLINIC_AUTO_SEED", None)
            env.update(overrides)
            res = subprocess.run(
                [sys.executable, "-c", "import sys; sys.path.insert(0, '.'); import config; print(config.AUTO_SEED)"],
                cwd=BACKEND_DIR,
                env=env,
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertEqual(res.stdout.strip(), str(expected), msg=f"overrides={overrides}")


class SmartClinicApiIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp_dir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmp_dir.name) / "test_smartclinic.db"
        cls.port = 8017
        cls.base_url = f"http://127.0.0.1:{cls.port}"

        env = os.environ.copy()
        env["SMARTCLINIC_DB_PATH"] = str(cls.db_path)
        env["SMARTCLINIC_ENV"] = "development"
        env["SMARTCLINIC_AUTO_SEED"] = "true"
        env["SMARTCLINIC_SECRET"] = "unit-test-secret-key-minimum-32-chars!"
        env["SMARTCLINIC_LOGIN_RATE_LIMIT"] = "40"
        env.pop("RAZORPAY_KEY_ID", None)
        env.pop("RAZORPAY_KEY_SECRET", None)

        cls.proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(cls.port),
                "--log-level",
                "warning",
            ],
            cwd=BACKEND_DIR,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        for _ in range(40):
            try:
                st, _ = cls.req("GET", "/api/ready")
                if st == 200:
                    return
            except Exception:
                time.sleep(0.15)
        raise RuntimeError("Test uvicorn server failed to become ready")

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        try:
            cls.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            cls.proc.kill()
        if cls.proc.stdout:
            cls.proc.stdout.close()
        if cls.proc.stderr:
            cls.proc.stderr.close()
        cls.tmp_dir.cleanup()

    @classmethod
    def req(cls, method, path, body=None, token=None, headers=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req_headers = {"Content-Type": "application/json", **(headers or {})}
        if token:
            req_headers["Authorization"] = f"Bearer {token}"
        request = urllib.request.Request(f"{cls.base_url}{path}", data=data, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            try:
                raw = exc.read().decode("utf-8")
            finally:
                exc.close()
            try:
                return exc.code, json.loads(raw)
            except Exception:
                return exc.code, {"detail": raw}

    def login(self, identifier, password, expected_role=None):
        body = {"identifier": identifier, "password": password}
        if expected_role:
            body["expected_role"] = expected_role
        st, data = self.req("POST", "/api/auth/login", body)
        self.assertEqual(st, 200, data)
        return data["access_token"], data["user"]

    def test_01_health_ready_cities_and_doctors_pagination(self):
        st, health = self.req("GET", "/api/health")
        self.assertEqual(st, 200)
        self.assertEqual(health["counts"]["cities"], 23)
        self.assertEqual(health["counts"]["doctors"], 46)
        self.assertIn("demo_mode", health)

        st, cities = self.req("GET", "/api/cities?lat=20.29&lng=85.82")
        self.assertEqual(st, 200)
        self.assertEqual(cities["nearest_city"], "Bhubaneswar")
        self.assertIsInstance(cities["nearest_distance_km"], (int, float))

        st, docs_page = self.req("GET", "/api/doctors?limit=5&offset=0")
        self.assertEqual(st, 200)
        self.assertEqual(len(docs_page["doctors"]), 5)
        self.assertEqual(docs_page["total_matched"], 46)

    def test_02_anti_enumeration_login_errors(self):
        st_wrong_pw, body_wrong_pw = self.req(
            "POST", "/api/auth/login", {"identifier": "PAT-101", "password": "wrong", "expected_role": "patient"}
        )
        st_wrong_role, body_wrong_role = self.req(
            "POST", "/api/auth/login", {"identifier": "DOC-101", "password": "demo1234", "expected_role": "patient"}
        )
        st_unknown, body_unknown = self.req(
            "POST", "/api/auth/login", {"identifier": "PAT-999", "password": "wrong", "expected_role": "patient"}
        )
        self.assertEqual((st_wrong_pw, st_wrong_role, st_unknown), (401, 401, 401))
        self.assertEqual(body_wrong_pw["detail"], body_wrong_role["detail"])
        self.assertEqual(body_wrong_pw["detail"], body_unknown["detail"])

    def test_03_pharmacy_ownership_and_doctor_restriction(self):
        doc_tok, _ = self.login("DOC-101", "demo1234", "doctor")
        st, _ = self.req("GET", "/api/pharmacy/dashboard", token=doc_tok)
        self.assertEqual(st, 403)

        phm1_tok, _ = self.login("PHM-101", "demo1234", "pharmacy")
        st, dash1 = self.req("GET", "/api/pharmacy/dashboard", token=phm1_tok)
        self.assertEqual(st, 200)
        self.assertEqual(len(dash1["stores"]), 1)
        owned_store_id = dash1["stores"][0]["id"]

        # Register second pharmacy -> automatically owns its own distinct store
        st, reg_phm2 = self.req(
            "POST",
            "/api/auth/register",
            {
                "full_name": "Kalinga Test Pharmacy",
                "email": "kalinga.test@example.com",
                "phone": "9876541111",
                "password": "securePassword1",
                "role": "pharmacy",
                "city": "Bhubaneswar",
                "consent_accepted": True,
            },
        )
        self.assertEqual(st, 201, reg_phm2)
        phm2_tok = reg_phm2["access_token"]

        # Pharmacy 2 CANNOT view or edit Pharmacy 1's store
        st, _ = self.req("GET", f"/api/pharmacy/dashboard?store_id={owned_store_id}", token=phm2_tok)
        self.assertEqual(st, 403)

        med_id = dash1["inventory"][0]["medicine_id"]
        st, _ = self.req(
            "PATCH",
            "/api/pharmacy/inventory",
            {"store_id": owned_store_id, "medicine_id": med_id, "in_stock": False, "price": 50.0, "stock_qty": 0},
            token=phm2_tok,
        )
        self.assertEqual(st, 403)

        # Owner CAN update its own store
        st, _ = self.req(
            "PATCH",
            "/api/pharmacy/inventory",
            {"store_id": owned_store_id, "medicine_id": med_id, "in_stock": True, "price": 35.0, "stock_qty": 19},
            token=phm1_tok,
        )
        self.assertEqual(st, 200)

    def test_04_dpdp_consent_export_and_account_deletion(self):
        # Missing consent rejected
        st, _ = self.req(
            "POST",
            "/api/auth/register",
            {
                "full_name": "No Consent",
                "email": "noconsent@example.com",
                "phone": "9876542222",
                "password": "securePassword1",
                "role": "patient",
                "city": "Pune",
                "consent_accepted": False,
            },
        )
        self.assertEqual(st, 400)

        st, reg = self.req(
            "POST",
            "/api/auth/register",
            {
                "full_name": "DPDP Patient",
                "email": "dpdp@example.com",
                "phone": "9876543333",
                "password": "securePassword1",
                "role": "patient",
                "city": "Pune",
                "consent_accepted": True,
            },
        )
        self.assertEqual(st, 201, reg)
        tok = reg["access_token"]

        st, exported = self.req("GET", "/api/auth/export", token=tok)
        self.assertEqual(st, 200)
        self.assertEqual(exported["profile"]["email"], "dpdp@example.com")
        self.assertIn("recent_audit_events", exported)

        st, _ = self.req("DELETE", "/api/auth/account", {"password": "wrong"}, token=tok)
        self.assertEqual(st, 401)
        st, _ = self.req("DELETE", "/api/auth/account", {"password": "securePassword1"}, token=tok)
        self.assertEqual(st, 200)
        st, _ = self.req("GET", "/api/auth/me", token=tok)
        self.assertEqual(st, 401)

    def test_05_payment_idempotency_queue_hold_preserves_priority_and_refund(self):
        today = datetime.date.today().isoformat()
        _, reg = self.req(
            "POST",
            "/api/auth/register",
            {
                "full_name": "Queue Tester",
                "email": "queue.tester@example.com",
                "phone": "9876544444",
                "password": "securePassword1",
                "role": "patient",
                "city": "Bhubaneswar",
                "allergies": "NSAID",
                "consent_accepted": True,
            },
        )
        pat_tok = reg["access_token"]
        doc_tok, doc_user = self.login("DOC-101", "demo1234", "doctor")

        # Direct unpaid booking rejected
        st, _ = self.req(
            "POST",
            "/api/appointments/book",
            {
                "doctor_id": doc_user["id"],
                "date": today,
                "slot_time": "12:00",
                "booking_type": "emergency",
                "symptoms": "Urgent fever",
                "duration": "3 hours",
            },
            token=pat_tok,
        )
        self.assertEqual(st, 402)

        # Idempotent create-order returns same order_id
        order_body = {
            "doctor_id": doc_user["id"],
            "date": today,
            "slot_time": "12:00",
            "booking_type": "emergency",
            "symptoms": "Urgent fever",
            "duration": "3 hours",
        }
        st, ord1 = self.req("POST", "/api/payments/create-order", order_body, token=pat_tok, headers={"Idempotency-Key": "idem-1"})
        st2, ord2 = self.req("POST", "/api/payments/create-order", order_body, token=pat_tok, headers={"Idempotency-Key": "idem-1"})
        self.assertEqual((st, st2), (200, 200))
        self.assertEqual(ord1["order_id"], ord2["order_id"])

        # Bad signature commits failed status
        st, bad_order = self.req("POST", "/api/payments/create-order", order_body, token=pat_tok, headers={"Idempotency-Key": "idem-bad"})
        st, bad_sb = self.req("POST", "/api/payments/sandbox-pay", {"order_id": bad_order["order_id"], "method": "UPI"}, token=pat_tok)
        st, _ = self.req(
            "POST",
            "/api/payments/verify",
            {
                "razorpay_order_id": bad_order["order_id"],
                "razorpay_payment_id": bad_sb["razorpay_payment_id"],
                "razorpay_signature": "00" * 32,
                "method": "UPI",
                "symptoms": "Urgent fever",
                "duration": "3 hours",
            },
            token=pat_tok,
        )
        self.assertEqual(st, 400)

        # Valid payment completes booking
        st, ok_sb = self.req("POST", "/api/payments/sandbox-pay", {"order_id": ord1["order_id"], "method": "Card"}, token=pat_tok)
        st, booked = self.req(
            "POST",
            "/api/payments/verify",
            {
                "razorpay_order_id": ord1["order_id"],
                "razorpay_payment_id": ok_sb["razorpay_payment_id"],
                "razorpay_signature": ok_sb["razorpay_signature"],
                "method": "Card",
                "symptoms": "Urgent fever",
                "duration": "3 hours",
                "known_allergies": "NSAID",
            },
            token=pat_tok,
        )
        self.assertEqual(st, 200, booked)
        apt_id = booked["appointment_id"]

        # Replay rejected
        st, _ = self.req(
            "POST",
            "/api/payments/verify",
            {
                "razorpay_order_id": ord1["order_id"],
                "razorpay_payment_id": ok_sb["razorpay_payment_id"],
                "razorpay_signature": ok_sb["razorpay_signature"],
                "method": "Card",
                "symptoms": "Urgent fever",
                "duration": "3 hours",
            },
            token=pat_tok,
        )
        self.assertEqual(st, 409)

        # Verify failed + paid persisted
        st, pays = self.req("GET", "/api/payments/my", token=pat_tok)
        statuses = {p["order_id"]: p["status"] for p in pays["payments"]}
        self.assertEqual(statuses[bad_order["order_id"]], "failed")
        self.assertEqual(statuses[ord1["order_id"]], "paid")

        # Hold MUST preserve is_priority=1
        st, _ = self.req("POST", f"/api/doctor/queue/{apt_id}/action", {"action": "hold"}, token=doc_tok)
        self.assertEqual(st, 200)
        st, q = self.req("GET", "/api/doctor/queue", token=doc_tok)
        held = next(x for x in q["queue"] if x["id"] == apt_id)
        self.assertEqual(held["status"], "on_hold")
        self.assertEqual(held["is_priority"], 1)

        # NSAID allergy must NOT falsely flag Paracetamol (Dolo 650)
        _, meds = self.req("GET", "/api/medicines")
        dolo = next(m for m in meds["medicines"] if "paracetamol" in m["composition"].lower())
        st, safety = self.req(
            "POST",
            "/api/prescriptions/check-safety",
            {"appointment_id": apt_id, "medicine_ids": [dolo["id"]]},
            token=doc_tok,
        )
        self.assertEqual(st, 200)
        self.assertEqual(safety["allergy_warnings"], [])

        # Cancel syncs refund_eligible and blocks complete/prescription
        st, _ = self.req("POST", f"/api/doctor/queue/{apt_id}/action", {"action": "cancel"}, token=doc_tok)
        self.assertEqual(st, 200)
        st, _ = self.req("POST", f"/api/doctor/queue/{apt_id}/action", {"action": "complete"}, token=doc_tok)
        self.assertEqual(st, 400)

        st, pays_after = self.req("GET", "/api/payments/my", token=pat_tok)
        rec = next(p for p in pays_after["payments"] if p["order_id"] == ord1["order_id"])
        self.assertEqual(rec["status"], "refund_eligible")

    def test_06_magic_byte_attachment_validation_and_nsaid_fix(self):
        doc_tok, _ = self.login("DOC-101", "demo1234", "doctor")
        st, q = self.req("GET", "/api/doctor/queue", token=doc_tok)
        active = next(x for x in q["queue"] if x["status"] == "in_consultation")
        st, meds = self.req("GET", "/api/medicines")
        dolo = next(m for m in meds["medicines"] if "paracetamol" in m["composition"].lower())

        # Reject SVG
        st, _ = self.req(
            "POST",
            "/api/prescriptions",
            {
                "appointment_id": active["id"],
                "doctor_advice": "Rest",
                "diet_plan": "Soup",
                "attachment_data_url": "data:image/svg+xml;base64," + base64.b64encode(b"<svg/>").decode(),
                "items": [{"medicine_id": dolo["id"], "dosage": "1 tab", "morning": True}],
            },
            token=doc_tok,
        )
        self.assertEqual(st, 400)

        # Reject spoofed PNG magic bytes
        st, _ = self.req(
            "POST",
            "/api/prescriptions",
            {
                "appointment_id": active["id"],
                "doctor_advice": "Rest",
                "diet_plan": "Soup",
                "attachment_data_url": "data:image/png;base64," + base64.b64encode(b"<html>not a png</html>").decode(),
                "items": [{"medicine_id": dolo["id"], "dosage": "1 tab", "morning": True}],
            },
            token=doc_tok,
        )
        self.assertEqual(st, 400)

        # Accept real PNG bytes
        st, rx_ok = self.req(
            "POST",
            "/api/prescriptions",
            {
                "appointment_id": active["id"],
                "doctor_advice": "Warm fluids and rest",
                "diet_plan": "Light khichdi",
                "attachment_data_url": _valid_png_data_url(),
                "items": [{"medicine_id": dolo["id"], "dosage": "1 tab", "morning": True}],
            },
            token=doc_tok,
        )
        self.assertEqual(st, 200, rx_ok)

    def test_07_store_recommend_auth_and_reservation_lifecycle(self):
        pat_tok, _ = self.login("PAT-101", "demo1234", "patient")
        st, rxs = self.req("GET", "/api/prescriptions/my", token=pat_tok)
        rx_id = rxs["prescriptions"][0]["id"]

        st, _ = self.req("POST", "/api/stores/recommend", {"prescription_id": rx_id, "city": "Bhubaneswar"})
        self.assertEqual(st, 401)

        st, rec = self.req("POST", "/api/stores/recommend", {"prescription_id": rx_id, "city": "Bhubaneswar"}, token=pat_tok)
        self.assertEqual(st, 200)
        store_id = rec["stores"][0]["store_id"]

        st, res = self.req("POST", "/api/stores/reserve", {"store_id": store_id, "prescription_id": rx_id, "city": "Bhubaneswar"}, token=pat_tok)
        self.assertEqual(st, 200)
        st, dup = self.req("POST", "/api/stores/reserve", {"store_id": store_id, "prescription_id": rx_id, "city": "Bhubaneswar"}, token=pat_tok)
        self.assertEqual(st, 409)
        st, canc = self.req("POST", f"/api/stores/reservations/{res['reservation_id']}/cancel", token=pat_tok)
        self.assertEqual(st, 200)

    def test_08_login_rate_limit_and_audit_logs_and_request_id(self):
        # Verify audit_logs captured real events
        import sqlite3
        conn = sqlite3.connect(self.db_path)
        audit_count = conn.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
        conn.close()
        self.assertGreater(audit_count, 5)

        # Trigger per-identifier rate limit (8 attempts/window) -> HTTP 429
        statuses = []
        for _ in range(9):
            st, _ = self.req("POST", "/api/auth/login", {"identifier": "ratelimit@example.com", "password": "bad"})
            statuses.append(st)
        self.assertIn(429, statuses)

        # Verify X-Request-ID header returned
        request = urllib.request.Request(f"{self.base_url}/api/health")
        with urllib.request.urlopen(request, timeout=5) as resp:
            self.assertTrue(bool(resp.headers.get("X-Request-ID")))


if __name__ == "__main__":
    unittest.main()
