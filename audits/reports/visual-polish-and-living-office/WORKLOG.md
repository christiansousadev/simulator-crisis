# Living Office & Professional Polish — working log / checklist

Branch: `feature/living-office-and-professional-polish` (from `f06ab9e`). **No push.**
This file is the persistent checklist for the evolution (survives context compaction).

## Ownership map (parallel workstreams — do not edit files owned by another stream)

| Stream | Owner | Files (exclusive) |
| --- | --- | --- |
| Core fixes, camera, overlay layout, HUD meters, perf, benchmarks, tests, docs | lead | `animationClock.ts`, `alarmNotice.ts`, `cameraController.ts`, `cameraMath.ts`, `cameraBus.ts`, `IsometricOffice.tsx`, `NodeInspector.tsx`, `TacticalMiniMap.tsx`, `common/ErrorBudgetMeter.tsx`, `common/MeterShell.tsx`, `common/CreditCounter.tsx`, `layout/Topbar.tsx`, `store/useGraphicsStore.ts`, `e2e/*`, `production/*`, `scripts/bench*`, docs |
| A. Character art | agent | `characters/renderFigure.ts`, `characters/CharacterFigure.tsx`, `characters/appearance.ts`, `characters/characters.css`, new `characters/shapes*.ts`, `common/CharacterPortrait.tsx` |
| B. Animation | agent | `characters/animator.ts`, `characters/rig.ts`, `workerRig.ts`, `characters/characters.test.ts`, `workerRig.test.tsx` |
| C. Behaviour / living office | agent | `rosterStage.ts`, `rosterPlan.ts`, `waypointGraph.ts`, `RosterDirector.tsx`, `RosterWalkers.tsx`, `WanderingEmployee.tsx`, `PathfindingEmployee.tsx`, `engineerMood.ts`, new `behaviour/` folder, `OfficeWorker.tsx` (props only) |
| D. Interior art | agent | room components (`ServerRoom`, `ServerRack`, `EngineerDesk`, `EngineeringFloor`, `BoardRoom`, `BreakRoom`, `ExecutiveSuite`, `NocRoom`, `CafeLounge`, `ReceptionLobby`, `HuddleSpace`, `PerimeterWalls`, `GlassWall`, `OfficeProps`, `FloorDecals`, `OperationsWall`, `InstalledHardware`, `CableTray`, `IsoBox`), `officeLife.css` |
| E. City, vehicles, lighting, weather | agent | `ExteriorGrounds.tsx`, `SkylineBackdrop.tsx`, `SkyLayers.tsx`, `lighting.ts`, `AmbientLight.tsx`, `LightingDriver.tsx`, `scene.css` |
| F. Audio | agent | `utils/audioEngine.ts`, `utils/musicEngine.ts`, `utils/sound.ts`, `utils/ambientEngine.ts`, `hooks/useGameAudio.ts`, new `store/useAudioStore.ts`, audio section of `SettingsModal.tsx` |
| G. UI screens | agent | `modals/*` (except SettingsModal audio section), `dock/*`, new employee sheet, `flow/*`, `index.css`, `game.css` |

Layout constants of rooms (`EXEC_LAYOUT`, `NOC_LAYOUT`, `CAFE_LAYOUT`, `officeGeometry.ts`) are shared
read-only contracts: only stream C may add interaction points to `officeGeometry.ts`.

## Checklist

