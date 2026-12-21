// CHARACTER ANIMATOR: turns the inputs a scene component gives a person (where to be, how fast to
// get there, what they are doing, how they feel) into a pose every frame.
//
// Layers, evaluated in order and blended into a target pose that the live pose chases smoothly:
//   1. activity   - stand, sit, type, lounge, brew, inspect, diagnose, talk, listen, greet, point at a
//                   screen, wait, think, clap, drink, relieved, cheer, panic ...
//   2. idle life  - breathing, weight shifts between the legs, glances, sway, micro-expressions;
//                   every rhythm is seeded per person so two people are never in phase
//   3. locomotion - stride from leg length and speed, weight transfer over the stance foot,
//                   hip / shoulder counter-rotation, arm follow-through, lean into speed and turns,
//                   its own run cycle (flight phase, pumping arms) and a breathing recovery after it
//   4. gestures   - per-person idle clips (look around, watch, phone, stretch, sip, scratch ...)
//   5. reactions  - anticipation before a walk, settle after stopping, startle, relief exhale
//   6. emotion    - posture, breathing tempo and the face (brows, eyes, mouth) from the live mood
// Feet are planted in WORLD space and only move during a step (heel strike, roll over the foot,
// heel peel, toe-off); a step lands where the travel segment WILL put the body, so starts, curves,
// stops and turns in place are made of real steps, never a slide. The pelvis height is limited by
// leg reach (2-bone IK), which produces a physically grounded bob.
//
// Everything is integrated with dt (exact springs, exponential approach), so walking speed, gait
// phase and every duration are independent of the update rate (30, 60 or 144 Hz).
//
// Nothing here reads or writes simulation state. The inputs come from the scene components, which
// derive them from the authoritative telemetry.

import { Z_SCALE } from "../isoMath";
import { COUNTER_TOP_Z, DESK_KEYBOARD_OFFSET, DESK_TOP_Z, SEAT_OFFSET, SEAT_Z } from "../officeGeometry";
import type { CharacterAppearance } from "./appearance";
import { hashKey, seededRandom } from "./appearance";
import {
  BodyDims,
  FootInput,
  PI_,
  Pose,
  Projector,
  Skeleton,
  TILE_UNITS,
  V3,
  approach,
  bodyDims,
  clamp,
  facingCamera,
  lerp,
  maxPelvisU,
  newPose,
  smoothPose,
  smoothstep,
  solveSkeleton,
  wrapAngle,
} from "./rig";

export type Mood = "idle" | "panic" | "running" | "tired" | "happy" | "recovering";
export type Easing = "linear" | "ease-in" | "ease-out" | "ease-in-out";
export type Gesture =
  | "look"
  | "watch"
  | "stretch"
  | "sip"
  | "brew"
  | "cheer"
  | "phone"
  | "scratch"
  | "glasses"
  | "yawn"
  | "crossArms"
  | "handsHips"
  | "shiftWeight"
  // hands together in front, fingers fidgeting
  | "fidget"
  // seated: straighten things on the desk
  | "tidy"
  // concentration: chin on the hand
  | "chin"
  // neck stretch, a hand to the back of the neck
  | "neck";
export type Action = "point" | "stomp" | "paddle";
/** contextual activities a scene can ask for; the body turns toward `lookAt` for the social ones */
export type Activity =
  | "inspect"
  | "talk"
  | "present"
  | "phone"
  | "listen"
  // wave and nod toward lookAt
  | "greet"
  // standing, pointing at a monitor / board at lookAt while explaining
  | "point-screen"
  // standing wait: weight shifts, check the watch, look around
  | "wait"
  // hand to the chin, or arms crossed
  | "think"
  // short applause
  | "clap"
  // standing with a mug, periodic sips
  | "drink"
  // at a rack: crouch with the laptop, look up at the LEDs, trace them, back to the laptop
  | "diagnose"
  // exhale, shoulders drop, then relax
  | "relieved";

export const ACTIVITIES: readonly Activity[] = [
  "inspect",
  "talk",
  "present",
  "phone",
  "listen",
  "greet",
  "point-screen",
  "wait",
  "think",
  "clap",
  "drink",
  "diagnose",
  "relieved",
];

export interface AnimInputs {
  x: number;
  y: number;
  // grid z (e.g. SEAT_Z); converted to units with Z_SCALE
  z: number;
  travelMs: number;
  easing: Easing;
  // where to face when standing still (grid angle) or null to keep the current facing
  restYaw: number | null;
  seated: boolean;
  lounging: boolean;
  typing: boolean;
  leaning: boolean;
  holdsMug: boolean;
  carriesLaptop: boolean;
  alarmed: boolean;
  cheering: boolean;
  brewing: boolean;
  action: Action | null;
  activity: Activity | null;
  wary: boolean;
  mood: Mood;
  // allowed idle gestures (null = this person's own habits filtered by mood)
  gestures: readonly Gesture[] | null;
  // world point to look at (alarm source, a colleague)
  lookAt: { x: number; y: number } | null;
  // a person's own way of panicking, stable per id so a panicking floor is not a choir
  panicStyle: "head" | "flail" | "shiver";
  reduced: boolean;
}

export interface FaceState {
  eyeOpen: number;
  browRaise: number;
  browFurrow: number;
  browWorry: number;
  smile: number;
  mouthOpen: number;
  lookX: number;
  lookY: number;
  blush: number;
  sweat: number;
}

const newFace = (): FaceState => ({ eyeOpen: 1, browRaise: 0, browFurrow: 0, browWorry: 0, smile: 0.15, mouthOpen: 0, lookX: 0, lookY: 0, blush: 0, sweat: 0 });

interface Foot {
  x: number;
  y: number;
  yaw: number;
  stepping: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromYaw: number;
  toYaw: number;
  t: number;
  dur: number;
  height: number;
  lift: number;
  pitch: number;
  // pitch at liftoff (a peeled heel) so the swing starts where the stance ended
  fromPitch: number;
  // pitch to land with (heel strike > 0, flat 0, forefoot < 0)
  landPitch: number;
}

const newFoot = (): Foot => ({
  x: 0,
  y: 0,
  yaw: 0,
  stepping: false,
  fromX: 0,
  fromY: 0,
  toX: 0,
  toY: 0,
  fromYaw: 0,
  toYaw: 0,
  t: 0,
  dur: 0.3,
  height: 2,
  lift: 0,
  pitch: 0,
  fromPitch: 0,
  landPitch: 0,
});

interface Segment {
  fx: number;
  fy: number;
  fz: number;
  tx: number;
  ty: number;
  tz: number;
  start: number;
  dur: number;
  delay: number;
  easing: Easing;
  // a shuffle (into a seat, a half step): keep facing where you face instead of turning to walk
  short: boolean;
  // corner rounding: the velocity mismatch with the previous leg, faded out over `cornerMs`
  cvx: number;
  cvy: number;
  cornerMs: number;
}

// Integrate a velocity ramp at each end of a path; intermediate legs keep their pace.
export function travelProgress(t: number, easing: Easing): number {
  if (t <= 0 || t >= 1 || easing === "linear") return Math.max(0, Math.min(t, 1));
  const rampIn = easing === "ease-out" ? 0 : 0.19;
  const rampOut = easing === "ease-in" ? 0 : 0.23;
  const area = 1 - (rampIn + rampOut) / 2;
  if (t < rampIn) return (t * t) / (2 * rampIn * area);
  if (1 - t < rampOut) return 1 - (1 - t) ** 2 / (2 * rampOut * area);
  return (t - 0.5 * rampIn) / area;
}

// d(progress)/dt at the very start of a leg (0 when the leg ramps up from rest)
function startSlope(easing: Easing): number {
  if (easing === "linear") return 1;
  if (easing === "ease-out") return 1 / (1 - 0.23 / 2);
  return 0;
}

// offset that bends a polyline corner into a curve: zero at both ends, initial slope = the old
// velocity minus the new one, so the root velocity is continuous across legs (C1 path)
function cornerOffset(s: Segment, nowMs: number): number {
  if (s.cornerMs <= 0) return 0;
  const tau = (nowMs - s.start) / 1000;
  const tb = s.cornerMs / 1000;
  if (tau <= 0 || tau >= tb) return 0;
  const k = 1 - tau / tb;
  return tau * k * k;
}

// grid angle for the four isometric headings used by the scene graph
export const HEADING_YAW: Record<"se" | "sw" | "nw" | "ne", number> = { se: 0, sw: Math.PI / 2, nw: Math.PI, ne: -Math.PI / 2 };

const GESTURE_DUR: Record<Gesture, number> = {
  look: 3.2,
  watch: 2.4,
  stretch: 3.4,
  sip: 3.0,
  brew: 4,
  cheer: 2.2,
  phone: 6.5,
  scratch: 2.0,
  glasses: 1.6,
  yawn: 2.6,
  crossArms: 6.0,
  handsHips: 4.5,
  shiftWeight: 1.4,
  fidget: 3.2,
  tidy: 3.4,
  chin: 5.5,
  neck: 2.8,
};

const RUN_START = 2.0;
const RUN_FULL = 2.8;
const DESK_KEY_F = (SEAT_OFFSET.y - DESK_KEYBOARD_OFFSET.y) * TILE_UNITS;
const DESK_KEY_U = (DESK_TOP_Z - SEAT_Z) * Z_SCALE;
const DESK_EDGE_F = (SEAT_OFFSET.y - 0.55) * TILE_UNITS;
// seconds: getting into / out of a chair
const SIT_PREP = 0.34;
const SIT_DESCEND = 0.62;
const STAND_LEAN = 0.14;
const STAND_RISE = 0.5;
// activities during which the whole body turns toward lookAt when standing still
const SOCIAL: ReadonlySet<Activity> = new Set<Activity>(["talk", "listen", "greet", "present", "point-screen", "clap"]);

export type AnimState =
  | "stand"
  | "walk"
  | "run"
  | "sit"
  | "type"
  | "lounge"
  | "lean"
  | "brew"
  | "inspect"
  | "diagnose"
  | "talk"
  | "listen"
  | "greet"
  | "point-screen"
  | "wait"
  | "think"
  | "clap"
  | "drink"
  | "relieved"
  | "cheer"
  | "panic"
  | "point"
  | "stomp"
  | "paddle"
  | "phone";

// cheap smooth pseudo-noise in about [-1, 1] (three incommensurate sines)
function wobble(t: number, seed: number): number {
  return Math.sin(t + seed) * 0.5 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 4.67 + seed * 2.9) * 0.2;
}
// 0 -> 1 -> 0 window
function env(t: number, a: number, b: number, c: number, d: number): number {
  return smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
}
// exact step of a critically damped spring (any dt, no overshoot, frame-rate independent)
function springStep(x: number, v: number, target: number, omega: number, dt: number): [number, number] {
  const e = x - target;
  const c = v + omega * e;
  const k = Math.exp(-omega * dt);
  return [target + (e + c * dt) * k, (v - omega * c * dt) * k];
}

interface TalkStroke {
  t: number;
  dur: number;
  hand: -1 | 0 | 1; // left, both, right
  shape: number;
}

export class CharacterAnimator {
  readonly dims: BodyDims;
  readonly proj = new Projector();
  readonly pose: Pose = newPose();
  private target: Pose = newPose();
  readonly face: FaceState = newFace();
  private faceTarget: FaceState = newFace();
  skeleton: Skeleton;
  readonly feet: [Foot, Foot] = [newFoot(), newFoot()];
  private footInputs: [FootInput, FootInput] = [
    { ankle: [0, -2.4, 2], pitch: 0, yaw: 0 },
    { ankle: [0, 2.4, 2], pitch: 0, yaw: 0 },
  ];

  // root (grid tiles; z in units)
  x = 0;
  y = 0;
  zU = 0;
  private seg: Segment | null = null;
  private vx = 0;
  private vy = 0;
  speed = 0;
  private prevSpeed = 0;
  accel = 0;
  yaw = 0;
  private yawVel = 0;
  private lastYawTarget = 0;
  private phase = 0;
  private prevU: [number, number] = [0, 0.5];
  runAmt = 0;
  private moveAmt = 0;
  private stillT = 10;
  private ikDrop = 0;
  private time = 0;
  private breathT = 0;
  breath = 0;
  // 0..1: how out of breath the person is (rises while running, recovers over several seconds)
  exertion = 0;
  private readonly legLen: number;

  // seating
  private sitSeq: { dir: 1 | -1; t: number } | null = null;
  private sitAmt = 0;
  private seatU = SEAT_Z * Z_SCALE;

  // gestures / reactions
  gesture: Gesture | null = null;
  private lastGesture: Gesture | null = null;
  private gestureT = 0;
  private gestureDur = 0;
  private nextGestureIn = 3;
  private startleT = -1;
  private anticipateT = -1;
  private anticipateDur = 0.35;
  private settleT = -1;
  private reliefT = -1;
  private turnSettleT = -1;
  private blinkIn = 2;
  private blinkT = -1;
  private weightSide = 1;
  private nextWeightShift = 6;
  private talkBeat = 0;
  private inspectPhase = 0;

  // per-person rhythm (seeded)
  private readonly seedOff: number;
  private readonly dominant: -1 | 1;
  private readonly fidgety: number;
  private rand: () => number;

  // activity clock and its seeded choices
  private actT = 0;
  private actSeed = 0;
  private actChoice = 0;
  // idle attention
  private glanceIn = 2;
  private glanceYaw = 0;
  private glancePitch = 0;
  private microIn = 4;
  private microT = -1;
  private microKind = 0;
  // conversation
  private phraseOn = true;
  private phraseIn = 2;
  private stroke: TalkStroke | null = null;
  private strokeIn = 0.4;
  private nodIn = 2;
  private nodT = -1;
  // desk work
  private deskMode = 0;
  private deskModeIn = 6;
  private deskT = 0;
  private monitor = 0;
  private monitorIn = 2;

  // secondary motion (hair, badge): a damped spring driven by the root's acceleration
  swingX = 0;
  private swingV = 0;
  state: AnimState = "stand";
  onGestureChange: ((g: Gesture | null) => void) | null = null;
  private inputs: AnimInputs;
  private wasAlarmed = false;
  private initialized = false;

