# Testing IncidentZero

Every suite runs on disposable data. Nothing here touches a player's database or `dist/`.

Use Python 3.12 and Node 24.15+ (24.x). Run Playwright suites sequentially so each Vite process releases its project lock. To run two at once, use two git worktrees, each with its own `node_modules` folder and ports, and check that at least 4 GB of memory is free.

## Suites and commands

| Suite | Command (from) | What it covers |
| --- | --- | --- |
| Backend lint | `ruff check .` (`backend/`) | style and static checks |
| Backend tests | `pytest -q --cov=app` (`backend/`) | engine, API, persistence, saves, migrations, audit ledger |
| Dependencies | `pip check` (`backend/`) | broken requirements |
| Frontend lint / types | `npm run lint`, `npx tsc --noEmit` (`frontend/`) | ESLint, TypeScript |
| Frontend unit | `npm test`, `npm run test:coverage` (`frontend/`) | Vitest + Testing Library (jsdom) |
| Browser e2e | `npm run test:e2e` (`frontend/`) | Playwright against a live dev server and a disposable backend |
| Production | `npm run test:production` (`frontend/`) | compiled PWA: service worker, offline shell, production animation contract |
| Benchmarks | `npm run bench` (`frontend/`) | FPS, frame-time percentiles, heap, SVG nodes, per-character update rate, CDP script/style/layout time — see `docs/PERFORMANCE.md` |
| Hosted | `node scripts/check-hosted.mjs` (`frontend/`) | disposable HTTPS stack, pinned staging certificate, service worker, WSS, two accounts, saves and logout. Follow the hosted job in `.github/workflows/ci.yml`. Use `--restored` to check the restored volume. |
| Compose | `docker compose config` (root) | compose file validity |

Playwright starts `backend/e2e_server.py`, which creates a temporary directory with its own SQLite
database and audit folder (ports 25179 / 28031, overridable with `E2E_FRONTEND_PORT` /
`E2E_BACKEND_PORT`). The production config builds into a temporary folder (`production/preview.mjs`).
Run the heavy suites one after another on machines with little memory. CI splits the suite into four
separate Playwright shards with one worker and one database each. Only the first shard runs the production
suite. During browser tests Vite disables hot reload so edits cannot reset a game in the middle of a capture.

### Menu regression checks

Run the focused checks from `frontend/` with Node 24.15 or a later 24.x release.

```powershell
npm.cmd test -- ModeCatalogModal.test menuKeyboard.test menu.test median.test animationClock.test
npm.cmd run test:e2e -- menu-navigation menu-layout --workers=1
npm.cmd run test:production
```

The browser tests exercise keyboard navigation, the chosen classic chapter, the active daily attempt,
save confirmation and the restart breakpoint. They use hit testing at nine points in each answer
without scrolling the dialog into view. Unit tests simulate stale requests and a failed catalog
refresh after switching companies. Set `MENU_REVIEW_SHOTS=1` for optional captures in the Playwright
output folder. The layout checks cover the title, controls, catalog and level selection
in English, Brazilian Portuguese and Spanish. They follow keyboard focus and a mixer channel
through a resize, and check the last title action on a 360 × 640 phone.

The following command includes the [December 26 functional checks](../audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up)
and the newer responsive cases, with the two-second support tick used in CI. The suite excludes gallery specs and runs each case
once. For the normal game clock, omit the environment variable assignment in a fresh shell.

```powershell
$env:CAPTURE_TICK_SECONDS = "2"
npm.cmd run test:e2e -- --grep-invert "capture-" --trace off --workers=1 --retries=0
Remove-Item Env:CAPTURE_TICK_SECONDS
```

### Support gallery and long campaigns

In PowerShell, from `frontend/`, preview the gallery in the Playwright output directory first.

```powershell
$env:CAPTURE_TICK_SECONDS = "2"
try {
  npm.cmd run test:e2e -- capture-help-desk capture-field-support capture-technical-investigation capture-career capture-night-shift capture-time-attack capture-crisis-room capture-survival capture-operations capture-support-events support-daily support-academy capture-classic --workers=1
} finally {
  Remove-Item Env:CAPTURE_TICK_SECONDS
}
```

`capture-career` selects both the early career and CTO specs. To refresh the gallery after inspection, set
`UPDATE_SCREENSHOTS=1` for that run. The classic gallery root uses `capture-screenshots` separately. `capture-menus` fills `docs/screenshots/menus/`.
Only the disposable hosted check generates the two sign-in images. Keep invite values out of the captures.

The test server prepares three normal save slots per language for each long campaign. It replays every
decision of the reference runs from seeds 505 and 707 in the support engine, checks the final outcome,
and stores checkpoints in its temporary SQLite database. Playwright loads these saves with the standard
HTTP endpoint, checks the tick and plays the final steps. A separate training profile stores the day-four checkpoint at tick 383, one step before the contract decision. The alert tests cover a combined route, part reservation, regional diagnosis, credit and priority contact. The provider still runs entirely over HTTP.
Set `E2E_OPERATION_SAVES=0` to skip staging, for example in a focused suite that does not need it.
In that configuration `capture-operations` replays the full months over HTTP and can take a long time.
`CAPTURE_TICK_SECONDS` changes the real-time delay of the isolated support server. It never skips game ticks.

