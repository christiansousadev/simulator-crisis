# Testing IncidentZero

Every suite runs on disposable data. Nothing here touches a player's database or `dist/`.

Use Python 3.12 and Node 24.15+ (24.x). Run Playwright suites sequentially so each Vite process releases its project lock.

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
Run the heavy suites one after another on machines with little memory.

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
  (toolbar, inspector, hint, banners, chips, build palette, objectives, alerts, minimap) must not
  intersect each other or leave the office canvas.

## Regression tests added in the living-office evolution

| Problem | Test |
| --- | --- |
| Engineer stuck staring at a rack after an incident resolved within 2.6 s | `office/alarmNotice.test.tsx` (immediate, < 2.6 s, > 2.6 s, consecutive, simultaneous, transfer, firing, pause, reset / loaded save; 2 of them fail on the old code) |
| Animation cadence lost the residual (45 Hz → 30 Hz on 60 Hz displays) | `characters/animationClock.test.ts` (30/60/75/90/120/144/165 Hz displays × 12–120 Hz rates, jitter, stalls, interpolation, update budget fairness, governor hysteresis) |
| Zoom indicator out of sync; manual input not resetting the P1-glide idle time | `office/cameraController.test.ts` (every framing, reduced motion and animated, resize; wheel, drag, keys, buttons, minimap, selection, touch, sector keys; history, follow, cinematic) and `e2e/hud-overlap.spec.ts` (indicator in the browser) |
| Error budget meter leaking into the cash counter | `e2e/layout-evolution.spec.ts` (inner parts, pt-BR / en / es, 1280–2560 px, with and without the freeze badge) |
| Freeze banner over the build button, camera dock over the inspector, hint under the inspector | `e2e/hud-overlap.spec.ts` (pt-BR and es, 1280×720 to 2560×1440, worst-case states) |
| Production patrol spec reading a selector that no longer existed | `production/shell.spec.ts` on the stable contract |
| Sofa cushion sinking for someone resting in the café | `office/ambientLife.test.tsx` |
| Living office: shared seats, people stuck, lonely talkers, staff counts | `office/behaviour/lifeSim.test.ts` (10 simulated minutes, calm and crisis, 4 / 8 / 12 engineers) |