  constructor(readonly look: CharacterAppearance, inputs: AnimInputs) {
    this.dims = bodyDims(look);
    this.legLen = this.dims.thigh + this.dims.shin;
    this.rand = seededRandom((hashKey(look.key) ^ Math.floor(look.height * 1e6)) >>> 0);
    this.seedOff = this.rand() * 100;
    this.dominant = this.rand() < 0.85 ? 1 : -1;
    this.fidgety = 0.6 + this.rand() * 0.8;
    this.inputs = inputs;
    this.nextGestureIn = 2 + this.rand() * 6;
    this.blinkIn = 1 + this.rand() * 3;
    this.nextWeightShift = 3 + this.rand() * 6;
    this.glanceIn = 0.8 + this.rand() * 3;
    this.microIn = 2 + this.rand() * 5;
    this.nodIn = 1 + this.rand() * 2;
    this.deskModeIn = 4 + this.rand() * 8;
    this.monitorIn = 1 + this.rand() * 3;
    this.actSeed = this.rand();
    this.actChoice = Math.floor(this.rand() * 4);
    this.snapTo(inputs);
    this.skeleton = solveSkeleton(this.pose, this.dims, this.footInputs, 0);
  }

  // ---- inputs ------------------------------------------------------------------------------------

  setInputs(next: AnimInputs, nowMs: number) {
    const prev = this.inputs;
    this.inputs = next;
    const moved = next.x !== prev.x || next.y !== prev.y || next.z !== prev.z;
    if (!this.initialized) return;
    if (next.activity !== prev.activity) this.startActivity();
    const wasSeated = prev.seated || prev.lounging;
    const isSeated = next.seated || next.lounging;
    if (isSeated) this.seatU = next.z * Z_SCALE;
    if (wasSeated !== isSeated) {
      if (next.reduced) {
        this.sitSeq = null;
        this.sitAmt = isSeated ? 1 : 0;
      } else {


        this.sitSeq = { dir: isSeated ? 1 : -1, t: 0 };
      }
    }
    if (moved) {
      const zU = next.z * Z_SCALE;
      const dist = Math.hypot(next.x - this.x, next.y - this.y);
      const zChange = Math.abs(zU - this.zU) > 0.5;
      // sitting down / standing up in place never snaps: the body lowers over a short beat
      if (!next.reduced && zChange && dist < 0.3) {
        this.seg = this.makeSeg(next, nowMs, zU, Math.max(520, next.travelMs), 0, "ease-in-out", true);
      } else if (next.reduced || next.travelMs <= 0) {
        this.x = next.x;
        this.y = next.y;
        this.zU = zU;
        this.seg = null;
        this.resetFeet();
      } else {
        const fromRest = this.speed < 0.15 && dist > 0.25;
        // the bigger the turn toward the destination, the longer the preparation (look, turn, shift)
        const turn = Math.abs(wrapAngle(Math.atan2(next.y - this.y, next.x - this.x) - this.yaw));
        const prep = 0.12 + 0.14 * (turn / Math.PI);
        const delay = fromRest && !next.seated && next.easing !== "linear" ? Math.min(prep, next.travelMs / 4000) : 0;
        const dur = zChange ? Math.max(480, next.travelMs) : next.travelMs;
        const seg = this.makeSeg(next, nowMs, zU, dur, delay * 1000, next.easing, dist < 0.3);
        // round the corner when a new leg starts while walking
        if (!fromRest && this.speed > 0.3 && !seg.short && delay === 0) {
          const span = Math.max(0.05, (dur - delay * 1000) / 1000);
          const k = startSlope(next.easing) / span;
          const nvx = (next.x - this.x) * k;
          const nvy = (next.y - this.y) * k;
          seg.cvx = this.vx - nvx;
          seg.cvy = this.vy - nvy;
          seg.cornerMs = Math.min(380, dur * 0.6);
        }
        this.seg = seg;
        if (delay > 0) {
          this.anticipateT = 0;
          this.anticipateDur = delay + 0.2;
          this.primeFirstStep();
        }
      }
    }
    if (next.alarmed && !this.wasAlarmed && !next.reduced) this.startleT = 0;
    this.wasAlarmed = next.alarmed;
    // the real result arriving: a panic resolving into relief gets an exhale
    if (!next.reduced && prev.mood === "panic" && next.mood !== "panic") this.reliefT = 0;
    if (!next.reduced && (prev.mood === "panic" || prev.mood === "running") && (next.mood === "happy" || next.mood === "recovering")) this.reliefT = 0;
  }

  private makeSeg(next: AnimInputs, nowMs: number, zU: number, dur: number, delay: number, easing: Easing, short: boolean): Segment {
    return { fx: this.x, fy: this.y, fz: this.zU, tx: next.x, ty: next.y, tz: zU, start: nowMs, dur, delay, easing, short, cvx: 0, cvy: 0, cornerMs: 0 };
  }

  private startActivity() {
    this.actT = 0;
    this.actSeed = this.rand();
    this.actChoice = Math.floor(this.rand() * 4);
    this.stroke = null;
    this.strokeIn = 0.3 + this.rand() * 0.4;
    this.nodIn = 0.8 + this.rand() * 1.5;
    this.phraseOn = true;
    this.phraseIn = 1.5 + this.rand() * 2.5;
  }

  snapTo(inputs: AnimInputs) {
    this.inputs = inputs;
    this.x = inputs.x;
    this.y = inputs.y;
    this.zU = inputs.z * Z_SCALE;
    this.yaw = inputs.restYaw ?? this.yaw;
    this.yawVel = 0;
    this.lastYawTarget = this.yaw;
    this.proj.setYaw(this.yaw);
    this.wasAlarmed = inputs.alarmed;
    const seated = inputs.seated || inputs.lounging;
    if (seated) this.seatU = inputs.z * Z_SCALE;
    this.sitSeq = null;
    this.sitAmt = seated ? 1 : 0;
    this.resetFeet();
    // start already in the resting pose for the current activity (no blend from a T-pose)
    this.composeTarget(0);
    this.pose.set(this.target);
    this.computeFace(0);
    Object.assign(this.face, this.faceTarget);
    this.initialized = true;
  }

  private restFootTarget(i: 0 | 1, yaw: number, ox = this.x, oy = this.y): [number, number] {
    const side = i === 0 ? -1 : 1;
    const ws = this.inputs.reduced ? 0 : this.weightSide;
    // a relaxed contrapposto stance: the loaded foot under the hip, the free one slightly forward
    const f = side === ws ? -0.6 : 1.2;
    const r = side * (2.6 + (this.look.build === "heavy" ? 0.5 : 0));
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return [ox + (f * c - r * s) / TILE_UNITS, oy + (f * s + r * c) / TILE_UNITS];
  }

  // where the feet rest while seated (in front of the seat), in world grid space
  private seatFootTarget(i: 0 | 1): [number, number] {
    const inp = this.inputs;
    const side = i === 0 ? -1 : 1;
    const f = 7 + (inp.lounging ? 5 : 0);
    const r = side * (3 + (inp.lounging ? 0.5 : 0.25) * 2.5);
    const yaw = inp.restYaw ?? this.yaw;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return [inp.x + (f * c - r * s) / TILE_UNITS, inp.y + (f * s + r * c) / TILE_UNITS];
  }

  private resetFeet() {
    const seated = (this.inputs.seated || this.inputs.lounging) && this.sitAmt > 0.5;
    for (const i of [0, 1] as const) {
      const [fx, fy] = seated ? this.seatFootTarget(i) : this.restFootTarget(i, this.yaw);
      const foot = this.feet[i];
      foot.x = fx;
      foot.y = fy;
      foot.yaw = this.yaw;
      foot.stepping = false;
      foot.lift = 0;
      foot.pitch = 0;
    }
  }

  // a walk from rest starts with the free (unloaded) foot, which lifts on the first moving frame
  private primeFirstStep() {
    const support = lerp(0.58, 0.32, this.runAmt);
    const lead: 0 | 1 = this.weightSide === 1 ? 0 : 1;
    this.phase = support - 0.015 - lead * 0.5;
    this.phase -= Math.floor(this.phase);
    this.prevU = [this.phase - Math.floor(this.phase), this.phase + 0.5 - Math.floor(this.phase + 0.5)];
  }

  /**
   * Root position at an arbitrary time WITHOUT advancing the animation (no pose, gait or facing
   * update). The shared clock uses it to slide a throttled, far-away character's root smoothly on
   * the frames where its full update is skipped. Travel is time-based, so this is exact.
   */
  rootAt(nowMs: number): { x: number; y: number; zU: number } {
    const s = this.seg;
    if (!s || this.inputs.reduced) return { x: this.x, y: this.y, zU: this.zU };
    const t = clamp((nowMs - s.start - s.delay) / Math.max(1, s.dur - s.delay), 0, 1);
    const p = travelProgress(t, s.easing);
    const up = s.tz > s.fz;
    const zt = up ? smoothstep(0.55, 1, t) : smoothstep(0, 0.45, t);
    const c = cornerOffset(s, nowMs);
    return { x: s.fx + (s.tx - s.fx) * p + s.cvx * c, y: s.fy + (s.ty - s.fy) * p + s.cvy * c, zU: s.fz + (s.tz - s.fz) * (s.tz === s.fz ? 1 : zt) };
  }

  /** gait cycle position (cycles walked since creation); for tests and effects */
  get gaitPhase(): number {
    return this.phase;
  }

  /** props this person shows in the hand right now */
  get props(): { mug: boolean; phone: boolean; laptop: boolean } {
    const inp = this.inputs;
    return {
      mug: inp.holdsMug || this.gesture === "sip" || inp.activity === "drink" || inp.brewing,
      phone: this.gesture === "phone" || inp.activity === "phone",
      laptop: inp.carriesLaptop || inp.activity === "diagnose",
    };
  }

  // ---- per-frame ---------------------------------------------------------------------------------

  update(dt: number, nowMs: number): void {
    const inp = this.inputs;
    if (inp.reduced) {
      // no cycles: time stands still, the pose snaps to the representative pose of the state
      this.x = inp.x;
      this.y = inp.y;
      this.zU = inp.z * Z_SCALE;
      this.seg = null;
      this.speed = 0;
      this.moveAmt = 0;
      this.runAmt = 0;
      this.sitSeq = null;
      this.sitAmt = inp.seated || inp.lounging ? 1 : 0;
      if (inp.seated || inp.lounging) this.seatU = inp.z * Z_SCALE;
      if (inp.restYaw !== null) this.yaw = inp.restYaw;
      this.yawVel = 0;
      this.proj.setYaw(this.yaw);
      this.resetFeet();
      if (this.gesture) {
        this.gesture = null;
        this.onGestureChange?.(null);
      }
      this.startleT = -1;
      this.reliefT = -1;
      this.anticipateT = -1;
      this.settleT = -1;
      this.composeTarget(0);
      this.pose.set(this.target);
      this.computeFace(0);
      Object.assign(this.face, this.faceTarget);
      this.face.eyeOpen = 1;
      this.solve(0);
      this.state = this.labelState();
      return;
    }
    this.time += dt;
    this.actT += dt;

    // ---- root motion ----
    const px = this.x;
    const py = this.y;
    if (this.seg) {
      const s = this.seg;
      const elapsed = nowMs - s.start - s.delay;
      const span = Math.max(1, s.dur - s.delay);
      const t = clamp(elapsed / span, 0, 1);
      const p = travelProgress(t, s.easing);
      const c = cornerOffset(s, nowMs);
      this.x = s.fx + (s.tx - s.fx) * p + s.cvx * c;
      this.y = s.fy + (s.ty - s.fy) * p + s.cvy * c;
      // the vertical part (sitting down / standing up) eases separately so the body lowers only
      // near the seat and rises before stepping off
      const up = s.tz > s.fz;
      const zt = up ? smoothstep(0.55, 1, t) : smoothstep(0, 0.45, t);
      this.zU = s.fz + (s.tz - s.fz) * (s.tz === s.fz ? 1 : zt);
      if (t >= 1 && nowMs - s.start >= s.cornerMs) {
        this.x = s.tx;
        this.y = s.ty;
        this.seg = null;
      }
    }
    const travelled = Math.hypot(this.x - px, this.y - py);
    if (dt > 0) {
      const k = approach(dt, 0.07);
      this.vx += ((this.x - px) / dt - this.vx) * k;
      this.vy += ((this.y - py) / dt - this.vy) * k;
    }
    const rawSpeed = Math.hypot(this.vx, this.vy);
    this.speed = rawSpeed < 0.02 ? 0 : rawSpeed;
    this.accel = dt > 0 ? lerp(this.accel, (this.speed - this.prevSpeed) / dt, approach(dt, 0.12)) : 0;
    this.prevSpeed = this.speed;
    const moving = this.speed > 0.06;
    this.moveAmt += ((moving ? 1 : 0) - this.moveAmt) * approach(dt, moving ? 0.08 : 0.18);
    this.runAmt += (smoothstep(RUN_START, RUN_FULL, this.speed) - this.runAmt) * approach(dt, 0.2);
    this.stillT = moving ? 0 : this.stillT + dt;
    // out of breath: builds while running, recovers slowly once walking / standing
    const exTarget = this.runAmt > 0.4 ? 1 : 0;
    this.exertion += (exTarget - this.exertion) * approach(dt, exTarget > this.exertion ? 2.2 : moving ? 12 : 6.5);

    // ---- facing ----
    this.updateFacing(dt, moving);

    // ---- reactions & timers ----
    if (this.anticipateT >= 0) {
      this.anticipateT += dt;
      if (this.anticipateT > this.anticipateDur) this.anticipateT = -1;
    }
    if (this.startleT >= 0) {
      this.startleT += dt;
      if (this.startleT > 0.9) this.startleT = -1;
    }
    if (!moving && this.moveAmt > 0.5 && this.settleT < 0) this.settleT = 0;
    if (this.settleT >= 0) {
      this.settleT += dt;
      if (this.settleT > 0.55) this.settleT = -1;
    }
    if (this.reliefT >= 0) {
      this.reliefT += dt;
      if (this.reliefT > 2.0) this.reliefT = -1;
    }
    if (this.turnSettleT >= 0) {
      this.turnSettleT += dt;
      if (this.turnSettleT > 0.5) this.turnSettleT = -1;
    }
    this.advanceSit(dt);
    const breathRate = this.look.tempo / (this.breathPeriod() * (1 - 0.5 * this.exertion));
    this.breathT += dt * breathRate;
    this.breath = Math.sin(this.breathT * Math.PI * 2) * 0.5 + 0.5;

    this.advanceGait(dt, nowMs, travelled);
    this.updateGesture(dt);
    this.updateIdle(dt);
    this.composeTarget(dt);
    const sitting = this.target[PI_.sit] > 0.5;
    smoothPose(this.pose, this.target, dt, this.startleT >= 0 ? 0.06 : 0.14, inp.typing ? 0.06 : 0.11, this.sitSeq ? 0.045 : sitting ? 0.2 : 0.16);
    this.computeFace(dt);
    this.smoothFace(dt);
    this.updateSecondary(dt);
    this.solve(dt);
    this.state = this.labelState();
  }

