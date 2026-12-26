# Graphics Architecture — Decision Record (ADR-IZ-GFX-01)

**Status:** accepted and implemented (December 2026 visual rebuild)
**Scope:** the office scene, its characters, camera, lighting and the graphics quality settings.
**Unchanged:** simulation engine, REST/WebSocket API, persistence, saves and business rules.

## 1. Problem

The previous office drew every person as ~20 SVG `<rect>`s with `shapeRendering="crispEdges"`
(a cubic head, a rectangular torso), animated with CSS keyframes. On a 1600×1000 window a person
was about 20 px tall at the default zoom and 55 px at maximum zoom. The scene could not express
joints, weight, facing or emotion, and the camera could not get close enough to see any of it.

## 2. Options evaluated

| Option | Visual quality | Natural animation | Depth interleaving with the existing scene | Effort / risk | Bundle | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **Enhanced vector SVG + procedural 3D skeleton** (chosen) | High, resolution-independent at every zoom level | Full: IK, foot locking, blending, any facing angle | Native: a person is an SVG group inside the same painter order as desks, chairs and racks | Incremental, keeps ~60 scene components and their tests | +0 deps | ✅ |
| Canvas 2D for characters only | High | Same rig possible | Breaks: people would be drawn above or below the whole SVG, never *between* a desk and its chair | Medium | +0 | ❌ depth |
| PixiJS (WebGL) for the whole scene | Very high, filters, batching | Same rig possible | Requires porting every scene component (≈10k lines) and every DOM-based interaction (hover, a11y titles, radial menus, tests) | Very high | +~450 kB | ❌ cost/benefit now |
| Phaser | High | Sprite/skeletal | Same as Pixi plus a second game loop and scene model alongside React | Very high | +~1 MB | ❌ |
| Three.js / React Three Fiber, stylised 3D | Very high | Skeletal (glTF) | Full rewrite of the scene and art pipeline; 3D assets would have to be authored | Extreme | +~600 kB + assets | ❌ for this iteration |
| Pre-rendered sprite sheets | High per frame | Limited to authored angles/clips; no IK; 8 directions × N clips × variants explodes in size | Fine | Needs an art pipeline we do not have | MBs of PNG | ❌ |
| 2D skeletal (Spine/DragonBones-style) | High | Good but fixed 2D facing (mirrored), runtime licence for Spine | Fine | Medium, needs an editor pipeline | +runtime | ❌ |

**Why SVG still wins here.** The office is a painter-ordered SVG with hundreds of interactive,
accessible, test-covered objects. Characters must sit *in* chairs (seat behind, backrest in front),
pass *behind* desks and *in front of* racks. Only a renderer that shares that painter order can do
that without rewriting the world. The quality gap was never SVG itself — it was the rectangle
construction and the lack of a rig. Vector paths with gradients render crisply at the new close
"detailed" zoom where bitmap sprites would blur.

**When to revisit:** above ~40 simultaneous on-screen characters, or if the scene moves to real
3D lighting, a PixiJS layer per painter band is the natural next step; the rig (`characters/rig.ts`)
is renderer-agnostic and would be reused unchanged.

## 3. Layers and responsibilities

```
simulation state (backend, WebSocket)          authoritative, never written by the scene
  └─ useGameStore (telemetry)                   React state, structurally shared per tick
       └─ scene components                      derive *inputs*: where a person should be, mood,
          (PathfindingEmployee, BoardRoom, ...)   activity, props held — from telemetry only
            └─ OfficeWorker                     adapter: props -> AnimInputs, registers with clock
                 ├─ characters/appearance.ts    deterministic look per id (modular wardrobe)
                 ├─ characters/animator.ts      visual state machine + locomotion + gestures + face
                 ├─ characters/rig.ts           pure math: skeleton, IK, projection, path builders
                 ├─ characters/renderFigure.ts  per-frame attribute painter (no React)
                 └─ characters/CharacterFigure  static SVG structure (rendered once per look)
       characters/animationClock.ts             ONE requestAnimationFrame for all characters,
                                                delta time, per-client rate, auto quality governor
       cameraController.ts / cameraMath.ts      camera state, input, zoom levels, follow, limits
       cameraBus.ts                             camera snapshot for minimap/culling (no renders)
       characters/actorRegistry.ts              live position getters (follow, minimap people)
       lighting.ts / lightingBus.ts             time-of-day + DEFCON targets as CSS variables
       store/useGraphicsStore.ts                graphics tier (auto/low/medium/high/ultra)
```

* **Simulation vs visual state:** the animator only *interprets* inputs. A person reaches a rack
  because the roster planner (from telemetry) sent them there; an animation never resolves,
  acknowledges or predicts an incident.
* **No React per frame:** React renders a person when their inputs change. Every frame the clock
  calls the animator and the painter, which write attributes directly to cached elements.

## 4. Projection and scale

The rig lives in body-local space (forward, right, up) and is projected with exactly the office
projection (`isoMath.project`): one grid tile = 41 rig units horizontally, one rig unit = one
screen unit vertically. A foot planted at a world grid point therefore stays on that floor point
on screen. World scale constants are in `officeGeometry.ts` (see `ART_DIRECTION.md` §4).

## 5. Camera

Zoom is expressed as **on-screen character height**, not as a raw scale:

| Level | Target (1600×1000 window, ~770 px scene) | Formula |
| --- | --- | --- |
| Strategic | whole floor plan fits | `fitRectScale(OFFICE_RECT)` |
| Operational (default) | ≈ 65 px per person | `clamp(sceneHeight × 0.084, 52, 88)` px |
| Detailed | ≈ 112 px per person | `clamp(sceneHeight × 0.146, 90, 150)` px |

