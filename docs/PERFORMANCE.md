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

Same machine, 1600×1000, fixed low tier, production builds. Ten runs per side, alternating the two
builds. Values are medians. [Raw results](../audits/reports/professional-menu-redesign/bench/).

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

The title does about 45% more script and style work per second. It frames the office closer and gives an
empty company a day team, where the baseline showed empty desks. A first version cost twice as much
script and dropped frames. On the low and medium tiers, people who stand or sit still on the title now
update at half their usual rate and those out of view at 2 Hz. Walkers keep the full rate.

The catalog holds more drawing and memory and still does less work, because the office behind a
full-screen menu stops. `useSceneCover` pauses its characters and CSS loops, only the visible catalog
scene is mounted, and that scene is lit after the office has gone dark.

Office scenarios in the same session (low tier, medians of three runs, before → after): `staff-8`
24.3 → 25.4 FPS, `staff-max` 20.9 → 22.5, `support-desk-5x` 37.2 → 32.6. Alternating the two builds,
two runs at a time, gave 35.8 and 31.6 before and 32.6 and 34.7 after for `support-desk-5x`, so that
difference is within the variation between runs. Both builds are far below the December 22 figures.
Other software was running during this session, so compare these numbers only with each other.

## How to measure (reproducible)

```bash
cd frontend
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
`audits/reports/visual-polish-and-living-office/bench/`.

| Metric | Source |
| --- | --- |
| FPS avg / min, median, p95, p99 frame time | rAF loop in the page during the sample |
| Character update rate (mean / min), walker update rate, animation JS ms per frame, budget deferrals | `window.__IZ_FRAME_STATS__`, `window.__IZ_ACTORS__` |
| Script / style recalc / layout ms per second | Chrome DevTools Protocol `Performance.getMetrics` |
| JS heap, scene SVG nodes, people on screen, camera level, tier | page |
| Title ready / office ready | navigation timing |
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
