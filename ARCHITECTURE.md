# IncidentZero — IT Support & Operations Simulator · Architecture

**Status** · Classic simulation and support games implemented. See the [test guide](docs/TESTING.md) for validation scope.
**Support contracts reviewed** · December 22, 2026
The [bilingual gallery](docs/screenshots/README.md) shows each support game. The [menu audit](audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#verification-results) records the latest checks and their limits. The [classic design documents](audits/docs/) and [audit ledger dictionary](audits/specs/AUDIT_LEDGER_DATA_DICTIONARY.md) record the original simulation.

## 1. BRANDING & IDENTITY

- **IncidentZero — IT Support & Operations Simulator** is the full product name. The PWA short name remains IncidentZero.
- **Tagline:** "Silence the alarms. Defend the SLA. Survive the audit."
- **Visual Motif:** Cyber-industrial mission control, SRE war room telemetry, glowing state nodes, crimson alert pulses, and audit trail ledgers.

### Minimalist SVG Favicon / Logo
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="shieldGrad" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0f172a" />
      <stop offset="100%" stop-color="#020617" />
    </linearGradient>
    <linearGradient id="neonPulse" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10b981" />
      <stop offset="50%" stop-color="#06b6d4" />
      <stop offset="100%" stop-color="#f43f5e" />
    </linearGradient>
  </defs>
  <!-- DEFENSIVE SHIELD CONTAINER -->
  <path d="M32 4L10 14V30C10 44 19 55 32 60C45 55 54 44 54 30V14L32 4Z" fill="url(#shieldGrad)" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round" />
  <!-- RACK NODE CLUSTER -->
  <rect x="20" y="18" width="24" height="6" rx="2" fill="#1e293b" stroke="#64748b" stroke-width="1.5" />
  <circle cx="25" cy="21" r="1.5" fill="#10b981" />
  <circle cx="30" cy="21" r="1.5" fill="#38bdf8" />
  <rect x="20" y="28" width="24" height="6" rx="2" fill="#1e293b" stroke="#f43f5e" stroke-width="1.5" />
  <circle cx="25" cy="31" r="1.5" fill="#f43f5e" />
  <circle cx="30" cy="31" r="1.5" fill="#f59e0b" />
  <rect x="20" y="38" width="24" height="6" rx="2" fill="#1e293b" stroke="#64748b" stroke-width="1.5" />
  <circle cx="25" cy="41" r="1.5" fill="#10b981" />
  <circle cx="30" cy="41" r="1.5" fill="#10b981" />
  <!-- PULSE HEARTBEAT OVERLAY -->
  <path d="M16 48L24 48L28 42L33 52L37 45L40 48L48 48" stroke="url(#neonPulse)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
</svg>
```

---

## 2. DIRECTORY TREE (CONDENSED, AS IMPLEMENTED)

```text
simulator-crisis/
├── .env.example               # template only: the backend does not auto-load a .env file
├── .github/                   # CI workflow (ruff + pytest; eslint + tsc + vitest + build), issue/PR templates
├── docker-compose.yml, Makefile, start.sh, start.ps1
├── README.md, README.pt-BR.md, ARCHITECTURE.md, SECURITY.md, CHANGELOG.md
├── audits/
│   ├── docs/                  # classic engine, SLA, governance, runbooks and post-mortems
│   ├── specs/                 # AUDIT_LEDGER_DATA_DICTIONARY.md
│   ├── templates/             # post_mortem_template.md
│   └── reports/               # technical audits, game validation evidence and generated post-mortems
├── docs/screenshots/          # public gallery, with support game scenes in modos/
├── backend/
│   ├── pyproject.toml, requirements.txt, Dockerfile, alembic.ini
│   ├── alembic/versions/      # 14 revisions, head d4e5f6a7b8c9
│   ├── tests/                 # pytest: formulas, engine features, scenarios, API smoke, migrations
│   └── app/
│       ├── main.py            # FastAPI app, lifespan (migrate -> paused engine), CORS, state-push middleware
│       ├── core/              # config.py, database.py, state_push.py, version.py
│       ├── engine/            # simulator.py, formulas.py, event_generator.py, log_generator.py,
│       │                      # dilemmas.py, infrastructure.py, staff.py, upgrades.py, achievements.py,
│       │                      # cosmetics.py, scenarios/ (6 registered + custom), support/ (shared rules and modes)
│       ├── models/            # SQLAlchemy tables (see section 4)
│       ├── schemas/           # Pydantic request/response models
│       └── api/
│           ├── router.py      # aggregates 16 REST routers + the WebSocket router
│           └── v1/            # sessions, services, incidents, mitigations, audits, upgrades, dilemmas, staff,
│                              # scenarios, infrastructure, tutorial, achievements, cosmetics, career, saves, support, ws
└── frontend/
    ├── index.html, package.json, vite.config.ts (PWA + manual chunks), tailwind.config.js, playwright.config.ts
    ├── e2e/                   # Playwright specs
    └── src/
        ├── main.tsx, App.tsx  # path branch: /live-ops spectator view, otherwise the game
        ├── types/             # game.ts and support.ts mirror the public state
        ├── services/api.ts    # typed fetch client + WS_URL
        ├── store/             # useGameStore.ts, useFlowStore.ts and useSupportStore.ts
        ├── hooks/             # socket, audio, shortcuts, tutorial engine, catalogs, objectives, presence ...
        ├── i18n/              # en in main chunk; locales/{pt-BR,es} lazy chunks via loadLanguage.ts
        ├── utils/             # audioEngine/musicEngine/sound, modalStack, kpi bands, DEFCON, office clock ...
        └── components/
            ├── menu/          # the menus' shared kit: wall, cable navigation, keys, Stage, controls, trophies
            │   └── scenes/      # one isometric set per game, lesson, career, daily and result
            ├── layout/        # Topbar, BottomDock, CorporateNewsTicker, ScreenTransition
            ├── office/        # isometric SVG scene, camera, lighting, and fixed rooms
            │   └── characters/  # procedural articulated characters: rig, animator, appearance, clock
            ├── support/       # support game UI, career, Academy and daily challenge
            ├── dock/          # incidents, directives (runbooks), compliance ticker, upgrades tree, roster, achievements, metrics
            ├── modals/        # title, scenario select/builder/briefing, incident detail, triage, post-mortem, CAB, debrief ...
            ├── common/        # meters, Modal, toasts, floating combat text, shared widgets
            ├── flow/          # lazy modal host/loader, menu navigation
            ├── tutorial/      # guided tutorial overlay and steps
            └── live-ops/      # read-only second-monitor dashboard
```

---

## 3. GAME MECHANICS & SIMULATION ENGINE (FORMULAS & STATE)

The exact constants and the full hazard chain are specified in [Document 02](./audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md) and [Document 04](./audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md); the summary below is for orientation.

### 3.1 Classic game loop and time scale
- **Base Simulation Tick:** $1.0\text{ second (real-time)} = 1\text{ game hour}$ at 1x.
- **Day / Month:** $24\text{ ticks} = 1\text{ game day}$; $720\text{ ticks} = 1\text{ audit month}$ (the rolling SLA window and the sandbox victory threshold).
- **Speed Multipliers:** paused (loop cancelled), `1x` (1.0 s/tick), `2x` (0.5 s/tick), `5x` (0.2 s/tick); the API accepts any multiplier in $(0, 10]$.
- **Tick order** (strict, in `SimulationEngine._update_simulation_tick`): SLA window and error budget, budget burn, happiness drift, incident MTTA/MTTR, quiet-period refactor, random failures, scenario hook, session status (early exit on a terminal tick), feature freeze, staff fatigue, pre-alerts, CAB dilemma, achievements.

### 3.1.1 Support games on the same loop
- `SimulationEngine.support` holds a `SupportRun` (`backend/app/engine/support/run.py`) while an IT support game owns the session; `None` means classic. One loop per session: with support active `_run_loop` sleeps `tick_rate_seconds × 6` (**one support tick = 5 virtual minutes = 6 s at 1×, 3 s at 2×, 1.2 s at 5×**) and calls `_advance_support()`; the classic `_update_simulation_tick` (traffic, finances, failures, dilemmas) does not run, so the classic state stays frozen. `current_tick` mirrors the support tick so pause, speed and checkpoints keep their contract.
- **Support tick order** (`SupportRun.advance`): account the previous interval (energy −1 per worked tick, +12 per break tick), complete due tasks by `(end_tick, task_id)`, deliver scheduled answers and confirmations by `(tick, seq)`, mode hook, scheduled arrivals, deadline violations, end evaluation. A 3-tick action started at 8 ends at 11; confirmations scheduled for the last tick count before the result.
- **Decisions** use `POST /api/support/commands` with `command_id`, `run_id`, `expected_revision`, `action` and `payload`. The server validates each action and commits its receipt with the snapshot inside `_atomic_action`. A failure rolls back the gameplay state and random generator. Revisions advance on accepted decisions and checkpoint restores. Clock ticks keep the current revision.
- The live snapshot caches 400 receipts. The [receipt store](backend/app/engine/support/receipt_store.py) retains each accepted API decision in the account database beyond that cache, scoped to profile and run. An identical retry on the retained timeline returns the original receipt. Conflicting IDs and discarded revisions return HTTP 409. Each checkpoint load reserves a higher revision than any earlier branch of that run, even after switching to classic and back. A restore retains the original ID for permanent result and XP settlement.
- **Modes** share the [mode registry](backend/app/engine/support/modes/__init__.py). The ten games cover help desk, field visits, technical investigation, night shift, IT management, an internet provider, a managed service provider, crisis response, time attack and survival. The three Academy lessons reuse selected rules with fixed tasks and no career XP. The classic menu entry still uses its own scenario routes.
- **Time and indicators** use the server's `shift_length`, `shift_tick` and clock origin. Management and managed services start each working day at 08:00. The support SLA considers both deadlines and counts an overdue open ticket once. A shared runbook or hypothesis review splits each tick of work among linked active tickets. The [metrics module](backend/app/engine/support/metrics.py) computes the indicators.
- **Variants** use the selected base game with `variant=career` or `variant=daily_challenge`. The [career system](backend/app/engine/support/career.py) pays career XP once per original attempt. The [daily challenge](backend/app/engine/support/daily.py) derives the edition and seed from the UTC date, fixes the difficulty to `standard` and reserves the attempt in the transaction that starts the run. Each hosted account has one official attempt per edition, regardless of the selected company. Local profiles have separate attempts. Replacing the run settles any unfinished daily attempt as abandoned.
- The public state includes `daily_kind` (official, practice or null) and `events_enabled`. Support can recolour a rack through `_displayed_services` while preserving all five classic service records. Each run persists its own seeded `random.Random`.
- Classic-only mutation routers get `Depends(require_classic)` (409 `support_mode_active`). `POST /api/session/reset` always leaves support mode.

### 3.2 Core Variables
1. **Budget / Runway ($ USD):**
   - Initial depends on difficulty: `intern` $320,000, `standard` $250,000, `chaos` $180,000.
   - Passive burn: `Cloud ($200/tick) + Payroll ($450/tick) = $650/tick`, multiplied by 1.5 while user happiness is below 40%.
   - Outage surcharge: per open incident, $\text{SeverityBase} \times (1 + 0.08 t)^{1.3}$ per tick (P1 800, P2 250, P3 100, P4 40).
   - Failure condition: `budget <= 0` (bankruptcy, run ends).
2. **Global SLA %:**
   - Rolling mean of the last 720 per-tick weighted availability samples (critical services weigh 3, standard 1).
   - Target `99.90%` (error budget `0.10%`); exhausting it engages a **feature freeze** that blocks discretionary hotfixes.
   - Rolling SLA `< 99.00%` after a 24-tick grace period flips the status to `breached` and logs `SLA_BREACH_EMERGENCY_SANCTION` (a status/compliance signal; no cash penalty).
3. **User Happiness (0.0 to 100.0%):** drifts down while any service is unhealthy, recovers slowly otherwise, and is hit by alert fatigue on unacknowledged incidents; below 40% it accelerates the passive burn.
4. **Technical Debt Index (TDI) (0 to 100 points):**
   - Baseline start: `25`.
   - Raised by quick-and-dirty runbooks (hotfix +8, circuit breaker +3, scale replicas +1) and mismatch taxes; lowered by rollbacks (-2), quiet-period refactors (-1 per 20 incident-free ticks) and some CAB choices.
   - Raises the stochastic failure hazard of every service.
5. **Governance Reputation (0-100, starts at 50):** shaped by CAB dilemma choices; below 25 it multiplies hazard by 1.15, above 75 by 0.90.

### 3.3 Mathematical Formulas (summary)

#### Formula 1: SLA Availability
Each service has weight $w_i = 3.0$ (critical: `srv-auth`, `srv-payment`, `srv-api-gw`) or $1.0$ (standard: `srv-search`, `srv-notify`). Unavailability $U_i(t)$:

$$U_i(t) = \begin{cases}
0.0 & \text{healthy} \\
\min\left(1.0,\; 0.5\cdot\max\left(0, \frac{\text{latency\_ms} - 100}{1000}\right) + 0.5\cdot\text{error\_rate}\right) & \text{degraded} \\
1.0 & \text{down}
\end{cases}$$

$$SLA_{tick}(t) = 100 \times \left(1 - \frac{\sum_i w_i \cdot U_i(t)}{\sum_i w_i}\right), \qquad SLA_{rolling}(t) = \frac{1}{|W_t|}\sum_{s\in W_t} SLA_{tick}(s), \quad |W_t| \le 720$$

#### Formula 2: Outage Cascading Probability
Per healthy service per tick, before the call-site multipliers (fan-in exposure, specialist coverage, decision windows, upgrades, infrastructure nodes, scenario, difficulty, reputation):

Use a base rate $b$ of 0.001 in sandbox and 0.015 in scenarios. Sandbox multiplies the selected risk by $0.65 + 0.50 \min(1,t/360)$ and earns $400 per tick plus $75 when SLA reaches 99.9%.

$$P_{raw}(i) = b \cdot \left(1 + \frac{\text{TDI}}{35}\right)^{1.8} \cdot \prod_{d \in \text{Deps}(i)} \begin{cases} 4.5 & d \text{ down} \\ 2.8 & d \text{ degraded} \\ 1 & \text{otherwise}\end{cases}$$

The product of all multipliers is clamped once, at the end, to $[0, 0.65]$.

#### Formula 3: MTTA & MTTR Penalty Impact
- **MTTA** (ticks an incident stays unacknowledged): ticks 5-11 drain $1.5$ happiness per tick; from tick 12 each tick logs `UNATTENDED_ALERT_VIOLATION` and fines `$4,500`. MTTR and MTTA are elapsed counts and never rewritten.
- **MTTR cost:** surcharge per tick as above, with the elapsed time scaled by the assigned specialist's recovery multiplier.

---

## 4. DATABASE SCHEMA & DATA CONTRACTS

### 4.1 Persistence (SQLite via SQLAlchemy 2.x, Alembic migrations applied on boot)

| Table | Purpose |
|---|---|
| `game_sessions` | One live session row (`incidentzero-alpha`): budget, SLA, TDI, happiness, status, tick, difficulty, reputation, scenario state, cooldowns, hazard windows, RNG state, the 720-sample SLA window and the error-budget history (full crash-resume snapshot, `schema_version`). |
| `services` | The five fixed microservices and their live health. |
| `incidents` | Incident lifecycle plus frozen forensic facts (`tech_debt_at_creation/resolution`, `accrued_surcharge`, triage state, the log stream and its answer key). |
| `audit_logs` | Append-only governance ledger (38 event types; see the data dictionary). |
| `engineers`, `purchased_upgrades`, `dilemma_events`, `infrastructure_nodes` | Session-scoped roster (with XP), tech-tree purchases, CAB history and legacy hardware modules from older saves. |
| `archived_audit_ledgers` | Checksummed summaries of ledgers purged by a session reset; not FK-linked to the session, so they survive the purge. |
| `save_slots` | Checkpoints keyed by local player ID and slot number. Engine snapshots include the operation, staff, services, incidents, purchases, infrastructure, dilemmas and audit records. |
| `achievements`, `unlocked_cosmetics`, `career_records` | Permanent career progression; **not** deleted by a session reset. |
| `support_run_records` | Permanent results keyed by `run_id`, with goals, metrics, summary and up to 2,000 recent decisions. |
| `support_command_receipts` | Per-profile, per-run command receipts and checkpoint load markers, outside the slots. |
| `support_daily_official`, `support_daily_attempts` | Official reservation by owner and edition, plus each private official or practice attempt. Hosted ownership is resolved in the account database. |
| `support_career_profiles` | IT career of one profile (PK = `player_id`): rank, XP, milestones, rewards, requirement progress and paid learning XP. Outside the save slots. |
| `support_career_receipts` | One settlement per original career attempt (PK = `run_id`), written in the same transaction as the run's result; acknowledged once the screen shows it. |
| `mitigation_actions` | Declared by the initial migration but unused: the runbook catalog is served from `formulas.MITIGATION_CATALOG`. |

The live support game is stored in `game_sessions.runtime_json["support"]` (version 1). Its absence identifies a classic session. The slot decoder checks ownership, run ID, tick, difficulty and support references. Damaged slots stay visible as incompatible. Daily attempts resume from the server snapshot and cannot use manual slots. The additive receipt migration preserves old saves and reservations. Receipts evicted before this upgrade cannot be reconstructed.

Session-scoped rows are removed with their session by the ORM cascade on reset (SQLite's `foreign_keys` pragma is off). Routine per-tick burn and surcharges are not written to the ledger; discrete financial events are (see Document 01, § 5.4).

### 4.2 Wire Contracts
- **REST** exposes 49 operations through 16 game routers. The support API includes `GET /api/modes`, `POST /api/modes/start`, `POST /api/support/commands`, `GET /api/support/records` and `GET /api/support/daily`. The career routes include `GET /api/support/career` and the `begin`, `intro` and `receipts/{run_id}/ack` POST actions under that prefix. See `/docs` for the generated contract. `GET /api/saves` lists up to three checkpoints. `PUT /api/saves/{slot}` stores a paused operation and `POST /api/saves/{slot}/load` restores it without rewinding permanent career progress.
- **WebSocket `/ws/telemetry`:** one `TICK_BROADCAST` frame per tick, on connect and after every successful state-changing command (`app/core/state_push.py`), plus event frames `DILEMMA_OFFERED`, `PRE_ALERT_WARNING`, `ACHIEVEMENT_UNLOCKED`. The `TICK_BROADCAST` shape is `SimulationEngine.get_state_payload()` (annotated example in Document 01, § 3.3; TypeScript mirror in `frontend/src/types/game.ts`). The triage answer key (`log_lines`, `root_cause_line_id`) is stripped and `root_cause` is withheld until triage is solved. Every frame also carries `game_mode` and `support` (null in classic); `support` is `SupportRun.public_view()` (TypeScript mirror in `frontend/src/types/support.ts`) and never includes the private case, the correct fix or future arrivals.
- **Runbook, upgrade, achievement and cosmetic catalogs:** served from code (`GET /api/*/catalog`); the engine ships 4 runbooks, 6 upgrades, 4 infrastructure node types, 12 achievements and 3 cosmetics.
- **Scenarios:** six registered (`black_friday_rush`, `chaos_engineering_drill`, `ddos_global`, `deployment_rollback`, `ransomware_infiltration`, `third_party_outage`) plus the player-configured `custom` scenario, plus the sandbox (no scenario).

---

## 5. UI/UX WAR-ROOM LAYOUT

```
+----------------------------------------------------------------------------------------------------+
| TOPBAR: identity + office clock | SLA shield | error budget | runway | TDI | morale | reputation |   |
|         DEFCON meter | speed controls (1x 2x 5x, pause) | help / hall of fame / settings buttons    |
+----------------------------------------------------------------------------------------------------+
| CORPORATE NEWS TICKER                                                                              |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|   ISOMETRIC OFFICE (SVG scene, pan / zoom camera, day-night + DEFCON lighting)                      |
|   server racks per service, engineers, floating combat text, minimap           |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
| BOTTOM DOCK (collapsible tabs): Incidents | Directives (runbooks) | Compliance (audit ticker) |    |
|                                 Upgrades | Roster | Achievements | Metrics                          |
+----------------------------------------------------------------------------------------------------+
| Overlays: title screen, scenario select/builder/briefing, incident detail + log-triage terminal,    |
| CAB dilemma, post-mortem, debrief, hall of fame, settings, tutorial coach cards                     |
+----------------------------------------------------------------------------------------------------+
```

- The layout is a full-screen office scene with a HUD on top (`Topbar`) and a tabbed dock at the bottom (`BottomDock`); there are no fixed left/right side panels.
- Styling is Tailwind CSS with design tokens in `tailwind.config.js` and `index.css`; keyboard shortcuts are routed through `useGameShortcuts`, which stays quiet while a modal is open.
- The same telemetry also drives a read-only spectator dashboard at `/live-ops` for a second monitor.

### 5.1 Frontend runtime architecture

The frontend holds no simulation math: it renders the latest backend snapshot and adds client-only presentation state.

- **Data flow:** `useSimulationSocket` receives frames and calls `useGameStore.setTelemetry`, which structurally shares unchanged arrays/objects between frames so selectors only re-render on real changes. Commands go through `services/api.ts`; the backend answers the REST call and pushes the new state frame, so the UI converges without waiting for the next tick.
- **State:** `useGameStore` (telemetry, selections, modal flags, floating text / KPI event queues, tutorial progress, accessibility and audio preferences) and the small `useFlowStore` (deploy overlay, shift banner, office intro). Derived values (DEFCON level, KPI bands, incident impact) live in `utils/`.
- **Localization:** English is bundled; `pt-BR` and `es` are separate chunks (`i18n/locales/*`) fetched by `i18n/loadLanguage.ts` before first render or on language change, with dynamic game content (`dynamicContent.ts`) registered alongside the dictionary.
- **Audio:** a single lazily created Web Audio graph (`utils/audioEngine.ts`) feeds procedural effects (`utils/sound.ts`) and layered music (`utils/musicEngine.ts`); no audio files. Hooks (`useGameAudio`, `useBackgroundMusic`) translate game state (incidents, DEFCON, pause, terminal status) into sound.
- **Camera and lighting:** `components/office/cameraController.ts` (spring-damped pan/zoom, published through `cameraBus` so the minimap never causes React renders) and `lighting.ts` + `lightingBus.ts` (tick-hour and DEFCON targets eased by a rAF driver and written as CSS custom properties).
- **Modals:** `components/common/Modal.tsx` registers each open dialog in `utils/modalStack.ts` (Escape ownership, shortcut suppression); non-critical dialogs are code-split in `components/flow/lazyModals.ts` and warmed while the title screen is idle, while the timed CAB dialog stays eager.
- **Menus:** full-screen screens are built with `components/menu/Stage.tsx` (a `Modal` underneath, so focus and Escape follow the same rules) and share one style sheet, `menu.css`. `useSceneCover` counts the opaque screens over the office: while there is one, the office stops painting and its people leave the shared clock, which has separate `office` and `menu` scopes. On the title, `coverShots.ts` moves the camera and `coverCast.ts` lends decorative staff to an empty company at render time. Neither writes to telemetry, saves or the API. The visual rules are in [`MENU_ART_DIRECTION.md`](./docs/art-direction/MENU_ART_DIRECTION.md).
- The [menu audit](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md) records the keyboard, focus and reduced-motion checks. The [animation system](./docs/art-direction/ANIMATION_SYSTEM.md) describes how office characters move.

---

## 6. BACKEND & FRONTEND IMPLEMENTATION MAP

- **Backend entry** runs Alembic, creates a paused `SimulationEngine` and mounts the REST and WebSocket routers. A successful command triggers a state push. CORS and WebSocket origin checks use the same local allowlist. See [SECURITY.md](SECURITY.md).
- **Engine authority:** `SimulationEngine` owns all mutable game state and is the only place `budget` changes (`_apply_financial_event`); `formulas.py` is pure; scenarios plug in through `ScenarioEngine` hooks.
- **Optional AI auditor:** `audits.py` calls an OpenAI-compatible chat-completions endpoint configured by `LLM_API_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_ID`; with an empty key (or an unreachable API) the interview is answered by the deterministic, clearly-labelled offline rules auditor in `app/engine/offline_auditor.py`.
- **Frontend entry** checks hosted access in `main.tsx` before importing stores that read account-specific preferences. The selected route loads alongside `start.tsx`, which resolves the stored language and renders the screen. The game loads `App` and `IsometricOffice` in parallel and mounts them together. The spectator route loads `LiveOpsView` independently. The PWA precaches the built modules for offline reloads.

---

### Rendering and interaction

The service timeline stores one sample per simulated hour. Run changes clear the timeline. Active dilemmas, breach deadlines and surcharge rates come from the engine. Visual preferences also reach dialogs rendered outside the React root.

### 5.2 Graphics layer (December 2026 rebuild)

The authoritative decision record is [`docs/art-direction/GRAPHICS_ARCHITECTURE.md`](./docs/art-direction/GRAPHICS_ARCHITECTURE.md); art direction and the world scale contract are in [`ART_DIRECTION.md`](./docs/art-direction/ART_DIRECTION.md), the character animation system in [`ANIMATION_SYSTEM.md`](./docs/art-direction/ANIMATION_SYSTEM.md).

- **Renderer:** SVG, kept on purpose so people stay painter-interleaved with chairs, desks and racks. The scene is two stacked SVGs sharing one viewBox and camera: a static background (exterior, floor, walls, partitions) and the animated foreground (furniture, racks, people, lighting overlays).
- **Characters:** `office/characters/` — a 3D skeleton projected through `isoMath.project` (two-bone IK, world-space foot locking), a layered visual state machine (activity, locomotion, gestures, reactions, emotion), deterministic modular appearance per id, and a per-frame attribute painter. `OfficeWorker` is the adapter and keeps its props API. Animations interpret telemetry-derived inputs only; they never write simulation state.
- **Clock:** `characters/animationClock.ts` is the single requestAnimationFrame for all characters, with delta time, per-character update rates (culling and level of detail from the camera), frame statistics (`window.__IZ_FRAME_STATS__`) and the Auto quality governor.
- **Camera:** framings are defined by on-screen person height (`cameraMath.zoomLevelScales`): strategic (whole floor), operational (~65 px at 1600×1000) and detailed (~110 px); limits follow the viewport; follow mode uses `characters/actorRegistry.ts`.
- **Graphics tiers:** `store/useGraphicsStore.ts` (Auto, Economy, Medium, High, Ultra) budgets animation rates, detail thresholds, traffic, weather, decorative loops and the lighting publish rate.
- **Lighting:** `lighting.ts` + `LightingDriver` publish CSS variables to registered scopes at a tier-dependent rate; incident light is local to the affected equipment (`EmergencyFx`).

### 5.3 Living office and polish (December 2026, second pass)

- **Behaviour:** `office/behaviour/` — a pure, seeded `LifeSim` (routine → utility-picked task → steps) with a reservation book (seats, spots, shared objects, meeting slots), a crisis tracker (calm / attentive / critical / relief), coordinated meetings and an ambient cast. `officeLife.ts` reads the store every 200 ms and drives the walking stage; it never writes game state. See [`BEHAVIOUR_SYSTEM.md`](./docs/art-direction/BEHAVIOUR_SYSTEM.md).
- **Clock and budget:** residual-accumulator cadence, per-situation rates (walking / still / far / off screen), a per-frame update budget (moving people first), one composited layer per person; the Auto governor has a load grace period, hysteresis and no flip-flop. Benchmarks: `frontend/scripts/bench/run-bench.mjs` ([`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md)).
- **Lighting layers:** `lightLayers.tsx` / `worldLayer.tsx` — shade and emissive light as separate composited SVG layers that follow the camera and change by opacity only; `setLightingOverride` / `window.__IZ_LIGHTING__` for captures and benchmarks. Traffic: `streetTraffic.ts` + `streetLayer.tsx` on one throttled rAF.
- **Scene HUD:** `office/hud/SceneHud.tsx` (reserved regions), `CameraToolbar.tsx`, `sectors.ts`; camera prefs in `store/useCameraPrefsStore.ts`.
- **Audio:** six buses, voices with priorities and caps, `utils/sfx.ts` spatial foley ([`docs/AUDIO.md`](./docs/AUDIO.md)).
- **Test contracts:** `window.__IZ_ACTORS__`, `__IZ_CAMERA__`, `__IZ_FRAME_STATS__`, `e2e/layoutProbe.ts` ([`docs/TESTING.md`](./docs/TESTING.md)).

## 7. QUALITY GATES & OPERATIONS

### Hosted mode

The single-engine diagrams describe one world. Local mode starts one via `app.main`. The [hosted stack](./compose.hosted.yml) runs `app.hosted:create_hosted` with one Uvicorn worker, one FastAPI game per provisioned account and one private SQLite file per game. Each world migrates before startup. The active resources travel with the request, tick task and snapshot worker via `ContextVar`. This keeps RNG rollback, report paths and database binds independent during simultaneous play.

Caddy terminates TLS and sends `/auth/*` and `/play/*` to the private API. A session cookie and a per-login path binding select the API and telemetry stream. The service worker caches the static shell only. A new login, logout or timeout pauses the account and disconnects its clients. See [deployment](./docs/HOSPEDAGEM.md).

### Local and automated validation

- **CI** (`.github/workflows/ci.yml`): backend `ruff` + `pytest --cov`; frontend `eslint`, `tsc`, `vitest --coverage` and `vite build`. Local equivalents: `make lint`, `make test`.
- **End-to-end:** Playwright specs in `frontend/e2e/` (`npm run test:e2e`). A second suite builds a temporary PWA bundle, checks the worker and opens the cached shell offline (`npm run test:production`). Neither suite uses the player database.
- **Run:** `bash start.sh` / `start.ps1` for local development, `make dev`, or `docker compose up --build`. Environment variables are documented in [`.env.example`](./.env.example).
- The [test guide](./docs/TESTING.md) covers the automated checks and test isolation. The [menu audit](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up) records the browser and compiled PWA results.
