# Changelog

All notable changes to this project are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); dates are used instead of semantic
version numbers since this project hasn't tagged releases yet.

## [Unreleased]

### Menu presentation and sound controls, 2026-12-28

- Reframed the title over the live office with original lettering, a lightning bolt cut into the final zero and a matching app icon. A short amber highlight and illustrated icons follow the focused action across menus.
- Added progress markers to the catalog, level symbols and a check on the selected difficulty. The Academy gallery now shows the lesson selected in the catalog.
- Reworked Settings around a master volume and five mixer channels. Narrow screens use horizontal sliders and two columns of shortcuts. Keyboard and touch use the same controls.
- Preserved the office plan, simulation, server and save formats.

### Menu navigation, small screens and loading, 2026-12-26

- Cancelling a replacement returns to the current briefing. The prompt stays above the entire window, including on narrow pause screens and when a daily attempt is at stake.
- Tab stays inside the catalog and preserves the chosen campaign chapter. Saved games return focus to the action that opened a question. Settings shortcuts focus the controls they select.
- A local company sees only its own catalog records, including after a failed refresh or a late response.
- Difficulty comparisons use larger text and show the chosen level's details across the phone screen. Small trophy collections have larger exhibits.
- The game and the spectator dashboard load separate modules. The office avoids repeated writes to stationary characters. The benchmark includes the title and catalog and averages the middle pair of even samples.

### Menus redesigned as one place, 2026-12-23

- Every menu now belongs to the company's reception: a green wall, a steel edge and a yellow patch cable that plugs into the chosen option. The office itself is the backdrop of the title, on its own decorative clock. It never advances a tick, opens an incident or touches a save. An empty company borrows a day team while the title is up; those people never enter the game state.
- The catalog keeps its fourteen entries and draws an isometric scene for the one you are looking at. Difficulty shows the real differences side by side, and the briefing hands over a clipboard before the doors open on a paused game.
- Career, daily challenge, Academy, hall of fame, decoration shop, history, saves, pause, settings, companies, credits, sign-in, confirmations and results share the same parts. Settings moved from tabs to one page with a side index. Destructive choices use a lockout tag with separate keys.
- Escape and Back go up one step at a time. "Saved games" is on the title. The pause entry "Change mission" is now "Play something else".
- Day and shift summaries, contract proposals, the SRE academy, the glossary and the tutorial offer are printed on the same shift paperwork.
- Fixed: "Sign" in the Support Company day summary did nothing, although the server accepts signatures there. It now opens the proposal.
- Achievement news moves to the corner while a menu covers the screen, so it no longer hides the Save key.
- The camera frames the office before the first paint. When a start would replace a game, the door waits for that question to be answered.
- New app icon and share image. No server, rule, balance, save or career change. See the [redesign audit](audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md) and [menu art direction](docs/art-direction/MENU_ART_DIRECTION.md).

### Integrated support review, 2026-12-22

- Preserve command receipts across long campaigns and reject stale branches after restoring a checkpoint. The database migration is `d4e5f6a7b8c9`. Receipts already discarded by older versions cannot be reconstructed.
- Reserve the daily attempt once per owner. Keep its result available after practice runs and warn before replacing it. Personal records use each game's scoring and tie-breakers.
- Added explicit recipients for group updates, team service and quality statistics, and optional training decisions for field visits, regional outages and at-risk clients. Signatures require confirmation and play out at reception. A call in the meeting room signals a contract at risk.
- Corrected staff and contract forecasts, overnight handovers, verification of partial service recovery and the timer in long games. Fixed the server room at five equipped racks throughout.
- Added reproducible browser checks for long campaigns, isolated hosted accounts and recovery of classic and support saves. See the [test guide](docs/TESTING.md) and [bilingual gallery](docs/screenshots/README.md).

### Survival, operations games, the full career and the daily challenge, 2026-12-22

