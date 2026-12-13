// CHARACTER ANIMATOR: turns the inputs a scene component gives a person (where to be, how fast to
// get there, what they are doing, how they feel) into a pose every frame.
//
// Layers, evaluated in order and blended into a target pose that the live pose chases smoothly:
//   1. activity   - stand, sit, type, lounge, brew, inspect, talk, point, paddle, cheer, panic ...
//   2. locomotion - counter-swinging arms, pelvis bob/sway/twist, lean into speed, head stabilised
//   3. gestures   - per-person idle clips (look around, watch, phone, stretch, sip, scratch ...)
//   4. reactions  - one-shot startle when an alarm hits, anticipation before a walk, settle after
//   5. emotion    - posture, breathing tempo and the face (brows, eyes, mouth) from the live mood
// Feet are planted in WORLD space and only move during a step, so nobody slides on the floor; the
// pelvis height is limited by leg reach (2-bone IK), which produces a physically grounded bob.
//
// Nothing here reads or writes simulation state. The inputs come from the scene components, which
// derive them from the authoritative telemetry.

import { Z_SCALE } from "../isoMath";
import { COUNTER_TOP_Z, DESK_KEYBOARD_OFFSET, DESK_TOP_Z, SEAT_OFFSET, SEAT_Z } from "../officeGeometry";
import type { CharacterAppearance } from "./appearance";
import { seededRandom } from "./appearance";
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
  | "shiftWeight";
export type Action = "point" | "stomp" | "paddle";
export type Activity = "inspect" | "talk" | "present" | "phone" | "listen";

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
}

const newFoot = (): Foot => ({ x: 0, y: 0, yaw: 0, stepping: false, fromX: 0, fromY: 0, toX: 0, toY: 0, fromYaw: 0, toYaw: 0, t: 0, dur: 0.3, height: 2, lift: 0, pitch: 0 });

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
};