Limits are recomputed on every resize (`setScaleLimits`). Controls: wheel/pinch zoom toward the
cursor, drag with inertia and rubber-band bounds, arrows, `Z` cycles levels, `O` frames the office,
`Home` returns to the opening framing, double-click a person to follow them (`F` or any manual
input stops following), minimap click/drag, focus buttons for services, "center on crisis", and an
optional contextual glide to a new P1 when the player has not touched the camera for 8 s.

### 5.1 Camera state, player priority and the HUD (Dec 2026 polish)

* The level indicator is derived on **every** published camera change (`publish()` → `notify()`):
  animated glides, snaps, reduced motion, pinch, drag and resizes. Before, it only updated when an
  animated glide settled, so under reduced motion it stayed on "operational" while the framing changed.
* `markManual(reason)` records every player input — wheel, drag, keys, HUD buttons, minimap, selecting a
  person or a rack, framing commands, touch — and ends the cinematic tour. Game-issued moves (the P1
  glide, the tour) pass `{ auto: true }` and never count as input. The contextual P1 glide waits for 8 s
  of camera idleness and can be switched off in Settings → Camera (`useCameraPrefsStore`).
* Framing history: jumps (focus rack, centre on crisis, sector, locate, follow, frame office) remember
  the previous framing; **Backspace** or the ↶ button returns to it. **Shift+1…8** jump to sectors.
* **Cinematic tour** (🎬 button or **V**): only when the player starts it; glides slowly between people at
  work and rooms (data center, NOC, engineering, café, executive suite). Any manual input ends it; a new
  P1 ends it and takes the camera to the crisis (when the P1 glide is enabled).
* Follow: double-click a person or use "Follow" on their character sheet; the chip names the person the
  camera really follows (`getFollowId()`); `requestLocateActor` centres once without following.
* `window.__IZ_CAMERA__()` exposes a read-only snapshot (level, indicator, following, idle ms, last input).
* Overlays over the scene live in `office/hud/SceneHud.tsx`: a three-column grid with reserved regions
  (left: camera toolbar → inspector → hint; centre: emergency banner, follow / cinematic chips; right:
  objectives → alerts → minimap). Overlays flow inside their own region. The server room has five
  fixed racks. `e2e/hud-overlap.spec.ts` checks overlay intersections and verifies that pressing
  B leaves the room unchanged.

## 6. Performance model

Measured bottleneck (Dec 2026 polish, `npm run bench`, Intel UHD iGPU): with the living office
(~20 people for 8 hires) the scene ran at ~23 FPS; suspending only the character updates brought it to
~55 FPS, while traffic, lighting and CSS loops cost almost nothing. Each character update writes ~70
path geometries, which costs JS, style recalculation and re-raster of the tiles under the person. The
measures below attack exactly that:

* **One shared rAF** with a residual-accumulator cadence (see `ANIMATION_SYSTEM.md` §4b).
* **Rates per situation:** off screen 5 Hz; walking/running at the tier's `nearHz` (close) or `farHz`
  (small on screen); standing or sitting still at `idleHz` (far ones at half of it). Far characters
  slide their root every frame between updates (`rootAt`).
* **Per-frame update budget** (`updatesPerFrame`): when more characters are due than the budget, the
  most overdue go first, moving people with a 40 ms head start; the others slide their root and are
  first on the next frame. This bounds JS, style and repaint work per frame and keeps it fair.
* **Each person is its own composited layer** (`.cf-person { will-change: transform }`): a person's
  per-frame path changes re-raster only that layer instead of every floor/furniture tile under it.
* **Path coordinates are rounded to 0.1 unit**, so a still body often produces the same string twice and
  the attribute write is skipped (`setAttr` compares first).
* **Level of detail:** below `detailMinPx` faces reduce to eyes and clothing details hide (and are not
  computed); the fine layer (sclera, lids, strands, folds) only exists from ~88 px.
* **Ambient cast by tier** (`ambientPeople`): visitors, café patrons, executives and operators are
  capped per tier; staff are never affected.
* **Lighting as opacity-only overlays** (`lightLayers.tsx`): the day/night shade and the emissive lights
  are separate composited SVG layers whose channels change by opacity; the static background, the
  city and the street layer read no lighting variables. Traffic runs on one throttled rAF in its own
  sparse street layer and sleeps under `.office-paused`.
* The scene pauses CSS loops when the tab is hidden or the scene is off screen (`office-paused`).

| Tier | nearHz | farHz | idleHz | updates / frame | detailMinPx | ambient people | traffic | weather |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `low` (Economy) | 30 | 12 | 12 | 5 | 70 | 3 | off | off |
| `medium` | 60 | 24 | 20 | 8 | 48 | 5 | on | off |
| `high` | 60 | 30 | 24 | 12 | 34 | 8 | on | on |
| `ultra` | 120 | 60 | 60 | 64 | 0 | 8 | on | on |

**Auto** starts at `high`, ignores the first 4 s after the office opens (asset decode, first layout),
steps down after ~2.5 s of frames slower than 26 ms, steps up after ~12 s of frames that keep up
with the display (< 18 ms; the previous < 13 ms threshold could never be met on a 60 Hz screen, so
the tier never came back up), waits 8 s between changes, never climbs back into a tier it dropped in
the last 90 s and never climbs into `ultra` by itself.

Benchmarks: `npm run bench` (see `docs/PERFORMANCE.md`). Measured numbers are in
`audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md`.