Optional support recordings go to the current test's Playwright output folder under
`evidence/<id>`. Playwright can clear that output on its next run. The example below directs
recordings to a separate temporary directory through `EVIDENCE_OUTPUT_DIR`. The independent
`capture-evidence` spec also accepts this override.

```powershell
$env:CAPTURE_EVIDENCE = "1"
$env:EVIDENCE_OUTPUT_DIR = Join-Path $env:TEMP ([guid]::NewGuid())
try {
  npm.cmd run test:e2e -- capture-evidence capture-support-evidence capture-technical-investigation capture-field-support --workers=1
} finally {
  Remove-Item Env:CAPTURE_EVIDENCE, Env:EVIDENCE_OUTPUT_DIR
}
```

The hosted smoke test now checks the ten support games, command replay, support saves and career isolation
between the two disposable invite accounts. The restore drill verifies both the classic and Help Desk slots and checks career progress again.


## Support engine, career and daily regression checks

From `backend/`, activate the Python environment and run the following focused checks against the disposable databases configured by the tests.

```sh
python -B -m pytest -q -p no:cacheprovider --tb=short \
  tests/test_support_core.py tests/test_migrations.py tests/test_hosted.py \
  tests/test_daily_challenge.py tests/test_support_career.py tests/test_saves.py \
  tests/test_technical_investigation.py tests/test_support_survival.py \
  tests/test_custom_scenario_injections.py tests/test_night_shift.py \
  tests/test_support_crisis_room.py tests/test_support_time_attack.py tests/test_field_support.py \
  tests/test_it_management.py tests/test_isp_support.py tests/test_managed_services.py
```

- The receipt test sets the snapshot cache to one entry to force eviction. It restarts the engine, restores the same slot twice through classic mode and checks that discarded commands cannot change the restored game. Migration tests cover both an empty database and an existing daily reservation.
- The support tests check shared work, investigation waves, field dispatch and escalation to an on-call specialist. The minimum career test awards 1,100 XP. The full API career test awards 1,150 XP because the N3 mission runs on `chaos`.
- Daily tests control the UTC date, inject a failed write, switch hosted profiles and exercise a history longer than the 30-row display limit. The hosted tests use FastAPI's test client. Run the separate hosted check above to cover the HTTPS stack.

## Stable contracts used by the browser tests

* **Animation** — `window.__IZ_ACTORS__()` (`characters/actorRegistry.ts`): root, yaw, speed, state,
  gait, knee/ankle joints, foot planting and update count of every person, in world terms.
  `e2e/animationContract.ts` samples it together with a structure-agnostic fingerprint of every path the
  figure draws. Specs never select into the figure's markup (the old `.ol-leg-l path` selector silently
  matched nothing after the character rebuild).
* **Camera** — `window.__IZ_CAMERA__()`: level, the level the indicator shows, following, cinematic, idle
  time and the last kind of manual input.
* **Frame statistics** — `window.__IZ_FRAME_STATS__()`: FPS, median / p95 / p99, per-character update
  rates, animation JS cost, hitches and budget deferrals.
* **Layout probes** — `e2e/layoutProbe.ts`: every icon, label, value, bar and badge of every top-bar
  meter must stay inside its meter, never intersect another part and never be clipped; scene overlays
  (toolbar, inspector, hint, banners, chips, objectives, alerts, minimap) must not
  intersect each other or leave the office canvas.

## Regression tests added in the living-office evolution

| Problem | Test |
| --- | --- |
| Engineer stuck staring at a rack after an incident resolved within 2.6 s | `office/alarmNotice.test.tsx` (immediate, < 2.6 s, > 2.6 s, consecutive, simultaneous, transfer, firing, pause, reset / loaded save; 2 of them fail on the old code) |
| Animation cadence lost the residual (45 Hz → 30 Hz on 60 Hz displays) | `characters/animationClock.test.ts` (30/60/75/90/120/144/165 Hz displays × 12–120 Hz rates, jitter, stalls, interpolation, update budget fairness, governor hysteresis) |
| Zoom indicator out of sync; manual input not resetting the P1-glide idle time | `office/cameraController.test.ts` (every framing, reduced motion and animated, resize; wheel, drag, keys, buttons, minimap, selection, touch, sector keys; history, follow, cinematic) and `e2e/hud-overlap.spec.ts` (indicator in the browser) |
| Error budget meter leaking into the cash counter | `e2e/layout-evolution.spec.ts` (inner parts, pt-BR / en / es, 1280–2560 px, with and without the freeze badge) |
| Freeze banner, camera dock or hint obscuring other controls | `e2e/hud-overlap.spec.ts` (pt-BR and es, 1280×720 to 2560×1440, worst-case states) |
| Fixed server room | `e2e/hud-overlap.spec.ts` checks the five services and rack positions. It verifies that the build control is absent and pressing B leaves the layout unchanged. |
| Production patrol spec reading a selector that no longer existed | `production/shell.spec.ts` on the stable contract |
| Sofa cushion sinking for someone resting in the café | `office/ambientLife.test.tsx` |
| Menus: choice by keyboard and mouse, one step back, sheets and tags, all sixteen scenes, decoration kept out of telemetry | `menu/menu.test.tsx`, `utils/supportLaunch.test.ts`, `e2e/help-desk.spec.ts`, `e2e/smoke.spec.ts` |
| Living office: shared seats, people stuck, lonely talkers, staff counts | `office/behaviour/lifeSim.test.ts` (10 simulated minutes, calm and crisis, 4 / 8 / 12 engineers) |
