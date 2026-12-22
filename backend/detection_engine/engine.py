"""Detection engine: checks normalized events against the rules below.

Each rule takes (event, context) and returns an alert dict or None. The context
keeps a short history, which the brute-force and port-scan rules need.
"""

import base64
import binascii
import re
import threading
from datetime import timedelta
from typing import Optional

from detection_engine.feeds import watch_list
from timeutil import parse_ts

MITRE_MAP = {
    "Brute Force Login":             ("T1110",     "Credential Access"),
    "Encoded PowerShell":            ("T1059.001", "Execution"),
    "Suspicious Parent-Child":       ("T1059",     "Execution"),
    "Temp Folder Execution":         ("T1204.002", "Execution"),
    "USB Device Insertion":          ("T1091",     "Lateral Movement"),
    "Port Scan Detected":            ("T1046",     "Discovery"),
    "Suspicious Network Connection": ("T1071",     "Command and Control"),
    "LOLBin Execution":              ("T1218",     "Defense Evasion"),
    "Credential Dumping":            ("T1003.001", "Credential Access"),
    "Security Log Cleared":          ("T1070.001", "Defense Evasion"),
    "Suspicious Service Installed":  ("T1543.003", "Persistence"),
    "Suspicious PowerShell Script":  ("T1059.001", "Execution"),
    "Malware Detected":              ("T1204",     "Execution"),
    "Defender Protection Disabled":  ("T1562.001", "Defense Evasion"),
}

SEVERITY_SCORE = {"LOW": 10, "MEDIUM": 30, "HIGH": 60, "CRITICAL": 90}
SCORE_THRESHOLDS = (("CRITICAL", 80), ("HIGH", 60), ("MEDIUM", 30), ("LOW", 0))

SHELLS = {"powershell.exe", "pwsh.exe", "cmd.exe", "wscript.exe", "cscript.exe", "mshta.exe", "certutil.exe"}
RISKY_PARENTS = {"winword.exe", "excel.exe", "powerpnt.exe", "outlook.exe", "msedge.exe", "chrome.exe", "firefox.exe"}

# These tools ship with Windows and are normal on their own, so arguments decide.
LOLBIN_ARGS = {
    "certutil.exe":    r"urlcache|-decode|/decode",
    "mshta.exe":       r"https?:|javascript:|vbscript:",
    "regsvr32.exe":    r"scrobj|/i:|https?:",
    "rundll32.exe":    r"javascript:|https?:|url\.dll",
    "wmic.exe":        r"process\s+call\s+create|/node:",
    "bitsadmin.exe":   r"/transfer|/addfile",
    "cmstp.exe":       r"/s\b|/au\b",
    "installutil.exe": r"/u\b",
}

ENCODED_PS = re.compile(r"\s[-/]e(?:c|n(?:c(?:o(?:d(?:e(?:d(?:c\w*)?)?)?)?)?)?)?\s+([A-Za-z0-9+/=]{16,})", re.I)
TEMP_PATH = re.compile(r"\\(?:temp|tmp)\\|\\users\\public\\", re.I)
CREDENTIAL_PATTERNS = re.compile(r"mimikatz|sekurlsa|lsadump|procdump.*lsass|comsvcs.*minidump", re.I)

SCRIPT_PATTERNS = {
    "turns off script scanning": re.compile(r"amsiutils|amsiinitfailed|amsiscanbuffer", re.I),
    "downloads and runs code": re.compile(
        r"(?:iex|invoke-expression)\b.{0,200}(?:downloadstring|invoke-webrequest|\biwr\b|invoke-restmethod)"
        r"|(?:downloadstring|invoke-webrequest|\biwr\b|invoke-restmethod).{0,200}\|\s*(?:iex|invoke-expression)\b", re.I),
    "turns off Defender": re.compile(r"set-mppreference.{0,200}-disable\w+\s+(?:\$true|1)\b", re.I),
}

PROCESS_EVENTS = (1, 4688)


def _proc_name(path: Optional[str]) -> str:
    """Lower-case file name from a full Windows path."""
    return (path or "").replace("\\", "/").split("/")[-1].lower()


def decode_powershell(command: str) -> Optional[str]:
    """Return the decoded text of an encoded PowerShell command, if it decodes."""
    match = ENCODED_PS.search(command)
    if not match:
        return None
    text = match.group(1)
    try:
        decoded = base64.b64decode(text + "=" * (-len(text) % 4)).decode("utf-16-le")
    except (binascii.Error, UnicodeDecodeError):
        return None
    return decoded if decoded.isprintable() else None


def compute_threat_level(score: float) -> str:
    return next(level for level, minimum in SCORE_THRESHOLDS if score >= minimum)


