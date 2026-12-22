"""Hunt query language, grouping and time chart.

    powershell -enc            every word must appear somewhere in the event
    "net user"                 exact phrase
    process:cmd.exe            one field
    port:4444,1337             any of these values
    !process:chrome.exe        exclude
    process:*shell*            * matches anything
"""

import re
from datetime import datetime, timedelta
from typing import Literal, NamedTuple, Optional

from pydantic import BaseModel, field_validator
from sqlalchemy import and_, asc, case, desc, func, not_, or_, select
from sqlalchemy.orm import Session

from models.models import Alert, Log
from timeutil import parse_ts, utcnow

FIELDS = ("process", "parent", "cmd", "user", "host", "ip", "port", "event", "source", "severity", "mitre", "alert")
ALERT_ONLY = ("severity", "mitre", "alert")
TOKEN = re.compile(r'(!?)(?:(\w+):(?=\S))?("[^"]*"|\S+)')
BUCKETS = 24

LOG_COLUMNS = {"process": Log.process, "cmd": Log.command_line, "user": Log.user, "host": Log.hostname}
ALERT_COLUMNS = {"process": Alert.process, "cmd": Alert.command_line, "user": Alert.username, "host": Alert.host}
LOG_TEXT = (Log.command_line, Log.process, Log.parent_process, Log.user, Log.hostname, Log.src_ip, Log.dst_ip)
ALERT_TEXT = (Alert.description, Alert.alert_type, Alert.command_line, Alert.process,
              Alert.username, Alert.host, Alert.mitre_id)

GROUPS = {
    "process":      (Log.process,),
    "parent_child": (Log.parent_process, Log.process),
    "user":         (Log.user,),
    "dst_ip":       (Log.dst_ip,),
    "dst_port":     (Log.dst_port,),
    "command_line": (Log.command_line,),
}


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


class GroupQuery(HuntQuery):
    by: Literal["process", "parent_child", "user", "dst_ip", "dst_port", "command_line"] = "process"
    order: Literal["rare", "common"] = "rare"


class Term(NamedTuple):
    field: Optional[str]
    values: list
    exclude: bool


def parse_query(text: str) -> list:
    """Split a hunt query into terms. Raises ValueError with a message for the user."""
    terms = []
    for exclude, field, value in TOKEN.findall(text):
        known = field.lower() in FIELDS
        if field and not known:
            value = f"{field}:{value}"  # A path or address such as C:\\Users, not a field.
        quoted = len(value) > 1 and value[0] == value[-1] == '"'
        value = value.strip('"')
        values = [value] if quoted or not known else [v for v in value.split(",") if v]
        if not any(values):
            continue
        field = field.lower() if known else None
        if field in ("port", "event") and not all(v.isdigit() and len(v) < 10 for v in values):
            raise ValueError(f"{field}: needs a number, for example {field}:{'443' if field == 'port' else '4625'}")
        terms.append(Term(field, values, bool(exclude)))
    if len(terms) > 30:
        raise ValueError("Use at most 30 search terms.")
    return terms


def like(column, value, before="%", after="%"):
    """Case-insensitive match where only * is a wildcard. Empty columns never match."""
    pattern = re.sub(r"([/%_])", r"/\1", value).replace("*", "%")
    return func.coalesce(column, "").ilike(f"{before}{pattern}{after}", escape="/")


def program(column, value):
    """A bare name matches the file name, so net.exe does not find dotnet.exe."""
    if "\\" in value:
        return like(column, value)
    names = (value,) if value.lower().endswith((".exe", "*")) else (value, f"{value}.exe")
    return or_(*(like(column, name, before, "") for name in names for before in ("", "%\\")))


