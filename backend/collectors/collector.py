"""Collects real events from this computer.

Two sources feed the platform:
  * Windows event logs, read through the modern event log API.
  * Running processes and network connections, used while Sysmon is not installed.
"""

import json
import os
import platform
import socket
import threading
import time
import xml.etree.ElementTree as ET
from typing import Callable

import psutil

from timeutil import from_epoch

try:
    import pywintypes
    import win32evtlog
    import win32security
except ImportError:
    win32evtlog = None

HOSTNAME = socket.gethostname()
HISTORY_HOURS = int(os.getenv("HISTORY_HOURS", "24"))
NS = "{http://schemas.microsoft.com/win/2004/08/events/event}"

CHANNELS = {
    "sysmon":     ("Microsoft-Windows-Sysmon/Operational", (1, 3)),
    "security":   ("Security", (1102, 4624, 4625, 4688, 6416)),
    "system":     ("System", (7045,)),
    "powershell": ("Microsoft-Windows-PowerShell/Operational", (4104,)),
    "defender":   ("Microsoft-Windows-Windows Defender/Operational", (1116, 5001)),
}


def _port(value):
    return int(value) if str(value or "").isdigit() else None


def _clean(value):
    return "" if value in (None, "-") else value


def account_name(sid: str) -> str:
    """User name for a Windows security identifier."""
    if not sid or not win32evtlog:
        return ""
    try:
        return win32security.LookupAccountSid(None, win32security.ConvertStringSidToSid(sid))[0]
    except pywintypes.error:
        return sid


def parse_event_xml(xml: str, source: str) -> dict:
    """Turn one Windows event into the flat dictionary the detection engine uses."""
    root = ET.fromstring(xml)
    system = root.find(f"{NS}System")
    data = {item.get("Name"): item.text or "" for item in root.iter(f"{NS}Data") if item.get("Name")}
    event_id = int(system.findtext(f"{NS}EventID"))
    event = {
        "source":         source,
        "event_id":       event_id,
        "record_id":      int(system.findtext(f"{NS}EventRecordID")),
        "timestamp":      system.find(f"{NS}TimeCreated").get("SystemTime"),
        "hostname":       system.findtext(f"{NS}Computer") or HOSTNAME,
        "user":           _clean(data.get("User") or data.get("TargetUserName") or data.get("SubjectUserName")),
        "process":        _clean(data.get("Image") or data.get("NewProcessName") or data.get("ProcessName")),
        "parent_process": _clean(data.get("ParentImage") or data.get("ParentProcessName")),
        "command_line":   _clean(data.get("CommandLine") or data.get("ImagePath")),
        "src_ip":         _clean(data.get("SourceIp") or data.get("IpAddress")),
        "dst_ip":         _clean(data.get("DestinationIp")),
        "dst_port":       _port(data.get("DestinationPort")),
        "logon_type":     data.get("LogonType"),
    }
    if event_id == 4688:
        event["user"] = _clean(data.get("SubjectUserName"))
    elif event_id == 4104:
        security = system.find(f"{NS}Security")
        event["user"] = account_name(security.get("UserID") if security is not None else "")
        event["process"] = "powershell.exe"
        event["command_line"] = data.get("ScriptBlockText", "")[:4000]
        data["ScriptBlockText"] = event["command_line"]
    elif source == "defender":
        event["user"] = _clean(data.get("Detection User"))
        event["process"] = _clean(data.get("Process Name"))
        event["command_line"] = data.get("Path", "")[:4000]
        event["threat"] = data.get("Threat Name", "")
    event["raw_json"] = json.dumps(data)
    return event


class EventLogReader:
    """Reads new events, continuing from the last record already stored."""

    def __init__(self, bookmarks: dict):
        self._last = {name: bookmarks[name] for name in CHANNELS if bookmarks.get(name)}
        self.errors = {}

    def _query(self, channel, xpath, newest_first=False):
        direction = win32evtlog.EvtQueryReverseDirection if newest_first else win32evtlog.EvtQueryForwardDirection
        return win32evtlog.EvtQuery(channel, win32evtlog.EvtQueryChannelPath | direction, xpath)

    def _render(self, handle):
        return win32evtlog.EvtRender(handle, win32evtlog.EvtRenderEventXml)

    def _newest_record(self, channel, source):
        newest = win32evtlog.EvtNext(self._query(channel, "*", True), 1)
        return parse_event_xml(self._render(newest[0]), source)["record_id"] if newest else 0

    def _read(self, source, channel, event_ids):
        newest = self._newest_record(channel, source)
        last = self._last.get(source)
        if last is not None and newest < last:
            last = 0  # The log was cleared, so numbering started again.
        ids = " or ".join(f"EventID={i}" for i in event_ids)
        since = f"EventRecordID > {last}" if last is not None else \
            f"TimeCreated[timediff(@SystemTime) <= {HISTORY_HOURS * 3600000}]"
        results = self._query(channel, f"*[System[({ids}) and {since}]]")
        while handles := win32evtlog.EvtNext(results, 50):
            for handle in handles:
                event = parse_event_xml(self._render(handle), source)
                newest = max(newest, event["record_id"])
                if event["logon_type"] != "5":  # Windows services signing in all day
                    yield event
        self._last[source] = newest

    def read(self):
        for source, (channel, event_ids) in CHANNELS.items():
            try:
                yield from self._read(source, channel, event_ids)
                self.errors.pop(source, None)
            except pywintypes.error as exc:
                reason = {5: "needs administrator", 15007: "not installed", 4201: "restart the computer"}.get(exc.winerror, exc.strerror)
                if self.errors.get(source) != reason:
                    print(f"[Collector] {channel}: {reason}")
                self.errors[source] = reason


