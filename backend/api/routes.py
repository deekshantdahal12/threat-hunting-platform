from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, and_, or_
from datetime import datetime, timedelta
from typing import Optional
from pydantic import BaseModel, field_validator

from database.database import get_db
from models.models import Alert, Log, Host
from timeutil import parse_ts, utcnow

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class HuntQuery(BaseModel):
    query: str = ""
    host: Optional[str] = None
    event_id: Optional[int] = None
    username: Optional[str] = None
    severity: Optional[str] = None
    process: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None

    @field_validator("*", mode="before")
    @classmethod
    def blank_means_unset(cls, value, info):
        return None if value == "" and info.field_name != "query" else value


class AcknowledgeRequest(BaseModel):
    acknowledged: bool = True


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def contains(column, text: str):
    """Case-insensitive substring match that treats % and _ literally."""
    return column.icontains(text, autoescape=True)


def match_all_terms(query, columns, text: str):
    """Every word must appear in at least one of the columns."""
    for term in text.split():
        query = query.filter(or_(*(contains(column, term) for column in columns)))
    return query


def alert_to_dict(a: Alert) -> dict:
    return {
        "id":           a.id,
        "timestamp":    a.timestamp.isoformat() + "Z" if a.timestamp else None,
        "alert_type":   a.alert_type,
        "severity":     a.severity,
        "mitre_id":     a.mitre_id,
        "mitre_tactic": a.mitre_tactic,
        "score":        a.score,
        "description":  a.description,
        "host":         a.host,
        "username":     a.username,
        "process":      a.process,
        "command_line": a.command_line,
        "acknowledged": a.acknowledged,
    }


def log_to_dict(l: Log) -> dict:
    return {
        "id":           l.id,
        "timestamp":    l.timestamp.isoformat() + "Z" if l.timestamp else None,
        "source":       l.source,
        "event_id":     l.event_id,
        "hostname":     l.hostname,
        "user":         l.user,
        "process":      l.process,
        "parent_process": l.parent_process,
        "command_line": l.command_line,
        "src_ip":       l.src_ip,
        "dst_ip":       l.dst_ip,
        "dst_port":     l.dst_port,
    }


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------

