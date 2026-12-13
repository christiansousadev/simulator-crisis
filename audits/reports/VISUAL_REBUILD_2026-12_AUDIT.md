# Visual Rebuild Audit — December 2026

**Scope:** characters, animation, office architecture and furniture, camera, lighting, city,
interface, incident presentation, graphics settings and performance.
**Not changed:** simulation engine, REST/WebSocket API, persistence, saves and business rules
(the backend is byte-for-byte unchanged; 158 backend tests pass).
**Evidence folder:** [`visual-rebuild-2026-12/`](./visual-rebuild-2026-12/).
**Historical audits** (`VISUAL_OVERHAUL_AND_GRAPHICAL_AUDIT_REPORT.md`, `audits/2026-12-12/`) are kept
unchanged as a record.

## 1. Diagnosis before the rebuild

Measured on the previous commit (`f7615e0`) in a disposable session at 1600×1000:

| Problem | Evidence |
| --- | --- |
| People were ~20 SVG rectangles with `shapeRendering="crispEdges"`: cubic heads, rectangular torsos, hands as squares | `OfficeWorker.tsx` (old), `compare-02-closest-zoom.jpg` (left) |
| A person was ~22 px tall at the default zoom and ~55 px at the maximum zoom | `compare-01-default-view.jpg` (left) |
| Motion was CSS keyframes on fixed layers: no facing other than a mirror, no real knees, no weight | old `officeLife.css` worker block |
| The office was a dark slab floating over a flat silhouette city | `compare-01-default-view.jpg` (left) |
| Furniture: generic graphite blocks, racks ~3× a person's height, desks in a uniform grid | same |
| Walls 2.8 z (≈5 m) dwarfed everyone; a seated person could not reach the desk (seat 0.24, desk 0.31) | `officeGeometry.ts` (old) |
| Camera: fixed `CAMERA_MIN/MAX_SCALE` 0.75–2.0, viewBox sized for a smaller floor, no notion of framing | `cameraMath.ts` (old) |
| Incidents tinted the whole screen red | `AmbientLight.tsx` (old) |
| UI read as an enterprise dashboard (slate + cyan everywhere, monospace caps) | `docs/screenshots` (old) |

## 2. Architecture decisions

See [`docs/art-direction/GRAPHICS_ARCHITECTURE.md`](../../docs/art-direction/GRAPHICS_ARCHITECTURE.md)
(ADR with SVG vs Canvas vs PixiJS vs Phaser vs Three.js vs sprites vs 2D skeletal). Summary: keep SVG
(people must be painter-interleaved with chairs, desks and racks, and vector stays crisp at the new
close zoom), but replace the construction entirely with a **procedural 3D skeleton projected through
the office projection**, driven by **one shared animation clock**. A prototype was validated first in
the dev-only `/character-lab` page (Phase 2–3) before integrating into the game.

## 3. What was built

### Characters (`frontend/src/components/office/characters/`)
* Skeleton with FK spine/neck/head and two-bone IK arms and legs; tapered limb outlines, torso hull
  from four cross-sections, billboard head with a face window that turns under the hair.
* Deterministic modular appearance per id: height 0.9–1.1, four builds, eight skin tones, four face
  shapes, twelve hair styles, five facial-hair options, glasses, eight garment families by role
  (hoodie, tee, polo, shirt, blazer, jacket, sweater, cardigan), trousers, three shoe types, badge,
  lanyard, headset, watch, backpack, posture, tempo and habits.
* Animator with layered state machine (activity, locomotion, gestures, reactions, emotion), world-space
  foot locking (unit test asserts **zero sliding frames** and **no over-stretched leg**), IK-limited
  pelvis bob, anticipation and settle, angular-spring turns, seated typing on the actual keyboard
  position, mouse hand, monitor glances, rack inspection (lean / crouch / laptop), coffee brewing and
  sipping, talking, presenting, phone, startle, cheering, panic styles, tiredness and relief, blinks
  and facial expressions. See [`ANIMATION_SYSTEM.md`](../../docs/art-direction/ANIMATION_SYSTEM.md).

### Office, furniture and growth
* World scale contract (`officeGeometry.ts`, `ART_DIRECTION.md` §4): desk 0.42, seat 0.25, counter
  0.52, rack 1.25, door 1.2, walls 2.1.