### Phase 02 — technical defects
- [x] 4.2 `noticing` stuck after short incidents → `alarmNotice.ts` + 13 regression tests (2 fail on old code)
- [x] 4.3 clock residual accumulator, jitter tolerance, hitch recovery, measured per-character Hz, root interpolation for far characters (46 tests, 7 displays × 6 rates)
- [x] 4.1 production spec uses stable animation contract (`actorRegistry` probe + `window.__IZ_ACTORS__`, `e2e/animationContract.ts`) — production run still pending (Phase 18)
- [x] 4.4 camera: notify() in publish(), markManual() for every input kind, framing history (Backspace), sectors (Shift+1..8), cinematic tour (V), P1 auto-focus pref (`useCameraPrefsStore`), `window.__IZ_CAMERA__`; 23 unit tests + e2e indicator test (green)
- [x] 4.5 meters intrinsic (MeterShell w-max, shared bar/badge slot, labels wrap instead of widening); `e2e/layoutProbe.ts` inner-element probe; layout-evolution pt/en/es + freeze state (re-run pending after label wrap)
- [x] 4.6 `office/hud/SceneHud.tsx` grid regions + `CameraToolbar.tsx`; overlays de-absolutized; `e2e/hud-overlap.spec.ts` green pt/es × 5 sizes

### Phases 04–16 (streams A–G)
- [x] A character art — done (shapes.ts, shapesHair.ts, +12% nodes, portraitLook; roles technician/barista)
- [x] B animation — done (animator rewrite, 8 new activities, anim.props getter, +9% µs/update)
- [x] C behaviour — done (behaviour/ LifeSim, reservations, crisis tracker, ambient cast ≤8, east band mounted). Gaps: no boardroom meetings; east-wing draw order (NOC operator over chair back)
- [x] D interior — done (+6.3% nodes). TODO lead: mount `<InteriorFloorDetail/>` after `<ParquetFloor/>` in StaticFloor; glass-wall `sign` props (x=9.2 engineering, x=6.9 boardroom); consider dimming old floor signs
- [ ] E city/lighting — running
- [x] F audio — done (6 buses, useAudioStore, sfx.emit API, AudioSettingsSection). TODO: wire sfx.emit footsteps/door/chair/coffee/typing (stream C or lead)
- [x] G UI — done (EngineerSheet, disabled reasons, contrast). TODO lead: browser-check sheet at 1280/1600 pt/es; it may use removed `portraitTraits` → check
- [x] lead: camera section in SettingsModal + test; ANIMATION_SYSTEM.md + GRAPHICS_ARCHITECTURE.md updated; interior plaques/InteriorFloorDetail mounted; BreakRoom sofa sink fixed; foley (footstep/chair/typing) wired in OfficeWorker; governor hysteresis (dwell 8 s, no climb back 90 s) + tests; medium nearHz 60
- Backend: pip check ok, ruff ok, pytest 158 passed, coverage 83 % (2026-12-14)
- Docker: `docker compose config` ok; engine not responding (Docker Desktop service stopped) — retry in Phase 18
### Phase 17 — perf + benchmarks
- [x] `frontend/scripts/bench/run-bench.mjs` (`npm run bench`, `npm run bench:software`), 16 scenarios, CDP metrics, renderer string; needs lighting hook from E (`window.__IZ_LIGHTING__`)
- [x] bottleneck found (characters: 25 → 55 FPS when frozen); idle rates, update budget, composited people, rounding, governor fixes → 8 hires 22.8 → 48.2 FPS, max 12.5 → 38.8
- [ ] full after-run + f06ab9e baseline with the new script: stopped by the host for low memory (partial results kept); do not restart unasked
### Phase 18 — full test matrix
- [x] ESLint 0 errors, tsc clean, Vitest 806/806 (coverage 76.4 % lines, 87.5 % branches), build ok
- [x] Playwright 29/29, responsive matrix 216 combos, production 2/2
- [x] backend pip check / ruff / pytest 158 (83 %)
- [ ] Docker image builds: engine not responding
### Phase 19 — captures
- [x] evidence/ (images, sequences, 3 videos), official screenshots regenerated (32)
- [x] fixes found in captures: truncated DEFCON/freeze labels, duplicate toasts, roster card names, CAB values
### Phase 20 — audit + docs
- [x] VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md, PERFORMANCE.md, TESTING.md, AUDIO.md, BEHAVIOUR_SYSTEM.md, ANIMATION_SYSTEM.md, GRAPHICS_ARCHITECTURE.md, ARCHITECTURE.md, README (en/pt-BR), CHANGELOG

## Notes