def field_condition(field, value, columns):
    if field == "process":
        return program(columns["process"], value)
    if field == "parent":
        return program(Log.parent_process, value)
    if field == "ip":
        return or_(like(Log.src_ip, value, "", ""), like(Log.dst_ip, value, "", ""))
    if field == "port":
        return func.coalesce(Log.dst_port, -1) == int(value)
    if field == "event":
        return func.coalesce(Log.event_id, -1) == int(value)
    if field == "source":
        return like(Log.source, value, "", "")
    if field == "severity":
        return like(Alert.severity, value, "", "")
    if field == "mitre":
        return like(Alert.mitre_id, value, "")
    if field == "alert":
        return like(Alert.alert_type, value)
    return like(columns[field], value)


def term_condition(term: Term, columns, text_columns, for_logs):
    if term.field is None:
        condition = or_(*(like(column, term.values[0]) for column in text_columns))
    else:
        condition = or_(*(field_condition(term.field, value, columns) for value in term.values))
        if for_logs and term.field in ALERT_ONLY:
            condition = Log.id.in_(select(Alert.raw_log_id).where(Alert.raw_log_id.is_not(None), condition))
    return not_(condition) if term.exclude else condition


def build(db: Session, query: HuntQuery):
    """Log and alert queries that match the hunt."""
    terms = parse_query(query.query)
    for field, value in (("host", query.host), ("user", query.username), ("event", query.event_id)):
        if value is not None:
            terms.append(Term(field, [str(value)], False))
    logs = db.query(Log).filter(*(term_condition(t, LOG_COLUMNS, LOG_TEXT, True) for t in terms))
    alerts = db.query(Alert).outerjoin(Log, Alert.raw_log_id == Log.id).filter(
        *(term_condition(t, ALERT_COLUMNS, ALERT_TEXT, False) for t in terms))
    if query.process:
        logs = logs.filter(like(Log.process, query.process))
        alerts = alerts.filter(like(Alert.process, query.process))
    if query.severity:
        alerts = alerts.filter(Alert.severity == query.severity.upper())
    if query.start_time:
        logs = logs.filter(Log.timestamp >= parse_ts(query.start_time))
        alerts = alerts.filter(Alert.timestamp >= parse_ts(query.start_time))
    if query.end_time:
        logs = logs.filter(Log.timestamp <= parse_ts(query.end_time))
        alerts = alerts.filter(Alert.timestamp <= parse_ts(query.end_time))
    return logs, alerts


def iso(value):
    return value.isoformat() + "Z" if value else None


def histogram(logs, query: HuntQuery) -> list:
    """Matching events in equal time steps."""
    first, last = logs.with_entities(func.min(Log.timestamp), func.max(Log.timestamp)).one()
    if not first:
        return []
    start = parse_ts(query.start_time) if query.start_time else first
    end = max(parse_ts(query.end_time) if query.end_time else utcnow(), last)
    step = max((end - start) / BUCKETS, timedelta(seconds=1))
    edges = [start + step * i for i in range(BUCKETS)]
    counts = logs.with_entities(*(
        func.sum(case((and_(Log.timestamp >= edge, Log.timestamp < edge + step if i < BUCKETS - 1 else True), 1), else_=0))
        for i, edge in enumerate(edges))).one()
    return [{"time": iso(edge), "count": count or 0} for edge, count in zip(edges, counts)]


def group(logs, by: str, order: str) -> dict:
    """Count matching events by value. Rare values are often the interesting ones."""
    columns = GROUPS[by]
    present = [column.is_not(None) if by == "dst_port" else func.coalesce(column, "") != "" for column in columns]
    count = func.count(Log.id).label("events")
    grouped = logs.filter(*present).with_entities(
        *columns, count, func.min(Log.timestamp), func.max(Log.timestamp)).group_by(*columns)
    rows = grouped.order_by((asc if order == "rare" else desc)(count), desc(func.max(Log.timestamp))).limit(100).all()
    return {"total": grouped.count(), "groups": [
        {"values": list(row[:-3]), "count": row[-3], "first_seen": iso(row[-2]), "last_seen": iso(row[-1])}
        for row in rows]}
