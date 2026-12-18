# INCIDENTZERO: SRE & IT GOVERNANCE SIMULATOR

![IncidentZero Logo](./frontend/public/shield-alert.svg)

[![CI](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml/badge.svg)](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Frontend](https://img.shields.io/badge/frontend-React%2018%20%7C%20TypeScript%20%7C%20Vite-3178c6.svg)](./frontend)
[![Backend](https://img.shields.io/badge/backend-FastAPI%20%7C%20Python%203.12-009688.svg)](./backend)

**Language:** 🇺🇸 **English** (default) · [🇧🇷 Português](./README.pt-BR.md)

> **"Silence the alarms. Defend the SLA. Survive the audit."**

IncidentZero is a real-time tactical operations and systems reliability strategy game. As Head of Infrastructure / VP of Engineering, balance high availability, latency, cascading microservice outages, runbook mitigations, technical debt accumulation, on-call staffing, and compliance audits under live operational fire — all rendered as a living isometric office.

The core gameplay loop mirrors production incident lifecycle:
**Incident Trigger → Detection → Acknowledgment (MTTA) → Investigation (Log Triage) → Root-Cause Diagnosis → Mitigation (Runbooks) → Operational Consequences → Resolution (MTTR) → Post-Mortem Dossier → Compliance Audit → Career Progression**.

---

## Playing this build

**New Game** opens a six-mission campaign. The target marks the next available mission. Select a lock to inspect its requirements. Choose a difficulty before launching a mission, starting sandbox or designing a scenario with scheduled failures, cash and debt.

| Level | Initial cash | Risk factor |
| --- | ---: | ---: |
| Intern | $320,000 | 0.7× |
| Standard | $250,000 | 1.0× |
| Chaos | $180,000 | 1.4× |

To win in sandbox mode, survive at least 720 hours and reach an SLA of 99% or higher. Risk rises from 65% to 115% of the selected multiplier over the first 15 days. Earn $400 per hour plus $75 at 99.9% SLA or better. The dock shows progress, risk and gross income. Acknowledge your first alert, check the logs, run a mitigation and open the post-mortem in the ledger.

Select the company name in the top-right corner to create or switch local profiles. Browser storage holds the company names and IDs. Keep this storage to retain access to their records.

**Esc → Saved games** stores three named checkpoints per local profile after the first hour. Loading keeps the clock paused. Resume from the speed controls. Career balance, achievements and cosmetics are permanent. Each run counts once towards the leaderboard. The server has one live operation. Starting another replaces unsaved progress.

Use the button with three colored dots in the top bar to check tech debt, morale and reputation. At viewport widths of 2160 pixels and above, the top bar shows these values directly.

**Settings** controls graphics quality, panel text size, sparks, camera shake, reduced motion and sound. Characters match their footfalls to distance traveled, turn and gesture as they work. The camera moves to an incident and returns to its previous framing when you close the inspector.

[Validation report, December 12, 2026](audits/2026-12-12/VALIDACAO.md) · [Full gallery](docs/screenshots/README.md)


## Screenshots

![IncidentZero title screen and mission briefing](./docs/screenshots/title-screen.png)

![The war room: isometric office, live HUD, and active simulation](./docs/screenshots/office-hud.png)

![Campaign and difficulty](./docs/screenshots/campaign.png)

<table>
<tr>
<td width="33%"><img src="./docs/screenshots/incident-detail.png" alt="Incident detail — tri-block context, impact, actions, and root-cause investigation"></td>
<td width="33%"><img src="./docs/screenshots/mitigations-panel.png" alt="Operational Directives: runbook mitigation catalog & telemetry"></td>
<td width="33%"><img src="./docs/screenshots/log-triage.png" alt="Log Triage investigation via CRT terminal drawer"></td>
</tr>
<tr>
<td align="center"><sub>Incident Detail (Inspector)</sub></td>
<td align="center"><sub>Runbook Mitigations</sub></td>
<td align="center"><sub>CRT Log Triage</sub></td>
</tr>
<tr>
<td width="33%"><img src="./docs/screenshots/tutorial.png" alt="Interactive tutorial spotlighting the failing rack"></td>
<td width="33%"><img src="./docs/screenshots/upgrades-tree.png" alt="Tech tree: three branches of upgrades side by side"></td>
<td width="33%"><img src="./docs/screenshots/post-match-debrief.png" alt="Post-match debrief timeline, performance ratings, and career progress"></td>
</tr>
<tr>
<td align="center"><sub>Interactive Tutorial</sub></td>
<td align="center"><sub>Tech Tree Upgrades</sub></td>
<td align="center"><sub>Post-Match Debrief</sub></td>
</tr>
<tr>
<td width="33%"><img src="./docs/screenshots/service-map.png" alt="Service dependency graph map view"></td>
<td width="33%"><img src="./docs/screenshots/war-room.png" alt="War Room live stakeholder communications and public status page"></td>
<td width="33%"><img src="./docs/screenshots/flight-academy.png" alt="SRE Flight Academy 4-module interactive curriculum"></td>
</tr>
<tr>
<td align="center"><sub>Service Dependency Map</sub></td>
<td align="center"><sub>War Room & Status Page</sub></td>
<td align="center"><sub>SRE Flight Academy</sub></td>
</tr>
</table>

---

## Core Features & Mechanics

### 1. Operations & Cascade Simulation
- **Interdependent Microservices:** Core 5-microservice dependency graph with dynamic infrastructure nodes, where upstream service degradation cascades to downstream dependencies based on latency and failure thresholds.
- **Incident Lifecycle (P1 and P2):** Critical-tier services raise P1 incidents and standard-tier services raise P2. Severity drives incident surcharges, MTTA penalties, and customer satisfaction / team morale (`user_happiness`) erosion.
- **Root-Cause Investigation:** Root causes remain masked under operational fog-of-war until an operator conducts log triage or assigns engineering investigation.
- **Interactive Log Triage:** Retro CRT terminal drawer streaming timestamped logs with ERROR/WARN/INFO filters; selecting actionable log evidence confirms the root cause and unlocks high-confidence mitigations.
- **Context-Aware Runbooks:** Mitigations feature execution costs, deterministic mitigation effectiveness based on cause compatibility (`formulas.MITIGATION_EFFECTIVENESS` with a 0.70 threshold for full resolution), technical debt index (TDI) deltas, cooldown periods, and operational restrictions.

### 2. SRE Metrics & Governance
- **Rolling Window SLA:** Evaluated continuously over a sliding window of up to 720 samples (1 sample per in-game hour/tick). Targets a 99.90% SLO benchmark (`SLA_BENCHMARK`); dropping below the 99.00% regulatory breach threshold (`SLA_BREACH_THRESHOLD`) after the 24-tick grace period (`BREACH_GRACE_TICKS`) triggers an official regulatory sanction (`SLA_BREACH_EMERGENCY_SANCTION`), flagging non-compliance without immediately ending the run.
- **Error Budget & Feature Freeze:** Derived from the 99.90% SLO (total error budget of 0.10%). When the error budget is depleted (0%), an automated feature freeze engages, temporarily restricting operations to remediation runbooks until availability recovers.
- **Cash Runway & Bankruptcy:** Operational overhead (server compute, cloud bills, engineering salaries, and audit fines) drains cash reserves. Reaching zero cash ($0.00) triggers terminal financial liquidation (`BANKRUPTCY_LIQUIDATION`), ending the run immediately.
- **Technical Debt Index (TDI):** Hasty patches and emergency workarounds increase TDI, applying an ongoing interest penalty to MTTR and increasing future incident hazard rates.
- **Board Reputation & CAB Dilemmas:** Periodic Change Advisory Board trade-offs (budget vs. tech debt vs. morale vs. reputation) with persistent board standings that modulate incident frequencies.

### 3. Staffing & On-Call Management
- **Engineer Hiring:** Recruit engineers across 4 core competencies matching service specializations: Authentication (`auth`), Payments (`payments`), API Gateway & Messaging (`gateway`), and Databases (`db`).
- **On-Call Rotations & Fatigue:** Balance active shifts and rest cycles; sustained incident handling depletes stamina and elevates stress, causing operational mistakes and slower MTTR.

### 4. Infrastructure & Tech Tree Upgrades
- **Tech Tree Upgrades:** Six one-time purchases across three branches:
  - *Observability:* APM Distributed Tracing, Predictive Anomaly Detection (5-tick advance warning).
  - *Resilience:* Multi-AZ Compute Clusters, Automated CI/CD Pipelines.
  - *Facilities:* Commercial Espresso Machine (slower morale decline), Ergonomic Chairs (slower on-call fatigue).
- **Ready-to-play server room:** The racks and cooling units are all in place. Select a rack to inspect its service, review incidents and apply runbooks. The Upgrades tab offers reliability improvements.

### 5. Scripted Scenarios & Game Modes
- **Sandbox Mode:** Unconstrained freeform simulation with customizable difficulty presets (Intern / Standard / Chaos).
- **Black Friday Rush:** Extreme consumer traffic spikes under tight SLA constraints; keep the SLA above the mission floor.
- **Chaos Engineering Drill:** Random automated failure injections; win by finishing with zero regulatory breach flags.
- **Ransomware Infiltration:** Lateral movement from a compromised edge service; quarantine infected nodes before the master database falls.
- **DDoS Global Attack:** Multi-wave traffic flood; keep the API gateway above 80% uptime and payment incidents short.
- **Deployment Rollback Emergency:** A defective canary leaks memory on two services; triage both and restore them before time runs out.
- **Third-Party Provider Outage:** Payment and notification providers go dark and cannot be fixed internally; limit the blast radius until they recover.
- **Custom Chaos Scenarios:** Built-in scenario loader and editor supporting validated JSON configurations for custom hazard rates, failure rules, and scripted chaos events.

### 6. Post-Incident Dossier, Audit & AI Auditor
- **Unified Incident Dossier:** Comprehensive incident record aggregating forensic timelines, MTTA/MTTR metrics, financial damage, and remediation actions.
- **Compliance-Oriented Post-Mortems:** Generates structured post-mortems aligned with SOX-404 and SOC 2 style governance controls in Markdown and executive branded PDF formats, protected by SHA-256 **content checksums** for audit trail integrity verification.
- **AI Auditor Defense Interview:** Interactive post-incident compliance defense session where an AI compliance auditor interrogates the operator about response delays, runbook choices, and preventative measures. All financial penalties or waivers proposed by the AI are verified and enforced by the server backend with strict idempotency.

### 7. Career Progression & Replayability
- **Persistent Career Records:** Detailed historical records (`CareerRecord`) storing scenario outcomes, difficulty, SLA performance, days survived, and prestige points in SQLite.
- **Hall of Fame:** Permanent local career dashboard tracking personal bests, historical runs, and performance statistics across playthroughs.
- **Achievements & Operational Ranks:** 12 unlockable achievements and 5 tiered Operational Ranks earned through governance excellence.
- **Cosmetics & Dynamic Challenges:** Unlockable isometric office aesthetics and automated next-challenge recommendations derived from player progression, completed scenarios, difficulty history, and pending achievements.

---

## Tactical War Room & Game Feel

- **Living Isometric Office:** A 30×15-tile company in a city block: reception, data center, engineering benches and huddle space, boardroom, breakroom, and an east wing with the executive suite, a NOC that grows from construction site to full video wall, and a café. Furniture follows a real-world scale contract, chairs are layered so people sit *in* them, and upgrades and headcount visibly grow the office.
- **Light With a Job:** Seven smoothly blended phases (late night, dawn, morning, noon, afternoon, sunset, night) with sun-driven floor shafts, interior light pools and window reflections; a living skyline with lit windows, distant traffic, clouds and occasional rain. Incidents light only the affected equipment — a strong red pulse and beacon for P1, amber for P2, a subtle glow for P3/P4 — and fade back after resolution; there is no full-screen red tint.
- **Racks That React:** Healthy, degraded and down racks change tint, LED pattern and effects with staged transitions, a one-shot failure shake, and a recovery sequence (scan bar, LEDs turning green, a "RESTORED" chip, pixel confetti). Fans strain when degraded and wind down when a rack goes down, and value chips rise from where they were earned: `+SLA` off a restored rack, `-$` off a rack under a runbook, `+XP` off the engineer's desk.
- **A Real Team on the Floor:** Desks stay vacant until you hire. New engineers walk in from reception to their desk, run to the server room when their service has an incident, and head to the lounge when resting.
- **A Living Office:** A behaviour system (utility-scored tasks over per-person routines, with reservations for every seat, spot and shared object) fills quiet moments with coffee runs and coffee-machine chats, a colleague asking for help at a desk, stand-ups, ping-pong, phone calls by the window, café visits, executives discussing metrics and operators at the NOC wall. Visitors are greeted at reception and taken to the executive suite; a field technician checks equipment. Ambient people are a separate cast that never counts as staff. When a P1 hits, each person reacts after their own beat, pastimes stop, responders get right of way, executives watch the NOC and the team gathers in the war room; after the fix comes relief, a small celebration and a gradual return to the desks. See [`BEHAVIOUR_SYSTEM.md`](./docs/art-direction/BEHAVIOUR_SYSTEM.md).
- **Characters With Weight:** Every person is a procedurally animated, articulated 2.5D character: a 3D skeleton (two-bone IK arms and legs) projected through the office projection, so they turn continuously and face any direction. Feet are planted in world space (no sliding), the pelvis bob comes from leg reach, and walks and runs have anticipation, arm counter-swing, lean and braking. Looks are deterministic per person (height, build, skin, face, hair, facial hair, glasses, role wardrobe, accessories). They type on the real keyboard, glance between monitors, sip coffee, inspect racks (lean, crouch, laptop), talk and present, show expressions (brows, eyes, mouth, blinks), startle when an alarm fires, stop to look at their failing rack, rush there, and cheer when it recovers.
- **Camera Framed by People:** Strategic, operational (default, ~65 px people at 1600×1000) and detailed (~110 px) views computed from the window size; `Z` cycles them, `O` frames the whole office, `Shift+1…8` jump to a sector, `Backspace` returns to the previous framing, double-click a person (or use their character sheet) to follow them, and an optional cinematic tour (`V`) glides between people at work and the rooms. Any manual input — wheel, drag, keys, buttons, minimap, selecting a person or a rack, touch — takes back control; a new P1 can glide the idle camera to the failing rack (can be switched off in Settings → Camera). The minimap shows every person live.
- **Ambient Life:** The vault door slides open as people cross it, empty chairs are left pushed back, vacant desks run a screensaver, desk lamps flicker on at dusk, plants rustle as someone runs past, and the sofa cushion sinks under whoever lounges. Screen shake moves only the office scene, never the HUD.
- **Readable HUD:** Numbers count smoothly toward their new value, spends fly off the cash counter as labelled chips ("-$1,800 · Rollback"), the passive burn shows as a calm trend, meters flash when they cross a band, and runbook cooldowns sweep smoothly and flash when ready.
- **Lists With Memory:** Incidents sort by urgency and carry a New → Acknowledged → Investigated → Mitigating → Resolved track with the next action always visible; new ledger rows highlight; resolved cards stamp before they collapse.
- **Interactive Tutorial:** A coach-mark tour that spotlights the real rack, card, buttons and runbooks, waits for you to act, and spawns a guaranteed practice incident. Replay it any time from the help button or the pause menu.
- **Menus With Motion:** A living title screen over the running office, wipe transitions between screens, a staged post-match debrief (stamp, counting metrics, grade, objectives, prestige), a timed CAB decision with a draining deadline bar and outcome card, and a log-triage terminal with keyboard selection.
- **Procedural Audio:** One shared Web Audio graph with six buses (master, music, ambience, interface, alerts, effects) and a volume slider for each, saved between sessions; distinct P1–P4 alerts that duck the music, voice limits per category, spatial foley from the real motion (footsteps when a foot lands, chairs, typing, doors, coffee), an office room tone, server hum, murmured chatter, rain and city traffic. See [`docs/AUDIO.md`](./docs/AUDIO.md).
- **Accessibility:** A Motion setting (system, reduced, full) that turns decorative animation into static states without hiding any message, high-contrast and colorblind-safe modes, dialogs with focus traps and an Escape stack, live regions for toasts, and keyboard-reachable lists.

### Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Pause or resume |
| `1` `2` `5` | Game speed |
| `I` `M` `C` `U` `R` `A` `G` `W` | Dock tabs: incidents, directives, compliance, upgrades, roster, achievements, metrics, war room |
| `D` | Collapse or expand the dock |
| `[` `]` | Previous or next open incident |
| `?` `H` | Open the SRE Academy (help) |
| Arrows, `+` `-`, `Home` | Pan, zoom and reset the camera |
| `Z` / `O` / `F` | Cycle zoom level / frame the whole office / stop following a person |
| `Shift+1…8` | Jump to a sector (data center, engineering, war room, break room, reception, executive suite, NOC, café) |
| `Backspace` | Back to the previous camera framing |
| `V` | Start or stop the cinematic tour |
| `Esc` | Close the top-most dialog, or open the pause menu |

Shortcuts stay quiet while a dialog is open.

---

## Server-Authoritative Architecture & Resilience

IncidentZero enforces a **Server-Authoritative Architecture**:
- The backend FastAPI simulation engine is the single source of truth for all mathematical models, SLA rolling calculations, financial ledger balances, incident lifecycle transitions, and scenario objective evaluations. The frontend operates as a responsive tactical client.
- **Session Resilience & Persistence:** Active game states are periodically persisted as atomic snapshots in SQLite. Server restarts or page reloads seamlessly restore the simulation without losing active incidents, investigation progress, purchased upgrades, cooldowns, RNG seed determinism, or the rolling SLA sample buffer.

---

## Architecture Overview

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, Zustand state management, WebSocket client. Tested via Vitest and Playwright.
- **Backend:** Python 3.12, FastAPI, deterministic tick loop engine (1 tick = 1 virtual hour), SQLAlchemy, SQLite, Pydantic v2. Tested via pytest.
- **Database Migrations:** [Alembic](https://alembic.sqlalchemy.org/) manages schema versions and runs automatic migrations on startup (`alembic upgrade head`).
- **Telemetry Stream:** Bidirectional WebSocket (`/ws/telemetry`) streaming live tick deltas, rack states, metrics, and incident notifications.
- **Compliance Audit Ledger:** Append-only SQLite event log tracking 38 distinct governance and operational event types.
- **AI Integration (Optional):** The post-mortem auditor interview talks to any OpenAI-compatible chat-completions endpoint (`LLM_API_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_ID`). Without a key (or if the API is unreachable) a deterministic offline rules auditor answers instead, labelled "Offline rules auditor" in the UI, with the same verdict ceilings.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for complete technical blueprints, mathematical formulas, and database schemas.

---

## Quickstart

### Invite-only hosting

Each account has a separate game, career, reports and three save slots. The [deployment and recovery guide](./docs/HOSPEDAGEM.md) covers HTTPS and WSS through Caddy. The local setup below assumes a trusted machine. Use Node 24.15+ on the 24.x line and Python 3.12 for development.

### Option A — One-Shot Start Scripts

```bash
# Windows PowerShell
.\start.ps1

# macOS / Linux / Git Bash
bash start.sh
```

Both scripts verify prerequisites, set up the backend virtual environment, install Python and Node dependencies, and concurrently launch the FastAPI and Vite development servers. If port 8000 is busy the backend automatically moves to 8010 and the frontend is pointed at it; the scripts print the API and UI URLs on start (`bash start.sh <backend_port> <frontend_port>` / `.\start.ps1 -Port <n> -FrontendPort <n>` choose ports explicitly).

### Option B — Docker Compose

```bash
docker compose up --build
```

The UI is served on `http://localhost:5173` and the API on `http://localhost:8000`. The SQLite save lives on the `backend-data` named volume (`/app/data/incidentzero.db`), so it survives `docker compose down` and container rebuilds (`docker compose down -v` wipes it). Post-mortem reports and interviews are written to the bind-mounted `./audits/` folder. The backend exposes a healthcheck on `/api/health` and the frontend container starts only once it is healthy.

### Option C — Manual Setup (Two Terminals)

**Backend Terminal**
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate        # Windows
# source .venv/bin/activate     # Linux / macOS
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```
*Database migrations run automatically on startup via Alembic.*

**Frontend Terminal**
```bash
cd frontend
npm ci
npm run dev
```

- Open `http://localhost:5173` to access the War Room.
- Interactive backend API documentation (Swagger UI) is available at `http://localhost:8000/docs`.
- Every state-changing REST command also pushes a fresh telemetry frame over the WebSocket, so the screen updates immediately even while the game is paused.

---

## Database Migrations

Schema evolution is fully automated via Alembic:
- On every backend boot, `app/main.py` executes `alembic upgrade head` before the simulation engine starts.
- When modifying SQLAlchemy models, generate a migration revision before restarting:
  ```bash
  cd backend
  alembic revision --autogenerate -m "describe schema change"
  ```
- On migration failure, keep the database and back it up before troubleshooting. Check the configured path, permissions and Alembic revision.

---

## Testing & Quality Assurance

```bash
# Backend — from backend/ with active virtualenv
ruff check .                                        # Static linting
pytest tests/ -v                                     # Full unit & integration test suite
pytest tests/ --cov=app --cov-report=term-missing    # Test coverage analysis

# Frontend — from frontend/
npm run lint           # ESLint analysis
npx tsc --noEmit       # TypeScript type check
npm test               # Vitest unit test suite
npm run test:coverage  # Vitest test coverage
npm run build          # Production bundle build

# End-to-End Suite — from frontend/ with backend virtualenv available
npx playwright install chromium
npm run test:production
npm run test:e2e       # Playwright E2E suite driving live servers and WebSocket

# Local quality checks from the repository root
make check             # lint + tsc + unit tests + build + e2e (also: make lint | test | build | e2e)
```

The Playwright test suite (`frontend/e2e/`) verifies real browser interactions against live backend and WebSocket instances without mocking. CI executes all linting, unit tests, type checks, and E2E suites on every pull request (`.github/workflows/ci.yml`).

### Performance benchmarks

```bash
cd frontend
npm run bench                                   # 18 scenarios × 2 runs, real GPU, production bundle, auto tier
npm run bench -- --scenarios staff-8,night --runs 3 --tier low
npm run bench:software                          # SwiftShader (no GPU) for comparison
npm run bench -- --scenarios staff-8 --runs 1 --profile   # + CPU profile hot spots (unminified build)
```

The script starts its own disposable backend and production preview on random ports and writes JSON + Markdown
to `audits/reports/visual-polish-and-living-office/bench/`. See [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md).

Playwright uses temporary SQLite storage and reports on ports 25179 and 28031. Set `UPDATE_SCREENSHOTS=1` before `npm run test:e2e -- capture-screenshots` to refresh all 32 repository screenshots. Normal runs only write to Playwright output.

---

## Key API Endpoints

The backend provides 42 REST endpoints across 15 domain routers in addition to the live WebSocket stream. Explore the interactive documentation at `http://localhost:8000/docs`.

| Router | Base Path | Description |
|---|---|---|
| Sessions | `/api/session/*`, `/api/health` | Simulation lifecycle (start/pause/reset), speed control, state snapshots |
| Checkpoints | `/api/saves` | List, save and restore three checkpoints per local player |
| Services | `/api/services`, `/api/services/{id}/throttle` | Service mesh topology and health status; emergency traffic throttling |
| Incidents | `/api/incidents/*` | Incident streams, acknowledgment, investigation, log triage, public status-page updates |
| Mitigations | `/api/mitigations/*` | Runbook mitigation catalog and execution |
| Audits | `/api/audits/*` | Compliance audit ledger, Markdown/PDF post-mortems, AI defense interview |
| Upgrades | `/api/upgrades/*` | Tech tree upgrades across Observability, Resilience, and Facilities |
| Dilemmas | `/api/dilemmas/*` | Change Advisory Board (CAB) dilemma options and resolution |
| Staff | `/api/staff/*` | Engineer hiring, competency management, shift rotations |
| Scenarios | `/api/scenarios/*` | Scripted scenario catalog, active scenario state, custom scenario builder |
| Legacy hardware | `GET /api/infrastructure/catalog` | Read-only module catalog for older saves |
| Achievements | `/api/achievements/*` | Achievement catalog, unlock evaluations |
| Cosmetics | `/api/cosmetics/*` | Office cosmetic catalog and prestige-point purchases |
| Career | `/api/career/*` | Hall of Fame records, career summary, personal bests, next challenges |
| Tutorial | `/api/tutorial/incident` | Spawns a deterministic practice incident for the interactive tutorial |
| Telemetry | `/ws/telemetry` | Real-time WebSocket stream for simulation ticks and telemetry |

---

## Technical Documentation & Reference

For comprehensive technical specifications and architecture blueprints, refer to:
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, mathematical models, and database schema.
- [`docs/art-direction/`](./docs/art-direction/) — Art direction and world scale contract, graphics architecture ADR, character animation system, asset origins.
- [`audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md`](./audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md) — Second visual evolution: living office, organic animation, camera and HUD fixes, performance and benchmarks.
- [`audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md`](./audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md) — Visual rebuild audit: diagnosis, decisions, before/after, performance measurements, tests, limitations.
- [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md), [`docs/AUDIO.md`](./docs/AUDIO.md), [`docs/TESTING.md`](./docs/TESTING.md) — Benchmarks and graphics tiers, audio buses and API, test suites and contracts.
- [`audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md`](./audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md) — Core engine data flows and WebSocket protocol.
- [`audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md`](./audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md) — Rolling SLA window, MTTA/MTTR, and financial formulas.
- [`audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md`](./audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md) — Audit logging, SOX-404 / SOC2 controls, and AI interview safety.
- [`audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md`](./audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md) — SRE runbook mitigation catalog and effect matrix.
- [`audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md`](./audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md) — Post-mortem generation SOP, dossiers, and PDF checksums.
- [`audits/docs/implementations/10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md`](./audits/docs/implementations/10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md) — UX interaction and motion layer: tokens, reduced motion, dialog/focus rules, HUD, tutorial, audio, i18n loading, test contracts, known limitations.

---

## Project Structure

```
simulator-crisis/
├── backend/            FastAPI server: engine, models, schemas, api/v1 routers, alembic migrations, tests
├── frontend/           React + Vite + TypeScript dashboard, i18n (en/pt-BR/es), Vitest and Playwright e2e suites
├── audits/             Post-mortem templates, generated reports, and detailed technical specifications (audits/docs/)
├── docs/screenshots/   Official war-room screenshots
├── .github/            CI/CD GitHub Actions workflows, Dependabot, and issue templates
├── LICENSE             MIT License
├── SECURITY.md         Security policy and vulnerability reporting
├── CHANGELOG.md        Version history and feature release notes
├── ARCHITECTURE.md     Complete system blueprint and design specification
└── README.md           Project overview (English) / README.pt-BR.md (Português)
```

---

## Systemic Evolution Pass

- **Circadian load:** simulated hours drive a traffic factor (1.5x at lunch and evening peaks, 0.4x overnight) that scales SLA impact, failure hazard and incident surcharge.
- **War room:** a stakeholder feed (CEO, support, legal, board) pages you during serious incidents; publish honest status-page updates to soothe customers, or lose reputation for announcing progress that has not happened.
- **Engineer levels:** specialists gain XP from clean, matched resolutions and become better and calmer.
- **Tactical shortcuts:** the rack radial menu offers an immediate acknowledge and an emergency traffic throttle.
- **Views and layout:** a service dependency graph view, a pinnable split dock and a dockable log terminal; the top bar keeps every critical meter visible down to 1280 px.
- **SRE Flight Academy:** four independent tutorial modules (detect, investigate, govern, harden), a searchable glossary and a causal "why it failed" view in the post-mortem.
- **Audit gaps closed:** a session reset now archives and checksums the purged ledger and records `SESSION_ARCHIVED_AND_PURGED`; the AI auditor has a deterministic offline mode.
- **Feel:** red-alert floor sweep, running engineers with laptops, panicking executives, cable data pulses, rack sparks and smoke, a compressed/EQ'd master bus with a datacenter ambience bed, and pinch/pan touch gestures on the office.

## Current Known Limitations

- **Invite-only hosting** [`compose.hosted.yml`](./compose.hosted.yml) · [Auditoria / Audit](./audits/reports/HOSTED_RELEASE_2026-12-18.md)
- **Local Persistence Scope:** Career records, achievements, and the Hall of Fame are stored locally within the instance's SQLite database.
- **Audio levels:** the audio was never tuned by ear for this project; the new master EQ, limiter and ambience bed are safety and structure, the individual gains still need a listening pass.
- **Not persisted:** throttle cooldowns, the stakeholder feed and each incident's status-page stage are in-memory and reset on a server restart.
- **Snapshot Versioning:** Corrupted or structurally incompatible session snapshots from older schema versions are quarantined automatically rather than presenting an interactive repair UI.

---

## Contributing

Contributions and issue reports are welcome via [GitHub Issues](https://github.com/christiansousadev/simulator-crisis/issues). Before submitting a pull request, ensure all tests, linting, and type checks pass locally using the commands listed in [Testing & Quality Assurance](#testing--quality-assurance).

## Security

Please review [SECURITY.md](./SECURITY.md) for details on the security posture, accepted threat model, and how to report vulnerabilities.

## License

[MIT](./LICENSE) © Christian Sousa