def _make_alert(event: dict, rule: str, severity: str, description: str, extra: float = 0) -> dict:
    mitre_id, tactic = MITRE_MAP[rule]
    score = min(100, SEVERITY_SCORE[severity] + extra)
    return {
        "timestamp":    event.get("timestamp"),
        "alert_type":   rule,
        "severity":     compute_threat_level(score),
        "mitre_id":     mitre_id,
        "mitre_tactic": tactic,
        "score":        score,
        "description":  description,
        "host":         event.get("hostname", "unknown"),
        "username":     event.get("user", ""),
        "process":      event.get("process", ""),
        "command_line": event.get("command_line", ""),
    }


class DetectionContext:
    """Rolling window of recent events, plus a cooldown so one attack is one alert."""

    def __init__(self, window_minutes: int = 5):
        self.window = timedelta(minutes=window_minutes)
        self._failed_logins = []
        self._connections = []
        self._last_alert = {}
        self._lock = threading.Lock()

    def add_event(self, event: dict):
        ts = parse_ts(event.get("timestamp"))
        cutoff = ts - self.window
        with self._lock:
            if event.get("event_id") == 4625:
                self._failed_logins.append((ts, event.get("hostname", "")))
                self._failed_logins = [e for e in self._failed_logins if e[0] > cutoff]
            elif event.get("event_id") == 3 and event.get("dst_port"):
                self._connections.append((ts, (event.get("src_ip"), event.get("dst_ip")), event["dst_port"]))
                self._connections = [e for e in self._connections if e[0] > cutoff]

    def should_alert(self, event: dict, rule: str, key: str = "", minutes: int = 5) -> bool:
        ts = parse_ts(event.get("timestamp"))
        alert_key = (rule, event.get("hostname", ""), key)
        with self._lock:
            last = self._last_alert.get(alert_key)
            if last and abs(ts - last) < timedelta(minutes=minutes):
                return False
            self._last_alert = {k: t for k, t in self._last_alert.items() if ts - t < self.window * 2}
            self._last_alert[alert_key] = ts
            return True

    def failed_login_count(self, event: dict, minutes: int = 2) -> int:
        cutoff = parse_ts(event.get("timestamp")) - timedelta(minutes=minutes)
        with self._lock:
            return sum(1 for ts, host in self._failed_logins
                       if host == event.get("hostname", "") and ts > cutoff)

    def distinct_ports(self, event: dict) -> int:
        """Ports that one address reached on another one."""
        pair = (event.get("src_ip"), event.get("dst_ip"))
        with self._lock:
            return len({port for _, seen, port in self._connections if seen == pair})


def rule_brute_force(event, ctx):
    if event.get("event_id") != 4625:
        return None
    count = ctx.failed_login_count(event)
    if count >= 5 and ctx.should_alert(event, "Brute Force Login", minutes=2):
        return _make_alert(event, "Brute Force Login", "MEDIUM",
                           f"{count} failed logins within 2 minutes on {event.get('hostname')}",
                           extra=min(40, count * 2))
    return None


def rule_encoded_powershell(event, ctx):
    command = event.get("command_line") or ""
    if event.get("event_id") not in PROCESS_EVENTS or not ENCODED_PS.search(command):
        return None
    if _proc_name(event.get("process")) not in ("powershell.exe", "pwsh.exe") and "powershell" not in command.lower():
        return None
    if not ctx.should_alert(event, "Encoded PowerShell", command):
        return None
    decoded = decode_powershell(command)
    detail = f"decodes to: {decoded[:200]}" if decoded else command[:200]
    return _make_alert(event, "Encoded PowerShell", "HIGH", f"Encoded PowerShell command, {detail}", extra=10)


def rule_suspicious_parent_child(event, ctx):
    if event.get("event_id") not in PROCESS_EVENTS:
        return None
    parent, child = _proc_name(event.get("parent_process")), _proc_name(event.get("process"))
    if parent in RISKY_PARENTS and child in SHELLS and ctx.should_alert(event, "Suspicious Parent-Child", parent + child):
        return _make_alert(event, "Suspicious Parent-Child", "HIGH", f"{parent} started {child}")
    return None


def rule_temp_folder_execution(event, ctx):
    process = event.get("process") or ""
    if event.get("event_id") not in PROCESS_EVENTS or not TEMP_PATH.search(process):
        return None
    if ctx.should_alert(event, "Temp Folder Execution", process.lower()):
        return _make_alert(event, "Temp Folder Execution", "MEDIUM", f"Program started from a temp folder: {process[:300]}")
    return None