- **Survival** (M10) is playable: a 24-hour operation with three teams changing at 08:00, 16:00 and 00:00, four growing waves of tickets per shift, one or two outages coordinated like the Crisis Room, a reserve N2 token, a compact night on-call and a hand-off checked against the incoming team. Between shifts a summary holds the clock (continue, save or retire). Stability falls with breaches, relapses and the queue; more open tickets than the limit or zero stability ends the run. The record counts complete shifts, tickets in SLA and crises restored on time.
- **IT Management** (M05) is playable: a 20-working-day month with one budget in BRL, daily wages, hiring, training at the huddle board, reliefs, prevention, dispatch policy, morale and four month events (onboarding waves, the N2 away, an ERP failure that needs a directors' update, a sector move). A summary closes each day; the board checks the month on day 20.
- **Support Company** (M07) is playable: 40 working days running a managed services provider with six fictitious clients, proposals with requirements, daily revenue per contract, daily evaluation per client, risk and cancellation, a service credit, reputation and two monthly statements, all in BRL and apart from the classic budget.
- **Internet Provider** (M06) is playable: 600 fictitious subscribers in three areas behind a shared transit link; read a segment, declare an outage on a current abnormal reading, link and inform the area's reports, send the crew or choose failover or the provider, then retest each report. Subscriber-minutes count each subscriber once.
- **IT career complete** (M11): the ladder goes on with the new games to Network Specialist, IT Coordinator, IT Manager, Technology Director and CTO (Survival with a voluntary retreat after two complete shifts). The CTO panel shows a retrospective read from the receipts: attempts, wins per game and the date of every promotion.
- **Daily challenge** (M12) from the title menu and the catalog: one edition per UTC day decided by the server (game, seed, extra goal, standard difficulty). The first start is the official attempt, reserved once per profile and settled once; later runs are practice; save slots are off during an attempt. "My results" lists attempts, points and the winning streak. No XP, no shared ranking (tables `support_daily_official`/`support_daily_attempts`, migration `c3d4e5f6a7b8`).
- **Support Academy** (B05): three one-level practice lessons in the catalog's new Academy group. Triage checks the first triage of four tickets; Diagnosis hides one database problem behind five differently worded complaints and swaps payroll for a single person's permission in the second round; Visit asks for each visit to fix its ticket on the first trip. Lessons end when everything is closed, show "Lesson passed" and never pay career XP.
- Every day of a multi-day game starts at 08:00 on the clock, and the indicators keep counting the tickets archived at each closing.

### Night Shift, Against the Clock and Crisis Room, 2026-12-22

- **Night Shift** (M04) is playable: 22:00 to 06:00 with one N1 and one N2 on site and the N3 on call from home. The night brings an inherited ticket, the midnight wave of look-alike complaints (Technical Investigation rules), a rack visit at 02:00 (Field Support rules), a sales warning before the 03:30 P1 and a vendor item that can only be handed over. Page the specialist from the On call tab: they join remotely after a wait and take new work for an hour. Breaks and visits must keep someone at the desk. After 05:00 write the hand-off, one entry per pending item, with the morning owner, the next action and when to follow up, all validated on the server. The morning team walks in at 05:30 and reads it at the free desks.
- **Against the Clock** (M09) is playable: 08:00–12:00 in four fixed waves at 08:00, 08:50, 09:50 and 10:50, the same sequence every time you repeat. A strip of four marks advances in the top bar, the last 30 minutes show the time and the critical items left, and the queue can be sorted by deadline risk, known work time, level or priority. The server settles the score once: P1 120, P2 80, P3 50, P4 30 (half when late), −15 per reopening, and a time bonus only in a victory with everything closed.
- **Crisis Room** (M08) is playable: outages of authentication, payments, the API gateway and notifications arrive during one shift. Group the reports with the right outage, give each incident an N2 lead (swaps keep evidence and deadlines), publish *Investigating*, *Identified* and *Mitigating* in order (each one only when the record supports it), let the N3 run the fix and watch two healthy checks before the service counts as restored; a seeded relapse restarts only that count. Operation confidence drops for late first updates and late restores. The debrief shows the score and a timeline with both kinds of deadline. In the office the new lead takes colleagues to the huddle board and the alert eases as each outage is fixed.
- The briefing's goal heading now shows the real end time of each game (it said 16:00 everywhere).

### IT career (initial), 2026-12-21

- **IT career** (M11, initial track) from the title screen, the pause menu and the game catalog: a first day at the desk turns the profile into an IT intern, and each promotion needs a real career attempt plus experience: win the Help Desk (Support Technician), win it again with at least five first-contact closures (Analyst N1), win Field Support with three visits solved on the first trip (Analyst N2) and win the Technical Investigation with a hypothesis right on the first try (Analyst N3). Victories give 100/125/150 XP by level; a finished defeat teaches 20 XP once per mission and level; abandoning, standalone games and replays give nothing.
- The server validates the mission, draws the seed and settles each attempt once, in the same transaction as the result (`support_career_profiles`, `support_career_receipts`, migration `b2c3d4e5f6a7`). A second tab, a restored slot or a restart finds the receipt and never pays again; a failed write is retried when the career is opened.
- Promotions hand over the new badge with a handshake while colleagues gather for a short applause at the huddle space; with reduced motion the badge is static with an announcement and a continue button. The result screen shows XP before and after and each mission condition with its measured value. Roles beyond Analyst N3 explain that they open with the next games and keep the XP.

### Technical Investigation and unexpected events, 2026-12-21

- **Technical Investigation** (M02) is playable: waves of five look-alike complaints where four share a cause and one is a local problem. Ask whether it happens on another station, link the shared reports to the wave's investigation, have an N2 or N3 read the change history, metrics or logs, back a cause with one requester clue and one technical reading, and let the N3 run the matching procedure. Every linked person still confirms individually; the local look-alike refuses the shared fix and loses its link. The true cause never reaches the browser.
- **Unexpected events** (B04): Help Desk training can draw 1/2/3 event cards per shift from the seed (Monday rush, back from vacation, sick leave, power outage, new hires, ERP update, an urgent director, month close). Each card warns ahead, waits for a decision until its deadline and otherwise applies the automatic option; cards convert planned cases instead of adding tickets.
- A technician on sick leave leaves through the entrance and returns when the server says so; reading a source or running a procedure is visible desk work.

### Field Support, 2026-12-21

- **Field Support** (M03) is playable: technicians go on foot with one part per trip to the reception, a workstation or a rack. The server runs the trip (way there, inspection, repair, test, confirmation, way back), the shared parts shelf with restock orders and the call-back of a visit still on its way. A wrong part comes back unused with the clue. In the office the technician leaves the desk with the toolkit, walks the real corridors into the server room, crouches at the rack and returns.

### Support games core and Help Desk, 2026-12-21

- **Help Desk** (M01) is playable: a 96-tick 08:00–16:00 shift with triage, replies and questions, N1/N2/N3 assignment, escalation, fixes confirmed or refused by the requester, energy and coffee breaks, three difficulties (seed 101 for tests) and a result screen with goals, indicators, what happened and what to try next.
- New game catalog behind **New Game** (B05): only validated games are listed; mode → difficulty → briefing → confirmation before replacing a game in progress → start paused. **Classic & Free** opens the existing chapter selector (M13); the six missions, sandbox, custom scenarios and saves are unchanged.
- Server core for every support game (B01/B02/B03): one loop per session (support tick = 5 virtual minutes), `POST /api/support/commands` with receipts and revision, ticket states and SLA/CSAT/TME/TMA/FCR/reopen/backlog computed on the server, permanent `support_run_records` (Alembic `a9c1d2e3f4b5`), support blocks inside save slots, classic mutations blocked during a support game.
- The support team lives in the office: one actor per agent, seated call/headset, listening, relief and call-over poses, typing the fix and walking to the coffee machine on a break; the lighting follows the support clock.
- English, Brazilian Portuguese and Spanish copy for the catalog, tickets, answers, fixes, events, errors and results.

### Product identity, 2026-12-21

- Updated the title screen, browser and sharing metadata, PWA, API and guides to **IncidentZero — IT Support & Operations Simulator**. Kept the short name, storage keys and saved games.
- Refreshed the [English](docs/screenshots/title-screen.png) and [Portuguese](docs/screenshots/title-screen-pt.png) opening screenshots.
- Verified the title screen, PWA metadata and compatibility with existing saves.

### Invite-only hosting, 2026-12-18

- Added the standalone HTTPS/WSS stack, generated access keys, expiring sessions and per-account games, checkpoints, audit files and careers.
- Added a hosted Chromium smoke test, bilingual invitation screenshots and a [recovery guide](docs/HOSPEDAGEM.md).
- Moved the build and CI to Node 24, Vite 8, Vitest 5 and the updated PWA toolchain.

- The server room opens fully equipped with its existing rack layout. Removed the construction controls and hardware editing endpoints. Hardware from older saves keeps its effects and remains visible in the rack inspector.

### December 15, 2026 — visual polish and living office

- Fixed: engineers stuck staring at a rack after an incident resolved within the 2.6 s alarm beat (`useAlarmNotice`); animation cadence losing the residual (45 Hz ran at 30 Hz on 60 Hz displays); the zoom indicator lagging after snapped/reduced-motion/resized framings; manual camera input not deferring the P1 glide; the error-budget meter spilling into the cash counter; scene overlays covering each other; truncated HUD labels; duplicate toasts; roster cards squeezing names to one letter; the production animation spec reading removed markup.
- Living office: a deterministic behaviour system (routines, utility-picked tasks, reservations, coordinated conversations, meetings, crisis moods), an ambient cast in the east wing, visitors and a field technician; never counted as staff and never affecting the simulation.
- Second character art pass, organic locomotion with a run cycle, sit/stand transitions, idle personality and eight new activities; engineer character sheet with locate/follow.
- Interior finishing, seven rounded vehicle models with living traffic and pedestrians, distinct light phases, rain, opacity-only lighting layers.
- Camera: framing history (Backspace), sector keys (Shift+1…8), cinematic tour (V), P1 glide toggle; scene HUD in reserved regions.
- Audio: six mixable buses, prioritized P1–P4 alerts, spatial foley from real motion, layered ambience.
- Performance: per-situation character rates, per-frame update budget, one composited layer per person, governor fixes; 8 hires 23 → 48 FPS and max company 12.5 → 39 FPS on an Intel UHD (60 FPS not reached). Reproducible `npm run bench`.
- Tests: 806+ unit tests, 29 browser specs + a 216-combination responsive matrix, production suite green. See `audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md`.

### December 13, 2026 — visual rebuild

- Replaced the rectangle "block" sprites with procedurally animated, articulated 2.5D characters: a 3D skeleton projected through the office projection, two-bone IK, world-space foot locking, layered state machine, gestures, expressions and deterministic modular appearance per person. Added a dev-only `/character-lab` page.
- Rebuilt the camera around on-screen character size (strategic / operational / detailed), with follow mode, `Z`/`O`/`F` keys, viewport-driven limits, a live minimap of people and an optional glide to a new P1.
- Rebuilt the office to a real-world scale contract (lower walls, desk/seat/counter/rack heights, layered chairs), regrouped desks into benches with a huddle space, and added the east wing (executive suite, NOC that grows with monitoring upgrades, café).
- Grounded the building in a city block (plaza, streets, parking, traffic), rebuilt the skyline, added seven lighting phases and deterministic rain days, and replaced the full-screen red alert with light local to the affected equipment, scaled by severity.
- Tied crisis behaviour to real events: startle, a beat looking at the failing rack, rushing with a laptop, inspecting the rack, cheering on recovery.
- New game UI design system and restyled screens, seeded character portraits, graphics quality selector (Auto / Economy / Medium / High / Ultra) and an Auto governor.
- Performance work: one shared animation clock with culling and LOD, static background layer, stepped LED loops, tier-gated decorative animation, throttled lighting publication. Measurements are in `audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md`.
- Fixed: keyboard focus could scroll the office container out of alignment with the HUD; topbar overflow between 1400 and 2160 px.
- Docs: `docs/art-direction/` (art direction, graphics ADR, animation system, assets) and the visual rebuild audit with before/after evidence.

### December 12, 2026

- Added a campaign selection screen, a six-mission progression view, three named checkpoints and explicit paused restoration.
- Rebalanced sandbox income, risk and progression. Kept scripted missions and the custom editor separate.
- Reworked office lighting, city scenery, equipment upgrades, actor movement, the camera, the incident inspector, sound and replay.
- Added graphics preferences and extended accessibility settings to portaled dialogs.
- Reconciled run IDs, incident costs, interview fallback, achievements, reset history and stale snapshot handling.
- Isolated pytest and Playwright storage. Added a production PWA check and refreshed the bilingual gallery.

The entries below describe earlier iterations of this development cycle.

### Added (animations & game feel)

- Layered sprite rig in `OfficeWorker`: contact shadow on the floor outside every bob; legs, arm
  swing (counter-phase, with the laptop/mug arm locked), body bob and shadow all driven by one
  `--step` clock derived from walking speed (`workerRig.gaitFor`); whole-pixel 4-frame poses with
  `steps()`, no rotation or skew.
- Breathing on the upper body only, with a per-sprite phase; `tired` and `recovering` are no
  longer static. Typing now comes in bursts with reading pauses.
- Four isometric headings (`heading: "ne" | "nw" | "se" | "sw"` on `WalkerView`) with a simplified
  back view; routes ease in from a standstill and brake into the stop; anticipation, settle and
  two-frame sit/stand cues.
- Startle hop and a 7×9 pixel `!` balloon sweeping the floor in a 0–300 ms wave when an incident
  hits; three seeded panic styles; urgency lean instead of `skewX`; cheer when a service is restored.
- `useIdleGesture`: look around, check the watch, stretch, and sip from the desk mug (the mug leaves
  the desk via `deskLife`); the break-room employee pulls a shot at the espresso machine and lounges
  on the sofa.
- Juice: `.ol-press` squash & stretch on desks, racks and staff; `PixelBurst` confetti on rack and
  desk when a service is restored; rack fans strain when degraded and spin down when down, a down
  chassis rattles, and top sparks fire in irregular bursts.
- Screen shake moved from the app root to the office SVG (`useSceneShake`): HUD, dock and KPIs stay
  still; three magnitudes (breach / P1 / bankruptcy) with a 1.5 s cooldown. Reduced motion shows a
  static red border flash instead.

### Added (ambient life & world feedback)

- Ambient office life:
  - the vault's glass door slides on a 4-frame track while someone crosses it;
  - a desk chair is left pushed back and turned while its engineer is away;
  - vacant desks run a dim, slow screensaver;
  - desk lamps switch on at dusk (18:00) with two flicker frames;
  - potted plants rustle one pixel when someone runs past on red alert;
  - the sofa cushion sinks with a small elastic settle under whoever lounges on it.
- World-anchored value chips (`WorldChip`): `+SLA` rises off a restored rack, `-$` off a rack under a
  runbook, and `+XP` off the desk of the engineer whose service was restored (the XP the backend
  grants on resolution). The HUD's floating text still carries the numbers under reduced motion.
- Urgency runs kick up two recycled 1–2 px dust motes behind the heels, one per footfall.
- On red alert, one executive at the metrics TV points at the screen while the other taps a foot
  (`OfficeWorker` `action`); lounge wanderers turn toward the vault, crane their head and take one
  hesitant step back (`wary`) instead of freezing.
- `capture-screenshots.spec.ts` now produces all 26 official screenshots: it hires two specialists
  so the office HUD shows engineers seated at lit desks, and adds the forensic log triage terminal
  and the guided tutorial spotlighting the alerting rack (EN and pt-BR).
- Tests: `ambientLife.test.tsx` (17 cases, reduced motion included).

### Fixed (tests)

- The frontend test run is now free of `act()` warnings (it had 9). Components were unmounted before
  `afterEach` store resets in `foundation` and `officeScene`; the post-mortem close in `AuditorChat` is
  wrapped in `act`; and the asynchronous hire in `EngineerRosterPanel` settles inside `act`.

### Fixed (animations)

- The screen shake never ran in production: its keyframes were defined only in
  `tailwind.config.js`, which emits a keyframe only for a used `animate-*` utility. They now live in
  `index.css`.
- Removed conflicting duplicate keyframes: `animate-walk-cycle-*`, `worker-bob`, `bounce-panic` and
  `sprint-bounce` existed in both Tailwind and `officeLife.css`, and the office stylesheet's global
  `.animate-pop-in` silently overrode the HUD's pop-in. In-world balloons now use `.ol-pop`.

### Added (career & office polish)

- Prestige badge on the top-bar Hall of Fame button: shows the spendable balance (compact `1.2k`
  form), bumps on every earn/spend, and names the balance for screen readers.
- `?` / `H` open the SRE Academy from anywhere in-game (listed in Settings → Keyboard shortcuts).
- Decor shop: fully localized (en / pt-BR / es) by cosmetic id, shortfall hint on unaffordable
  items, error and confirmation announcements, double-click guard, proper `tab`/`tabpanel` wiring
  with arrow-key navigation; the catalog is fetched once per opening instead of on every filter.
- `IsoFaceDecal`: pixel detail painted onto an isometric face's own 2:1 plane. The boardroom C4
  sketch now sits on the whiteboard (it used to overflow it) and flags the failing service on red
  alert; desks get a handled SRE mug that steams while its engineer is seated; the wall carries an
  extinguisher station with locator sign, a first-aid cabinet and a pictogram exit sign.
- Tests: `HallOfFameModal.test.tsx`, `Topbar.test.tsx`, `officeDetails.test.tsx`,
  `backend/tests/test_cosmetics.py`, and help-key routing cases.

### Fixed

- README and Settings shortcut lists were missing `W` (war room) and `D` (dock).
- `active:scale-98` (not a Tailwind utility) on the unlock button replaced with `active:scale-[0.98]`.

### Added (systemic evolution)

- Deterministic offline auditor for the post-mortem interview (no more `503` without an LLM key);
  replies are labelled `source: "offline"` and clamp to the same verdict ceilings.
- Session reset archives and checksums the purged ledger (`archived_audit_ledgers`) and records
  `SESSION_ARCHIVED_AND_PURGED`; new ledger events `TRAFFIC_THROTTLED`, `STATUS_PAGE_UPDATED`,
  `ENGINEER_LEVELED_UP` (38 event types).
- Circadian load (peak 1.5x / overnight 0.4x) over SLA impact, failure hazard and surcharge;
  emergency traffic throttle; stakeholder feed and public status page; engineer XP and levels
  (migration adds `engineers.xp`).
- Service dependency graph view, pinnable split dock, dockable log terminal, compact top bar down
  to 1280 px, war-room dock tab (`W`).
- SRE Flight Academy (four tutorial modules), searchable glossary, causal chain view in the
  post-mortem (`causal_chain` on the post-mortem response).
- Red-alert floor sweep, running/panicking staff, cable data pulses, rack sparks and smoke,
  master EQ + limiter, datacenter ambience bed, pinch/pan touch gestures.
- `E2E_FRONTEND_PORT` / `E2E_BACKEND_PORT` to run the Playwright suite when 5173/8000 are taken.

### Removed

- `officeLayout.ts` and `sceneLayout.ts` (merged into `officeGeometry.ts`), the unused
  `playTypeTick` sound. (`VictoryScreen`, `LiquidationScreen` and the `combat-text-pop` keyframe were
  already gone from the tree.)

### Added (UX overhaul)

- Spring-damped office camera (zoom toward the cursor, drag inertia, keyboard control), minimap
  viewport frame, continuous day/night lighting and DEFCON-driven alert staging without a
  scene-wide SVG filter, staged rack transitions with a recovery sequence, and a roster-driven
  team that walks between reception, desks, the server room and the lounge.
- HUD feedback system: tweened meters, labelled spend chips, band-crossing flashes, smooth
  cooldown sweeps, animated incident/ledger/roster lists with a lifecycle track, a sliding dock
  tab indicator, per-tab activity badges and a single toast region.
- Interactive coach-mark tutorial with a guaranteed practice incident
  (`POST /api/tutorial/incident`), living title screen, screen transitions, staged post-match
  debrief, timed CAB decision UI, keyboard-driven log triage, and a rendered post-mortem.
- Shared `Modal` primitive (portal, exit animation, focus trap, Escape stack), `usePresence`,
  `TransitionList`, named z-index layers and motion tokens.
- Audio engine rewrite: one shared audio graph with effects/UI/music buses, menu and in-game
  music, a UI sound set, and alarms that only play while the game runs.
- In-game Motion setting (system, reduced, full).
- Backend pushes a fresh telemetry frame after every state-changing REST command, so the UI
  updates immediately while the game is paused; `GET /api/health` reports `version`;
  scenario objectives carry an optional `failed` flag.

- AI auditor interview screen inside the post-mortem (chat, verdict, apply once; the server still
  clamps every fine or credit), with a read-only `GET /api/audits/postmortem/{id}/interview`.
- Hiring through the UI now assigns the engineer to a service (with a specialty match hint), placed
  infrastructure nodes can be removed from the node inspector, `/live-ops` is truly read-only, and the
  scenario builder exposes the starting budget and technical debt (also carried in challenge codes).
- Translated names for every scenario, including the custom one.

### Fixed (UX overhaul)

- Clicking anywhere on an incident card opens its briefing (the global button press squash used to
  shrink the stretched click area to the title row).
- Custom scenario injections scheduled at tick 0 now fire; Docker stores the database on its
  persistent volume and finds `audits/` inside the container; the backend lint is clean again.
- Reduced motion no longer hides toasts and error messages (animations are switched off
  instead of being fast-forwarded to their transparent last frame).
- The "More" dock menu was clipped and unreachable; the Hotfix runbook was blocked in the UI
  during a feature freeze although the server allows it for an open incident; the metrics "SLA"
  line plotted throughput; the pause menu did not pause; the title screen swallowed Enter/Space
  and Tab was hijacked globally.
- Victory-dependent achievements (SOC-2 Type II, Chaos Survivor, Ransomware Repelled) could never
  unlock; a runbook on a healthy service degraded it; the Third-Party Outage scenario was
  unwinnable and could be "fixed" with a US$800 runbook.
- Telemetry frames now keep references of unchanged data, and the app no longer re-renders the
  whole tree on every tick.

### Added

- Server-side enforcement of mitigation runbook cooldowns (previously client-timer-only);
  `telemetry.mitigation_cooldowns` now exposes the authoritative cooldown state so the frontend
  can never desync from what the backend actually enforces.
- Rate limiting and a length bound on the AI Auditor interview endpoint's request body.
- Regression tests for the log-triage duplicate-line bug, the mitigation cooldown, the
  `db_read_replica` hazard multiplier, and `evaluate_victory` across every scenario.
- ESLint (frontend) and Ruff (backend) linting, wired into CI.
- Test coverage reporting (`pytest-cov`, `@vitest/coverage-v8`), wired into CI.
- `LICENSE` (MIT), `SECURITY.md`, `CHANGELOG.md`, issue/PR templates, and a Dependabot config.

### Fixed

- Log-triage mini-game could show a decoy line with text identical to the "root cause" line,
  making that round unwinnable by skill rather than a fair guess.
- Action-rejection toasts (mitigations, upgrades, staff hiring/rotation, infrastructure
  placement) always showed one hardcoded reason instead of the backend's actual error — most
  visibly, a cooldown rejection reading as "insufficient budget."
- Ambient "wandering" office NPCs effectively never moved: their patrol interval was torn down
  and recreated on almost every tick (due to `happiness` in its effect's dependency array) before
  its dwell time could ever elapse.
- Changing the UI language mid-session forced a full WebSocket reconnect (a stray `language`
  dependency on the socket connection effect).
- `apply_interview_verdict` could act against a `.verdict.json` file left over for an incident
  that no longer exists in the current session; it now 404s like its sibling endpoints.

## [2026-09-28] — Audit hardening pass

- Hardened the AI Auditor interview endpoint, mitigation cooldown enforcement, and the
  root-cause log-triage generator (see "Fixed" above — first landed in this pass).
- Added `player_id` format/length validation on session reset and career-record queries.

## [2026-09-27] — Visual overhaul and audit specs

- Tactical war-room visual overhaul: dark glassmorphism dock/panels, isometric office structural
  detailing, arcade-style combat text, unified camera/crisis control bar, refined red-alert
  lighting, a `DefconMeter` threat indicator, expanded Web Audio synth effects.
- Audit specifications in `audits/docs/` updated to match as-implemented state.

## [2026-09-26] — HUD and office visual polish

- Unified HUD dialog styling, animated meters, a day/night-reactive office backdrop, entrance
  transitions across every modal, and consistent empty states across panels.

## [2026-09-25] — Initial release

- First playable version: live crisis simulation engine, runbooks/tech tree, staffing/on-call,
  CAB governance dilemmas, compliance ledger and post-mortems, scripted scenarios and a custom
  scenario builder, achievements/cosmetics/career progression, guided onboarding, i18n, and an
  installable PWA shell.
