# Threat Hunting Platform

Collects Windows security events, checks them against detection rules mapped to MITRE ATT&CK, and shows the results in a web dashboard where you can search and triage. A learning project, not a replacement for a commercial EDR.

**Built with** Python, FastAPI, SQLAlchemy, SQLite, React and Tailwind CSS.

```
event logs and running programs  ->  collector  ->  detection rules  ->  database  ->  API  ->  dashboard
```

It works on real data only. There is no demo mode.

## Run it

You need Windows 10 or 11, Python 3.10 or newer and Node.js 18 or newer.

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

The first run installs the packages and builds the dashboard. Windows then asks for administrator rights, and http://localhost:8000 opens. Add `-NoAdmin` to run without them and skip the Security log.

The API documentation is at http://localhost:8000/docs.

The dashboard has dark and light colours, and two layouts: **Review first** lists the alerts to handle, **Overview** starts with the overall state. Your choice is remembered in the browser.

## Hunting

Open **Hunt Console** and pick a guided hunt, or write a query:

| Query | Finds |
|---|---|
| `powershell -enc` | Events that contain every word |
| `process:cmd.exe parent:winword.exe` | Word starting a command prompt |
| `event:3 !port:80,443` | Connections that are not web traffic |
| `ip:192.168.1.*` | Any address in that range |
| `severity:critical` | Events that raised a critical alert |

Fields: `process`, `parent`, `cmd`, `user`, `host`, `ip`, `port`, `event`, `source`, `severity`, `mitre`, `alert`. Commas mean any of these, `!` leaves something out and `*` matches anything.

**Count** groups the results and shows the rarest values first. Open an event to filter on its values, see the raw event or view everything 5 minutes before and after it. Results can be exported to CSV.

The platform monitors the computer it runs on. It does not collect from other computers.

## Where the data comes from

| Source | What it adds | Needs |
|---|---|---|
| Live activity | New programs and network connections | Nothing. Very short-lived programs can be missed |
| PowerShell log | Script blocks that Windows records | Nothing |
| Defender log | Malware found, protection turned off | Nothing |
| System log | New services | Nothing |
| Security log | Sign-ins, failed sign-ins, cleared logs | Administrator |
| Sysmon | Every program and connection, replaces live activity | [Sysmon](https://learn.microsoft.com/sysinternals/downloads/sysmon) with network logging, and administrator |

Recent Windows 11 versions include Sysmon. In PowerShell as administrator:

```powershell
Enable-WindowsOptionalFeature -Online -FeatureName Sysmon
sysmon -i sysmon.xml
```

`sysmon.xml` is in this folder. Remove the separately downloaded Sysmon first if you have it.

The first start also loads the last 24 hours from the logs. The bar at the top shows any source it cannot read.

Addresses are compared with the public Spamhaus DROP and Tor exit node lists, downloaded once a day. Your own addresses are not sent anywhere.

## Detection rules

| Rule | Trigger | Technique |
|---|---|---|
| Brute Force Login | 5 or more failed sign-ins in 2 minutes | T1110 |
| Encoded PowerShell | Encoded command, shown decoded | T1059.001 |
| Suspicious Parent-Child | Office or a browser starts a shell | T1059 |
| Temp Folder Execution | Program runs from a temp folder | T1204.002 |
| USB Device Insertion | External device connected | T1091 |
| Port Scan Detected | 15 or more ports on one address in 5 minutes | T1046 |
| Suspicious Network Connection | Address on the Spamhaus or Tor list | T1071 |
| LOLBin Execution | Built-in tool with risky arguments | T1218 |
| Credential Dumping | Known dumping commands | T1003.001 |
| Security Log Cleared | Event 1102 | T1070.001 |
| Suspicious Service Installed | New service runs a shell or temp file | T1543.003 |
| Suspicious PowerShell Script | Downloads and runs code, or turns off protection | T1059.001 |
| Malware Detected | Microsoft Defender finding | T1204 |
| Defender Protection Disabled | Real-time protection turned off | T1562.001 |

An alert is a lead to check, not proof of an attack. Installers and developer tools can trigger the temp folder rule.

To add a rule, write a function in `backend/detection_engine/engine.py`, give it a technique in `MITRE_MAP` and add it to `ALL_RULES`.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `HISTORY_HOURS` | `24` | Hours of log history loaded on the first start |
| `DATABASE_URL` | Local SQLite file | Any SQLAlchemy database address |
| `LOG_RETENTION_DAYS` | `7` | Older logs are deleted, alerts are kept |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Sites that may call the API |

The database holds real command lines and scripts from your computer, which can include passwords. Git ignores it, so do not share it.

There is no login. Keep the API on your own computer and do not expose it to a network.

## Tests

```powershell
cd backend
venv\Scripts\python -m unittest discover -s tests
```

## Author

[Deekshant Dahal](https://deekshantdahal.com.np)