class LiveActivityReader:
    """Reports new processes and connections. Very short-lived ones can be missed."""

    def __init__(self, bookmark: int = 0):
        self._bookmark = bookmark or 0
        self._processes = set()
        self._connections = set()

    def _event(self, event_id, timestamp, process, **fields):
        info = process.info if process else {}
        event = {
            "source": "live", "event_id": event_id, "timestamp": from_epoch(timestamp).isoformat(),
            "hostname": HOSTNAME, "user": (info.get("username") or "").split("\\")[-1],
            "process": info.get("exe") or info.get("name") or "", "parent_process": "",
            "command_line": " ".join(info.get("cmdline") or [])[:4000], **fields}
        event["raw_json"] = json.dumps({**event, "pid": info.get("pid")})
        return event

    def read(self):
        attributes = ["pid", "ppid", "name", "exe", "cmdline", "username", "create_time"]
        running = {p.info["pid"]: p for p in psutil.process_iter(attributes) if p.info["pid"] not in (0, 4)}
        current = {(pid, p.info["create_time"] or 0) for pid, p in running.items()}
        first_read = not self._processes
        for pid, created in sorted(current - self._processes, key=lambda item: item[1]):
            record = int(created * 1000)
            if first_read and record <= self._bookmark:
                continue  # Stored before the platform was restarted.
            process = running[pid]
            parent = running.get(process.info["ppid"])
            name = ""
            if parent and (parent.info["create_time"] or 0) <= created:
                name = parent.info["exe"] or parent.info["name"] or ""
            yield self._event(1, created or time.time(), process, parent_process=name, record_id=record)
        self._processes = current

        connections = set()
        for item in psutil.net_connections(kind="tcp"):
            if item.status != psutil.CONN_ESTABLISHED or not item.raddr or item.raddr.ip in ("127.0.0.1", "::1"):
                continue
            key = (item.pid, item.raddr.ip, item.raddr.port)
            if key not in self._connections and key not in connections:
                yield self._event(3, time.time(), running.get(item.pid), src_ip=item.laddr.ip,
                                  dst_ip=item.raddr.ip, dst_port=item.raddr.port)
            connections.add(key)
        self._connections = connections


class Collector:
    """Runs the readers in a loop and passes every event to the callback."""

    def __init__(self, callback: Callable[[dict], None], bookmarks: dict = None):
        bookmarks = bookmarks or {}
        self.callback = callback
        self.logs = EventLogReader(bookmarks) if win32evtlog else None
        self.live = LiveActivityReader(bookmarks.get("live"))
        self._live_error = None
        self._stop = threading.Event()
        self._os = f"{platform.system()} {platform.release()}"

    def start(self, interval_seconds: float = 2):
        while not self._stop.is_set():
            self.collect_once()
            self._stop.wait(interval_seconds)

    def stop(self):
        self._stop.set()

    def _ip(self):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
                probe.connect(("192.0.2.1", 9))  # Picks the outgoing address, sends nothing.
                return probe.getsockname()[0]
        except OSError:
            return ""

    def collect_once(self):
        self.callback({"source": "heartbeat", "hostname": HOSTNAME, "host_ip": self._ip(), "os": self._os})
        if self.logs:
            for event in self.logs.read():
                self.callback(event)
        if not self.logs or "sysmon" in self.logs.errors:
            try:
                for event in self.live.read():
                    self.callback(event)
                self._live_error = None
            except (psutil.Error, OSError) as exc:
                self._live_error = str(exc)

    def status(self) -> dict:
        errors = self.logs.errors if self.logs else {}
        channels = [{"name": name, "ok": name not in errors, "error": errors.get(name)}
                    for name in CHANNELS] if self.logs else []
        channels.append({"name": "live activity", "ok": self._live_error is None, "error": self._live_error})
        return {"channels": channels}
