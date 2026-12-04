# FactoryPulse

A portfolio prototype for monitoring a simulated industrial fleet and exploring predictive-maintenance workflows.

> **Simulation scope:** telemetry, machines, anomaly scenarios and recommendations are simulated. FactoryPulse does not connect to physical PLC/SCADA equipment and does not provide validated industrial failure predictions.

## What it demonstrates

- Live-style dashboard for five simulated machines, with REST data and WebSocket telemetry
- Z-score and Isolation Forest anomaly detection, plus a 0–100 machine health score
- Alert acknowledgement/resolution and maintenance task workflows
- Fleet analytics and CSV export

## Architecture

```mermaid
flowchart LR
  UI[React + TypeScript dashboard] -->|REST and WebSocket| API[FastAPI service]
  API --> ORM[SQLAlchemy]
  ORM --> DB[(PostgreSQL or SQLite)]
  API --> ML[scikit-learn anomaly detection]
```

**Stack:** React, TypeScript, Vite, Tailwind CSS, Recharts, FastAPI, SQLAlchemy, PostgreSQL/SQLite, scikit-learn, Docker Compose and Nginx.

## Run locally

Backend (Python environment with `backend/requirements.txt` installed):

```powershell
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8002
```

Frontend (Node.js installed):

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`; the API and Swagger UI are at `http://localhost:8002` and `/docs`.

## Run with Docker

```sh
docker compose up --build
```

The Compose services bind to loopback. The frontend is at `http://localhost:3000`, with the API at `http://localhost:8002` and Swagger at `/docs`.

## Checks

- Backend: `python -m pytest -v` — 3 passed
- Frontend: `npm test` — 1 passed
- Production build: `npm run build` — passed; Vite reports a large main JavaScript chunk (~716 kB), which is a future optimization opportunity

## Limits

This is a portfolio MVP, not a production industrial control, safety, or certified predictive-maintenance system. The app uses demonstration data and has not been validated against operational equipment. No license file is currently included.
