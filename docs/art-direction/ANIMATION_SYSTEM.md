# Character Animation System

Source: `frontend/src/components/office/characters/`. Tests: `characters/characters.test.ts`,
`workerRig.test.tsx`, `ambientLife.test.tsx`, `officeScene.test.tsx`.

## 1. Skeleton

Joints (body-local, units = SVG user units, a 1.72 m adult = 54 units):

```
pelvis ─ spine (two segments, curved) ─ chest ─ neck ─ head
   │                                       ├─ shoulder L ─ elbow L ─ wrist L ─ hand L
   │                                       └─ shoulder R ─ elbow R ─ wrist R ─ hand R
   ├─ hip L ─ knee L ─ ankle L ─ heel/toe L
   └─ hip R ─ knee R ─ ankle R ─ heel/toe R
```

* **Forward kinematics** for the spine, chest, neck and head (yaw / pitch / roll frames). The head
  is partially stabilised toward world-up, so the gaze stays level while walking.
* **Two-bone inverse kinematics** for arms (elbows bend back and out) and legs (knees bend forward,
  or forward-up when seated). Hands and feet are driven by *targets*; the joints follow.
* The torso silhouette is the hull of four horizontal cross-sections (hip, waist, chest, shoulders)
  projected and joined with a Catmull-Rom curve, with a trapezius lift toward the neck.

## 2. Pose vector and blending

A pose is a 32-number vector (`PI_` indices in `rig.ts`): pelvis offset/yaw/roll, spine pitch/roll,
chest twist, head pitch/yaw/roll, hand targets (chest space) plus optional body-space anchors
(keyboard, counter, desk), elbow flare, shrug, sit, recline, crouch, knee spread, foot forward.
Each frame the animator composes a **target pose** and the live pose chases it with
frame-rate-independent exponential smoothing (different time constants for body, hands and sitting),
so every transition — sit, stand, start, stop, gesture in/out — is interpolated.

## 3. Visual state machine (layers)

| Layer | Drives | Examples |
| --- | --- | --- |
| Activity | base pose | stand, sit, type, lounge, lean on desk, brew coffee, inspect rack (lean / crouch / laptop), talk, present, phone, listen, point, stomp, paddle, and (Dec 2026 polish) `greet`, `point-screen`, `wait`, `think`, `clap`, `drink`, `diagnose`, `relieved` |
| Locomotion | additive | counter-swinging arms, pelvis bob (IK-limited), sway toward the stance foot, pelvis/chest counter-twist, lean into speed and acceleration, run with bent elbows |
| Gestures | overlay with ease in/out | look around, watch, phone, stretch, scratch head, adjust glasses, sip, yawn, cross arms, hands on hips |
| Reactions | one-shot | anticipation crouch before a walk, settle after stopping, startle (flinch, shrug, hop, wide eyes) on an alarm's rising edge |
| Emotion | posture + face | calm, focused, curious, happy, worried/panic, stressed, tired, relieved, celebrating |

The current state is published on the rig as `data-anim-state` (stand, walk, run, sit, type, lounge,
lean, brew, inspect, talk, cheer, panic, point, stomp, paddle, phone) for tests and debugging.

### Activities driven by the behaviour system

`Activity` and the `ACTIVITIES` list are exported from `animator.ts`. The social ones (`talk`, `listen`,
`greet`, `present`, `point-screen`, `clap`) turn the whole body toward `lookAt` with real steps. Talk
uses phrase-based hand beats and head beats; listen uses nods, weight on one leg and a seeded arm
pose. `diagnose` cycles crouch → laptop → look up at the LEDs; `relieved` exhales, drops the shoulders
and relaxes. The props a person holds (mug, phone, laptop) come from `anim.props`, so `drink`, `brew`
and `diagnose` always show the right object. See `BEHAVIOUR_SYSTEM.md` for who does what and when.

### Seated support activities (December 2026)

`phone`, `listen`, `relieved` and `talk` also work **seated** (`PathfindingEmployee` forwards them while `seated`): `deskCallPose` (hand to the ear at body-local F 1.6 / R −1.1 / U 8.1 for `phone`, irregular seeded nods, left hand tapping notes), `deskReliefPose` (recline, both hands behind the head) and `deskCallOverPose` (chest and head turned, raised waving hand). Reduced motion keeps the representative frame without nods or waves.

## 4. Locomotion and foot locking

* The root follows the travel segment the scene requested (position, duration, easing). Speed comes
  from the real per-frame displacement, so acceleration and braking are visible in the legs.
* A gait phase advances by `distance / stride`; stride length grows with speed and personal tempo.
* Each foot is **planted in world grid space** and only moves during a step. A step starts at the
  end of the foot's stance (phase-driven) and lands at the predicted root position plus half a stance
  ahead, on its own side. A safety net re-steps a foot left too far behind (sharp turns).