* Rebuilt data center, engineering bay (desk benches + huddle space), boardroom, breakroom, reception,
  walls; new east wing (executive suite, NOC that grows from construction site to a full video wall
  with the monitoring upgrades, café lounge). Layered chairs so people sit *in* them.
* Visible growth: upgrades change chairs, espresso machines, operations wall and NOC; headcount adds
  plants, bean bags, arcade, trophies.

### Camera
* Strategic / operational / detailed framings computed from the viewport as on-screen person height;
  dynamic limits; follow mode (double-click a person); `Z`, `O`, `Home`, arrows; minimap with the east
  wing and live positions; optional glide to a new P1 when the camera has been idle for 8 s.

### Lighting, city and incidents
* Exterior plaza, streets, parking, trees, streetlights and traffic ground the building.
* Layered skyline with lit windows, expressway traffic, clouds and deterministic rain days.
* Seven lighting phases; daylight shafts that follow the sun; interior pools and window reflections
  at night.
* Emergency light pools around the affected rack scaled by severity (P1 strong pulse + beacon, P2
  amber pulse, P3/P4 subtle), gradual recovery; the full-screen red tint is gone.
* Crisis behaviour tied to real events: startle on the alarm's rising edge, a 2.6 s beat where the
  engineer stops typing and looks at the failing rack, responders run with a laptop to the rack,
  inspect it, cheer when the service is restored, then return to their desk.

### Interface
* Warm ink glass design system, restyled title, campaign, saves, HUD, dock, toasts, settings, pause,
  tutorial, debrief/victory/defeat; seeded character portraits; graphics quality selector.

## 4. Problems found during validation and fixed

| Found | Fix |
| --- | --- |
| Front arm slots were never rendered (one arm vanished when cheering) | `CharacterFigure` renders both slots |
| A planted foot could be left behind after a skipped lift-off (stretched leg) | stray-foot safety step + test |
| Emote balloons appeared at the feet (CSS animation overrode the SVG transform) | positioning and animation on separate groups |
| Approach path walked through the desk return / chair backrest | side approach + front-of-seat node, graph clearance test |
| Root rose onto the seat in one frame | seat-height changes animate over ≥ 480 ms |
| Neck drawn over long hair from behind | hair drawn after the neck |
| Thumb circle read as an eye at close zoom | mitten hand |
| Keyboard focus / `scrollIntoView` scrolled the clipped office container and misaligned scene and HUD | container scroll is locked |
| Topbar overflowed between 1400 and 2160 px | meter widths tuned; layout e2e green |
| Lighting variables published every frame while the clock runs (10 FPS) | publish rate per tier (see §5) |

## 5. Performance

Method: disposable backend, 4 engineers hired, 1600×1000, Chromium "new headless" **with the real
GPU** (Intel UHD Graphics, Direct3D 11 — a modest integrated GPU), two runs each, 8 s samples after
14 s of warm-up; "running" = simulation at 1×. Script: `bench.cjs` (see §8).

| Metric | Before (`f7615e0`) | After, tier **Auto** (default) | After, tier **High** forced |
| --- | --- | --- | --- |
| Idle FPS (avg) | 60.2 / 60.1 | 52.6 / 53.5 | 47.1 / 45.1 |
| Idle frame time p95 | 16.7 ms | 33.3 ms | 33.3 ms |
| Running FPS (avg) | 41.1 / 54.5 | **44.8 / 44.8** | 28.0 / 29.5 |
| Running frame time p95 / p99 | 49.8 / 83.1 ms ; 33.2 / 49.8 ms | 49.8 / 66.5 ms | 66.5 / 83.1 ms |
| JS heap (running) | 31–37 MB | 69–75 MB | 55–75 MB |
| Scene SVG nodes | ~3,400 | ~8,250 | ~8,350 |
| Active characters | 9 | 9 | 9 |
| Character animation JS per frame | n/a (CSS) | 1.8–2.4 ms for 11 clients | same |
| Title screen ready / office ready | 2.0–2.6 s / 4.0–4.9 s | 2.3 s / 4.7–5.0 s | 2.2–2.3 s / 4.6–4.8 s |
| Main JS chunk (gzip) | 482 kB (147 kB) | 645 kB (204 kB) | same |

