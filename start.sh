#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting SmartClinic Backend on http://localhost:8000 ..."
(
  cd "$ROOT_DIR/backend"
  .venv/bin/uvicorn main:app --reload --host 127.0.0.1 --port 8000
) &
BACKEND_PID=$!

cleanup() {
  echo ""
  echo "Stopping SmartClinic servers..."
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting SmartClinic Frontend on http://localhost:5173 ..."
cd "$ROOT_DIR/frontend"
npm run dev