* While standing, a foot that ends up far from a comfortable stance (after stopping or turning in
  place) takes a short settle step: turning in place produces real steps, not a pivot slide.
* Heel peel before toe-off, toe-off pitch early in the swing, heel strike at the end.
* The pelvis height is limited every frame so neither planted leg is over-stretched (IK-grounded
  bob); the unit test asserts **zero sliding frames** and **no leg beyond full extension**.
* Facing uses a critically damped angular spring: no snapping, natural arcs on direction changes.
  Short shuffles (into a seat) keep the facing instead of turning around.
* (Dec 2026 polish) Stride is proportional to leg length and grows with speed; the gait phase follows
  the distance actually covered, so cadence is independent of the update rate (tested at 30/60/144 Hz).
  Each step lands where the travel segment will put the body (`rootAt`), so starts, curves and stops are
  made of real steps. A walk starts by looking, turning and shifting weight; arrival takes shorter
  steps, an adjusting step and a settle. Feet roll heel → ball. Hips and shoulders counter-rotate, arms
  swing with lag, the body leans into curves, the head leads every turn. Corners of chained legs are
  rounded. RUN is its own cycle (flight phase, pumping bent arms, forward lean) followed by a breathing
  recovery. Sitting: feet step into place, hips lower with a cushioned landing; standing: lean → push
  off the thighs → rise → balance.

## 4b. The shared clock (cadence)

`animationClock.ts` runs one rAF for every character. Each client asks for a rate (tier `nearHz` /
`farHz`, 5 Hz off screen). The clock keeps a **due time per client advanced by exactly one interval**
(residual accumulator) and accepts frames up to 2 ms early (vsync jitter). Before, `elapsed >= interval`
followed by `last = now` threw the residual away: a 45 Hz character on a 60 Hz display updated at 30 Hz
and a 60 Hz character skipped every frame that arrived a hair early. Measured in
`animationClock.test.ts` for 30/60/75/90/120/144/165 Hz displays × 12–120 Hz requests: the effective
rate is `min(display, requested)` ±5 % and every character receives the same simulated time. A stall
longer than 250 ms is a *hitch*: the debt is forgotten (no burst), dt is capped at 100 ms. Far
(small on screen) characters slide their root every frame between updates through `animator.rootAt()`
(time-based travel, so exact); near characters update at the display rate. Measured per-character
rates, p95/p99 frame time and JS cost are published at `window.__IZ_FRAME_STATS__()`.

The auto quality governor (same file) steps down after 2.5 s of frames slower than 26 ms, up after 12 s
under 13 ms, waits 8 s between changes and never climbs back into a tier it dropped in the last 90 s.

## 4c. Stable animation contract (tests)

`actorRegistry.probeActors()` (exposed as `window.__IZ_ACTORS__`) reports each person's root, yaw,
speed, state, gait, knee/ankle joints, foot planting and update count in world terms. The production
and dev browser specs (`e2e/animationContract.ts`) assert real motion through it plus a structure-agnostic
fingerprint of every path the figure draws — never a selector into the figure's markup (the old
`.ol-leg-l path` selector silently matched nothing after the rebuild).

## 5. Interaction points

* Desk: the seat node sits at `SEAT_OFFSET`; people approach from beside the chair, step into the
  gap in front of the seat, then sit back (650 ms) with a forward lean during the descent; hands
  anchor to the keyboard (`DESK_KEYBOARD_OFFSET`, `DESK_TOP_Z`), the right hand visits the mouse,
  the head alternates between monitors. Chairs are layered (seat behind, backrest in front).
* Rack: standing at the rack front, the engineer alternates leaning in at the status lights,
  crouching at the lower units and typing on the laptop they carried.
* Coffee machine: the hand reaches the machine at counter height; sips bring the mug to the mouth
  (the desk's own mug is hidden meanwhile).
* Alarm: startle, then for ~2.6 s the engineer stops typing and turns toward their failing rack
  before the roster sends them on (driven by the real service/incident state).

## 6. Face

The head is a billboard ellipse whose features are placed on a virtual sphere at the head's yaw
relative to the camera: eyes, brows, nose, mouth, ears, cheeks and the skin "face window" under the
hair cap all slide and foreshorten as the person turns, disappearing behind the head from the back.
Expressions blend brow raise / furrow / worry, smile, mouth open, eye openness and gaze; blinks every
2–6 s with occasional double blinks.

## 7. Variation

Appearance (`appearance.ts`) and behaviour timing are seeded by a stable key (the engineer id), so a
person keeps the same look, posture, tempo, habits and gesture schedule across re-renders, reconnects
and loaded saves, and two people never move in unison.

## 8. Reduced motion

With `prefers-reduced-motion` (or the in-game setting) positions are applied at once, poses snap to
the correct state, and there are no gait cycles, idle gestures, blinks, startles or squash.