  private breathPeriod(): number {
    const m = this.inputs.mood;
    if (m === "panic" || m === "running") return 2.0;
    if (m === "tired") return 4.6;
    if (m === "recovering") return 3.8;
    return 3.4;
  }

  private facingTarget(moving: boolean): number {
    const inp = this.inputs;
    const shuffling = this.seg?.short ?? false;
    if (moving && !shuffling) return Math.atan2(this.vy, this.vx);
    if (shuffling || this.sitSeq) return inp.restYaw ?? this.yaw;
    if (this.seg && this.anticipateT >= 0) return Math.atan2(this.seg.ty - this.seg.fy, this.seg.tx - this.seg.fx);
    const seated = inp.seated || inp.lounging;
    if (!seated && inp.lookAt && inp.activity && SOCIAL.has(inp.activity)) {
      const want = Math.atan2(inp.lookAt.y - this.y, inp.lookAt.x - this.x);
      if (Math.hypot(inp.lookAt.y - this.y, inp.lookAt.x - this.x) > 0.05) {
        // explaining at a screen: stand open to the room (turned toward the camera side)
        if (inp.activity === "point-screen") return facingCamera(want + 0.75) > facingCamera(want - 0.75) ? want + 0.75 : want - 0.75;
        return want;
      }
    }
    return inp.restYaw ?? this.yaw;
  }

  private updateFacing(dt: number, moving: boolean) {
    const yawTarget = this.facingTarget(moving);
    // a new resting direction: the head leads for a beat before the body follows
    // (the critically damped spring starts from rest, so the body accelerates into the turn while
    // the head, driven by the same error in composeTarget, is already there)
    this.lastYawTarget = yawTarget;
    const err = wrapAngle(yawTarget - this.yaw);
    const omega = moving ? 8 + this.runAmt * 4 : this.anticipateT >= 0 ? 14 : 6.5;
    const wasTurning = Math.abs(this.yawVel) > 1.2;
    const [ny, nv] = springStep(this.yaw, this.yawVel, this.yaw + err, omega, dt);
    this.yaw = wrapAngle(ny);
    this.yawVel = nv;
    // after a big turn in place the posture re-settles
    if (!moving && wasTurning && Math.abs(this.yawVel) < 0.6 && this.turnSettleT < 0) this.turnSettleT = 0;
    this.proj.setYaw(this.yaw);
  }

  // ---- sitting down / getting up ------------------------------------------------------------------

  private advanceSit(dt: number) {
    const q = this.sitSeq;
    if (!q) return;
    q.t += dt * this.look.tempo;
    if (q.dir === 1) {
      // approach is done by the scene; here: place the feet, then lower the hips back onto the seat
      const s = clamp((q.t - SIT_PREP) / SIT_DESCEND, 0, 1);
      // slow start (hips go back first), faster middle, cushioned landing
      const e = s < 0.5 ? 2 * s * s : 1 - 2 * (1 - s) * (1 - s);
      this.sitAmt = Math.max(this.sitAmt, e);
      if (s >= 1) {
        this.sitSeq = null;
        this.sitAmt = 1;
        this.settleT = 0.12;
      }
    } else {
      // lean the torso forward, weight onto the feet, extend the legs, regain balance
      const s = clamp((q.t - STAND_LEAN) / STAND_RISE, 0, 1);
      const e = s * s * (3 - 2 * s);
      this.sitAmt = Math.min(this.sitAmt, 1 - e);
      if (s >= 1) {
        this.sitSeq = null;
        this.sitAmt = 0;
        this.settleT = 0.1;
      }
    }
  }

  // ---- gait & feet --------------------------------------------------------------------------------

  // stride (one full cycle, two steps) in tiles: proportional to leg length, longer with speed
  private strideTiles(): number {
    const v = this.speed;
    const walk = 1.35 + 0.45 * clamp(v / 2, 0, 1);
    const run = 2.5 + 0.5 * clamp((v - 2.4) / 1.6, 0, 1);
    return (lerp(walk, run, this.runAmt) * this.legLen) / TILE_UNITS / Math.sqrt(this.look.tempo);
  }

  private advanceGait(dt: number, nowMs: number, travelled: number) {
    const inp = this.inputs;
    const seatedish = this.sitAmt > 0.45 || ((inp.seated || inp.lounging) && !this.sitSeq);
    const L = this.strideTiles();
    const run = this.runAmt;
    const support = lerp(0.58, 0.32, run);
    const moving = this.speed > 0.06;
    // the phase follows the distance actually covered: rate independent, no moonwalk
    if (moving && !seatedish) this.phase += travelled / L;
    const legU = this.legLen;

    for (const i of [0, 1] as const) {
      const foot = this.feet[i];
      const u = this.phase + i * 0.5 - Math.floor(this.phase + i * 0.5);
      const pu = this.prevU[i];
      this.prevU[i] = u;
      if (seatedish) continue;
      const crossed = moving && ((pu < support && u >= support) || (pu > u && (pu < support || u >= support)));
      // safety net: a planted foot left out of reach (a sudden speed or direction change) steps now
      const [relF, relR] = this.proj.fromGrid(foot.x - this.x, foot.y - this.y);
      const far = Math.hypot(relF, relR);
      // (also: a foot left further behind than a normal stance ends, e.g. by the first step of a start)
      const stray = moving && (far > legU * 0.72 || -relF > 0.36 * L * TILE_UNITS);
      const other = this.feet[i === 0 ? 1 : 0];
      const allowed = !other.stepping || run > 0.5 || far > legU * 0.72;
      if ((crossed || stray) && !foot.stepping && allowed) {
        // an early liftoff re-synchronises the cycle so the following steps alternate evenly
        if (!crossed && !other.stepping) {
          this.phase = support - i * 0.5;
          this.phase -= Math.floor(this.phase);
          this.prevU[i] = support;
          this.prevU[i === 0 ? 1 : 0] = this.phase + (1 - i) * 0.5 - Math.floor(this.phase + (1 - i) * 0.5);
        }
        // swing time from the pace the body is heading for (an accelerating start keeps up)
        const sg = this.seg;
        const segV = sg && !sg.short ? Math.hypot(sg.tx - sg.fx, sg.ty - sg.fy) / Math.max(0.05, (sg.dur - sg.delay) / 1000) : 0;
        const vRef = Math.max(this.speed, segV * 0.8, 0.5);
        const swingT = clamp(((1 - support) * L) / vRef, 0.17, 0.42);
        this.planStep(i, nowMs, swingT, L, support);
      }
    }

    // seated: the feet walk to their place in front of the seat before the hips go down
    const q = this.sitSeq;
    if (q && q.dir === 1 && q.t < SIT_PREP + 0.1 && !moving) {
      for (const i of [0, 1] as const) {
        const foot = this.feet[i];
        const other = this.feet[i === 0 ? 1 : 0];
        if (foot.stepping || other.stepping) continue;
        const [tx, ty] = this.seatFootTarget(i);
        if (Math.hypot(foot.x - tx, foot.y - ty) * TILE_UNITS > 1.2) this.startStep(foot, tx, ty, this.inputs.restYaw ?? this.yaw, 0.2 / this.look.tempo, 1.8, 0);
      }
    }

    // standing: re-plant a foot that ended up far from a comfortable stance (after stopping or
    // turning in place); right after a stop the threshold is finer, so the feet get adjusted
    if (!moving && !seatedish && !this.sitSeq && !this.feet[0].stepping && !this.feet[1].stepping && this.anticipateT < 0) {
      let worst = -1;
      let worstErr = 0;
      for (const i of [0, 1] as const) {
        const [rx, ry] = this.restFootTarget(i, this.yaw);
        const foot = this.feet[i];
        const e = Math.hypot(foot.x - rx, foot.y - ry) * TILE_UNITS + Math.abs(wrapAngle(foot.yaw - this.yaw)) * 6;
        if (e > worstErr) {
          worstErr = e;
          worst = i;
        }
      }
      const threshold = this.stillT < 1.2 ? 2.6 : 4.2;
      if (worst >= 0 && worstErr > threshold) {
        const i = worst as 0 | 1;
        const [rx, ry] = this.restFootTarget(i, this.yaw);
        this.startStep(this.feet[i], rx, ry, this.yaw, 0.26 / this.look.tempo, 1.8, 0);
      }
    }

    for (const i of [0, 1] as const) {
      const foot = this.feet[i];
      const u = this.prevU[i];
      if (foot.stepping) {
        foot.t += dt / foot.dur;
        const s = clamp(foot.t, 0, 1);
        const e = s * s * (3 - 2 * s);
        foot.x = foot.fromX + (foot.toX - foot.fromX) * e;
        foot.y = foot.fromY + (foot.toY - foot.fromY) * e;
        foot.yaw = foot.fromYaw + wrapAngle(foot.toYaw - foot.fromYaw) * e;
        // clearance peaks early in the swing (knee flexion), then the foot reaches for the floor
        foot.lift = Math.sin(Math.PI * Math.pow(s, 0.8)) * foot.height;
        // toe-off continues the heel peel, the foot flattens mid-swing and lands heel first
        const off = foot.fromPitch * (1 - smoothstep(0.1, 0.45, s)) - 0.25 * Math.sin(Math.PI * Math.min(1, s * 2.5)) * (s < 0.4 ? 1 : 0) * Math.min(1, -foot.fromPitch * 3);
        foot.pitch = off + foot.landPitch * smoothstep(0.55, 0.95, s);
        if (foot.t >= 1) {
          foot.stepping = false;
          foot.lift = 0;
          foot.x = foot.toX;
          foot.y = foot.toY;
          foot.yaw = foot.toYaw;
          foot.pitch = foot.landPitch;
        }
      } else if (moving && !seatedish) {
        // stance: roll from the heel onto the flat foot, then peel the heel before liftoff
        const strike = foot.landPitch * (1 - smoothstep(0, 0.1 * support / 0.58, u > support ? 0 : u));
        const peel = -lerp(0.55, 0.75, run) * smoothstep(support - lerp(0.26, 0.16, run), support, u > support ? support : u);
        foot.pitch = strike + peel;
      } else {
        foot.pitch += (0 - foot.pitch) * approach(dt, 0.08);
      }
    }
  }

  // plan a step that lands where the body WILL be: the travel segment is known, so starts, curves
  // and stops place their feet correctly (the last steps of an arrival land in the final stance)
  private planStep(i: 0 | 1, nowMs: number, swingT: number, L: number, support: number) {
    const foot = this.feet[i];
    const land = this.rootAt(nowMs + swingT * 1000);
    const s = this.seg;
    const arriving = !s || nowMs + swingT * 1000 >= s.start + s.dur;
    let tx: number;
    let ty: number;
    let tyaw: number;
    if (arriving) {
      const yaw = this.inputs.restYaw ?? Math.atan2(this.vy, this.vx);
      [tx, ty] = this.restFootTarget(i, yaw, s ? s.tx : this.x, s ? s.ty : this.y);
      tyaw = yaw;
    } else {
      // heading at landing: the segment direction (with the corner still bending it)
      let dx = s.tx - s.fx;
      let dy = s.ty - s.fy;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const side = i === 0 ? -1 : 1;
      const lat = side * lerp(this.dims.hipSpread * 0.85, this.dims.hipSpread * 0.4, this.runAmt);
      // heel strike a quarter stride ahead: symmetric double support, the least pelvis drop
      const ahead = lerp(0.25, support / 2, this.runAmt) * L;
      tx = land.x + dx * ahead + (-dy * lat) / TILE_UNITS;
      ty = land.y + dy * ahead + (dx * lat) / TILE_UNITS;
      tyaw = Math.atan2(dy, dx);
    }
    // never plant beyond comfortable reach of where the hips will be
    const max = (this.legLen * 0.62) / TILE_UNITS;
    const ddx = tx - land.x;
    const ddy = ty - land.y;
    const d = Math.hypot(ddx, ddy);
    if (d > max) {
      tx = land.x + (ddx / d) * max;
      ty = land.y + (ddy / d) * max;
    }
    const height = lerp(2.2, 5.2, this.runAmt) * clamp(this.speed / 1.4, 0.55, 1.15);
    const landPitch = lerp(0.26, -0.05, this.runAmt) * clamp(this.speed / 1.2, 0.3, 1);
    this.startStep(foot, tx, ty, tyaw, swingT, height, landPitch);
  }

  private startStep(foot: Foot, tx: number, ty: number, tyaw: number, dur: number, height: number, landPitch: number) {
    foot.stepping = true;
    foot.fromX = foot.x;
    foot.fromY = foot.y;
    foot.fromYaw = foot.yaw;
    foot.fromPitch = Math.min(0, foot.pitch);
    foot.landPitch = landPitch;
    foot.toX = tx;
    foot.toY = ty;
    foot.toYaw = tyaw;
    foot.t = 0;
    foot.dur = dur;
    foot.height = height;
  }

  // ---- idle life ---------------------------------------------------------------------------------

