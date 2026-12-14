# Contributing to SmartClinic India

Thank you for helping improve SmartClinic India!

## Local Setup

1. Clone the repository and copy env examples:
   - `cp backend/.env.example backend/.env`
   - `cp frontend/.env.example frontend/.env`
2. Start backend:
   - `cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`
   - `.venv/bin/uvicorn main:app --reload`
3. Start frontend:
   - `cd frontend && npm ci && npm run dev`

## Before Opening a PR

- Run backend tests: `cd backend && .venv/bin/python -m unittest discover -s tests -v`
- Run frontend tests & build: `cd frontend && npm test && npm run build`
- Never commit `.env`, `*.db`, `node_modules`, or API secrets.
- Keep pull requests focused and describe how changes were verified.
