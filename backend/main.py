"""Threat Hunting Platform API.

Run:  uvicorn main:app --port 8000
"""

import os
import threading
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import func

from api.routes import router
from collectors.collector import Collector
from database.database import SessionLocal, init_db
from detection_engine.engine import DetectionContext, run_detection
from detection_engine.feeds import watch_list
from models.models import Alert, Host, Log
from timeutil import parse_ts, utcnow

RETENTION_DAYS = int(os.getenv("LOG_RETENTION_DAYS", "7"))
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")

DASHBOARD = (Path(__file__).resolve().parents[1] / "frontend" / "build").resolve()

LOG_FIELDS = ("source", "event_id", "record_id", "hostname", "user", "process", "parent_process",
              "command_line", "src_ip", "dst_ip", "dst_port", "raw_json")
ALERT_FIELDS = ("alert_type", "severity", "mitre_id", "mitre_tactic", "score", "description",
                "host", "username", "process", "command_line")

detection_ctx = DetectionContext(window_minutes=5)
stop_event = threading.Event()


def touch_host(db, event: dict) -> Host:
    """Create or refresh the host record for an event."""
    hostname = event.get("hostname", "unknown")
    host = db.query(Host).filter(Host.hostname == hostname).first()
    if not host:
        host = Host(hostname=hostname, os="Windows", alert_count=0)
        db.add(host)
    host.last_seen = utcnow()
    host.is_active = True
    host.ip = event.get("host_ip") or host.ip
    host.os = event.get("os") or host.os
    return host


def ingest_event(event: dict):
    """Store one event and any alerts it triggers."""
    db = SessionLocal()
    try:
        host = touch_host(db, event)
        if event.get("source") != "heartbeat":
            log = Log(timestamp=parse_ts(event.get("timestamp")), **{f: event.get(f) for f in LOG_FIELDS})
            db.add(log)
            db.flush()
            for alert in run_detection(event, detection_ctx):
                db.add(Alert(timestamp=log.timestamp, raw_log_id=log.id, **{f: alert[f] for f in ALERT_FIELDS}))
                host.alert_count = (host.alert_count or 0) + 1
        db.commit()
    except Exception as exc:
        db.rollback()
        print(f"[Ingest] {exc}")
    finally:
        db.close()


def load_bookmarks() -> dict:
    """Last stored record of each source, so a restart does not store events twice."""
    with SessionLocal() as db:
        return dict(db.query(Log.source, func.max(Log.record_id)).group_by(Log.source))


def housekeeping():
    """Mark silent hosts inactive and drop old logs. Alerts are kept."""
    db = SessionLocal()
    try:
        now = utcnow()
        db.query(Host).filter(Host.last_seen < now - timedelta(minutes=10)).update({"is_active": False})
        db.query(Log).filter(Log.timestamp < now - timedelta(days=RETENTION_DAYS)).delete()
        db.commit()
    except Exception as exc:
        db.rollback()
        print(f"[Housekeeping] {exc}")
    finally:
        db.close()


def feed_loop():
    while not stop_event.is_set():
        watch_list.refresh()
        stop_event.wait(86400 if not watch_list.errors else 900)


def housekeeping_loop():
    while not stop_event.is_set():
        housekeeping()
        stop_event.wait(60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    stop_event.clear()
    collector = Collector(ingest_event, load_bookmarks())
    app.state.collector = collector
    threads = [threading.Thread(target=feed_loop, daemon=True, name="feeds"),
               threading.Thread(target=collector.start, daemon=True, name="collector"),
               threading.Thread(target=housekeeping_loop, daemon=True, name="housekeeping")]
    for thread in threads:
        thread.start()
    yield
    collector.stop()
    stop_event.set()
    for thread in threads:
        thread.join(timeout=5)


app = FastAPI(
    title="Threat Hunting Platform",
    version="2.0.0",
    description="Endpoint event collection, detection and hunting",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)
app.include_router(router, prefix="/api/v1")


@app.get("/health")
def health():
    collector = getattr(app.state, "collector", None)
    return {"status": "ok", "timestamp": utcnow().isoformat() + "Z",
            "collector": collector.status() if collector else None, "feeds": watch_list.status()}


@app.get("/{path:path}", include_in_schema=False)
def dashboard(path: str):
    """Serve the built dashboard. Unknown paths open the app, which has its own routes."""
    if path.startswith("api/"):
        raise HTTPException(404, "Not found")
    if not DASHBOARD.is_dir():
        return {"name": app.title, "version": app.version, "docs": "/docs", "dashboard": "not built"}
    file = (DASHBOARD / path).resolve()
    return FileResponse(file if file.is_file() and file.is_relative_to(DASHBOARD) else DASHBOARD / "index.html")