  private updateIdle(dt: number) {
    const inp = this.inputs;
    const tempo = this.look.tempo;
    // glances: the eyes jump, the head follows
    this.glanceIn -= dt * tempo;
    if (this.glanceIn <= 0) {
      const r = this.rand();
      if (r < 0.35) {
        this.glanceYaw = 0;
        this.glancePitch = 0;
      } else {
        this.glanceYaw = (this.rand() - 0.5) * 0.8;
        this.glancePitch = (this.rand() - 0.5) * 0.18;
      }
      this.glanceIn = (1.4 + this.rand() * 3.6) / this.fidgety;
    }
    // micro-expressions
    if (this.microT >= 0) {
      this.microT += dt;
      if (this.microT > 0.8) this.microT = -1;
    } else {
      this.microIn -= dt;
      if (this.microIn <= 0) {
        this.microT = 0;
        this.microKind = Math.floor(this.rand() * 4);
        this.microIn = 3 + this.rand() * 6;
      }
    }
    // weight shifts between the legs while standing
    if (this.moveAmt < 0.3 && !(inp.seated || inp.lounging)) {
      this.nextWeightShift -= dt;
      if (this.nextWeightShift <= 0) {
        this.weightSide = -this.weightSide;
        const restless = inp.activity === "wait" ? 0.45 : inp.activity === "listen" ? 0.8 : 1;
        this.nextWeightShift = (4 + this.rand() * 7) * restless;
      }
    }
    // conversation: phrases with pauses, beat strokes inside a phrase, nods while listening
    const act = inp.activity;
    if (act === "talk" || act === "present" || act === "point-screen" || act === "phone") {
      this.talkBeat += dt * (1.6 + tempo);
      this.phraseIn -= dt;
      if (this.phraseIn <= 0) {
        this.phraseOn = !this.phraseOn;
        this.phraseIn = this.phraseOn ? 1.8 + this.rand() * 2.6 : 0.5 + this.rand() * 0.9;
      }
      if (this.stroke) {
        this.stroke.t += dt;
        if (this.stroke.t >= this.stroke.dur) this.stroke = null;
      } else if (this.phraseOn) {
        this.strokeIn -= dt;
        if (this.strokeIn <= 0) {
          const h = this.rand();
          this.stroke = { t: 0, dur: 0.55 + this.rand() * 0.5, hand: h < 0.25 ? 0 : h < 0.85 ? this.dominant : (-this.dominant as -1 | 1), shape: Math.floor(this.rand() * 5) };
          this.strokeIn = 0.15 + this.rand() * 0.6;
        }
      }
    }
    if (act === "listen" || act === "greet" || act === "think" || act === "talk") {
      if (this.nodT >= 0) {
        this.nodT += dt;
        if (this.nodT > 0.7) this.nodT = -1;
      } else {
        this.nodIn -= dt;
        if (this.nodIn <= 0) {
          this.nodT = 0;
          this.nodIn = act === "listen" ? 1.6 + this.rand() * 3.2 : 3 + this.rand() * 4;
        }
      }
    }
    // desk work: switch between typing, reading, mouse work and a concentration pose
    if (inp.typing) {
      this.deskT += dt;
      this.deskModeIn -= dt;
      if (this.deskModeIn <= 0) {
        const r = this.rand();
        const prev = this.deskMode;
        // 0 type, 1 read (lean back), 2 mouse, 3 chin (concentrate), 4 tidy / adjust
        this.deskMode = r < 0.42 ? 0 : r < 0.6 ? 1 : r < 0.8 ? 2 : r < 0.92 ? 3 : 4;
        if (this.deskMode === prev && prev !== 0) this.deskMode = 0;
        const dur = [6, 3.2, 3.8, 4.2, 2.4][this.deskMode];
        this.deskModeIn = dur * (0.7 + this.rand() * 0.7);
        this.deskT = 0;
      }
      this.monitorIn -= dt;
      if (this.monitorIn <= 0) {
        const r = this.rand();
        this.monitor = r < 0.55 ? 0 : r < 0.85 ? 1 : -1;
        this.monitorIn = 1.2 + this.rand() * 3.5;
      }
    }
  }

  // ---- pose composition ------------------------------------------------------------------------------

  // hand target in chest space for one side (r is outward)
  private hand(T: Pose, side: -1 | 1, f: number, r: number, u: number) {
    const o = side < 0 ? PI_.handLF : PI_.handRF;
    T[o] = f;
    T[o + 1] = r;
    T[o + 2] = u;
  }

  private handTo(T: Pose, side: -1 | 1, f: number, r: number, u: number, w: number) {
    if (w <= 0) return;
    const o = side < 0 ? PI_.handLF : PI_.handRF;
    T[o] = lerp(T[o], f, w);
    T[o + 1] = lerp(T[o + 1], r, w);
    T[o + 2] = lerp(T[o + 2], u, w);
  }

  private anchor(T: Pose, side: -1 | 1, f: number, r: number, u: number, w = 1) {
    const P = PI_;
    if (side < 0) {
      T[P.anchorL] = w;
      T[P.anchorLF] = f;
      T[P.anchorLR] = r;
      T[P.anchorLU] = u;
    } else {
      T[P.anchorR] = w;
      T[P.anchorRF] = f;
      T[P.anchorRR] = r;
      T[P.anchorRU] = u;
    }
  }

  private composeTarget(dt: number) {
    const T = this.target;
    const P = PI_;
    const inp = this.inputs;
    const d = this.dims;
    const hang = -(d.upperArm + d.forearm) * 0.94;
    T.fill(0);
    // neutral standing: arms relaxed at the sides, posture by personality
    const posture = this.look.posture;
    T[P.spinePitch] = 0.03 - posture * 0.04;
    T[P.headPitch] = 0.02;
    T[P.handLF] = 0.8;
    T[P.handLR] = 1.5;
    T[P.handLU] = hang;
    T[P.handRF] = 0.8;
    T[P.handRR] = 1.5;
    T[P.handRU] = hang;
    T[P.elbowOut] = 0.1;
    const reduced = inp.reduced;
    const time = this.time;
    const tm = time + this.seedOff;
    const rootU = this.zU;
    const sitAmt = this.sitAmt;
    const seatedIn = inp.seated || inp.lounging;
    const act = inp.activity;
    // the activity clock; reduced motion shows a representative moment, never a cycle
    const at = reduced ? 1.2 : this.actT;

    // ---- activity layer ----
    if (seatedIn || sitAmt > 0.01) {
      T[P.sit] = sitAmt;
      T[P.kneeSpread] = 0.25;
      T[P.footForward] = 0;
      // hands go to the desk / lap only once the hips are down
      const hw = smoothstep(0.7, 1, sitAmt) * (seatedIn ? 1 : 0);
      if (inp.lounging) {
        T[P.recline] = sitAmt;
        T[P.footForward] = 5;
        T[P.kneeSpread] = 0.5;
        // left arm along the backrest, right hand on the lap
        this.handTo(T, -1, -2.5, 7.5, -1, hw);
        this.anchor(T, 1, 6, 1, 6, hw);
        T[P.headPitch] = -0.08;
      } else if (seatedIn && (act === "phone" || act === "listen")) {
        // a call at the desk: headset or handset at the ear, the free hand notes on the keyboard
        this.deskCallPose(T, tm, hw, reduced, act === "phone");
      } else if (seatedIn && act === "relieved") {
        this.deskReliefPose(T, at, hw, reduced);
      } else if (seatedIn && act === "talk") {
        this.deskCallOverPose(T, tm, hw, reduced);
      } else if (inp.typing && seatedIn) {
        this.deskPose(T, tm, hw, reduced, posture);
      } else if (seatedIn) {
        // hands resting on the thighs
        T[P.spinePitch] = 0.06 - posture * 0.05;
        this.anchor(T, -1, 6, -3.6, 6.5, hw);
        this.anchor(T, 1, 6, 3.6, 6.5, hw);
      }
      // getting up: hands push off the thighs while the torso leans over the feet
      const q = this.sitSeq;
      if (q && q.dir === -1) {
        const push = 1 - smoothstep(0.2, 0.55, q.t);
        this.anchor(T, -1, 6.5, -3.8, 6.8, push);
        this.anchor(T, 1, 6.5, 3.8, 6.8, push);
        T[P.spinePitch] += 0.42 * env(q.t, 0, STAND_LEAN, STAND_LEAN + 0.2, STAND_LEAN + STAND_RISE + 0.1);
        T[P.headPitch] -= 0.12 * env(q.t, 0, STAND_LEAN, STAND_LEAN + 0.2, STAND_LEAN + STAND_RISE + 0.1);
      } else if (q && q.dir === 1) {
        // a glance down at the seat, hands come forward for balance during the descent
        T[P.headPitch] += 0.15 * env(q.t, 0.1, SIT_PREP, SIT_PREP + 0.3, SIT_PREP + SIT_DESCEND);
        const bal = env(q.t, SIT_PREP, SIT_PREP + 0.25, SIT_PREP + 0.45, SIT_PREP + SIT_DESCEND + 0.1);
        this.handTo(T, -1, 6, 1.5, -10, bal);
        this.handTo(T, 1, 6, 1.5, -10, bal);
      }
    } else if (inp.leaning) {
      // standing at the desk, leaning in with both hands on the desktop to read the alert
      T[P.spinePitch] = 0.55;
      T[P.headPitch] = -0.32;
      this.anchor(T, -1, DESK_EDGE_F + 2.5, -5.5, DESK_TOP_Z * Z_SCALE + 0.6 - rootU);
      this.anchor(T, 1, DESK_EDGE_F + 2.5, 5.5, DESK_TOP_Z * Z_SCALE + 0.6 - rootU);
      T[P.crouch] = 0.1;
    } else if (inp.brewing) {
      this.brewPose(T, reduced ? 1.5 : this.actT, rootU);
    } else if (inp.action === "point") {
      this.hand(T, 1, 15, 3, 2.5 + Math.sin(time * 3) * 0.6);
      this.hand(T, -1, 1.2, -0.5, -9);
      T[P.elbowOut] = 0.5;
      T[P.chestYaw] = 0.15;
    } else if (inp.action === "stomp") {
      this.handsOnHips(T);
      T[P.headYaw] = Math.sin(time * 0.8) * 0.2;
    } else if (inp.action === "paddle") {
      T[P.crouch] = 0.25;
      T[P.spinePitch] = 0.22;
      const swing = Math.sin(time * 4.2);
      this.hand(T, 1, 7 + swing * 4, 4 - swing * 2, -6 + Math.abs(swing) * 2);
      this.hand(T, -1, 4, 1, -9);
      T[P.chestYaw] = -swing * 0.25;
      T[P.elbowOut] = 0.3;
    } else if (act === "inspect") {
      this.inspectPose(T, dt, tm, reduced);
    } else if (act === "diagnose") {
      this.diagnosePose(T, at, tm, reduced);
    } else if (act === "talk" || act === "present") {
      this.talkPose(T, act === "present", reduced);
    } else if (act === "phone") {
      this.phonePose(T);
      if (!reduced) {
        T[P.headPitch] += Math.sin(this.talkBeat * 1.7) * 0.05;
        this.strokeArm(T, -1, 0.6);
      }
    } else if (act === "listen") {
      this.listenPose(T, tm, reduced);
    } else if (act === "greet") {
      this.greetPose(T, at, reduced);
    } else if (act === "point-screen") {
      this.pointScreenPose(T, tm, reduced);
    } else if (act === "wait") {
      this.waitPose(T, at, tm, reduced);
    } else if (act === "think") {
      this.thinkPose(T, at, tm, reduced);
    } else if (act === "clap") {
      this.clapPose(T, at, reduced);
    } else if (act === "drink") {
      this.drinkPose(T, at, reduced);
    } else if (act === "relieved") {
      this.relievedPose(T, at, tm, reduced);
    }

    // held props
    if (inp.carriesLaptop && act !== "inspect" && act !== "diagnose" && !seatedIn) {
      this.hand(T, -1, 3, -1, -8.5);
      T[P.elbowOut] = 0.25;
    }
    if (inp.holdsMug && !inp.brewing && !inp.typing && act !== "drink" && !seatedIn) {
      this.hand(T, 1, 4.5, 0.6, -9.5);
    }

    // ---- mood layer (only where the activity leaves the body free) ----
    const free = !seatedIn && sitAmt < 0.05 && !inp.leaning && !inp.brewing && !inp.action && !act && !inp.carriesLaptop;
    const mood = inp.mood;
    if (mood === "tired") {
      T[P.spinePitch] += 0.16;
      T[P.shrug] -= 0.6;
      T[P.headPitch] += 0.16;
    } else if (mood === "panic") {
      T[P.shrug] += 0.7;
      if (free && this.moveAmt < 0.5) {
        const variant = inp.panicStyle === "head" ? 0 : inp.panicStyle === "flail" ? 1 : 2;
        if (variant === 0) {
          // hands on the head
          this.hand(T, -1, 2, -1.5, 9.5);
          this.hand(T, 1, 2, -1.5, 9.5);
          T[P.elbowOut] = 0.9;
        } else if (variant === 1) {
          const w = Math.sin(tm * 9);
          this.hand(T, -1, 3, 4 + w * 2, 2 + w * 5);
          this.hand(T, 1, 3, 4 - w * 2, 2 - w * 5);
        } else {
          T[P.crouch] += 0.15;
          T[P.pelvisR] += Math.sin(tm * 38) * 0.25;
          this.hand(T, -1, 4, -2, -7);
          this.hand(T, 1, 4, -2, -7);
        }
        T[P.headYaw] = Math.sin(tm * 2.3) * 0.5;
      }
    } else if (mood === "happy") {
      T[P.spinePitch] -= 0.04;
      T[P.headPitch] -= 0.05;
      if (free && this.moveAmt < 0.3) T[P.pelvisU] += Math.max(0, Math.sin(tm * 2.4)) * 0.35;
    } else if (mood === "recovering") {
      T[P.shrug] -= 0.35;
      T[P.headPitch] -= 0.06;
    }
    if (inp.wary) {
      T[P.shrug] += 0.35;
      T[P.spinePitch] += 0.06;
    }

    // ---- idle life: weight on one leg, slow sway, glances ----
    const standing = !seatedIn && sitAmt < 0.05 && !inp.leaning;
    const still = 1 - this.moveAmt;
    if (!reduced && standing && still > 0.01) {
      const depth = act === "listen" ? 1.5 : act === "wait" ? 1.3 : 1;
      const restless = free || act === "listen" || act === "wait" || act === "think" || act === "drink" || act === "talk" ? 1 : 0.5;
      T[P.pelvisR] += this.weightSide * 1.1 * depth * restless * still;
      T[P.pelvisRoll] += -this.weightSide * 0.05 * depth * restless * still;
      T[P.spineRoll] += this.weightSide * 0.03 * depth * restless * still;
      // postural sway: a person never stands perfectly still
      T[P.pelvisR] += wobble(tm * 0.37, 1) * 0.25 * still;
      T[P.pelvisF] += wobble(tm * 0.29, 2) * 0.18 * still;
    }
    const glanceOk = !reduced && !inp.typing && !this.gesture && !inp.action && (act === null || act === "wait" || act === "drink" || act === "listen" || act === "relieved");
    if (glanceOk) {
      T[P.headYaw] += this.glanceYaw * still;
      T[P.headPitch] += this.glancePitch * still;
      T[P.chestYaw] += this.glanceYaw * 0.15 * still;
    }

    // look toward a point of interest (alarm source, colleague)
    if (inp.lookAt && !inp.typing) {
      const want = Math.atan2(inp.lookAt.y - this.y, inp.lookAt.x - this.x);
      const rel = clamp(wrapAngle(want - this.yaw), -1.25, 1.25);
      const social = act !== null && SOCIAL.has(act) && act !== "point-screen";
      T[P.headYaw] = rel * (social ? 0.85 : 0.7) + (glanceOk && act === "listen" ? this.glanceYaw * 0.2 : 0);
      T[P.chestYaw] += rel * 0.25;
    }

    // turning: the head leads, the torso follows, the pelvis comes last (with the feet)
    if (!reduced) {
      const moving = this.moveAmt > 0.5;
      let lead = wrapAngle(this.lastYawTarget - this.yaw);
      if (moving && this.seg && !this.seg.short) lead = wrapAngle(Math.atan2(this.seg.ty - this.seg.fy, this.seg.tx - this.seg.fx) - this.yaw);
      lead = clamp(lead, -1.3, 1.3);
      T[P.headYaw] += clamp(lead * 0.7, -0.95, 0.95);
      T[P.chestYaw] += clamp(lead * 0.22, -0.32, 0.32);
    }

    // ---- locomotion layer ----
    const m = this.moveAmt;
    if (m > 0.001 && sitAmt < 0.5 && !seatedIn) this.locomotion(T, m, hang);

    // ---- balance: keep the hips over the feet when standing (after getting up, before sitting) ----
    if (!seatedIn || this.sitSeq) {
      const [fa] = this.proj.fromGrid(this.feet[0].x - this.x, this.feet[0].y - this.y);
      const [fb] = this.proj.fromGrid(this.feet[1].x - this.x, this.feet[1].y - this.y);
      const over = clamp((fa + fb) * 0.5 * 0.6, -3, 4.5) * (1 - sitAmt) * (1 - m);
      T[P.pelvisF] += over;
      T[P.spinePitch] += over * 0.03;
    }

    // ---- sitting transition: lean forward while lowering / rising ----
    T[P.spinePitch] += Math.sin(Math.PI * clamp(sitAmt, 0, 1)) * 0.42 * (inp.lounging ? 0.4 : 1);

    // ---- reactions ----
    if (this.anticipateT >= 0) {
      // weight shifts onto the stance foot, a small dip, the body gathers itself toward the goal
      const a = Math.sin(Math.PI * clamp(this.anticipateT / this.anticipateDur, 0, 1));
      const stance = this.weightSide;
      T[P.crouch] += 0.16 * a;
      T[P.spinePitch] += 0.1 * a;
      T[P.pelvisR] += stance * 1.0 * a;
      T[P.pelvisRoll] -= stance * 0.04 * a;
    }
    if (this.settleT >= 0 && !seatedIn) {
      // arrival: a small give in the knees, the torso rocks back over the feet, then rest
      const s = clamp(this.settleT / 0.55, 0, 1);
      const dip = Math.sin(Math.PI * s) * (1 - s * 0.3);
      T[P.crouch] += 0.12 * dip;
      T[P.spinePitch] -= 0.06 * Math.sin(Math.PI * Math.min(1, s * 1.4));
    } else if (this.settleT >= 0 && seatedIn) {
      const s = clamp(this.settleT / 0.55, 0, 1);
      T[P.pelvisU] -= 0.5 * Math.sin(Math.PI * s);
    }
    if (this.turnSettleT >= 0 && standing) {
      const s = clamp(this.turnSettleT / 0.5, 0, 1);
      T[P.crouch] += 0.06 * Math.sin(Math.PI * s);
      T[P.spineRoll] += 0.02 * Math.sin(Math.PI * 2 * s);
    }
    if (this.startleT >= 0) {
      const s = this.startleT;
      const flinch = s < 0.18 ? s / 0.18 : Math.max(0, 1 - (s - 0.18) / 0.6);
      T[P.shrug] += 1.1 * flinch;
      T[P.spinePitch] -= 0.12 * flinch;
      T[P.headPitch] -= 0.12 * flinch;
      if (!inp.seated) T[P.pelvisU] += s < 0.25 ? Math.sin((s / 0.25) * Math.PI) * 2.2 : 0;
    }
    if (this.reliefT >= 0) {
      const s = this.reliefT;
      const inhale = env(s, 0, 0.35, 0.4, 0.75);
      const exhale = env(s, 0.5, 0.9, 1.3, 2.0);
      T[P.shrug] += 0.5 * inhale - 0.6 * exhale;
      T[P.spinePitch] += -0.05 * inhale + 0.08 * exhale;
      T[P.headPitch] += -0.1 * inhale + 0.1 * exhale;
    }
    // out of breath after a run: the chest heaves, the shoulders rise with each breath
    if (this.exertion > 0.02 && standing) {
      const e = this.exertion * still;
      T[P.shrug] += (this.breath - 0.3) * 0.7 * e;
      T[P.spinePitch] += 0.1 * e;
      T[P.headPitch] -= 0.05 * e - (this.breath - 0.5) * 0.06 * e;
    }

    // ---- gesture layer ----
    if (this.gesture) this.applyGesture(T, this.gesture, clamp(this.gestureT / this.gestureDur, 0, 1));
    else if (inp.cheering) this.applyGesture(T, "cheer", reduced ? 0.5 : (this.time % 2.2) / 2.2);

    // a released anchor keeps its point while its weight fades (the hand leaves the desk / rack
    // along a straight blend instead of being dragged toward the floor origin)
    if (T[P.anchorL] <= 0.001 && dt > 0) {
      T[P.anchorLF] = this.pose[P.anchorLF];
      T[P.anchorLR] = this.pose[P.anchorLR];
      T[P.anchorLU] = this.pose[P.anchorLU];
    }
    if (T[P.anchorR] <= 0.001 && dt > 0) {
      T[P.anchorRF] = this.pose[P.anchorRF];
      T[P.anchorRR] = this.pose[P.anchorRR];
      T[P.anchorRU] = this.pose[P.anchorRU];
    }
  }