Software rendering (SwiftShader, no GPU) for reference: before 29 FPS idle / 27 running; after
~22 / ~18 — CPU rasterization of a 2.4× richer scene is the limit there.

**Honest status of the 60 FPS goal:** not met on this integrated GPU. With the default Auto tier the
game holds ~53 FPS idle and ~45 FPS while the clock runs, comparable to or better than before while
the scene is ~2.4× richer and every person is fully articulated. Profiling showed the remaining cost
is GPU rasterization of SVG regions invalidated by (a) lighting variable changes while the in-game
clock runs and (b) looping LED/fan animations; character animation itself costs ~2 ms/frame.
Mitigations shipped: one shared animation clock with per-character rates, culling and LOD; stepped
LED animations; tier-gated decorative loops; lighting published at 4 Hz (High) to 1.4 Hz (Economy);
a static background SVG layer separated from the animated foreground; the Auto governor.

## 6. Tests

| Suite | Result |
| --- | --- |
| Frontend unit (vitest) | **556 passed** / 70 files (baseline 508); coverage 68.2 % lines, 84.5 % branches (CI thresholds 57/78 met) |
| New tests | `characters/characters.test.ts` (IK, no-slide foot locking, seated feet and hands, appearance determinism, zoom levels), ported rig tests in `workerRig.test.tsx`, `eastWing.test.tsx`, `exteriorGrounds.test.tsx`, `CharacterPortrait.test.tsx`, `SettingsModal.test.tsx` |
| Updated tests | tests that asserted the old rectangle rig (`.ol-leg-l`, `--step`, CSS cue classes) now assert behaviour (articulated paths, gait state, reactions); no legitimate coverage removed |
| TypeScript / ESLint | clean (`tsc --noEmit`, `eslint .`) |
| Production build | ok |
| Backend (pytest) / Ruff | **158 passed**, 82.6 % coverage / clean |
| Browser e2e (Playwright) | see §6.1 |

### 6.1 Browser suites (Playwright, disposable backend)

| Run | Result |
| --- | --- |
| First full run after integration | 21 / 25 passed. Failures: topbar overflow at 1400–2160 px (3 specs) and the walker spec still reading the old rig markup. Both fixed. |
| Targeted re-runs after the fixes | `layout-evolution` 12 / 12, `wandering-employee-moves` 1 / 1, `capture-screenshots` 2 / 2 (en + pt-BR; this run regenerated `docs/screenshots`). |
| Final full run | 23 / 25 passed while the machine was under memory pressure. `wheel-zoom` failed with "Target crashed" when opening the page (browser killed for memory); `capture-screenshots` pt-BR timed out waiting for log-triage lines. Both specs passed in the earlier runs. |
| `npm run test:production` (PWA offline) | **Not completed**: the process was stopped by the host for low memory before it finished. |
| Docker image smoke test | **Not run** (CI-only step; not executed on this machine). |

To re-check on a machine with free memory: `cd frontend && npx playwright test && npm run test:production`.

## 7. Known limitations

* 60 FPS is not reached on integrated GPUs with the High tier while the clock runs (see §5).
* People only walk the waypoint graph; the east wing has no walkers yet (rooms are populated by props).
* The NOC console monitors are boxes placed on an arc rather than a curved model.
* Rack status text is tiny at the operational zoom; the status strip carries the signal.
* Rain is drawn over the backdrop and streets, not over the interior (readability).
* Cars are simple stylised boxes.
* Faces are billboarded: very steep pitch is approximated.

## 8. Reproducing

* Character lab: `npm run dev`, open `/character-lab` (dev only; never bundled in production).
* Benchmarks and captures: Playwright scripts (`bench.cjs`, `final.cjs`) used during the audit drive
  a disposable backend (`backend/e2e_server.py <port>`) and Vite; they reset the session through the
  public API, hire engineers, inject chaos through a custom scenario and read
  `window.__IZ_FRAME_STATS__`.

## 9. Opportunities

* Composite the global day/night tint and the emissive layer as separate compositor layers so a
  lighting change costs no rasterization (removes the main remaining cost).
* PixiJS layer per painter band if the cast grows beyond ~40 on-screen people.
* Walkers and routines in the east wing (executives in their office, operators at the NOC console).
* Audio cues per severity tied to the new localized lights.
