# Performance — measuring and tuning the office

## December 22, 2026 comparison

The [Q01 comparison](../audits/reports/implementacoes/Q01/README.md#desempenho-do-escritório)
uses the same instrument and fixed low tier on both builds. The [current results](../audits/reports/implementacoes/Q01/evidencias/bench-current.md)
show median averages of 47.4 FPS with 18 people, 37.7 with 50 and 57.0 at the Help Desk at 5×.
At maximum staffing, the median per-character update rate was 3.6 Hz and the frame budget
deferred at least one pose on every frame. Position interpolation continues between pose updates.
The median heap reading rose from 31.6 MB to 54.2 MB for that scenario. Each sample ran in a new
browser context, so the measurements do not establish whether memory accumulates over a long session.

## December 23, 2026: the redesigned menus

The original report describes ten alternating runs per build on one machine at 1600×1000, fixed low
tier, production builds. The table uses the medians of the ten raw rows in each file
([before, 45d9e11](../audits/reports/professional-menu-redesign/bench/menu-before.json)
and [after](../audits/reports/professional-menu-redesign/bench/menu-after.json)).
The original menu collector and the exact build ID for the second file were not archived.
These numbers describe that session. The new menu scenarios below define their own timing boundaries.

| Measure | Before | After |
| --- | --- | --- |
| Title: average FPS | 59.9 | 59.5 |
| Title: frame time p95 / p99 | 16.8 / 16.8 ms | 16.8 / 16.8 ms |
| Title ready | 1154 ms | 916 ms |
| Title: script / style time per second | 90.2 / 64.5 ms | 131.4 / 94.9 ms |
| Title: scene SVG nodes | 9,079 | 10,699 |
| Title: React commits per second | 5.5 | 8.2 |
| Title: JS heap | 15.7 MB | 21.0 MB |
| Catalog opens (first click, includes starting the audio) | 367 ms | 336 ms |
| Catalog: average FPS, p99 | 58.4, 33.4 ms | 60, 16.8 ms |
| Catalog: running animations | 16 | 4 |
| Catalog: script / style time per second | 81.9 / 56.3 ms | 51.3 / 33.3 ms |
| Catalog: scene SVG nodes | 9,150 | 12,038 |
| Catalog: React commits per second | 2.9 | 4.2 |
| Catalog: JS heap | 23.4 MB | 28.9 MB |

The title used 45.6% more script time and 47.2% more style time per second. It frames the office closer and gives an
empty company a day team, where the baseline showed empty desks. A first version cost twice as much
script and dropped frames. On the low and medium tiers, people who stand or sit still on the title now
update at half their usual rate and those out of view at 2 Hz. Walkers keep the full rate.

The catalog used more heap and less script time. The office stays mounted behind the full-screen menu.
`useSceneCover` pauses office character painting and CSS loops while the selected scene is visible.
Heap readings are snapshots. Long-session memory growth and lower-end devices need separate tests.

Office scenarios in the same session (low tier, medians of three runs, before → after): `staff-8`
24.3 → 25.4 FPS, `staff-max` 20.9 → 22.5, `support-desk-5x` 37.2 → 32.6.

The archived benchmark selected the upper middle value for even samples, which gave the larger
FPS value in each two-run batch. The table recomputes the alternating Help Desk batches from
`results[].fpsAvg` in the [original JSON files](../audits/reports/professional-menu-redesign/bench/).
The archived summaries remain unchanged.

| Help Desk at 5× | Before, raw FPS | Median | After, raw FPS | Median |
| --- | --- | ---: | --- | ---: |
| First pair (b1, a1) | 35.8, 34.3 | 35.05 | 32.6, 31.2 | 31.90 |
| Second pair (b2, a2) | 29.3, 31.6 | 30.45 | 34.7, 33.2 | 33.95 |
| All four per build | | 32.95 | | 32.90 |

The second comparison did not reproduce the drop seen in the first three runs. With this sample
size and other software running on the machine, the effect on gameplay remains uncertain.
The December 22 measurements came from a different session.

## December 26, 2026 follow-up

After the hosted session check, the game requests the controls and the office renderer in parallel.
The title renders once both are available. The spectator dashboard at `/live-ops` loads its own view
without requesting the office renderer. The PWA still precaches the built scripts and styles for
all routes. Compare the sum of the scripts requested by each route separately from the size of
the largest file. A smaller largest file alone says little about cold-start time. With the same
Vite settings the largest minified script went from 710.26 kB to 403.60 kB. The office module
accounts for another 244.89 kB. The title no longer eagerly evaluates the incident viewer,
triage tool, scenario editor, replay and post-match report modules. Entering the office warms
the time-sensitive incident viewer and triage tool.

Office workers now skip redundant root transforms and state attribute writes. Pose updates, walking
rates and camera movement retain the existing timing. To assess the impact, compare `animCostMs`,
`scriptMsPerS` and `styleMsPerS` with `frameP95Ms`, `deferredFrames` and FPS using the same tier.
A single smoke run checks the collector. Use repeated runs for performance claims.

### Local menu measurements

Both builds used the same collector on December 26. Three runs per scene, fixed low tier,
1600 × 1000, four seconds of warm-up and a five-second sample per run. The
[baseline data](../audits/reports/visual-polish-and-living-office/bench/bench-gpu-low-menus-before-caaf28e-2026-12-26T12-06-56-795Z.json)
use the frontend from `caaf28e`. The
[follow-up data](../audits/reports/visual-polish-and-living-office/bench/bench-gpu-low-menus-after-2026-12-26T12-08-11-521Z.json)
use the revised frontend. The backend, dependencies and test machine were the same.

| Median | Title before | Title after | Catalog before | Catalog after |
| --- | ---: | ---: | ---: | ---: |
| Frame rate, FPS | 60.0 | 59.4 | 60.1 | 60.1 |
| p95 frame time, ms | 16.8 | 16.8 | 16.7 | 16.7 |
| Script time, ms/s | 123.4 | 105.3 | 44.1 | 47.5 |
| Style time, ms/s | 97.8 | 83.5 | 28.5 | 29.6 |
| JS heap at sample end, MB | 24.8 | 28.0 | 23.4 | 31.6 |
| Time to title or catalog, ms | 556 | 804 | 1,361 | 1,295 |

The median script cost fell on the title. The title took longer to appear and the sampled
heap was higher on both screens. The builds ran in successive batches. A single baseline
title run dropped to 44.9 FPS, the number of people varied and heap readings were taken
without forcing garbage collection. This small sample cannot establish a general speedup or
retained memory growth. Catalog timing includes the illustrated scene, so it is not directly
comparable with the December 23 click timing.

## How to measure (reproducible)

```bash
cd frontend
npm test -- scripts/bench/median.test.mjs        # deterministic checks using the four-run data above
npm run bench -- --scenarios title,catalog --runs 10 --warmup 8 --sample 8 --tier low
npm run bench                                    # every scenario, 2 runs, real GPU, auto tier, 1600×1000
npm run bench -- --scenarios staff-8,staff-max --runs 3
npm run bench -- --scenarios staff-8,staff-max,support-desk-5x --runs 5 --warmup 8 --sample 8 --tier low
npm run bench -- --tier low                      # force a tier (auto | low | medium | high | ultra)
npm run bench -- --size 1920x1080
npm run bench:software                           # SwiftShader: CPU rasterization, no GPU
npm run bench -- --scenarios staff-8 --runs 1 --profile   # + top CPU self-time functions (unminified build)
npm run bench -- --url http://127.0.0.1:5173 --api http://127.0.0.1:8000   # against servers you started
```

`scripts/bench/run-bench.mjs` starts its own disposable backend (`backend/e2e_server.py`, temporary SQLite)
and a production build in a temporary folder on random ports. Each run uses a fresh browser context,
stages the company through the public API, opens the office and samples for 8 seconds after warming up.
The default warm-up is 25 seconds to let the adaptive tier settle. The Q01 comparison fixes the tier
and uses an 8-second warm-up. A support tick takes 6 seconds at normal speed and 1.2 seconds at 5×.
For comparable results, specify both `--warmup` and `--tier`. The script writes JSON and Markdown to
`audits/reports/visual-polish-and-living-office/bench/`. A failed run is recorded and causes a
nonzero exit status. Each summary metric uses finite values from successful runs. For even counts the
median averages the two central values, both for frame times and across runs.

The `title` and `catalog` scenarios start with a paused company and zero hires. Each gets a fresh
browser context. Title time runs from navigation to visibility of the primary button. Catalog time
starts immediately before the first click on New Game, including Playwright action checks and audio
startup, and ends when the Help Desk option and the scene SVG are both visible. The FPS and CPU
sample starts after the configured warm-up on that screen. SVG counts include the mounted office
and any menu scene. The visible person count excludes people under a fully opaque menu but does
not account for partial obstruction by the title wall. Use the same collector on both builds.

| Metric | Source |
| --- | --- |
| FPS avg / min, median, p95, p99 frame time | rAF loop in the page during the sample |
| Character update rate (mean / min), walker update rate, animation JS ms per frame, budget deferrals | `window.__IZ_FRAME_STATS__`, `window.__IZ_ACTORS__` |
| Script / style recalc / layout ms per second | Chrome DevTools Protocol `Performance.getMetrics` |
| JS heap, scene SVG nodes, people on screen, camera level, tier | page |
| Title ready / office ready / catalog ready | Playwright wall-clock measurements |
| Renderer | WebGL `UNMASKED_RENDERER_WEBGL` (GPU and software results are never mixed) |

Scenarios: `initial`, `idle-staff-4` (paused), `staff-4`, `staff-8`, `staff-max` (hire until the company
cannot, capped at 40), `incidents` (chaos on every service), `upgrades` (everything purchasable),
`day`, `night`, `rain` (lighting override), `zoom-strategic|operational|detailed`, `speed-1x|2x|5x`,
and two diagnostic ones: `staff-8-frozen-characters` (character updates suspended) and
`staff-8-static-scene` (characters, traffic and CSS loops paused).

The `support-desk` and `support-desk-5x` scenarios stage the same two tickets on seed 101 at Chaos
difficulty. The shift starts once the briefing opens. Each run checks the commands, speed and active
shift at the end of the sample. Check the successful run count and `staged.endTick` before comparing
results. The deferred frame count covers the sampling interval only. It counts frames in which at least
one character update was deferred. A missing or reset counter yields `null`.

## Graphics tiers

See `docs/art-direction/GRAPHICS_ARCHITECTURE.md` §6 for the full table. In short: **Economy** (`low`) keeps
every person, motion, interaction, equipment state and incident cue, and reduces first the decorative
cost — face/clothing detail below 70 px, ambient extras (3), traffic and weather, character update rates
and the per-frame update budget. **Auto** watches real frame times and moves one tier at a time with
hysteresis (no flip-flopping).

## Results (Intel UHD Graphics, Direct3D 11, Chromium headless with GPU, 1600×1000)

Bottleneck found by measurement: character updates. With 8 hires (~20 people with the new ambient cast)
the office ran at **25 FPS; suspending only the character updates gave 55 FPS**; also pausing traffic,
lighting and CSS loops changed nothing (55). Each update rewrote ~70 path geometries: JS, style
recalculation and re-raster of the tiles under the person.

| Scenario (auto tier) | Before optimisation | After optimisation |
| --- | --- | --- |
| initial (8 people) | 45.0 | **53.6** |
| idle, 4 hires (paused clock) | 28.5 | **47.0** |
| 4 hires, running | 29.2 | **52.0** |
| 8 hires, running (~20 people) | 22.8 | **48.2** (p95 33–50 ms) |
| max company (40 hires, ~50 people) | 12.5 | **38.8** |

Fixed tiers, 8 hires: Economy 51.9 FPS, Medium 33.1 FPS; max company: Economy 39.7, Medium 24.6 — so on
this GPU auto settles on Economy. Full tables, logs, the CPU profile and every intermediate step are in
`audits/reports/visual-polish-and-living-office/bench/` and the audit.

**60 FPS is not reached** on this integrated GPU with a populated office: the best measured averages are
~54 FPS (8 people) and ~48–52 FPS (14–20 people). The previous release (f06ab9e) measured ~53 FPS idle and
~45 FPS running with 9 people (different script, same machine and resolution).
