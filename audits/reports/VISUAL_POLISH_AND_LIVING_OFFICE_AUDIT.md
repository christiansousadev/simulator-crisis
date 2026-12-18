# Visual Polish & Living Office — Audit (December 2026)

**Branch:** `feature/living-office-and-professional-polish` (from `f06ab9e`).
**Revision of 18 December** · The [hosted release audit](./HOSTED_RELEASE_2026-12-18.md) covers the subsequent backend changes, fixed server room and refreshed captures. The benchmark tables below preserve the original measurement conditions.
**Scope:** the defects of the independent audit of the visual rebuild, a second art pass on characters,
organic animation, employee behaviour, east-wing population, interior and city finishing, lighting,
camera, interface, audio, performance and benchmarks.
**Not changed:** simulation engine, REST/WebSocket API, persistence, saves and business rules (the
backend is unchanged; 158 backend tests pass). Visual traits never feed back into the simulation.
**Evidence:** [`visual-polish-and-living-office/`](./visual-polish-and-living-office/) — `evidence/` (screenshots,
frame sequences, videos), `bench/` (every benchmark run, logs, CPU profile), art before/after crops,
`behaviour-timeline.txt`, `WORKLOG.md` (the working checklist).
**Previous audits** are kept unchanged.

## 1. State before this evolution

| Area | Finding (independent audit + own diagnosis) |
| --- | --- |
| Production test | `production/shell.spec.ts` read `.ol-leg-l path`, gone since the rebuild: 0 poses detected, the assertion could not pass; `npm run test:production` had never completed |
| Stuck engineers | `PathfindingEmployee` started a 2.6 s "noticing" timer on an alarm; resolving the incident earlier ran the effect cleanup (clearing the timer) and then returned early, so `noticing` stayed `true` — the engineer stared at the rack and never typed again |
| Animation cadence | `animationClock` used `elapsed >= interval` then `last = now`, discarding the residual: a 45 Hz character on a 60 Hz display updated at 30 Hz, a 60 Hz one skipped every early frame |
| Camera | `onStateChange` only fired when an animated glide settled: snaps, reduced motion, pinch and resizes left the level indicator stale; keys, HUD buttons, minimap and selection did not reset the idle time of the P1 glide |
| HUD | `ErrorBudgetMeter` had a fixed 7.25/8.75/9 rem box narrower than its content: 2–12 px (we measured up to 37 px of label) spilling into the cash counter |
| Scene overlays | freeze banner over the build button, camera dock over the inspector, hint under the inspector — every overlay absolutely positioned with fixed offsets |
| Characters | rebuilt but still puppet-like: sphere head on torso, tubular limbs, eye-like thumb, dark thick outlines |
| Animation | walk feet up to 37 units apart, pelvis dropping to ~3.4 units, feet landing 18 units ahead; no run cycle of its own |
| Behaviour | `talk`, `present`, `listen`, `phone` existed but were barely used; the east wing had rooms and no people |
| City | boxy cars |
| Performance | ~53 FPS idle / ~45 running with 9 people (Intel UHD); 60 FPS not reached |

## 2. Architecture decisions

* **Keep the SVG architecture** (ADR in `GRAPHICS_ARCHITECTURE.md`). Measurements show the bottleneck is the
  number of character path updates, not SVG as such; a Canvas/PixiJS migration was not justified by the
  evidence (it would break painter interleaving with furniture and cost the whole scene rewrite). Instead:
  per-situation rates, a per-frame update budget, one composited layer per person, coordinate rounding,
  LOD gating, ambient cast per tier and opacity-only lighting overlays.
* **Behaviour = pure deterministic simulation of visuals** (`office/behaviour/`): routine → utility-picked
  task → steps, a reservation book and a crisis tracker; React is a thin view; telemetry stays authoritative.
* **Scene HUD = one grid of reserved regions** (`office/hud/SceneHud.tsx`) instead of per-overlay offsets.
* **Stable test contracts** (`window.__IZ_ACTORS__`, `__IZ_CAMERA__`, `__IZ_FRAME_STATS__`, layout probes)
  instead of selectors into internal markup.
* **Lighting as composited opacity layers** (`lightLayers.tsx`): a lighting change rasterizes nothing.
* Work was split into seven parallel streams with exclusive file ownership (character art, animation,
  behaviour, interior, city/lighting, audio, UI) and integrated and reviewed centrally.

## 3. Corrections (Phase 02–03)