  private locomotion(T: Pose, m: number, hang: number) {
    const P = PI_;
    const inp = this.inputs;
    const run = this.runAmt;
    const ph = this.phase * Math.PI * 2;
    // arms lag the legs a little (follow-through), forward swing a bit larger than the back swing
    const pa = ph - lerp(0.35, 0.2, run);
    const swingAmp = lerp(4.2, 6.2, run) * clamp(this.speed / 1.3, 0.35, 1.2);
    const armsFree = !inp.carriesLaptop;
    const mugHand = inp.holdsMug || inp.activity === "drink";
    const blendArm = (idx: number, f: number, r: number, u: number) => {
      T[idx] = lerp(T[idx], f, m);
      T[idx + 1] = lerp(T[idx + 1], r, m);
      T[idx + 2] = lerp(T[idx + 2], u, m);
    };
    const arm = (sgn: number) => {
      const c = sgn * Math.cos(pa);
      const fwd = Math.max(0, c);
      const f = c * swingAmp * (c > 0 ? 1.1 : 0.8) + run * 2.5;
      // walking: the forearm bends slightly on the forward swing; running: elbows at ~90 degrees,
      // the hand pumps up and across on the forward swing
      const u = lerp(hang * 0.97 + fwd * 1.6, -8.2 + fwd * 3.2, run);
      const r = lerp(1.4 - fwd * 0.5, 0.9 - fwd * 1.6, run);
      return [f, r, u];
    };
    if (armsFree) {
      const [f, r, u] = arm(-1);
      blendArm(P.handLF, f, r, u);
    }
    if (!mugHand) {
      const [f, r, u] = arm(1);
      blendArm(P.handRF, f, r, u);
    } else {
      T[P.handRU] += Math.sin(ph * 2) * 0.3 * m;
    }
    T[P.elbowOut] = lerp(T[P.elbowOut], 0.05 + run * 0.25, m);
    // lean into speed and acceleration, back when braking
    const lean = lerp(0.05 + 0.03 * this.speed, 0.16 + 0.03 * this.speed, run) + clamp(this.accel * 0.045, -0.1, 0.14);
    T[P.spinePitch] = lerp(T[P.spinePitch], T[P.spinePitch] * 0.4 + lean, m);
    // hips and shoulders counter-rotate (the shoulders turn the other way in world space)
    const hipAmp = lerp(0.13, 0.17, run);
    const shoulderAmp = lerp(0.07, 0.13, run);
    T[P.pelvisYaw] += Math.cos(ph) * hipAmp * m;
    T[P.chestYaw] += -Math.cos(ph) * (hipAmp + shoulderAmp) * m;
    // the centre of mass moves over the stance foot; the free hip drops and the shoulders answer
    T[P.pelvisR] = lerp(T[P.pelvisR], -Math.cos(ph - 0.5) * lerp(1.0, 0.45, run), m);
    T[P.pelvisRoll] += Math.sin(ph) * lerp(0.045, 0.03, run) * m;
    T[P.spineRoll] -= Math.sin(ph) * 0.025 * m;
    // vertical: highest at mid-stance when walking, during the flight phase when running
    const bobWalk = -0.8 * Math.cos(ph * 2) * clamp(this.speed / 1.4, 0.3, 1.1);
    const bobRun = 1.6 * Math.cos(2 * ph - 5.15) - 1.2;
    T[P.pelvisU] += lerp(bobWalk, bobRun, run) * m;
    // soft knees while walking keep the bob small; a runner sits a little lower
    T[P.crouch] += lerp(0.14, 0.12, run) * m;
    // lean into curves (centripetal), never more than a few degrees
    T[P.spineRoll] += clamp(this.yawVel * this.speed * 0.035, -0.12, 0.12) * m;
    T[P.pelvisRoll] += clamp(this.yawVel * this.speed * 0.02, -0.08, 0.08) * m;
    // the head stays level: counter the spine pitch and the shoulders' rotation; a small nod per step
    T[P.headPitch] -= T[P.spinePitch] * 0.5 * m;
    T[P.headPitch] += Math.cos(ph * 2 - 0.9) * lerp(0.015, 0.03, run) * m;
    T[P.headYaw] *= 1 - m * 0.35;
    T[P.headYaw] -= (T[P.chestYaw] + T[P.pelvisYaw]) * 0.8 * m;
  }

  // ---- activities ------------------------------------------------------------------------------------

  private deskPose(T: Pose, tm: number, hw: number, reduced: boolean, posture: number) {
    const P = PI_;
    const mode = reduced ? 0 : this.deskMode;
    const dt0 = this.deskT;
    const into = reduced ? 1 : smoothstep(0, 0.5, dt0);
    // base: forearms toward the keyboard, a slight lean toward the monitors
    T[P.spinePitch] = 0.2 - posture * 0.04;
    T[P.headPitch] = -0.05;
    T[P.elbowOut] = 0.35;
    const f1 = 2.5 + this.fidgety * 0.35;
    const f2 = f1 * 1.13;
    // bursts with short pauses, a rhythm of their own per person
    const burst = reduced ? 0 : wobble(tm * 0.55, 3) > -0.3 ? 1 : 0;
    const tapL = reduced ? 0.3 : burst * Math.max(0, Math.sin(tm * f1 * Math.PI * 2)) * 0.7;
    const tapR = reduced ? 0.3 : burst * Math.max(0, Math.sin(tm * f2 * Math.PI * 2 + 1.7)) * 0.7;
    let mouse = 0;
    let lean = 0;
    let chin = 0;
    let tidy = 0;
    if (mode === 1) lean = into;
    else if (mode === 2) mouse = into;
    else if (mode === 3) chin = into;
    else if (mode === 4) tidy = into;
    // mouse work: small circles of the hand on the pad
    const mj = reduced ? 0 : Math.sin(tm * 3.1) * 0.5;
    const mk = reduced ? 0 : Math.cos(tm * 2.3) * 0.4;
    this.anchor(T, -1, DESK_KEY_F - 1.2 - lean * 2.5, -2.8 - lean * 0.8, DESK_KEY_U + 0.9 + tapL * (1 - lean) * (1 - chin), hw);
    this.anchor(T, 1, DESK_KEY_F - 1.2 - mouse * 0.8 + mj * mouse - lean * 2.5, lerp(2.8, 8.2, mouse) + mk * mouse + lean * 0.8, DESK_KEY_U + 0.9 + tapR * (1 - mouse) * (1 - lean), hw);
    // reading: sit back a little, the hands rest at the desk edge
    T[P.spinePitch] -= 0.14 * lean;
    T[P.headPitch] += 0.04 * lean;
    // concentration: lean in, left elbow on the desk, chin on the hand
    if (chin > 0) {
      T[P.spinePitch] += 0.12 * chin;
      T[P.anchorL] = hw * (1 - chin);
      this.handTo(T, -1, 5.2, -3.6, 4.6, chin * hw);
      T[P.headRoll] += -0.06 * chin;
      T[P.headPitch] += 0.05 * chin;
    }
    // straighten things on the desk: both hands slide across the desktop
    if (tidy > 0) {
      const s = Math.sin(dt0 * 2.6);
      T[P.anchorLR] += s * 2 * tidy;
      T[P.anchorRR] += s * 2 * tidy;
      T[P.anchorLF] += 2 * tidy;
      T[P.anchorRF] += 2 * tidy;
      T[P.headPitch] += 0.12 * tidy;
    }
    // gaze between the monitors (the second one is to the right), the mouse pulls it right
    const mon = reduced ? 0 : mouse > 0.5 ? 1 : this.monitor;
    T[P.headYaw] = mon === 1 ? 0.3 : mon === -1 ? -0.22 : 0.03;
    T[P.chestYaw] = mon * 0.05;
    // small posture adjustments over time
    if (!reduced) {
      T[P.spinePitch] += wobble(tm * 0.13, 7) * 0.04;
      T[P.headRoll] += wobble(tm * 0.21, 9) * 0.03;
    }
  }

