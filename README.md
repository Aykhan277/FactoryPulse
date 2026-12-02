# FactoryPulse

> Know your machines. Predict the unexpected.

FactoryPulse is an industrial monitoring and predictive-maintenance prototype built with React, TypeScript, FastAPI, SQLAlchemy, PostgreSQL, and Scikit-learn.

> Simulation notice: All machine telemetry, fault scenarios, anomaly triggers, and maintenance recommendations use simulated data. No physical PLC/SCADA connection or validated industrial failure predictions are provided.

## Features
- Real-time dashboard for five simulated machines
- Z-score and Isolation Forest anomaly detection
- Machine health scoring (0-100)
- Alert lifecycle and maintenance recommendations
- Equipment monitoring and scenario injection
- Fleet analytics and CSV export
- REST API and WebSocket telemetry

## Architecture
- Backend: FastAPI, SQLAlchemy, PostgreSQL / SQLite, Scikit-learn
- Frontend: React, TypeScript, Vite, Tailwind CSS, Recharts
- Infrastructure: Docker Compose, PostgreSQL, Nginx

## Local Development

Backend:
- cd backend
- pip install -r requirements.txt
- uvicorn app.main:app --reload --host 127.0.0.1 --port 8002

Frontend:
- cd frontend
- npm ci
- npm run dev

Local URLs:
- Frontend: http://localhost:5173
- Backend: http://localhost:8002
- Swagger: http://localhost:8002/docs

## Docker
- Run: docker compose up --build
- Frontend: http://localhost:3000
- Backend: http://localhost:8002
- Swagger: http://localhost:8002/docs

## Tests
- Backend: python -m pytest -v
- Frontend: npm test
- Frontend build: npm run build

## Project Scope
This is a portfolio MVP demonstrating industrial telemetry simulation, anomaly detection, monitoring workflows, and maintenance analytics. It is not a production industrial control or certified predictive-maintenance system.