const RUN_START = 2.0;
const RUN_FULL = 2.8;
const DESK_KEY_F = (SEAT_OFFSET.y - DESK_KEYBOARD_OFFSET.y) * TILE_UNITS;
const DESK_KEY_U = (DESK_TOP_Z - SEAT_Z) * Z_SCALE;
const DESK_EDGE_F = (SEAT_OFFSET.y - 0.55) * TILE_UNITS;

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
  | "talk"
  | "cheer"
  | "panic"
  | "point"
  | "stomp"
  | "paddle"
  | "phone";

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
  private phase = 0;
  private prevU: [number, number] = [0, 0.5];
  runAmt = 0;
  private moveAmt = 0;
  private ikDrop = 0;
  private time = 0;
  private breathT = 0;
  breath = 0;

  // gestures / reactions
  gesture: Gesture | null = null;
  private gestureT = 0;
  private gestureDur = 0;
  private nextGestureIn = 3;
  private startleT = -1;
  private anticipateT = -1;
  private settleT = -1;
  private blinkIn = 2;
  private blinkT = -1;
  private weightSide = 1;
  private nextWeightShift = 6;
  private talkBeat = 0;
  private inspectPhase = 0;
  private rand: () => number;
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
    this.rand = seededRandom(Math.floor(look.height * 1e6) ^ look.key.length * 7919);
    this.inputs = inputs;
    this.nextGestureIn = 2 + this.rand() * 6;
    this.blinkIn = 1 + this.rand() * 3;
    this.nextWeightShift = 3 + this.rand() * 6;
    this.snapTo(inputs);
    this.skeleton = solveSkeleton(this.pose, this.dims, this.footInputs, 0);
  }

  // ---- inputs ------------------------------------------------------------------------------------

  setInputs(next: AnimInputs, nowMs: number) {
    const prev = this.inputs;
    this.inputs = next;
    const moved = next.x !== prev.x || next.y !== prev.y || next.z !== prev.z;
    if (!this.initialized) return;
    if (moved) {
      const zU = next.z * Z_SCALE;
      const dist = Math.hypot(next.x - this.x, next.y - this.y);
      const zChange = Math.abs(zU - this.zU) > 0.5;
      // sitting down / standing up in place never snaps: the body lowers over a short beat
      if (!next.reduced && zChange && dist < 0.3) {
        this.seg = { fx: this.x, fy: this.y, fz: this.zU, tx: next.x, ty: next.y, tz: zU, start: nowMs, dur: Math.max(520, next.travelMs), delay: 0, easing: "ease-in-out", short: true };
      } else if (next.reduced || next.travelMs <= 0) {
        this.x = next.x;
        this.y = next.y;
        this.zU = zU;
        this.seg = null;
        this.resetFeet();
      } else {
        const fromRest = this.speed < 0.15 && dist > 0.25;
        const delay = fromRest && !next.seated && next.easing !== "linear" ? Math.min(0.14, next.travelMs / 4000) : 0;
        const dur = zChange ? Math.max(480, next.travelMs) : next.travelMs;
        this.seg = { fx: this.x, fy: this.y, fz: this.zU, tx: next.x, ty: next.y, tz: zU, start: nowMs, dur, delay: delay * 1000, easing: next.easing, short: dist < 0.3 };
        if (delay > 0) this.anticipateT = 0;
      }
    }
    if (next.alarmed && !this.wasAlarmed && !next.reduced) this.startleT = 0;
    this.wasAlarmed = next.alarmed;
  }

  snapTo(inputs: AnimInputs) {
    this.inputs = inputs;
    this.x = inputs.x;
    this.y = inputs.y;
    this.zU = inputs.z * Z_SCALE;
    this.yaw = inputs.restYaw ?? this.yaw;
    this.proj.setYaw(this.yaw);
    this.wasAlarmed = inputs.alarmed;
    this.resetFeet();
    // start already in the resting pose for the current activity (no blend from a T-pose)
    this.composeTarget(0);
    this.pose.set(this.target);
    this.computeFace(0);
    Object.assign(this.face, this.faceTarget);
    this.initialized = true;
  }

  private restFootTarget(i: 0 | 1, yaw: number): [number, number] {
    const side = i === 0 ? -1 : 1;
    const ws = this.inputs.reduced ? 0 : this.weightSide;
    // a relaxed contrapposto stance: the loaded foot under the hip, the free one slightly forward
    const f = side === ws ? -0.6 : 1.2;
    const r = side * (2.6 + (this.look.build === "heavy" ? 0.5 : 0));
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return [this.x + (f * c - r * s) / TILE_UNITS, this.y + (f * s + r * c) / TILE_UNITS];
  }

  private resetFeet() {
    for (const i of [0, 1] as const) {
      const [fx, fy] = this.restFootTarget(i, this.yaw);
      const foot = this.feet[i];
      foot.x = fx;
      foot.y = fy;
      foot.yaw = this.yaw;
      foot.stepping = false;
      foot.lift = 0;
      foot.pitch = 0;
    }
  }

  // ---- per-frame ---------------------------------------------------------------------------------

  update(dt: number, nowMs: number): void {
    const inp = this.inputs;
    this.time += dt;
    if (inp.reduced) {
      this.x = inp.x;
      this.y = inp.y;
      this.zU = inp.z * Z_SCALE;
      this.seg = null;
      this.speed = 0;
      this.moveAmt = 0;
      if (inp.restYaw !== null) this.yaw = inp.restYaw;
      this.proj.setYaw(this.yaw);
      this.resetFeet();
      this.gesture = null;
      this.composeTarget(dt);
      this.pose.set(this.target);
      this.computeFace(dt);
      Object.assign(this.face, this.faceTarget);
      this.face.eyeOpen = 1;
      this.solve();
      this.state = this.labelState();
      return;
    }

    // ---- root motion ----
    const px = this.x;
    const py = this.y;
    if (this.seg) {
      const s = this.seg;
      const elapsed = nowMs - s.start - s.delay;
      const span = Math.max(1, s.dur - s.delay);
      const t = clamp(elapsed / span, 0, 1);
      const p = travelProgress(t, s.easing);
      this.x = s.fx + (s.tx - s.fx) * p;
      this.y = s.fy + (s.ty - s.fy) * p;
      // the vertical part (sitting down / standing up) eases separately so the body lowers only
      // near the seat and rises before stepping off
      const up = s.tz > s.fz;
      const zt = up ? smoothstep(0.55, 1, t) : smoothstep(0, 0.45, t);
      this.zU = s.fz + (s.tz - s.fz) * (s.tz === s.fz ? 1 : zt);
      if (t >= 1) this.seg = null;
    }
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

    // ---- facing ----
    let yawTarget = this.yaw;
    const shuffling = this.seg?.short ?? false;
    if (moving && !shuffling) yawTarget = Math.atan2(this.vy, this.vx);
    else if (shuffling) yawTarget = inp.restYaw ?? this.yaw;
    else if (this.seg && this.anticipateT >= 0) yawTarget = Math.atan2(this.seg.ty - this.seg.fy, this.seg.tx - this.seg.fx);
    else if (inp.restYaw !== null) yawTarget = inp.restYaw;
    const err = wrapAngle(yawTarget - this.yaw);
    const omega = moving ? 9 + this.runAmt * 5 : this.anticipateT >= 0 ? 16 : 7;
    // critically damped angular spring: turns ease in and out instead of snapping
    const acc = omega * omega * err - 2 * omega * this.yawVel;
    this.yawVel += acc * dt;
    this.yaw = wrapAngle(this.yaw + this.yawVel * dt);
    this.proj.setYaw(this.yaw);

    // ---- reactions & timers ----
    if (this.anticipateT >= 0) {
      this.anticipateT += dt;
      if (this.anticipateT > 0.35) this.anticipateT = -1;
    }
    if (this.startleT >= 0) {
      this.startleT += dt;
      if (this.startleT > 0.9) this.startleT = -1;
    }
    if (!moving && this.moveAmt > 0.5 && this.settleT < 0) this.settleT = 0;
    if (this.settleT >= 0) {
      this.settleT += dt;
      if (this.settleT > 0.45) this.settleT = -1;
    }
    this.breathT += (dt / this.breathPeriod()) * this.look.tempo;
    this.breath = Math.sin(this.breathT * Math.PI * 2) * 0.5 + 0.5;

    this.advanceGait(dt);
    this.updateGesture(dt);
    this.composeTarget(dt);
    const sitting = this.target[PI_.sit] > 0.5;
    smoothPose(this.pose, this.target, dt, this.startleT >= 0 ? 0.06 : 0.14, inp.typing ? 0.06 : 0.11, sitting ? 0.2 : 0.16);
    this.computeFace(dt);
    this.smoothFace(dt);
    this.updateSecondary(dt);
    this.solve();
    this.state = this.labelState();
  }

  private breathPeriod(): number {
    const m = this.inputs.mood;
    if (m === "panic" || m === "running") return 2.0;
    if (m === "tired") return 4.6;
    if (m === "recovering") return 3.8;
    return 3.4;
  }

  // ---- gait & feet --------------------------------------------------------------------------------

  private strideTiles(): number {
    const v = this.speed;
    const walk = 0.62 + 0.3 * v;
    const run = 0.95 + 0.33 * v;
    return lerp(walk, run, this.runAmt) * (this.look.height / Math.sqrt(this.look.tempo));
  }

  private advanceGait(dt: number) {
    const inp = this.inputs;
    const seatedish = inp.seated || inp.lounging || this.pose[PI_.sit] > 0.45;
    const L = this.strideTiles();
    const support = lerp(0.6, 0.36, this.runAmt);
    const moving = this.speed > 0.06;
    if (moving && !seatedish) this.phase += (this.speed * dt) / L;
    const dirX = moving ? this.vx / (this.speed || 1) : Math.cos(this.yaw);
    const dirY = moving ? this.vy / (this.speed || 1) : Math.sin(this.yaw);

    for (const i of [0, 1] as const) {
      const foot = this.feet[i];
      const u = this.phase + i * 0.5 - Math.floor(this.phase + i * 0.5);
      const pu = this.prevU[i];
      this.prevU[i] = u;
      if (seatedish) continue;
      // phase-driven liftoff while walking: the foot leaves the ground at the end of its stance
      const crossed = moving && ((pu < support && u >= support) || (pu > u && (pu < support || u >= support)));
      // safety net: a planted foot left too far behind (a skipped liftoff, a sharp turn, a sudden
      // speed change) steps right away instead of stretching the leg across the floor
      const [relF, relR] = this.proj.fromGrid(foot.x - this.x, foot.y - this.y);
      const stray = moving && (-relF > L * TILE_UNITS * 0.62 || Math.hypot(relF, relR) > L * TILE_UNITS * 0.85);
      const other = this.feet[i === 0 ? 1 : 0];
      const allowed = !other.stepping || this.runAmt > 0.5 || Math.hypot(relF, relR) > L * TILE_UNITS * 0.85;
      if ((crossed || stray) && !foot.stepping && allowed) {
        const swingT = clamp(((1 - support) * L) / Math.max(this.speed, 0.35), 0.12, 0.55);
        const side = i === 0 ? -1 : 1;
        const lat = side * 2.5;
        const ahead = (support * L * 0.5) + this.speed * swingT;
        // predicted landing: where the root will be, plus half a stance ahead, on this foot's side
        const lx = this.x + dirX * ahead + (-dirY * lat) / TILE_UNITS;
        const ly = this.y + dirY * ahead + (dirX * lat) / TILE_UNITS;
        this.startStep(foot, lx, ly, Math.atan2(dirY, dirX), swingT, lerp(2.4, 5.2, this.runAmt));
      }
    }

    // idle: re-plant a foot that ended up far from a comfortable stance (after stopping or turning)
    if (!moving && !seatedish && !this.feet[0].stepping && !this.feet[1].stepping) {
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
      if (worst >= 0 && worstErr > 4.2) {
        const i = worst as 0 | 1;
        const [rx, ry] = this.restFootTarget(i, this.yaw);
        this.startStep(this.feet[i], rx, ry, this.yaw, 0.26 / this.look.tempo, 1.8);
      }
    }

    for (const i of [0, 1] as const) {
      const foot = this.feet[i];
      if (foot.stepping) {
        foot.t += dt / foot.dur;
        const s = clamp(foot.t, 0, 1);
        const e = s * s * (3 - 2 * s);
        foot.x = foot.fromX + (foot.toX - foot.fromX) * e;
        foot.y = foot.fromY + (foot.toY - foot.fromY) * e;
        foot.yaw = foot.fromYaw + wrapAngle(foot.toYaw - foot.fromYaw) * e;
        foot.lift = Math.sin(Math.PI * s) * foot.height;
        // toe-off early in the swing, heel-strike at the end
        foot.pitch = -0.55 * Math.sin(Math.PI * Math.min(1, s * 2)) * (s < 0.5 ? 1 : 0) + 0.32 * smoothstep(0.7, 1, s) * (1 - smoothstep(0.97, 1, s));
        if (foot.t >= 1) {
          foot.stepping = false;
          foot.lift = 0;
          foot.pitch = 0;
        }
      } else if (moving) {
        // planted foot behind the body peels its heel off the floor before liftoff
        const [f] = this.proj.fromGrid(foot.x - this.x, foot.y - this.y);
        foot.pitch = -0.5 * smoothstep(L * TILE_UNITS * 0.12, L * TILE_UNITS * 0.36, -f);
      } else {
        foot.pitch += (0 - foot.pitch) * approach(dt, 0.08);
      }
    }
  }

  private startStep(foot: Foot, tx: number, ty: number, tyaw: number, dur: number, height: number) {
    foot.stepping = true;
    foot.fromX = foot.x;
    foot.fromY = foot.y;
    foot.fromYaw = foot.yaw;
    foot.toX = tx;
    foot.toY = ty;
    foot.toYaw = tyaw;
    foot.t = 0;
    foot.dur = dur;
    foot.height = height;
  }

  // ---- pose composition ------------------------------------------------------------------------------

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
    const time = this.time;
    const rootU = this.zU;

    // ---- activity layer ----
    if (inp.seated || inp.lounging) {
      T[P.sit] = 1;
      T[P.kneeSpread] = 0.25;
      T[P.footForward] = 0;
      if (inp.lounging) {
        T[P.recline] = 1;
        T[P.footForward] = 5;
        T[P.kneeSpread] = 0.5;
        // left arm along the backrest, right hand on the lap
        T[P.handLF] = -2.5;
        T[P.handLR] = 7.5;
        T[P.handLU] = -1;
        T[P.anchorR] = 1;
        T[P.anchorRF] = 6;
        T[P.anchorRR] = 1;
        T[P.anchorRU] = 6;
        T[P.headPitch] = -0.08;
      } else if (inp.typing) {
        // forearms on the keyboard, slight lean toward the monitors, typing in bursts
        T[P.spinePitch] = 0.2 - posture * 0.04;
        T[P.headPitch] = -0.05;
        const burst = Math.sin(time * 0.9 + this.look.tempo * 3) > -0.35;
        const tapL = burst ? Math.max(0, Math.sin(time * 17.3)) * 0.7 : 0;
        const tapR = burst ? Math.max(0, Math.sin(time * 15.1 + 1.7)) * 0.7 : 0;
        // the right hand visits the mouse now and then
        const mouse = smoothstep(0.55, 0.8, Math.sin(time * 0.37 + this.look.height * 9));
        T[P.anchorL] = 1;
        T[P.anchorR] = 1;
        T[P.anchorLF] = DESK_KEY_F - 1.2;
        T[P.anchorLR] = -2.8;
        T[P.anchorLU] = DESK_KEY_U + 0.9 + tapL;
        T[P.anchorRF] = DESK_KEY_F - 1.2 - mouse * 0.8;
        T[P.anchorRR] = lerp(2.8, 8.2, mouse);
        T[P.anchorRU] = DESK_KEY_U + 0.9 + tapR * (1 - mouse);
        T[P.elbowOut] = 0.35;
        // glance between the two monitors
        T[P.headYaw] = Math.sin(time * 0.31 + this.look.height * 5) > 0.35 ? 0.32 : Math.sin(time * 0.23) > 0.7 ? -0.25 : 0.05;
      } else {
        // hands resting on the thighs
        T[P.spinePitch] = 0.06 - posture * 0.05;
        T[P.anchorL] = 1;
        T[P.anchorR] = 1;
        T[P.anchorLF] = 6;
        T[P.anchorLR] = -3.6;
        T[P.anchorLU] = 6.5;
        T[P.anchorRF] = 6;
        T[P.anchorRR] = 3.6;
        T[P.anchorRU] = 6.5;
      }
    } else if (inp.leaning) {
      // standing at the desk, leaning in with both hands on the desktop to read the alert
      T[P.spinePitch] = 0.55;
      T[P.headPitch] = -0.32;
      T[P.anchorL] = 1;
      T[P.anchorR] = 1;
      T[P.anchorLF] = DESK_EDGE_F + 2.5;
      T[P.anchorLR] = -5.5;
      T[P.anchorLU] = DESK_TOP_Z * Z_SCALE + 0.6 - rootU;
      T[P.anchorRF] = DESK_EDGE_F + 2.5;
      T[P.anchorRR] = 5.5;
      T[P.anchorRU] = DESK_TOP_Z * Z_SCALE + 0.6 - rootU;
      T[P.crouch] = 0.1;
    } else if (inp.brewing) {
      T[P.spinePitch] = 0.12;
      T[P.headPitch] = -0.2;
      const press = Math.max(0, Math.sin(time * 2.2)) * 1.2;
      T[P.anchorR] = 1;
      T[P.anchorRF] = 14;
      T[P.anchorRR] = 2.5;
      T[P.anchorRU] = COUNTER_TOP_Z * Z_SCALE + 4 - press - rootU;
      T[P.anchorL] = 1;
      T[P.anchorLF] = 12;
      T[P.anchorLR] = -3.5;
      T[P.anchorLU] = COUNTER_TOP_Z * Z_SCALE + 1 - rootU;
    } else if (inp.action === "point") {
      T[P.handRF] = 15;
      T[P.handRR] = 3;
      T[P.handRU] = 2.5 + Math.sin(time * 3) * 0.6;
      T[P.handLF] = 1.2;
      T[P.handLR] = -0.5;
      T[P.handLU] = -9;
      T[P.elbowOut] = 0.5;
      T[P.chestYaw] = 0.15;
    } else if (inp.action === "stomp") {
      this.handsOnHips(T);
      T[P.headYaw] = Math.sin(time * 0.8) * 0.2;
    } else if (inp.action === "paddle") {
      T[P.crouch] = 0.25;
      T[P.spinePitch] = 0.22;
      const swing = Math.sin(time * 4.2);
      T[P.handRF] = 7 + swing * 4;
      T[P.handRR] = 4 - swing * 2;
      T[P.handRU] = -6 + Math.abs(swing) * 2;
      T[P.handLF] = 4;
      T[P.handLR] = 1;
      T[P.handLU] = -9;
      T[P.chestYaw] = -swing * 0.25;
      T[P.elbowOut] = 0.3;
    } else if (inp.activity === "inspect") {
      // at a rack: alternate between leaning in at the status lights, crouching at the lower
      // units and working on the laptop
      this.inspectPhase += dt / 3.2;
      const stage = Math.floor(this.inspectPhase) % (inp.carriesLaptop ? 3 : 2);
      if (stage === 0) {
        T[P.spinePitch] = 0.38;
        T[P.headPitch] = -0.05;
        T[P.anchorR] = 1;
        T[P.anchorRF] = 15;
        T[P.anchorRR] = 2;
        T[P.anchorRU] = 34 + Math.sin(time * 3) * 1.5;
      } else if (stage === 1) {
        T[P.crouch] = 1;
        T[P.spinePitch] = 0.32;
        T[P.headPitch] = 0.1;
        T[P.anchorR] = 1;
        T[P.anchorRF] = 14;
        T[P.anchorRR] = 1.5;
        T[P.anchorRU] = 13 + Math.sin(time * 4) * 1;
      } else {
        T[P.spinePitch] = 0.1;
        T[P.headPitch] = -0.35;
        T[P.handLF] = 6;
        T[P.handLR] = -2.5;
        T[P.handLU] = -10.5;
        T[P.handRF] = 6.5;
        T[P.handRR] = -4;
        T[P.handRU] = -9.5 + Math.max(0, Math.sin(time * 14)) * 0.5;
      }
    } else if (inp.activity === "talk" || inp.activity === "present") {
      // conversational beats: the hands come up on stressed syllables, the head nods
      this.talkBeat += dt * (1.6 + this.look.tempo);
      const a = Math.sin(this.talkBeat * 2.1);
      const b = Math.sin(this.talkBeat * 1.3 + 1);
      T[P.handLF] = 5 + a * 2;
      T[P.handLR] = 1.5 + b;
      T[P.handLU] = -10 + Math.max(0, a) * 4;
      T[P.handRF] = 5.5 + b * 2;
      T[P.handRR] = 1.5 - a;
      T[P.handRU] = -10 + Math.max(0, b) * 4;
      T[P.headPitch] = Math.sin(this.talkBeat * 3.1) * 0.06;
      T[P.headYaw] = Math.sin(this.talkBeat * 0.4) * 0.25;
      if (inp.activity === "present") {
        T[P.handRF] = 14;
        T[P.handRR] = 4;
        T[P.handRU] = 1;
      }
    } else if (inp.activity === "phone") {
      this.phonePose(T);
    } else if (inp.activity === "listen") {
      T[P.headYaw] = Math.sin(time * 0.35) * 0.2;
      T[P.headRoll] = 0.06;
    }

    // held props
    if (inp.carriesLaptop && inp.activity !== "inspect") {
      T[P.handLF] = 3;
      T[P.handLR] = -1;
      T[P.handLU] = -8.5;
      T[P.elbowOut] = 0.25;
    }
    if (inp.holdsMug && !inp.brewing && !inp.typing) {
      T[P.handRF] = 4.5;
      T[P.handRR] = 0.6;
      T[P.handRU] = -9.5;
    }

    // ---- mood layer (only where the activity leaves the body free) ----
    const free = !inp.seated && !inp.lounging && !inp.leaning && !inp.brewing && !inp.action && !inp.activity && !inp.carriesLaptop;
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
          T[P.handLF] = 2;
          T[P.handLR] = -1.5;
          T[P.handLU] = 9.5;
          T[P.handRF] = 2;
          T[P.handRR] = -1.5;
          T[P.handRU] = 9.5;
          T[P.elbowOut] = 0.9;
        } else if (variant === 1) {
          const w = Math.sin(time * 9);
          T[P.handLF] = 3;
          T[P.handLR] = 4 + w * 2;
          T[P.handLU] = 2 + w * 5;
          T[P.handRF] = 3;
          T[P.handRR] = 4 - w * 2;
          T[P.handRU] = 2 - w * 5;
        } else {
          T[P.crouch] += 0.15;
          T[P.pelvisR] += Math.sin(time * 38) * 0.25;
          T[P.handLF] = 4;
          T[P.handLR] = -2;
          T[P.handLU] = -7;
          T[P.handRF] = 4;
          T[P.handRR] = -2;
          T[P.handRU] = -7;
        }
        T[P.headYaw] = Math.sin(time * 2.3) * 0.5;
      }
    } else if (mood === "happy") {
      T[P.spinePitch] -= 0.04;
      T[P.headPitch] -= 0.05;
      if (free && this.moveAmt < 0.3) T[P.pelvisU] += Math.max(0, Math.sin(time * 2.4)) * 0.35;
    } else if (mood === "recovering") {
      T[P.shrug] -= 0.35;
      T[P.headPitch] -= 0.06;
    }
    if (inp.wary) {
      T[P.shrug] += 0.35;
      T[P.spinePitch] += 0.06;
    }

    // weight shifts between the legs while standing
    if (!inp.reduced && free && this.moveAmt < 0.3) {
      this.nextWeightShift -= dt;
      if (this.nextWeightShift <= 0) {
        this.weightSide = -this.weightSide;
        this.nextWeightShift = 4 + this.rand() * 7;
      }
      T[P.pelvisR] += this.weightSide * 1.1;
      T[P.pelvisRoll] += -this.weightSide * 0.05;
      T[P.spineRoll] += this.weightSide * 0.03;
    }

    // look toward a point of interest (alarm source, colleague)
    if (inp.lookAt && !inp.typing) {
      const want = Math.atan2(inp.lookAt.y - this.y, inp.lookAt.x - this.x);
      const rel = clamp(wrapAngle(want - this.yaw), -1.1, 1.1);
      T[P.headYaw] = rel * 0.7;
      T[P.chestYaw] = rel * 0.25;
    }

    // ---- locomotion layer ----
    const m = this.moveAmt;
    if (m > 0.001 && !inp.seated && !inp.lounging) {
      const run = this.runAmt;
      const ph = this.phase * Math.PI * 2;
      const swingAmp = lerp(4.4, 7, run) * clamp(this.speed / 1.3, 0.4, 1.2);
      const armsFree = !inp.carriesLaptop;
      const mugHand = inp.holdsMug;
      const blendArm = (idx: number, f: number, r: number, u: number) => {
        T[idx] = lerp(T[idx], f, m);
        T[idx + 1] = lerp(T[idx + 1], r, m);
        T[idx + 2] = lerp(T[idx + 2], u, m);
      };
      const runU = lerp(hang * 0.98, -8.5, run);
      if (armsFree) blendArm(P.handLF, -Math.cos(ph) * swingAmp + run * 2, 1.4 - run * 0.5, runU + Math.max(0, -Math.cos(ph)) * run * 3);
      if (!mugHand) blendArm(P.handRF, Math.cos(ph) * swingAmp + run * 2, 1.4 - run * 0.5, runU + Math.max(0, Math.cos(ph)) * run * 3);
      T[P.elbowOut] = lerp(T[P.elbowOut], 0.05 + run * 0.2, m);
      const lean = lerp(0.05 + 0.03 * this.speed, 0.2 + 0.03 * this.speed, run) + clamp(this.accel * 0.04, -0.1, 0.12);
      T[P.spinePitch] = lerp(T[P.spinePitch], T[P.spinePitch] * 0.4 + lean, m);
      T[P.pelvisYaw] += Math.cos(ph) * lerp(0.12, 0.18, run) * m;
      T[P.chestYaw] += -Math.cos(ph) * lerp(0.08, 0.14, run) * m;
      T[P.pelvisR] = lerp(T[P.pelvisR], -Math.cos(ph - 0.6) * lerp(0.9, 0.5, run), m);
      T[P.pelvisRoll] += Math.sin(ph) * 0.04 * m;
      const bob = lerp(-0.7 * Math.cos(ph * 2), 1.4 * Math.cos(ph * 2 - 1.1), run);
      T[P.pelvisU] += bob * m;
      // the head counter-rotates so the gaze stays level
      T[P.headPitch] -= (T[P.spinePitch] * 0.5) * m;
      T[P.headYaw] *= 1 - m * 0.6;
      T[P.headYaw] -= T[P.chestYaw] * 0.7 * m;
    }

    // ---- sitting transition: lean forward while lowering / rising ----
    const sitCur = this.pose[P.sit];
    T[P.spinePitch] += Math.sin(Math.PI * clamp(sitCur, 0, 1)) * 0.5 * (inp.lounging ? 0.4 : 1);

    // ---- reactions ----
    if (this.anticipateT >= 0) {
      const a = Math.sin(Math.PI * clamp(this.anticipateT / 0.35, 0, 1));
      T[P.crouch] += 0.22 * a;
      T[P.spinePitch] += 0.12 * a;
    }
    if (this.settleT >= 0 && !inp.seated) {
      const s = Math.sin(Math.PI * clamp(this.settleT / 0.45, 0, 1));
      T[P.crouch] += 0.12 * s;
      T[P.spinePitch] -= 0.06 * s;
    }
    if (this.startleT >= 0) {
      const s = this.startleT;
      const flinch = s < 0.18 ? s / 0.18 : Math.max(0, 1 - (s - 0.18) / 0.6);
      T[P.shrug] += 1.1 * flinch;
      T[P.spinePitch] -= 0.12 * flinch;
      T[P.headPitch] -= 0.12 * flinch;
      if (!inp.seated) T[P.pelvisU] += (s < 0.25 ? Math.sin((s / 0.25) * Math.PI) * 2.2 : 0);
    }

    // ---- gesture layer ----
    if (this.gesture) this.applyGesture(T, this.gesture, clamp(this.gestureT / this.gestureDur, 0, 1));
    else if (inp.cheering) this.applyGesture(T, "cheer", (this.time % 2.2) / 2.2);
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
        break;
      case "sip":
      case "yawn":
        set(P.handRF, 5);
        set(P.handRR, -4.2);
        set(P.handRU, 7.2);
        set(P.anchorR, 0);
        set(P.headPitch, g === "sip" ? -0.12 : -0.2);
        break;
      case "crossArms":
        set(P.handLF, 4);
        set(P.handLR, -5.5);
        set(P.handLU, -8);
        set(P.handRF, 4.5);
        set(P.handRR, -5);
        set(P.handRU, -7.4);
        set(P.elbowOut, 0.5);
        break;
      case "handsHips": {
        const tmp = new Float64Array(T);
        this.handsOnHips(tmp);
        for (const i of [P.handLF, P.handLR, P.handLU, P.handRF, P.handRR, P.handRU, P.elbowOut]) set(i, tmp[i]);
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
    if (inp.lounging) return ["look", "phone", "stretch"];
    if (inp.mood === "tired") return ["yawn", "stretch", "look"];
    if (inp.mood === "panic" || inp.mood === "running") return [];
    const habits = this.look.habits.filter((h) => h !== "shiftWeight") as Gesture[];
    return habits.length ? habits : ["look"];
  }

  private updateGesture(dt: number) {
    const inp = this.inputs;
    const canGesture =
      !inp.reduced && this.moveAmt < 0.2 && !inp.cheering && !inp.brewing && !inp.leaning && !inp.wary && !inp.action && !inp.activity && this.startleT < 0;
    if (this.gesture) {
      this.gestureT += dt;
      if (this.gestureT >= this.gestureDur || !canGesture) {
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
      if (inp.typing) return g === "sip" || g === "stretch" || g === "look" || g === "watch" || g === "glasses" || g === "scratch";
      if (g === "glasses") return this.look.eyewear !== "none";
      if ((inp.holdsMug || inp.carriesLaptop) && (g === "crossArms" || g === "handsHips" || g === "stretch")) return false;
      if ((inp.seated || inp.lounging) && (g === "crossArms" || g === "handsHips")) return false;
      return true;
    });
    if (inp.holdsMug && !pool.includes("sip")) pool = [...pool, "sip"];
    if (pool.length === 0) {
      this.nextGestureIn = 3;
      return;
    }
    const g = pool[Math.floor(this.rand() * pool.length) % pool.length];
    this.gesture = g;
    this.gestureT = 0;
    this.gestureDur = GESTURE_DUR[g] * (0.85 + this.rand() * 0.3);
    this.onGestureChange?.(g);
  }

  // ---- face -----------------------------------------------------------------------------------------

  private computeFace(dt: number) {
    const F = this.faceTarget;
    const inp = this.inputs;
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
    if (inp.typing) {
      F.browFurrow = Math.max(F.browFurrow, 0.3);
      F.lookY = 0.3;
      if (inp.mood === "idle") F.smile = 0.05;
    }
    if (inp.activity === "inspect") {
      F.browFurrow = Math.max(F.browFurrow, 0.55);
      F.smile = Math.min(F.smile, -0.05);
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
    if (inp.activity === "talk" || inp.activity === "present") {
      F.mouthOpen = Math.max(0, Math.sin(this.talkBeat * 9.3)) * 0.45;
      F.browRaise = Math.max(0, Math.sin(this.talkBeat * 2.1)) * 0.4;
    }
    if (this.gesture === "yawn") {
      const t = this.gestureT / this.gestureDur;
      F.mouthOpen = Math.sin(Math.PI * clamp((t - 0.15) / 0.6, 0, 1)) * 0.95;
      F.eyeOpen = 0.3;
    } else if (this.gesture === "watch" || this.gesture === "phone") {
      F.lookY = 0.8;
    } else if (this.gesture === "look") {
      F.lookX = Math.sin((this.gestureT / this.gestureDur) * Math.PI * 2) * 0.8;
    }
    if (this.startleT >= 0) {
      F.eyeOpen = 1.3;
      F.browRaise = 1;
      F.mouthOpen = 0.45;
      F.smile = -0.2;
    }

    // blinks: a quick close every 2-6 s, occasionally a double blink
    if (!inp.reduced) {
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
    // eyelids follow instantly so blinks stay crisp
    f.eyeOpen = t.eyeOpen;
    f.browRaise += (t.browRaise - f.browRaise) * k;
    f.browFurrow += (t.browFurrow - f.browFurrow) * k;
    f.browWorry += (t.browWorry - f.browWorry) * k;
    f.smile += (t.smile - f.smile) * k;
    f.mouthOpen += (t.mouthOpen - f.mouthOpen) * approach(dt, 0.05);
    f.lookX += (t.lookX - f.lookX) * k;
    f.lookY += (t.lookY - f.lookY) * k;
    f.blush += (t.blush - f.blush) * k;
    f.sweat += (t.sweat - f.sweat) * k;
  }

  private updateSecondary(dt: number) {
    // lateral screen acceleration of the root drives hair / lanyard sway
    const lateral = this.yawVel * 0.6 + this.accel * 0.25 * facingCamera(this.yaw);
    const k = 60;
    const c = 7;
    const a = -k * this.swingX - c * this.swingV - lateral * 6;
    this.swingV += a * dt;
    this.swingX = clamp(this.swingX + this.swingV * dt, -3, 3);
    if (this.moveAmt > 0.2) this.swingX += Math.sin(this.phase * Math.PI * 4) * 0.02 * this.moveAmt;
  }

  // ---- solve ----------------------------------------------------------------------------------------

  private solve() {
    const inp = this.inputs;
    const d = this.dims;
    const P = PI_;
    const sit = clamp(this.pose[P.sit], 0, 1);
    const floorU = -this.zU;
    // seated / lounging feet: on the floor in front of the seat
    const seatF = 7 + this.pose[P.footForward];
    const spread = 3 + this.pose[P.kneeSpread] * 2.5;
    for (const i of [0, 1] as const) {
      const foot = this.feet[i];
      const side = i === 0 ? -1 : 1;
      const [ff, fr] = this.proj.fromGrid(foot.x - this.x, foot.y - this.y);
      const standAnkle: V3 = [ff, fr, floorU + d.ankleH + foot.lift];
      let ankle: V3 = standAnkle;
      if (sit > 0.001) {
        // stomp: the free foot taps the floor
        const seated: V3 = [seatF, side * spread, floorU + d.ankleH];
        ankle = [lerp(standAnkle[0], seated[0], sit), lerp(standAnkle[1], seated[1], sit), lerp(standAnkle[2], seated[2], sit)];
      }
      if (inp.action === "stomp" && i === 1 && !inp.seated) ankle[2] += Math.max(0, Math.sin(this.time * 9)) * 1.6;
      const fi = this.footInputs[i];
      fi.ankle = ankle;
      fi.pitch = foot.pitch * (1 - sit);
      fi.yaw = wrapAngle(foot.yaw - this.yaw) * (1 - sit);
    }
    // grounded bob: the pelvis cannot rise higher than the planted legs reach
    if (sit < 0.5) {
      const limit = maxPelvisU(d, this.pose, [this.footInputs[0].ankle, this.footInputs[1].ankle]);
      const standU = d.hipH + d.pelvisAboveHip + this.pose[P.pelvisU] - this.pose[P.crouch] * 7;
      const need = Math.max(0, standU - limit);
      this.ikDrop += (need - this.ikDrop) * (need > this.ikDrop ? 0.8 : 0.35);
    } else {
      this.ikDrop *= 0.8;
    }
    const saved = this.pose[P.pelvisU];
    this.pose[P.pelvisU] = saved - this.ikDrop;
    this.skeleton = solveSkeleton(this.pose, d, this.footInputs, this.breath, this.skeleton);
    this.pose[P.pelvisU] = saved;
  }

  private labelState(): AnimState {
    const inp = this.inputs;
    if (this.moveAmt > 0.5) return this.runAmt > 0.5 ? "run" : "walk";
    if (inp.lounging) return "lounge";
    if (inp.seated) return inp.typing ? "type" : "sit";
    if (inp.leaning) return "lean";
    if (inp.brewing) return "brew";
    if (inp.action) return inp.action;
    if (inp.activity === "inspect") return "inspect";
    if (inp.activity === "talk" || inp.activity === "present") return "talk";
    if (inp.activity === "phone" || this.gesture === "phone") return "phone";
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