| Defect | Root cause | Fix | Regression tests |
| --- | --- | --- | --- |
| Production spec | selector into removed markup | stable world-space probe + path fingerprint (`e2e/animationContract.ts`) | production 2/2 green: 28 positions, 61 leg poses, 74 redraws in 8 s; reduced motion parks (1 position, 1 pose) |
| Stuck "noticing" | cleanup cleared the timer, early return kept the state | `useAlarmNotice`: ends on timer, on alarm clear, on unmount; output gated by the alarm | 13 tests (immediate, < 2.6 s, > 2.6 s, consecutive, simultaneous, transfer, firing, pause, reset/save); 2 fail on the old code |
| Cadence | residual discarded | due time advanced by exactly one interval, 2 ms jitter tolerance, hitch recovery, root interpolation for far characters | 7 displays (30–165 Hz) × 6 rates: effective = min(display, requested) ±5 %, same simulated time for everyone |
| Zoom indicator | notify only on settle | notify on every publish (snap, reduced motion, pinch, drag, resize) | unit (reduced and animated) + browser |
| Camera priority | several inputs not recorded | `markManual(reason)` for wheel, drag, keys, buttons, minimap, selection, follow, touch, sector keys; game moves flagged `auto` | one test per input kind |
| Meter overlap | fixed width < content | intrinsic meters, shared bar/badge slot, labels wrap (no truncation, no smaller font) | inner-part probe pt-BR/en/es, 1280–2560 px, freeze + DEFCON 1 |
| Overlay overlap | independent absolute offsets | `SceneHud` reserved regions | `hud-overlap.spec.ts` pt-BR/es × 5 sizes, worst-case states |
| Truncated HUD text | "CONGEL…", "COLAPSO …" | wider badge slot, DEFCON level wraps | probe now fails on any clipped header text |
| Duplicate toasts | six identical fines stacked over the scene | identical callouts merge into one toast with ×N | `FloatingCombatText.test.tsx` |
| Roster cards | name squeezed to one letter by level chip + specialty | chips wrap, specialty on its own line | dock tests |

## 4. New features

* **Characters** (stream A): head silhouette with jaw/chin, neck and trapezius, eyes with sclera/iris/lids
  at close zoom, refined brows/nose/mouth; hair over a 3D hairline with coily, top bun, wavy and locs added,
  strands, trailing ponytails; deltoid caps, tapered limbs, merged thumb, shaped shoes; folds, pockets,
  hems; technician and barista roles; material-tinted, zoom-aware outlines; matching UI portraits.
  `characters-art-before.jpg` / `characters-art-after.jpg` / `characters-art-after-cast.jpg`.
* **Animation** (stream B): stride from leg length, distance-driven gait, steps landing on the future
  path, look-turn-shift-step starts, shorter arrival steps, heel-ball roll, counter-rotation, arm lag,
  curve lean, head-led turns, corner rounding; a run cycle with flight phase and breathing recovery;
  cushioned sit and push-off stand; seeded idle personality; activities `greet`, `point-screen`, `wait`,
  `think`, `clap`, `drink`, `diagnose`, `relieved`; talk vs listen. `anim-strip-*.jpg`.
* **Behaviour** (stream C): see `docs/art-direction/BEHAVIOUR_SYSTEM.md` and `behaviour-timeline.txt`.
* **Interior** (stream D): materials, walls, glass, plaques and department identities. `interior-*.jpg`.
* **City and lighting** (stream E): seven vehicle models, traffic with signals and pedestrians, seven
  distinct light phases, night light pools, rain. `vehicles-*.jpg`, `lighting-phases.jpg`, `rain-after.jpg`.
* **Camera**: framing history, sectors, cinematic tour, locate/follow from the character sheet, P1 glide
  toggle.
* **Interface** (stream G): engineer character sheet, disabled-action reasons, contrast fixes, polish.
* **Audio** (stream F): six buses with sliders, prioritized alerts, spatial foley from real motion,
  layered ambience. `docs/AUDIO.md`.

## 5. Performance

Machine: Intel UHD Graphics (Direct3D 11), Chromium headless with GPU, 1600×1000, production bundle,
auto tier, 2 runs each (median), `npm run bench`. Full data: `visual-polish-and-living-office/bench/`.

**What the measurement showed.** After integrating the living office the scene fell to ~23 FPS with 8
hires (~20 people). Suspending only the character updates gave 55 FPS; pausing traffic, lighting and CSS
loops too changed nothing (55). The CPU profile showed 49 % of the time in native rendering work and only
~15 % in JS: each update rewrote ~70 path geometries (style recalc + re-raster under each person).

| Step (8 hires, auto) | FPS avg |
| --- | --- |
| integrated, before optimisation | 22.8 |
| + idle rate, tier ambient cap, 0.1-unit rounding | 31.1 |
| + one composited layer per person | 37.2 |
| + per-frame update budget | 50.2 |
| + governor fixes, moving-first budget (final) | **48.2** (49.2 / 47.1) |

| Scenario (auto tier) | Before optimisation | After |
| --- | --- | --- |
| initial (8 people) | 45.0 | **53.6** |
| idle, 4 hires | 28.5 | **47.0** |
| 4 hires, running | 29.2 | **52.0** |
| 8 hires, running (~20 people) | 22.8 | **48.2** |
| max company (~50 people) | 12.5 | **38.8** |

Other measured values (after): p95 frame 33–50 ms with 8 hires; JS heap 43–65 MB; scene SVG nodes
~9.0k (initial) to ~15.2k (max); title ready ~0.8–1.9 s, office ready ~1.4–3.0 s; walkers keep priority
in the update budget. Fixed tiers with 8 hires: Economy 51.9 FPS, Medium 33.1 FPS (auto settles on
Economy on this GPU). The previous release measured ~53 idle / ~45 running with 9 people (different
script, same machine and resolution).

