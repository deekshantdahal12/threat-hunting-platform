from sqlalchemy import BigInteger, Column, Integer, String, Float, DateTime, Text, Boolean
from sqlalchemy.orm import declarative_base

from timeutil import utcnow

Base = declarative_base()


class Log(Base):
    __tablename__ = "logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=utcnow, index=True)
    source = Column(String(50))          # "sysmon" | "security" | "system"
    event_id = Column(Integer, index=True)
    record_id = Column(BigInteger, index=True, nullable=True)
    hostname = Column(String(255), index=True)
    user = Column(String(255), nullable=True)
    process = Column(String(512), nullable=True)
    parent_process = Column(String(512), nullable=True)
    command_line = Column(Text, nullable=True)
    src_ip = Column(String(45), index=True, nullable=True)
    dst_ip = Column(String(45), index=True, nullable=True)
    dst_port = Column(Integer, nullable=True)
    raw_json = Column(Text)              # full normalized event as JSON string


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=utcnow, index=True)
    alert_type = Column(String(100), index=True)
    severity = Column(String(20), index=True)  # LOW | MEDIUM | HIGH | CRITICAL
    mitre_id = Column(String(30), nullable=True)
    mitre_tactic = Column(String(100), nullable=True)
    score = Column(Float, default=0.0)
    description = Column(Text)
    host = Column(String(255), index=True)
    username = Column(String(255), nullable=True)
    process = Column(String(512), nullable=True)
    command_line = Column(Text, nullable=True)
    raw_log_id = Column(Integer, nullable=True)
    acknowledged = Column(Boolean, default=False)


class Host(Base):
    __tablename__ = "hosts"

    id = Column(Integer, primary_key=True, index=True)
    hostname = Column(String(255), unique=True, index=True)
    ip = Column(String(45), nullable=True)
    os = Column(String(255), nullable=True)
    last_seen = Column(DateTime, default=utcnow)
    alert_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
