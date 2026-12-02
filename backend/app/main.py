from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import machines, operations
from app.services.pipeline import pipeline
from app.services.ws_manager import ws_manager

settings = get_settings()


async def _simulation_loop() -> None:
    while True:
        await asyncio.sleep(settings.simulation_interval_sec)
        if not pipeline.simulation_running:
            continue
        db = SessionLocal()
        try:
            items = pipeline.run_simulation_tick(db)
            if items:
                await ws_manager.broadcast({"type": "telemetry_batch", "items": items})
        except Exception:
            db.rollback()
        finally:
            db.close()


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    if getattr(app_instance.state, "testing", False):
        yield
        return

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        pipeline.seed_initial_data(db, history_points=settings.seed_history_points)
    finally:
        db.close()

    pipeline.simulation_running = settings.simulation_enabled
    bg_task = asyncio.create_task(_simulation_loop())
    try:
        yield
    finally:
        bg_task.cancel()
        with suppress(asyncio.CancelledError):
            await bg_task


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Industrial Intelligence and Predictive Maintenance MVP (simulated telemetry).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(machines.router)
app.include_router(operations.router)


@app.get("/api/health")
def health_check():
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    finally:
        db.close()
    return {
        "status": "ok" if db_ok else "degraded",
        "service": "factorypulse-api",
        "version": settings.app_version,
        "simulation_mode": True,
        "simulation_running": pipeline.simulation_running,
    }


@app.websocket("/ws/telemetry")
async def telemetry_websocket(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json(
            {
                "type": "connected",
                "simulation_running": pipeline.simulation_running,
                "message": "Subscribed to FactoryPulse simulated telemetry stream.",
            }
        )
        while True:
            # Keep socket alive and respond to optional client pings
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket)
    except Exception:
        await ws_manager.disconnect(websocket)