**Not measured after the optimisations:** the night/rain/zoom/speed/incidents/upgrades scenarios and the
`f06ab9e` baseline with the new script — the final full run was stopped by the host for low memory
during `staff-max` (`bench/final-after-partial.txt`). Their pre-optimisation values are in
`bench/bench-gpu-auto-after-*.md` (night 30.4, rain 28.8, zoom strategic 25.4 / detailed 26.3,
speed 5× 18.2 at 8 hires). Software rendering (`npm run bench:software`) was not run in this session.

**60 FPS is not reached** on this integrated GPU with a populated office.

## 6. Test results

| Suite | Result |
| --- | --- |
| Backend: `pip check` / Ruff / pytest | no broken requirements / clean / **158 passed**, coverage 83 % |
| Frontend: ESLint / TypeScript | 0 errors / clean |
| Vitest | **806 passed** in 87 files (baseline 556); coverage 76.4 % lines, 87.5 % branches, 67.6 % functions (thresholds 57/78 met; before 68.2 % / 84.5 %) |
| Production build | ok (main chunk 875 kB, 279 kB gzip) |
| Playwright e2e | **29 / 29 passed** (full run) + responsive matrix 3 / 3 (216 combinations) |
| Production (`test:production`) | **2 / 2 passed** (PWA offline shell, compiled animation contract) |
| Docker | `docker compose config` valid; image builds and container smoke test **not run**: the Docker engine on this machine did not respond (Docker Desktop service stopped) |

Responsive matrix: 1280×720 … 3840×2160 (12 sizes) × browser zoom 80–150 % × pt-BR/es/en — no sideways
scrolling, essential controls on screen, no overlay intersections; full HUD density asserted for CSS
widths ≥ 1180 px (below that, e.g. 1280 px at 125 %, the game is outside its desktop target).

## 7. Known limitations and real pending items

* 60 FPS not reached on the Intel UHD with a populated office (48–54 FPS); auto settles on Economy here,
  which hides face/clothing detail below 70 px person height.
* Final benchmark set incomplete (see §5); Docker builds not executed; software-rendering bench not run.
* Boardroom meetings are not yet choreographed (no walker band in the boardroom); east-wing draw order
  lets a seated NOC operator cover their own chair back.
* Rain falls over the skyline and street, not over the interior (readability).
* The main JS chunk grew to 875 kB; no further code splitting was done.
* Audio gains were not tuned by ear.
* Some stream-D glows still read the `--night` variable inside the foreground SVG (moving them to the
  glow layer would cut lighting-driven repaint further).

## 8. Evidence index (`visual-polish-and-living-office/`)

| What | Files |
| --- | --- |
| Office at the three camera levels | `evidence/01-office-operational.jpg`, `02-office-strategic.jpg`, `03-office-detailed.jpg` |
| Light phases and rain | `evidence/04-light-{dawn,noon,sunset,night,late-night}.jpg`, `05-rain.jpg`, `lighting-phases.jpg`, `rain-after.jpg` |
| East wing in use, reception and street | `evidence/06-east-wing-executive.jpg`, `07-east-wing-cafe.jpg`, `08-reception-and-street.jpg` |
| People close-up: walk, run, typing, talk, listen, coffee, sitting | `evidence/10-person-*.jpg`; frame sequences in `evidence/sequences/{walk,run,typing,talk,listen,coffee,sit-or-lounge,responder}-NN.jpg` |
| Crisis: alarm, responder, data center, war room, after | `evidence/20-…24-crisis-*.jpg` |
| Interface at 1280×720, 1920×1080, 2560×1440; character sheet; settings | `evidence/30-ui-*.jpg`, `31-character-sheet.jpg`, `32-settings-audio-camera.jpg` |
| Videos | `evidence/video-office-calm-and-cinematic.webm`, `video-people-close-up.webm`, `video-crisis.webm` |
| Art before/after | `characters-art-{before,after,after-cast}.jpg`, `anim-strip-*.jpg`, `interior-*-{before,after}.jpg`, `vehicles-{before,after}.jpg` |
| Behaviour timeline (10 simulated minutes) | `behaviour-timeline.txt` |
| Benchmarks | `bench/*.md`, `bench/*.json`, `bench/log-*.txt`, `bench/final-after-partial.txt` |

Captures were produced by `e2e/capture-evidence.spec.ts` and converted to JPEG (quality 86–88) to keep the
repository small. The 18 December refresh covers 91 JPEG files and three videos. The [official gallery](../../docs/screenshots/README.md) includes 32 in-game captures plus two hosted sign-in screens.

## 9. Reproducing

```bash
cd frontend
npm test && npm run test:coverage
npx playwright test                          # full browser suite (own disposable servers)
RESPONSIVE_MATRIX=full npx playwright test responsive-matrix
npm run test:production
CAPTURE_EVIDENCE=1 npx playwright test capture-evidence
npm run bench
```