  private brewPose(T: Pose, t: number, rootU: number) {
    const P = PI_;
    const counterU = COUNTER_TOP_Z * Z_SCALE - rootU;
    // a loop: place the mug under the spout and press, wait, take a sip to taste, wait again
    const cyc = t % 7.2;
    const place = env(cyc, 0.0, 0.6, 2.9, 3.4);
    const press = env(cyc, 0.7, 0.9, 1.2, 1.4);
    const sip = env(cyc, 3.5, 4.1, 5.0, 5.6);
    T[P.spinePitch] = 0.1 + place * 0.06;
    T[P.headPitch] = -0.2 + place * 0.06 - sip * 0.16;
    // mug hand: held at the chest when not under the spout
    this.hand(T, 1, 4.5, 0.6, -9.5);
    const mugAnchorW = place;
    this.anchor(T, 1, 13.5, 1.5, counterU + 2.2, mugAnchorW);
    if (sip > 0) {
      T[P.anchorR] *= 1 - sip;
      this.handTo(T, 1, 5, -4.2, 7.2, sip);
    }
    // left hand: presses the button, otherwise rests on the counter edge
    this.anchor(T, -1, 12, -3.5, counterU + 1 + 3 * press - 2.2 * press * press, 1);
    // waiting: a glance at the phone or around
    T[P.headYaw] = env(cyc, 1.6, 2.0, 2.6, 2.9) * -0.3 + env(cyc, 5.9, 6.2, 6.8, 7.1) * 0.35;
  }

  private inspectPose(T: Pose, dt: number, tm: number, reduced: boolean) {
    const P = PI_;
    const inp = this.inputs;
    // at a rack: lean in at the status lights, crouch at the lower units, work on the laptop;
    // the hand traces the units and the head follows it
    if (!reduced) this.inspectPhase += dt / (2.9 + this.actSeed * 1.2);
    const stages = inp.carriesLaptop ? 3 : 2;
    const ph = this.inspectPhase % stages;
    const stage = Math.floor(ph);
    const k = ph - stage;
    const trace = reduced ? 0 : Math.sin(tm * 1.7) * 1.5;
    if (stage === 0) {
      T[P.spinePitch] = 0.34 + 0.06 * Math.sin(k * Math.PI);
      T[P.headPitch] = -0.08 - trace * 0.03;
      this.anchor(T, 1, 15, 2, 33 + trace + k * 5);
      T[P.headYaw] = 0.08;
    } else if (stage === 1) {
      T[P.crouch] = 1;
      T[P.spinePitch] = 0.32;
      T[P.headPitch] = 0.08 + trace * 0.02;
      this.anchor(T, 1, 11.5, 2, 18 + trace * 0.7);
      this.hand(T, -1, 6, 2, -10);
    } else {
      T[P.spinePitch] = 0.1;
      T[P.headPitch] = -0.35 + 0.33;
      this.hand(T, -1, 6, -2.5, -10.5);
      this.hand(T, 1, 6.5, -4, -9.5 + (reduced ? 0 : Math.max(0, Math.sin(tm * 14)) * 0.5));
      // and a look up at the lights now and then
      T[P.headPitch] -= 0.45 * env(k, 0.45, 0.55, 0.7, 0.8);
    }
  }

  private diagnosePose(T: Pose, at: number, tm: number, reduced: boolean) {
    const P = PI_;
    // cycle (~10 s, seeded): crouch with the laptop on the knee and type -> look up at the LEDs ->
    // rise and trace the lights with a finger -> back down to the laptop
    const len = 9.5 + this.actSeed * 2;
    const c = reduced ? 1.5 : at % len;
    const crouchW = 1 - env(c, 5.2, 6.0, 8.2, 9.2);
    const lookUp = env(c, 3.2, 3.6, 4.8, 5.3);
    const traceW = env(c, 5.6, 6.2, 8.0, 8.8);
    T[P.crouch] = 1.35 * crouchW + 0.15;
    T[P.spinePitch] = lerp(0.42, 0.3, traceW);
    T[P.kneeSpread] = 0.3;
    T[P.headPitch] = 0.28 * crouchW * (1 - lookUp) - 0.62 * lookUp - 0.12 * traceW;
    T[P.elbowOut] = 0.3;
    // laptop on the left forearm, the right hand types on it
    const typing = (1 - lookUp) * crouchW;
    const tap = reduced ? 0 : Math.max(0, Math.sin(tm * 15.5)) * 0.6 * typing;
    this.hand(T, -1, 7.5, -0.5, -8);
    this.hand(T, 1, 7.5, -3.2, -7.2 + tap);
    // looking up: the typing hand pauses and rests on the laptop edge
    this.handTo(T, 1, 7, -2, -7.8, lookUp);
    // tracing the lights: right hand up to the units, laptop lowered to the side
    const scan = reduced ? 0 : Math.sin((c - 5.6) * 1.6) * 3;
    this.anchor(T, 1, 14.5, 2.5, 30 + scan, traceW);
    this.handTo(T, -1, 3, 0, -10, traceW);
    T[P.headYaw] = 0.12 * traceW + (reduced ? 0 : wobble(tm * 0.5, 4) * 0.08);
  }

  // one conversational beat on one arm (0 when no stroke is running)
  private strokeArm(T: Pose, side: -1 | 1, scale: number) {
    const s = this.stroke;
    if (!s || (s.hand !== 0 && s.hand !== side)) return 0;
    const k = s.t / s.dur;
    // preparation -> stroke -> hold -> partial retraction
    const w = smoothstep(0, 0.28, k) * (1 - smoothstep(0.62, 1, k));
    const hit = Math.sin(Math.PI * clamp((k - 0.2) / 0.35, 0, 1));
    let f = 7.5;
    let r = 2.2;
    let u = -6.5;
    switch (s.shape) {
      case 0: // open palm, offering
        f = 8.5;
        r = 3;
        u = -6 + hit * 1.2;
        break;
      case 1: // spread, both sides
        f = 6.5;
        r = 5.5;
        u = -7.5 + hit;
        break;
      case 2: // point at the listener
        f = 11;
        r = 0.5;
        u = -3.5 + hit * 0.8;
        break;
      case 3: // chop
        f = 9;
        r = -0.5;
        u = -4.5 - hit * 3;
        break;
      default: // to the chest ("I", "we")
        f = 3.5;
        r = -3.6;
        u = -4.5;
    }
    this.handTo(T, side, f, r, u, w * scale);
    return w * hit;
  }

  private talkPose(T: Pose, present: boolean, reduced: boolean) {
    const P = PI_;
    // home position: hands loosely in front of the belly
    this.hand(T, -1, 4.8, 0.2, -10.2);
    this.hand(T, 1, 5.2, 0.2, -10);
    T[P.elbowOut] = 0.2;
    if (reduced) return;
    const hitL = this.strokeArm(T, -1, 1);
    const hitR = this.strokeArm(T, 1, 1);
    const hit = Math.max(hitL, hitR);
    // head beats ride on the strokes; the head turns a little while talking
    T[P.headPitch] += hit * 0.07 - 0.02;
    T[P.headYaw] += wobble(this.talkBeat * 0.35, 5) * 0.12;
    T[P.headRoll] += wobble(this.talkBeat * 0.28, 6) * 0.05;
    T[P.spinePitch] += hit * 0.03;
    T[P.chestYaw] += (hitR - hitL) * 0.06;
    if (present) {
      // one hand presents toward the board
      this.hand(T, 1, 14, 4, 1);
    }
  }

  private listenPose(T: Pose, tm: number, reduced: boolean) {
    const P = PI_;
    // a personal way of standing while listening
    switch (this.actChoice) {
      case 0:
        this.applyArms(T, "crossArms");
        break;
      case 1:
        // hands clasped in front
        this.hand(T, -1, 4.5, -4.6, -13);
        this.hand(T, 1, 4.8, -4.3, -12.6);
        T[P.elbowOut] = 0.15;
        break;
      case 2:
        // hands behind the back
        this.hand(T, -1, -5.4, -3.4, -13.2);
        this.hand(T, 1, -5.5, -3.2, -13);
        T[P.elbowOut] = 0.35;
        break;
      default:
        // one hand on the hip
        this.hand(T, 1, -0.5, 2.2, -12.5);
        T[P.elbowOut] = 0.6;
    }
    T[P.headRoll] = 0.07;
    T[P.spinePitch] -= 0.02;
    if (reduced) return;
    // nods: down-up twice, lighter the second time
    if (this.nodT >= 0) {
      const s = this.nodT / 0.7;
      T[P.headPitch] += Math.sin(Math.PI * 2 * s) ** 2 * 0.12 * (s < 0.5 ? 1 : 0.6);
    }
    T[P.headRoll] += wobble(tm * 0.2, 8) * 0.04;
  }

  private greetPose(T: Pose, at: number, reduced: boolean) {
    const P = PI_;
    // a friendly wave toward the person, a nod, then a relaxed open stance; repeats with a nod only
    const first = at < 3.2;
    const c = first ? at : (at - 3.2) % 4.2;
    const raise = reduced ? 1 : first ? env(c, 0.05, 0.4, 1.7, 2.1) : env(c, 0.2, 0.5, 0.9, 1.3) * 0.45;
    const wave = reduced ? 0 : Math.sin((c - 0.4) * Math.PI * 2 * 2.3) * env(c, 0.35, 0.5, 1.5, 1.7);
    const side = this.dominant;
    this.handTo(T, side, 3.2, 5.6 + wave * 2.2, 11 - Math.abs(wave) * 0.6, raise);
    T[P.elbowOut] = lerp(0.1, 0.9, raise);
    T[P.spineRoll] += -side * 0.04 * raise;
    T[P.chestYaw] += side * 0.08 * raise;
    const nod = reduced ? 0 : Math.sin(Math.PI * clamp((c - (first ? 1.8 : 0.9)) / 0.45, 0, 1));
    T[P.headPitch] += nod * 0.16;
    T[P.headRoll] += side * -0.06 * raise;
  }

  private pointScreenPose(T: Pose, tm: number, reduced: boolean) {
    const P = PI_;
    const inp = this.inputs;
    // which arm reaches the screen: the one on its side
    let rel = 0.9;
    if (inp.lookAt) rel = wrapAngle(Math.atan2(inp.lookAt.y - this.y, inp.lookAt.x - this.x) - this.yaw);
    rel = clamp(rel, -1.5, 1.5);
    const side: -1 | 1 = rel >= 0 ? 1 : -1;
    const a = Math.abs(rel);
    // the arm reaches toward the screen at about head height, with small emphatic taps
    const tap = reduced ? 0 : Math.max(0, Math.sin(this.talkBeat * 3.1)) * (this.phraseOn ? 0.9 : 0);
    const reach = 14;
    this.hand(T, side, Math.cos(a) * reach, Math.sin(a) * reach - 1, 3 - tap);
    T[P.elbowOut] = 0.35;
    T[P.chestYaw] += side * 0.18;
    // alternate: look at the screen while explaining, then back to the audience
    const toScreen = reduced ? 1 : wobble(tm * 0.32, 11) > -0.25 ? 1 : 0;
    T[P.headYaw] = side * a * 0.75 * toScreen;
    T[P.headPitch] = -0.08 * toScreen;
    // the free hand beats along
    if (!reduced) this.strokeArm(T, (-side) as -1 | 1, 0.8);
    else this.hand(T, (-side) as -1 | 1, 4.5, 0.5, -10.5);
  }

  private waitPose(T: Pose, at: number, tm: number, reduced: boolean) {
    const P = PI_;
    // hands clasped in front or behind; checks the watch every few seconds; looks around
    if (this.actChoice % 2 === 0) {
      this.hand(T, -1, 4.5, -4.6, -13);
      this.hand(T, 1, 4.8, -4.3, -12.6);
      T[P.elbowOut] = 0.15;
    } else {
      this.hand(T, -1, -5.4, -3.4, -13.2);
      this.hand(T, 1, -5.5, -3.2, -13);
      T[P.elbowOut] = 0.35;
    }
    const period = 6.5 + this.actSeed * 3;
    const c = reduced ? 0 : (at + 2) % period;
    const watch = env(c, 0, 0.45, 1.6, 2.1);
    if (watch > 0) {
      this.handTo(T, -1, 6.5, -3.5, -6.5, watch);
      this.handTo(T, 1, 4, -1, -12, watch);
      T[P.headPitch] += 0.4 * watch;
      T[P.headYaw] -= 0.15 * watch;
    }
    // a sigh now and then
    const sigh = reduced ? 0 : env((at + 4) % (period * 1.7), 0, 0.4, 0.6, 1.4);
    T[P.shrug] += 0.4 * sigh - 0.15;
    T[P.headPitch] -= 0.05 * sigh;
    void tm;
  }

  private thinkPose(T: Pose, at: number, tm: number, reduced: boolean) {
    const P = PI_;
    // hand to the chin with the other arm across the waist; every few seconds arms crossed instead
    const period = 11 + this.actSeed * 4;
    const c = reduced ? 0 : (at + this.actChoice * 2.5) % period;
    const crossed = env(c, 6.5, 7.2, period - 0.9, period - 0.2);
    const side = this.dominant;
    // wrist just under the chin: the forearm rises from an elbow resting on the other arm
    this.hand(T, side, 6, -3.4, 1.6 + (reduced ? 0 : wobble(tm * 0.8, 12) * 0.25));
    this.hand(T, (-side) as -1 | 1, 4.8, -4.6, -9);
    T[P.elbowOut] = -0.25;
    if (crossed > 0) {
      const tmp = this.scratch;
      tmp.set(T);
      this.applyArms(tmp, "crossArms");
      for (const i of ARM_FIELDS) T[i] = lerp(T[i], tmp[i], crossed);
    }
    T[P.headRoll] += side * 0.08 * (1 - crossed);
    T[P.headPitch] += 0.06 - (reduced ? 0 : env(c % 4.5, 1.5, 1.9, 2.6, 3.0) * 0.16);
    T[P.spinePitch] += 0.03;
  }

