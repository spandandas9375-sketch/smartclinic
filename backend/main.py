"""FastAPI entrypoint for SmartClinic India (modular routers, request IDs, strict CORS & DB init)."""

from contextlib import asynccontextmanager
import json
import logging
import sqlite3
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import AUTO_SEED, get_allowed_origins, get_secret_key
from database import init_db
from routers import auth_router, doctors, payments_router, prescriptions, stores, system
from seed import seed_database

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("smartclinic.http")

_DB_READY = False


def _ensure_initialized() -> None:
    """Validate secrets, ensure schema/WAL/migrations, and optionally seed demo data once."""
    global _DB_READY
    if not _DB_READY:
        get_secret_key()
        if AUTO_SEED:
            seed_database(force=False)
        else:
            init_db()
        _DB_READY = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _ensure_initialized()
    yield


app = FastAPI(
    title="SmartClinic India API",
    description="Pan-India Doctor-Patient Virtual Queue, Emergency Slots, Razorpay Checkout, Digital Rx & Smart Pharmacy Finder",
    version="1.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"],
    expose_headers=["X-Request-ID", "Retry-After"],
)


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    """Ensure DB init on cold start, attach X-Request-ID, and emit structured access logs."""
    _ensure_initialized()
    req_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    request.state.request_id = req_id
    started = time.perf_counter()

    response = await call_next(request)
    duration_ms = round((time.perf_counter() - started) * 1000, 1)
    response.headers["X-Request-ID"] = req_id

    if request.url.path not in ("/api/health", "/api/ready"):
        logger.info(
            json.dumps(
                {
                    "event": "http_request",
                    "request_id": req_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status": response.status_code,
                    "duration_ms": duration_ms,
                }
            )
        )
    return response


@app.exception_handler(sqlite3.IntegrityError)
async def sqlite_integrity_handler(_request: Request, exc: sqlite3.IntegrityError):
    return JSONResponse(status_code=400, content={"detail": f"Database constraint error: {exc}"})


app.include_router(system.router)
app.include_router(auth_router.router)
app.include_router(doctors.router)
app.include_router(payments_router.router)
app.include_router(prescriptions.router)
app.include_router(stores.router)