def rule_usb_insertion(event, ctx):
    if event.get("event_id") != 6416 or not ctx.should_alert(event, "USB Device Insertion"):
        return None
    return _make_alert(event, "USB Device Insertion", "LOW", f"External device connected to {event.get('hostname')}")


def rule_port_scan(event, ctx):
    if event.get("event_id") != 3:
        return None
    src_ip, dst_ip = event.get("src_ip"), event.get("dst_ip")
    ports = ctx.distinct_ports(event)
    if ports >= 15 and ctx.should_alert(event, "Port Scan Detected", f"{src_ip}{dst_ip}"):
        return _make_alert(event, "Port Scan Detected", "HIGH",
                           f"{src_ip} reached {ports} different ports on {dst_ip} within 5 minutes", extra=20)
    return None


def rule_suspicious_network(event, ctx):
    if event.get("event_id") != 3:
        return None
    address = event.get("dst_ip")
    listed = watch_list.match(address)
    if listed and ctx.should_alert(event, "Suspicious Network Connection", address):
        return _make_alert(event, "Suspicious Network Connection", "HIGH",
                           f"Connection to {address}:{event.get('dst_port')}, listed in {listed}", extra=10)
    return None


def rule_lolbin_execution(event, ctx):
    if event.get("event_id") not in PROCESS_EVENTS:
        return None
    process, command = _proc_name(event.get("process")), event.get("command_line") or ""
    pattern = LOLBIN_ARGS.get(process)
    if pattern and re.search(pattern, command, re.I) and ctx.should_alert(event, "LOLBin Execution", command):
        return _make_alert(event, "LOLBin Execution", "MEDIUM", f"{process} used with risky arguments: {command[:200]}")
    return None


def rule_credential_dumping(event, ctx):
    command = event.get("command_line") or ""
    if event.get("event_id") not in PROCESS_EVENTS:
        return None
    if CREDENTIAL_PATTERNS.search(command) and ctx.should_alert(event, "Credential Dumping", command):
        return _make_alert(event, "Credential Dumping", "CRITICAL", f"Credential dumping command: {command[:200]}")
    return None


def rule_log_cleared(event, ctx):
    if event.get("event_id") != 1102 or event.get("source") != "security":
        return None
    return _make_alert(event, "Security Log Cleared", "HIGH",
                       f"The Security event log was cleared on {event.get('hostname')}", extra=20)


def rule_suspicious_service(event, ctx):
    command = event.get("command_line") or ""
    if event.get("event_id") != 7045:
        return None
    if TEMP_PATH.search(command) or re.search(r"powershell|cmd(\.exe)?\s+/c", command, re.I):
        return _make_alert(event, "Suspicious Service Installed", "HIGH", f"New service runs: {command[:200]}")
    return None


def rule_powershell_script(event, ctx):
    if event.get("event_id") != 4104:
        return None
    script = event.get("command_line") or ""
    for reason, pattern in SCRIPT_PATTERNS.items():
        if pattern.search(script) and ctx.should_alert(event, "Suspicious PowerShell Script", reason):
            return _make_alert(event, "Suspicious PowerShell Script", "HIGH", f"A PowerShell script {reason}")
    return None


def rule_defender_detection(event, ctx):
    if event.get("event_id") != 1116 or event.get("source") != "defender":
        return None
    threat = event.get("threat") or "Unknown threat"
    if not ctx.should_alert(event, "Malware Detected", threat):
        return None
    return _make_alert(event, "Malware Detected", "HIGH", f"Microsoft Defender found {threat}", extra=20)


def rule_defender_disabled(event, ctx):
    if event.get("event_id") != 5001 or event.get("source") != "defender":
        return None
    return _make_alert(event, "Defender Protection Disabled", "HIGH", "Real-time protection was turned off")


ALL_RULES = [
    rule_brute_force,
    rule_encoded_powershell,
    rule_suspicious_parent_child,
    rule_temp_folder_execution,
    rule_usb_insertion,
    rule_port_scan,
    rule_suspicious_network,
    rule_lolbin_execution,
    rule_credential_dumping,
    rule_log_cleared,
    rule_suspicious_service,
    rule_powershell_script,
    rule_defender_detection,
    rule_defender_disabled,
]


def run_detection(event: dict, ctx: DetectionContext) -> list:
    """Run every rule against one event. A broken rule never stops the others."""
    ctx.add_event(event)
    alerts = []
    for rule in ALL_RULES:
        try:
            alert = rule(event, ctx)
        except Exception as exc:
            print(f"[Detection] {rule.__name__} failed: {exc}")
            continue
        if alert:
            alerts.append(alert)
    return alerts
