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
| Activity | base pose | stand, sit, type, lounge, lean on desk, brew coffee, inspect rack (lean / crouch / laptop), talk, present, phone, point, stomp, paddle |
| Locomotion | additive | counter-swinging arms, pelvis bob (IK-limited), sway toward the stance foot, pelvis/chest counter-twist, lean into speed and acceleration, run with bent elbows |
| Gestures | overlay with ease in/out | look around, watch, phone, stretch, scratch head, adjust glasses, sip, yawn, cross arms, hands on hips |
| Reactions | one-shot | anticipation crouch before a walk, settle after stopping, startle (flinch, shrug, hop, wide eyes) on an alarm's rising edge |
| Emotion | posture + face | calm, focused, curious, happy, worried/panic, stressed, tired, relieved, celebrating |

The current state is published on the rig as `data-anim-state` (stand, walk, run, sit, type, lounge,
lean, brew, inspect, talk, cheer, panic, point, stomp, paddle, phone) for tests and debugging.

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
