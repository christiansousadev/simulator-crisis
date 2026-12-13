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

## 6. Performance model

* One shared rAF; characters off screen update at 5 Hz, small on-screen characters at the tier's
  `farHz`, close ones at `nearHz` (frame-rate independent thanks to delta time).
* Level of detail: below the tier's `detailMinPx` faces reduce to eyes, clothing details hide.
* The scene pauses CSS loops when the tab is hidden or the scene is off screen (`office-paused`).
* Graphics tiers (`useGraphicsStore`): `low` (Economy), `medium`, `high`, `ultra`, and `auto`, which
  steps down after ~2.5 s of frames slower than 26 ms and back up after ~12 s under 13 ms (never
  into `ultra` by itself).
* Measured numbers are in the visual audit (`audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md`).