  private clapPose(T: Pose, at: number, reduced: boolean) {
    const P = PI_;
    // a short applause, a beat of smiling, again
    const period = 4.6;
    const c = reduced ? 0.5 : at % period;
    const on = reduced ? 1 : env(c, 0, 0.25, 2.1, 2.5);
    const beat = reduced ? 0 : Math.cos(c * Math.PI * 2 * 3.4);
    // hands meet in front of the chest; apart they open ~5 units
    const open = 0.5 + 0.5 * beat;
    const r = -4.9 + open * 2.6;
    this.handTo(T, -1, 8.2, r, -6.5 + open * 0.5, on);
    this.handTo(T, 1, 8.2, r, -6.5 + open * 0.5, on);
    T[P.elbowOut] = lerp(0.1, 0.45, on);
    T[P.headPitch] -= 0.06 * on;
    if (!reduced) T[P.pelvisU] += Math.max(0, Math.sin(c * Math.PI * 2 * 1.7)) * 0.35 * on;
  }

  private drinkPose(T: Pose, at: number, reduced: boolean) {
    const P = PI_;
    // the mug at the chest; a sip every few seconds (lift, tilt the head, hold, lower)
    this.hand(T, 1, 4.5, 0.6, -9.5);
    const other: -1 | 1 = -1;
    if (this.actChoice % 2 === 0) this.hand(T, other, 0.8, 0.4, -12.8);
    const period = 4.5 + this.actSeed * 2.5;
    const c = reduced ? 0 : at % period;
    const lift = env(c, 1.0, 1.6, 2.6, 3.2);
    const tilt = env(c, 1.5, 1.8, 2.4, 2.7);
    this.handTo(T, 1, 5, -4.2, 7.2, lift);
    T[P.headPitch] -= 0.1 * lift + 0.14 * tilt;
    T[P.elbowOut] = 0.15 + 0.2 * lift;
  }

  private relievedPose(T: Pose, at: number, tm: number, reduced: boolean) {
    const P = PI_;
    // inhale, a long exhale with a wipe of the forehead, the shoulders drop, then a loose stance
    const t = reduced ? 3 : at;
    const inhale = env(t, 0, 0.5, 0.6, 1.0);
    const exhale = env(t, 0.7, 1.2, 1.8, 2.6);
    const relaxed = smoothstep(1.6, 2.8, t);
    T[P.shrug] += 0.6 * inhale - 0.7 * exhale - 0.3 * relaxed;
    T[P.spinePitch] += -0.06 * inhale + 0.14 * exhale + 0.02 * relaxed;
    T[P.headPitch] += -0.18 * inhale + 0.14 * exhale - 0.04 * relaxed;
    const side = this.dominant;
    const wipe = reduced ? 0 : env(t, 0.9, 1.3, 1.9, 2.3);
    const sweep = clamp((t - 1.2) / 0.7, 0, 1);
    this.handTo(T, side, 5.2, lerp(-3, -6, sweep), 8.4, wipe);
    T[P.elbowOut] = lerp(0.1, 0.35, wipe);
    // after: hands loose, a slow sway
    if (relaxed > 0 && !reduced) {
      T[P.pelvisR] += wobble(tm * 0.25, 13) * 0.3 * relaxed;
    }
  }

  private handsOnHips(T: Pose) {
    const P = PI_;
    T[P.handLF] = -0.5;
    T[P.handLR] = 2.2;
    T[P.handLU] = -12.5;
    T[P.handRF] = -0.5;
    T[P.handRR] = 2.2;
    T[P.handRU] = -12.5;
    T[P.elbowOut] = 1.1;
  }

  private applyArms(T: Pose, g: "crossArms" | "handsHips") {
    const P = PI_;
    if (g === "handsHips") {
      this.handsOnHips(T);
      return;
    }
    T[P.handLF] = 4;
    T[P.handLR] = -5.5;
    T[P.handLU] = -8;
    T[P.handRF] = 4.5;
    T[P.handRR] = -5;
    T[P.handRU] = -7.4;
    T[P.elbowOut] = 0.5;
    T[P.anchorL] = 0;
    T[P.anchorR] = 0;
  }

  // SEATED CALL (support desk): the hand on the ear presses the headset cup or holds the handset,
  // the head tilts toward it and nods now and then; the other hand writes a note in short bursts
  private deskCallPose(T: Pose, tm: number, hw: number, reduced: boolean, handOnEar: boolean) {
    const P = PI_;
    T[P.spinePitch] = 0.12;
    T[P.elbowOut] = handOnEar ? 0.85 : 0.35;
    const burst = reduced ? 0 : wobble(tm * 0.45, 5) > 0.15 ? 1 : 0;
    const tap = reduced ? 0.3 : burst * Math.max(0, Math.sin(tm * 2.6 * Math.PI * 2)) * 0.6;
    this.anchor(T, -1, DESK_KEY_F - 1.2, -2.8, DESK_KEY_U + 0.9 + tap, hw);
    if (handOnEar) {
      T[P.anchorR] = 0;
      this.handTo(T, 1, 1.6, -1.1, 8.1, hw);
      T[P.headRoll] = 0.1;
    } else {
      this.anchor(T, 1, DESK_KEY_F - 1.4, 5.5, DESK_KEY_U + 0.9, hw);
    }
    // listening nods: slow, irregular, never in lockstep with a colleague (seeded phase)
    const nod = reduced ? 0 : Math.max(0, wobble(tm * 0.7, 2)) * Math.sin(tm * 5.2);
    T[P.headPitch] = 0.06 + nod * 0.08;
  }

  // SEATED RELIEF after a confirmed fix: lean back, hands behind the head, a long exhale
  private deskReliefPose(T: Pose, at: number, hw: number, reduced: boolean) {
    const P = PI_;
    const into = reduced ? 1 : smoothstep(0, 0.6, at);
    T[P.spinePitch] = 0.1 - 0.24 * into;
    T[P.headPitch] = -0.12 * into;
    T[P.anchorL] = 0;
    T[P.anchorR] = 0;
    T[P.elbowOut] = 1.1 * into;
    this.handTo(T, -1, -1.2, 1.4, 10.2, hw * into);
    this.handTo(T, 1, -1.2, -1.4, 10.2, hw * into);
  }

  // SEATED CALL-OVER when escalating: turn toward the colleague and raise a hand
  private deskCallOverPose(T: Pose, tm: number, hw: number, reduced: boolean) {
    const P = PI_;
    T[P.chestYaw] = 0.32;
    T[P.headYaw] = 0.45;
    T[P.anchorR] = 0;
    const wave = reduced ? 0 : Math.sin(tm * 6) * 0.8;
    this.handTo(T, 1, 3.2, 3.6, 9.4 + wave, hw);
    this.anchor(T, -1, DESK_KEY_F - 1.2, -2.8, DESK_KEY_U + 0.9, hw);
  }

  private phonePose(T: Pose) {
    const P = PI_;
    T[P.handRF] = 6.2;
    T[P.handRR] = -3.2;
    T[P.handRU] = -6.5;
    T[P.handLF] = 3.5;
    T[P.handLR] = -1;
    T[P.handLU] = -10;
    T[P.headPitch] = 0.38;
    T[P.elbowOut] = 0.1;
  }

  private readonly scratch: Pose = newPose();

  private applyGesture(T: Pose, g: Gesture, t: number) {
    const P = PI_;
    // ease in over the first 18 %, out over the last 18 %
    const w = smoothstep(0, 0.18, t) * (1 - smoothstep(0.82, 1, t));
    const set = (i: number, v: number) => {
      T[i] = lerp(T[i], v, w);
    };
    const seated = this.inputs.seated || this.inputs.lounging;
    switch (g) {
      case "look": {
        const sweep = Math.sin(t * Math.PI * 2) * 0.75;
        set(P.headYaw, sweep);
        set(P.chestYaw, sweep * 0.25);
        break;
      }
      case "watch":
        set(P.handLF, 6.5);
        set(P.handLR, -3.5);
        set(P.handLU, -6.5);
        set(P.anchorL, 0);
        set(P.headPitch, 0.42);
        set(P.headYaw, -0.15);
        break;
      case "phone":
        set(P.handRF, 6.2);
        set(P.handRR, -3.2);
        set(P.handRU, -6.5);
        set(P.anchorR, 0);
        set(P.headPitch, 0.38);
        break;
      case "stretch":
        set(P.handLF, 0.5);
        set(P.handLR, 0.5);
        set(P.handLU, 16);
        set(P.handRF, 0.5);
        set(P.handRR, 0.5);
        set(P.handRU, 16);
        set(P.anchorL, 0);
        set(P.anchorR, 0);
        set(P.spinePitch, seated ? -0.15 : -0.12);
        set(P.headPitch, -0.25);
        break;
      case "scratch":
        set(P.handRF, 0.5);
        set(P.handRR, -0.5);
        set(P.handRU, 10.5 + Math.sin(t * 40) * 0.5);
        set(P.anchorR, 0);
        set(P.elbowOut, 1);
        set(P.headRoll, -0.1);
        break;
      case "glasses":
        set(P.handRF, 5);
        set(P.handRR, -4.4);
        set(P.handRU, 9);
        set(P.anchorR, 0);
        set(P.headPitch, 0.05);
        break;
      case "sip":
      case "yawn":
        set(P.handRF, 5);
        set(P.handRR, -4.2);
        set(P.handRU, 7.2);
        set(P.anchorR, 0);
        // the head tilts back with the mug at the top of the sip
        set(P.headPitch, g === "sip" ? -0.1 - 0.12 * env(t, 0.3, 0.45, 0.6, 0.75) : -0.2);
        break;
      case "crossArms":
      case "handsHips": {
        const tmp = this.scratch;
        tmp.set(T);
        this.applyArms(tmp, g);
        for (const i of ARM_FIELDS) set(i, tmp[i]);
        break;
      }
      case "fidget": {
        const f = Math.sin(t * 38) * 0.35;
        set(P.handLF, 5);
        set(P.handLR, -4.4 + f);
        set(P.handLU, -10.5);
        set(P.handRF, 5.3);
        set(P.handRR, -4.1 - f);
        set(P.handRU, -10.2 + f * 0.5);
        set(P.anchorL, 0);
        set(P.anchorR, 0);
        set(P.headPitch, 0.12);
        set(P.elbowOut, 0.2);
        break;
      }
      case "tidy": {
        const s = Math.sin(t * Math.PI * 4);
        if (seated) {
          set(P.anchorLR, -4 + s * 2);
          set(P.anchorRR, 4 + s * 2);
          set(P.anchorLF, DESK_KEY_F + 1);
          set(P.anchorRF, DESK_KEY_F + 1);
        }
        set(P.headPitch, 0.18);
        break;
      }
      case "chin":
        set(P.handRF, 6);
        set(P.handRR, -3.4);
        set(P.handRU, 1.6);
        set(P.anchorR, 0);
        set(P.headRoll, 0.07);
        set(P.spinePitch, T[P.spinePitch] + 0.06);
        break;
      case "neck": {
        // a hand to the back of the neck, the head rolls to one side then the other
        set(P.handRF, -1.5);
        set(P.handRR, -3);
        set(P.handRU, 7.5);
        set(P.anchorR, 0);
        set(P.elbowOut, 1.1);
        set(P.headRoll, Math.sin(t * Math.PI * 2) * 0.22);
        set(P.headPitch, 0.12);
        break;
      }
      case "cheer": {
        const hop = Math.max(0, Math.sin(t * Math.PI * 4));
        const pump = Math.sin(t * Math.PI * 4) * 1.2;
        set(P.handLF, 2.5);
        set(P.handLR, 6.5);
        set(P.handLU, 15.5 + pump);
        set(P.handRF, 2.5);
        set(P.handRR, 6.5);
        set(P.handRU, 15.5 - pump);
        set(P.anchorL, 0);
        set(P.anchorR, 0);
        set(P.headPitch, -0.2);
        if (!seated) T[P.pelvisU] += hop * 2.5 * w;
        break;
      }
      case "brew":
      case "shiftWeight":
        break;
    }
  }

  // ---- gestures scheduler ---------------------------------------------------------------------------

  private gesturePool(): readonly Gesture[] {
    const inp = this.inputs;
    if (inp.gestures) return inp.gestures;
    if (inp.lounging) return ["look", "phone", "stretch", "neck"];
    if (inp.mood === "tired") return ["yawn", "stretch", "look", "neck"];
    if (inp.mood === "panic" || inp.mood === "running") return [];
    const habits = this.look.habits.filter((h) => h !== "shiftWeight") as Gesture[];
    const extra: Gesture[] = inp.seated ? ["neck", "chin"] : ["fidget"];
    return habits.length ? [...habits, ...extra] : ["look", ...extra];
  }

  private updateGesture(dt: number) {
    const inp = this.inputs;
    const canGesture =
      !inp.reduced &&
      this.moveAmt < 0.2 &&
      !this.sitSeq &&
      !inp.cheering &&
      !inp.brewing &&
      !inp.leaning &&
      !inp.wary &&
      !inp.action &&
      !inp.activity &&
      this.startleT < 0 &&
      this.exertion < 0.5;
    if (this.gesture) {
      this.gestureT += dt;
      if (this.gestureT >= this.gestureDur || !canGesture) {
        this.lastGesture = this.gesture;
        this.gesture = null;
        this.onGestureChange?.(null);
        this.nextGestureIn = (4 + this.rand() * 8) / this.look.tempo;
      }
      return;
    }
    if (!canGesture) return;
    this.nextGestureIn -= dt;
    if (this.nextGestureIn > 0) return;
    let pool = this.gesturePool().filter((g) => {
      // seated people keep their hands for the keyboard except for a sip, a stretch, a glance
      if (inp.typing) return g === "sip" || g === "stretch" || g === "look" || g === "watch" || g === "glasses" || g === "scratch" || g === "neck" || g === "chin";
      if (g === "glasses") return this.look.eyewear !== "none";
      if ((inp.holdsMug || inp.carriesLaptop) && (g === "crossArms" || g === "handsHips" || g === "stretch" || g === "fidget")) return false;
      if ((inp.seated || inp.lounging) && (g === "crossArms" || g === "handsHips" || g === "fidget")) return false;
      if (!(inp.seated || inp.lounging) && g === "tidy") return false;
      return true;
    });
    if (inp.holdsMug && !pool.includes("sip")) pool = [...pool, "sip"];
    if (pool.length === 0) {
      this.nextGestureIn = 3;
      return;
    }
    let g = pool[Math.floor(this.rand() * pool.length) % pool.length];
    // avoid doing the same thing twice in a row
    if (g === this.lastGesture && pool.length > 1) g = pool[(pool.indexOf(g) + 1) % pool.length];
    this.gesture = g;
    this.gestureT = 0;
    this.gestureDur = GESTURE_DUR[g] * (0.85 + this.rand() * 0.3);
    this.onGestureChange?.(g);
  }