@router.get("/alerts")
def get_alerts(
    severity: Optional[str] = None,
    host: Optional[str] = None,
    alert_type: Optional[str] = None,
    acknowledged: Optional[bool] = None,
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(Alert).order_by(desc(Alert.timestamp))
    if severity:
        q = q.filter(Alert.severity == severity.upper())
    if host:
        q = q.filter(contains(Alert.host, host))
    if alert_type:
        q = q.filter(contains(Alert.alert_type, alert_type))
    if acknowledged is not None:
        q = q.filter(Alert.acknowledged == acknowledged)
    total = q.count()
    alerts = q.offset(offset).limit(limit).all()
    return {"total": total, "alerts": [alert_to_dict(a) for a in alerts]}


@router.get("/alerts/{alert_id}")
def get_alert_detail(alert_id: int, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    result = alert_to_dict(alert)
    # Attach related logs if available
    if alert.raw_log_id:
        log = db.query(Log).filter(Log.id == alert.raw_log_id).first()
        if log:
            result["raw_log"] = log_to_dict(log)
    return result


@router.patch("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, req: AcknowledgeRequest, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = req.acknowledged
    db.commit()
    return {"id": alert_id, "acknowledged": alert.acknowledged}


# ---------------------------------------------------------------------------
# Logs
# ---------------------------------------------------------------------------

@router.get("/logs")
def get_logs(
    source: Optional[str] = None,
    hostname: Optional[str] = None,
    event_id: Optional[int] = None,
    limit: int = Query(default=200, ge=1, le=2000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(Log).order_by(desc(Log.timestamp))
    if source:
        q = q.filter(Log.source == source.lower())
    if hostname:
        q = q.filter(contains(Log.hostname, hostname))
    if event_id is not None:
        q = q.filter(Log.event_id == event_id)
    total = q.count()
    logs = q.offset(offset).limit(limit).all()
    return {"total": total, "logs": [log_to_dict(l) for l in logs]}


# ---------------------------------------------------------------------------
# Hunt Console — full-text / filtered search
# ---------------------------------------------------------------------------

@router.post("/hunt")
def threat_hunt(query: HuntQuery, db: Session = Depends(get_db)):
    logs = match_all_terms(db.query(Log), (
        Log.command_line, Log.process, Log.parent_process, Log.user, Log.hostname, Log.src_ip, Log.dst_ip,
    ), query.query)
    alerts = match_all_terms(db.query(Alert), (
        Alert.description, Alert.alert_type, Alert.command_line, Alert.process,
        Alert.username, Alert.host, Alert.mitre_id,
    ), query.query)

    if query.event_id is not None:
        logs = logs.filter(Log.event_id == query.event_id)
        alerts = alerts.join(Log, Alert.raw_log_id == Log.id).filter(Log.event_id == query.event_id)
    if query.host:
        logs = logs.filter(contains(Log.hostname, query.host))
        alerts = alerts.filter(contains(Alert.host, query.host))
    if query.username:
        logs = logs.filter(contains(Log.user, query.username))
        alerts = alerts.filter(contains(Alert.username, query.username))
    if query.process:
        logs = logs.filter(contains(Log.process, query.process))
        alerts = alerts.filter(contains(Alert.process, query.process))
    if query.start_time:
        logs = logs.filter(Log.timestamp >= parse_ts(query.start_time))
        alerts = alerts.filter(Alert.timestamp >= parse_ts(query.start_time))
    if query.end_time:
        logs = logs.filter(Log.timestamp <= parse_ts(query.end_time))
        alerts = alerts.filter(Alert.timestamp <= parse_ts(query.end_time))
    if query.severity:
        alerts = alerts.filter(Alert.severity == query.severity.upper())

    return {
        "query":        query.model_dump(mode="json"),
        "logs":         [log_to_dict(l) for l in logs.order_by(desc(Log.timestamp)).limit(500)],
        "alerts":       [alert_to_dict(a) for a in alerts.order_by(desc(Alert.timestamp)).limit(100)],
        "total_logs":   logs.count(),
        "total_alerts": alerts.count(),
    }


# ---------------------------------------------------------------------------
# Statistics
# ---------------------------------------------------------------------------

@router.get("/stats")
def get_stats(db: Session = Depends(get_db)):
    now    = utcnow()
    day_ago = now - timedelta(hours=24)
    week_ago = now - timedelta(days=7)

    total_alerts  = db.query(Alert).count()
    alerts_24h    = db.query(Alert).filter(Alert.timestamp >= day_ago).count()
    alerts_7d     = db.query(Alert).filter(Alert.timestamp >= week_ago).count()
    critical      = db.query(Alert).filter(Alert.severity == "CRITICAL").count()
    high          = db.query(Alert).filter(Alert.severity == "HIGH").count()
    medium        = db.query(Alert).filter(Alert.severity == "MEDIUM").count()
    low           = db.query(Alert).filter(Alert.severity == "LOW").count()
    failed_logins = db.query(Alert).filter(Alert.alert_type == "Brute Force Login").count()
    total_logs    = db.query(Log).count()
    active_hosts  = db.query(Host).filter(Host.is_active == True).count()
    unacked       = db.query(Alert).filter(Alert.acknowledged == False).count()

    # Top processes
    top_procs = (
        db.query(Alert.process, func.count(Alert.id).label("cnt"))
        .filter(Alert.process != None, Alert.process != "")
        .group_by(Alert.process)
        .order_by(desc("cnt"))
        .limit(5)
        .all()
    )

    # Top MITRE techniques
    top_mitre = (
        db.query(Alert.mitre_id, Alert.mitre_tactic, func.count(Alert.id).label("cnt"))
        .filter(Alert.mitre_id != None)
        .group_by(Alert.mitre_id, Alert.mitre_tactic)
        .order_by(desc("cnt"))
        .limit(8)
        .all()
    )

    # Severity over time (last 7 days, grouped by day)
    severity_trend = []
    for i in range(6, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end   = day_start + timedelta(days=1)
        counts = {}
        for sev in ("CRITICAL", "HIGH", "MEDIUM", "LOW"):
            counts[sev] = db.query(Alert).filter(
                and_(Alert.timestamp >= day_start, Alert.timestamp < day_end, Alert.severity == sev)
            ).count()
        severity_trend.append({"date": day_start.strftime("%m/%d"), **counts})

    # Alert types breakdown
    alert_types = (
        db.query(Alert.alert_type, func.count(Alert.id).label("cnt"))
        .group_by(Alert.alert_type)
        .order_by(desc("cnt"))
        .limit(10)
        .all()
    )

    return {
        "total_alerts":   total_alerts,
        "alerts_24h":     alerts_24h,
        "alerts_7d":      alerts_7d,
        "critical":       critical,
        "high":           high,
        "medium":         medium,
        "low":            low,
        "failed_logins":  failed_logins,
        "total_logs":     total_logs,
        "active_hosts":   active_hosts,
        "unacknowledged": unacked,
        "top_processes":  [{"process": p, "count": c} for p, c in top_procs],
        "top_mitre":      [{"id": m, "tactic": t, "count": c} for m, t, c in top_mitre],
        "severity_trend": severity_trend,
        "alert_types":    [{"type": t, "count": c} for t, c in alert_types],
    }


# ---------------------------------------------------------------------------
# Timeline (attack chain reconstruction)
# ---------------------------------------------------------------------------

@router.get("/timeline")
def get_timeline(
    host: Optional[str] = None,
    hours: int = Query(default=24, ge=1, le=168),
    db: Session = Depends(get_db),
):
    cutoff = utcnow() - timedelta(hours=hours)
    q = db.query(Alert).filter(Alert.timestamp >= cutoff).order_by(Alert.timestamp)
    if host:
        q = q.filter(contains(Alert.host, host))

    alerts = q.all()

    # Group into chains per host
    chains: dict = {}
    for a in alerts:
        chains.setdefault(a.host, []).append({
            "id":         a.id,
            "timestamp":  a.timestamp.isoformat() + "Z" if a.timestamp else None,
            "alert_type": a.alert_type,
            "severity":   a.severity,
            "mitre_id":   a.mitre_id,
            "process":    a.process,
            "description": a.description,
        })

    return {
        "hours":  hours,
        "chains": [{"host": h, "events": evts} for h, evts in chains.items()],
    }


# ---------------------------------------------------------------------------
# Hosts
# ---------------------------------------------------------------------------

@router.get("/hosts")
def get_hosts(db: Session = Depends(get_db)):
    hosts = db.query(Host).order_by(desc(Host.last_seen)).all()
    return [
        {
            "id":          h.id,
            "hostname":    h.hostname,
            "ip":          h.ip,
            "os":          h.os,
            "last_seen":   h.last_seen.isoformat() + "Z" if h.last_seen else None,
            "alert_count": h.alert_count,
            "is_active":   h.is_active,
        }
        for h in hosts
    ]
