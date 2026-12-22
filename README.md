# Threat Hunting Platform

A threat hunting and detection dashboard for Windows. It collects security events from the computer it runs on, checks them against 14 detection rules mapped to [MITRE ATT&CK](https://attack.mitre.org/), and gives you a console to search for what the rules missed.

It works on real events only. There is no sample data.

![Dashboard with alerts by severity and the state of each data source](docs/dashboard-overview.png)

## Features

- **Detection:** 14 rules covering brute force, encoded PowerShell, credential dumping, port scans, cleared logs and more.
- **Hunting:** 12 guided hunts, a query language, and counts that show the rarest activity first.
- **Investigation:** each alert has its raw event, its ATT&CK technique and a link to everything that happened 5 minutes before and after.
- **Threat intelligence:** connections are compared with the public Spamhaus DROP and Tor exit node lists.
- **Dashboard:** alert triage, timeline, host details, dark and light colours, and a layout for phones.

## How it works

```
Windows event logs, programs and connections
        |
        v
    Collector  -->  Detection rules  <--  Spamhaus and Tor lists
        |                 |
        v                 v
      SQLite (events and alerts)
        |
        v
     FastAPI   -->  React dashboard
```

**Built with** Python, FastAPI, SQLAlchemy, SQLite, React and Tailwind CSS.

## Get started

You need Windows 10 or 11, [Python](https://www.python.org/downloads/) 3.10 or newer, [Node.js](https://nodejs.org/) 18 or newer and [Git](https://git-scm.com/).

```powershell
git clone https://github.com/deekshantdahal12/threat-hunting-platform.git
cd threat-hunting-platform
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

The first run installs the packages and builds the dashboard. Windows then asks for administrator rights, which the Security log needs, and http://localhost:8000 opens. Add `-NoAdmin` to run without them.

To stop the platform, close the server window. After updating the code, delete `frontend\build` so the dashboard is built again.

## Hunting

Alerts show what the rules caught. Hunting looks for what they missed. Open **Hunt Console** and pick a question, or write a query.

![Hunt Console with 12 guided hunts](docs/hunt-console.png)

| Query | Finds |
|---|---|
| `powershell -enc` | Events that contain every word |
| `process:cmd.exe parent:winword.exe` | Word starting a command prompt |
| `event:3 !port:80,443` | Connections that are not web traffic |
| `ip:192.168.1.*` | Any address in that range |
| `severity:critical` | Events that raised a critical alert |

Fields: `process`, `parent`, `cmd`, `user`, `host`, `ip`, `port`, `event`, `source`, `severity`, `mitre`, `alert`. Commas mean any of these, `!` leaves something out and `*` matches anything.

**Count** groups the results and shows the rarest values first. Open an event to filter on its values, see the raw event or view everything 5 minutes before and after it. Results can be exported to CSV.

## Where the data comes from

| Source | What it adds | Needs |
|---|---|---|
| Live activity | New programs and network connections | Nothing. Very short-lived programs can be missed |
| PowerShell log | Script blocks that Windows records | Nothing |
| Defender log | Malware found, protection turned off | Nothing |
| System log | New services | Nothing |
| Security log | Sign-ins, failed sign-ins, cleared logs | Administrator |
| Sysmon | Every program and connection, replaces live activity | [Sysmon](https://learn.microsoft.com/sysinternals/downloads/sysmon) with network logging, and administrator |

Recent Windows 11 versions include Sysmon, turned off. This turns it on and starts it with the settings in `sysmon.xml`:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-sysmon.ps1
```

If you installed Sysmon from a download, remove that one first with `sysmon64 -u`.

The first start also loads the last 24 hours from the logs. The bar at the top shows any source it cannot read.

The Spamhaus and Tor lists are downloaded once a day and compared on your computer. Your own addresses are not sent anywhere.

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

Set these as Windows environment variables, for example `setx HISTORY_HOURS 48`, then start the platform from a new PowerShell window.

| Variable | Default | Meaning |
|---|---|---|
| `HISTORY_HOURS` | `24` | Hours of log history loaded on the first start |
| `DATABASE_URL` | Local SQLite file | Any SQLAlchemy database address |
| `LOG_RETENTION_DAYS` | `7` | Older logs are deleted, alerts are kept |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Sites that may call the API |

The database holds real command lines and scripts from your computer, which can include passwords. Git ignores it, so do not share it.

There is no login. Keep the API on your own computer and do not expose it to a network.

## API

The full documentation is at http://localhost:8000/docs while the platform runs. Every path below starts with `/api/v1`.

| Request | Returns |
|---|---|
| `GET /alerts`, `GET /alerts/{id}` | Alerts, or one alert with its details |
| `PATCH /alerts/{id}/acknowledge` | Marks an alert as reviewed |
| `GET /logs`, `GET /logs/{id}` | Events, or one event with its raw data |
| `POST /hunt` | Events and alerts that match a query |
| `POST /hunt/groups` | Matching events counted by program, user, address and more |
| `GET /stats`, `GET /timeline`, `GET /hosts` | Data for the dashboard pages |

## Project structure

```
backend/
  api/                API routes and the hunt query language
  collectors/         Windows event logs and live activity
  detection_engine/   Detection rules and their ATT&CK techniques
  database/, models/  Storage
  tests/              Unit tests
frontend/src/         React dashboard
start.ps1             Sets up and starts everything
setup-sysmon.ps1      Turns on Sysmon
sysmon.xml            Sysmon settings
```

## Tests

After the first start:

```powershell
cd backend
venv\Scripts\python -m unittest discover -s tests
```

## Limits

- It monitors one computer, the one it runs on. It does not collect from others.
- It alerts but does not block anything.
- It is a learning project, not a replacement for antivirus or a commercial EDR.

## Author

**Deekshant Dahal** · [GitHub](https://github.com/deekshantdahal12) · [Portfolio](https://deekshantdahal.com.np)