  // ---- face -----------------------------------------------------------------------------------------

  private computeFace(dt: number) {
    const F = this.faceTarget;
    const inp = this.inputs;
    const act = inp.activity;
    const reduced = inp.reduced;
    F.eyeOpen = 1;
    F.browRaise = 0;
    F.browFurrow = 0;
    F.browWorry = 0;
    F.smile = 0.15;
    F.mouthOpen = 0;
    F.lookX = 0;
    F.lookY = 0;
    F.blush = 0;
    F.sweat = 0;
    switch (inp.mood) {
      case "panic":
        F.browWorry = 0.9;
        F.browRaise = 0.4;
        F.eyeOpen = 1.2;
        F.smile = -0.55;
        F.mouthOpen = 0.35;
        F.sweat = 1;
        break;
      case "running":
        F.browFurrow = 0.6;
        F.smile = -0.15;
        F.mouthOpen = 0.15;
        break;
      case "tired":
        F.eyeOpen = 0.55;
        F.browWorry = 0.3;
        F.smile = -0.1;
        break;
      case "happy":
        F.smile = 0.85;
        F.eyeOpen = 0.85;
        F.blush = 0.5;
        break;
      case "recovering":
        F.smile = 0.45;
        F.browRaise = 0.2;
        break;
      default:
        break;
    }
    // the eyes lead the head on a glance
    if (!reduced && !inp.typing && !act) F.lookX = this.glanceYaw * 0.9;
    if (inp.typing) {
      F.browFurrow = Math.max(F.browFurrow, 0.3);
      F.lookY = 0.3;
      if (inp.mood === "idle") F.smile = 0.05;
      if (!reduced && this.deskMode === 3) F.browFurrow = Math.max(F.browFurrow, 0.55);
      if (!reduced) F.lookX = this.monitor * 0.4;
    }
    if (act === "inspect" || act === "diagnose") {
      F.browFurrow = Math.max(F.browFurrow, act === "diagnose" ? 0.75 : 0.55);
      F.smile = Math.min(F.smile, -0.05);
    }
    if (act === "listen") {
      F.smile = Math.max(F.smile, 0.25);
      if (this.nodT >= 0) F.browRaise = Math.max(F.browRaise, 0.3 * Math.sin((Math.PI * this.nodT) / 0.7));
    }
    if (act === "greet") {
      F.smile = Math.max(F.smile, 0.8);
      F.browRaise = Math.max(F.browRaise, 0.45);
      F.eyeOpen = Math.min(F.eyeOpen, 0.9);
      F.mouthOpen = Math.max(F.mouthOpen, reduced ? 0 : 0.2 * env(this.actT, 0.3, 0.5, 1.0, 1.3));
    }
    if (act === "think") {
      F.browFurrow = Math.max(F.browFurrow, 0.4);
      F.lookY = -0.55;
      F.lookX = 0.35 * this.dominant;
      F.smile = Math.min(F.smile, 0.05);
    }
    if (act === "wait") F.smile = Math.min(F.smile, 0.02);
    if (act === "clap") {
      F.smile = 1;
      F.mouthOpen = Math.max(F.mouthOpen, 0.35);
      F.browRaise = Math.max(F.browRaise, 0.5);
      F.eyeOpen = 0.85;
    }
    if (act === "drink") {
      const period = 4.5 + this.actSeed * 2.5;
      const c = reduced ? 0 : this.actT % period;
      F.eyeOpen = 1 - 0.45 * env(c, 1.5, 1.8, 2.4, 2.7);
    }
    if (act === "relieved") {
      const t = reduced ? 3 : this.actT;
      const exhale = env(t, 0.7, 1.2, 1.8, 2.6);
      F.eyeOpen = 1 - 0.6 * exhale;
      F.mouthOpen = Math.max(F.mouthOpen, 0.35 * exhale);
      F.smile = lerp(F.smile, 0.55, smoothstep(1.6, 2.8, t));
      F.browWorry = Math.max(0, F.browWorry - 0.5);
    }
    if (inp.wary) {
      F.browWorry = Math.max(F.browWorry, 0.5);
      F.eyeOpen = Math.max(F.eyeOpen, 1.1);
      F.smile = Math.min(F.smile, -0.2);
    }
    if (inp.cheering) {
      F.smile = 1;
      F.mouthOpen = 0.6;
      F.browRaise = 0.6;
      F.eyeOpen = 0.8;
    }
    if (act === "talk" || act === "present" || act === "point-screen" || act === "phone") {
      if (!reduced && this.phraseOn) {
        // syllables: irregular open/close, brows lift on the stressed beats
        const syl = Math.max(0, Math.sin(this.talkBeat * 9.3) * 0.7 + Math.sin(this.talkBeat * 5.1 + 1) * 0.3);
        F.mouthOpen = Math.max(F.mouthOpen, syl * 0.45);
        const s = this.stroke;
        if (s) F.browRaise = Math.max(F.browRaise, 0.4 * Math.sin((Math.PI * s.t) / s.dur));
      }
      F.smile = Math.max(F.smile, 0.2);
    }
    if (this.gesture === "yawn") {
      const t = this.gestureT / this.gestureDur;
      F.mouthOpen = Math.sin(Math.PI * clamp((t - 0.15) / 0.6, 0, 1)) * 0.95;
      F.eyeOpen = 0.3;
    } else if (this.gesture === "watch" || this.gesture === "phone") {
      F.lookY = 0.8;
    } else if (this.gesture === "look") {
      F.lookX = Math.sin((this.gestureT / this.gestureDur) * Math.PI * 2) * 0.8;
    } else if (this.gesture === "chin") {
      F.lookY = -0.4;
      F.browFurrow = Math.max(F.browFurrow, 0.4);
    }
    // out of breath: the mouth opens with each breath
    if (this.exertion > 0.05) {
      F.mouthOpen = Math.max(F.mouthOpen, this.exertion * (0.18 + 0.22 * this.breath));
      F.browWorry = Math.max(F.browWorry, this.exertion * 0.25);
    }
    // micro-expressions: a brief brow lift, a half smile, a lip press, a squint
    if (!reduced && this.microT >= 0 && !inp.cheering && inp.mood !== "panic") {
      const w = Math.sin((Math.PI * this.microT) / 0.8);
      if (this.microKind === 0) F.browRaise += 0.25 * w;
      else if (this.microKind === 1) F.smile += 0.2 * w;
      else if (this.microKind === 2) F.smile -= 0.12 * w;
      else F.eyeOpen *= 1 - 0.18 * w;
    }
    if (this.reliefT >= 0) {
      const exhale = env(this.reliefT, 0.5, 0.9, 1.3, 2.0);
      F.mouthOpen = Math.max(F.mouthOpen, 0.3 * exhale);
      F.eyeOpen *= 1 - 0.4 * exhale;
    }
    if (this.startleT >= 0) {
      F.eyeOpen = 1.3;
      F.browRaise = 1;
      F.mouthOpen = 0.45;
      F.smile = -0.2;
    }

    // blinks: a quick close every 2-6 s, occasionally a double blink
    if (!reduced) {
      if (this.blinkT >= 0) {
        this.blinkT += dt;
        if (this.blinkT > 0.16) {
          this.blinkT = -1;
          this.blinkIn = this.rand() < 0.18 ? 0.22 : 2 + this.rand() * 4;
        }
      } else {
        this.blinkIn -= dt;
        if (this.blinkIn <= 0) this.blinkT = 0;
      }
      if (this.blinkT >= 0) F.eyeOpen *= Math.abs(Math.cos((this.blinkT / 0.16) * Math.PI));
    }
  }

  private smoothFace(dt: number) {
    const k = approach(dt, 0.09);
    const f = this.face;
    const t = this.faceTarget;
    // eyelids follow instantly so blinks stay crisp; the eyes saccade faster than the brows move
    f.eyeOpen = t.eyeOpen;
    f.browRaise += (t.browRaise - f.browRaise) * k;
    f.browFurrow += (t.browFurrow - f.browFurrow) * k;
    f.browWorry += (t.browWorry - f.browWorry) * k;
    f.smile += (t.smile - f.smile) * k;
    f.mouthOpen += (t.mouthOpen - f.mouthOpen) * approach(dt, 0.05);
    const ke = approach(dt, 0.035);
    f.lookX += (t.lookX - f.lookX) * ke;
    f.lookY += (t.lookY - f.lookY) * ke;
    f.blush += (t.blush - f.blush) * k;
    f.sweat += (t.sweat - f.sweat) * k;
  }

  private updateSecondary(dt: number) {
    // lateral screen acceleration of the root drives hair / lanyard sway (exact spring sub-steps)
    const lateral = this.yawVel * 0.6 + this.accel * 0.25 * facingCamera(this.yaw);
    const k = 60;
    const c = 7;
    const n = dt > 1 / 50 ? Math.ceil(dt * 60) : 1;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -k * this.swingX - c * this.swingV - lateral * 6;
      this.swingV += a * h;
      this.swingX = clamp(this.swingX + this.swingV * h, -3, 3);
    }
    if (this.moveAmt > 0.2) this.swingX += Math.sin(this.phase * Math.PI * 4) * 0.02 * this.moveAmt;
  }

  // ---- solve ----------------------------------------------------------------------------------------

  private solve(dt: number) {
    const inp = this.inputs;
    const d = this.dims;
    const P = PI_;
    const sit = clamp(this.pose[P.sit], 0, 1);
    const floorU = -this.zU;
    // seated / lounging feet: on the floor in front of the seat
    const seatF = 7 + this.pose[P.footForward];
    const spread = 3 + this.pose[P.kneeSpread] * 2.5;
    const footL = d.footLen;
    for (const i of [0, 1] as const) {
      const foot = this.feet[i];
      const side = i === 0 ? -1 : 1;
      const [ff, fr] = this.proj.fromGrid(foot.x - this.x, foot.y - this.y);
      const fyaw = wrapAngle(foot.yaw - this.yaw);
      // the foot rolls over its heel (heel strike) or its ball (heel peel) instead of its ankle
      const p = foot.pitch * (1 - sit);
      let dF = 0;
      let dU = 0;
      if (p < 0) {
        dF = -0.72 * footL * (1 - Math.cos(p));
        dU = 0.72 * footL * Math.sin(-p);
      } else if (p > 0) {
        dF = -0.28 * footL * (1 - Math.cos(p));
        dU = 0.28 * footL * Math.sin(p);
      }
      const standAnkle: V3 = [ff + Math.cos(fyaw) * dF, fr + Math.sin(fyaw) * dF, floorU + d.ankleH + foot.lift + dU];
      let ankle: V3 = standAnkle;
      if (sit > 0.001) {
        const seated: V3 = [seatF, side * spread, floorU + d.ankleH];
        ankle = [lerp(standAnkle[0], seated[0], sit), lerp(standAnkle[1], seated[1], sit), lerp(standAnkle[2], seated[2], sit)];
      }
      // stomp: the free foot taps the floor
      if (inp.action === "stomp" && i === 1 && !inp.seated) ankle[2] += Math.max(0, Math.sin(this.time * 9)) * 1.6;
      const fi = this.footInputs[i];
      fi.ankle = ankle;
      fi.pitch = p;
      fi.yaw = fyaw * (1 - sit);
    }
    // the pelvis height in WORLD space: lerp(standing, on the seat) by the sit amount, whatever the
    // root's own z is doing (the scene's z segment and the body's descent run on different clocks)
    const seatComp = this.seatU * sit - this.zU;
    // grounded bob: the pelvis cannot rise higher than the planted legs reach
    if (sit < 0.5) {
      const saved0 = this.pose[P.pelvisU];
      this.pose[P.pelvisU] = saved0 + seatComp;
      const limit = maxPelvisU(d, this.pose, [this.footInputs[0].ankle, this.footInputs[1].ankle]);
      this.pose[P.pelvisU] = saved0;
      const standU = lerp(d.hipH + d.pelvisAboveHip, 3.6 + d.pelvisAboveHip, sit) + this.pose[P.pelvisU] + seatComp - this.pose[P.crouch] * 7;
      const need = Math.max(0, standU - limit);
      this.ikDrop += (need - this.ikDrop) * (need > this.ikDrop ? approach(dt, 0.012) : approach(dt, 0.045));
      if (dt === 0) this.ikDrop = need;
    } else {
      this.ikDrop *= 1 - approach(dt, 0.06);
    }
    const saved = this.pose[P.pelvisU];
    this.pose[P.pelvisU] = saved + seatComp - this.ikDrop;
    this.skeleton = solveSkeleton(this.pose, d, this.footInputs, this.breath * (1 + this.exertion * 1.5), this.skeleton);
    this.pose[P.pelvisU] = saved;
  }

  private labelState(): AnimState {
    const inp = this.inputs;
    const act = inp.activity;
    if (this.moveAmt > 0.5) return this.runAmt > 0.5 ? "run" : "walk";
    if (inp.lounging) return "lounge";
    if (inp.seated) return inp.typing ? "type" : "sit";
    if (inp.leaning) return "lean";
    if (inp.brewing) return "brew";
    if (inp.action) return inp.action;
    if (act === "inspect") return "inspect";
    if (act === "talk" || act === "present") return "talk";
    if (act === "phone" || this.gesture === "phone") return "phone";
    if (act) return act;
    if (inp.cheering) return "cheer";
    if (inp.mood === "panic") return "panic";
    return "stand";
  }

  get reacting(): boolean {
    return this.startleT >= 0;
  }

  get gait(): "still" | "walk" | "run" {
    if (this.moveAmt < 0.5 || this.inputs.seated) return "still";
    return this.runAmt > 0.5 ? "run" : "walk";
  }
}

const ARM_FIELDS = [PI_.handLF, PI_.handLR, PI_.handLU, PI_.handRF, PI_.handRR, PI_.handRU, PI_.elbowOut, PI_.anchorL, PI_.anchorR] as const;
