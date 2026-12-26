// CHARACTER RIG MATH. A small 3D skeleton in body-local space, projected through the same
// isometric projection as the office (isoMath.project), so a person can face any direction and
// turn continuously. No DOM and no React: everything here is pure and unit tested.
//
// Body-local space: f = forward, r = the person's right, u = up. Units are SVG user units
// (1 unit of u is exactly one screen unit up; 1 grid tile is TILE_UNITS units horizontally).

import type { CharacterAppearance } from "./appearance";

export type V3 = [number, number, number];
export interface P2 {
  x: number;
  y: number;
}

// one horizontal grid tile (~1.3 m) in rig units; a 1.72 m adult is 54 units tall
export const TILE_UNITS = 41;
const KX = 32 / TILE_UNITS;
const KY = 16 / TILE_UNITS;

export const v3 = (f = 0, r = 0, u = 0): V3 => [f, r, u];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function norm(a: V3): V3 {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
// a + b*s
export const madd = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// exponential approach factor for frame-rate independent smoothing
export const approach = (dt: number, tau: number) => (tau <= 0 ? 1 : 1 - Math.exp(-dt / tau));

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// ---- frames --------------------------------------------------------------------------------------

export interface Frame {
  f: V3;
  r: V3;
  u: V3;
}

// yaw turns forward toward the right, pitch leans forward, roll tips the up axis to the right
export function makeFrame(yaw: number, pitch: number, roll: number): Frame {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const f0: V3 = [cy, sy, 0];
  const r0: V3 = [-sy, cy, 0];
  const u0: V3 = [0, 0, 1];
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const f1 = madd(scale(f0, cp), u0, -sp);
  const u1 = madd(scale(u0, cp), f0, sp);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const u2 = madd(scale(u1, cr), r0, sr);
  const r2 = madd(scale(r0, cr), u1, -sr);
  return { f: f1, r: r2, u: u2 };
}

export function lerpFrame(a: Frame, b: Frame, t: number): Frame {
  return { f: norm(lerp3(a.f, b.f, t)), r: norm(lerp3(a.r, b.r, t)), u: norm(lerp3(a.u, b.u, t)) };
}

// ---- projection ------------------------------------------------------------------------------------

// Projects body-local points for a person whose forward axis points along grid angle `yaw`
// (0 = grid +x, i.e. screen down-right; PI/2 = grid +y, screen down-left).
export class Projector {
  private c = 1;
  private s = 0;
  yaw = 0;

  setYaw(yaw: number) {
    this.yaw = yaw;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  // body-local -> grid-plane offset in rig units
  grid(p: V3): [number, number] {
    return [p[0] * this.c - p[1] * this.s, p[0] * this.s + p[1] * this.c];
  }

  screen(p: V3): P2 {
    const gx = p[0] * this.c - p[1] * this.s;
    const gy = p[0] * this.s + p[1] * this.c;
    return { x: (gx - gy) * KX, y: (gx + gy) * KY - p[2] };
  }

  // bigger = nearer the camera
  depth(p: V3): number {
    return p[0] * this.c - p[1] * this.s + p[0] * this.s + p[1] * this.c;
  }

  // grid-plane offset (tiles) -> body-local (f, r) in rig units
  fromGrid(dx: number, dy: number): [number, number] {
    const gx = dx * TILE_UNITS;
    const gy = dy * TILE_UNITS;
    return [gx * this.c + gy * this.s, -gx * this.s + gy * this.c];
  }

  toGrid(f: number, r: number): [number, number] {
    return [(f * this.c - r * this.s) / TILE_UNITS, (f * this.s + r * this.c) / TILE_UNITS];
  }
}

// how much a horizontal body direction faces the camera (the camera looks along grid (-1,-1))
export function facingCamera(yaw: number): number {
  return (Math.cos(yaw) + Math.sin(yaw)) / Math.SQRT2;
}
// how far that direction points toward screen-right
export function facingScreenRight(yaw: number): number {
  return (Math.cos(yaw) - Math.sin(yaw)) / Math.SQRT2;
}

// ---- inverse kinematics ----------------------------------------------------------------------------

// TWO-BONE IK: root `a`, target `t`, bone lengths, and a pole direction the middle joint bends
// toward. Returns [joint, end]; the end is pulled back onto the reachable sphere if needed.
export function twoBoneIK(a: V3, t: V3, l1: number, l2: number, pole: V3): [V3, V3] {
  const d0 = sub(t, a);
  const dist = len(d0) || 1e-6;
  const dir = scale(d0, 1 / dist);
  const d = clamp(dist, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  let bend = sub(pole, scale(dir, dot(pole, dir)));
  if (len(bend) < 1e-5) bend = Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  bend = norm(bend);
  const joint = madd(madd(a, dir, along), bend, h);
  return [joint, madd(a, dir, d)];
}

// ---- proportions -----------------------------------------------------------------------------------

export interface BodyDims {
  height: number;
  ankleH: number;
  shin: number;
  thigh: number;
  hipH: number;
  hipSpread: number;
  pelvisAboveHip: number;
  torso: number;
  neck: number;
  headRx: number;
  headRy: number;
  upperArm: number;
  forearm: number;
  hand: number;
  shoulderHalf: number;
  chestDepth: number;
  waistHalf: number;
  waistDepth: number;
  hipHalf: number;
  hipDepth: number;
  thighW: number;
  kneeW: number;
  ankleW: number;
  upperArmW: number;
  elbowW: number;
  wristW: number;
  footLen: number;
  footW: number;
  neckW: number;
}

const BUILD: Record<CharacterAppearance["build"], [number, number, number, number, number, number, number]> = {
  // shoulderHalf, chestDepth, waistHalf, waistDepth, hipHalf, limb width factor, hip depth
  slim: [6.3, 3.9, 4.6, 3.5, 5.0, 0.92, 3.7],
  average: [7.0, 4.4, 5.3, 4.0, 5.5, 1, 4.1],
  broad: [7.9, 4.9, 5.9, 4.5, 5.8, 1.12, 4.4],
  heavy: [7.7, 5.6, 7.2, 6.4, 6.7, 1.22, 5.4],
};

const FACE: Record<CharacterAppearance["faceShape"], [number, number]> = {
  round: [6.4, 6.5],
  oval: [6.0, 6.8],
  square: [6.3, 6.6],
  long: [5.8, 7.1],
};

export function bodyDims(look: Pick<CharacterAppearance, "height" | "build" | "faceShape">): BodyDims {
  const s = look.height;
  const [shoulderHalf, chestDepth, waistHalf, waistDepth, hipHalf, wf, hipDepth] = BUILD[look.build];
  const [hx, hy] = FACE[look.faceShape];
  const ankleH = 2.0 * s;
  const shin = 10.1 * s;
  const thigh = 10.6 * s;
  const w = Math.pow(s, 0.6);
  return {
    height: 54 * s,
    ankleH,
    shin,
    thigh,
    hipH: ankleH + shin + thigh,
    hipSpread: hipHalf * 0.5 * w,
    pelvisAboveHip: 1.4 * s,
    torso: 15.4 * s,
    neck: 2.2 * s,
    headRx: hx * Math.pow(s, 0.35),
    headRy: hy * Math.pow(s, 0.35),
    upperArm: 9.0 * s,
    forearm: 8.2 * s,
    hand: 2.9 * s,
    shoulderHalf: shoulderHalf * w,
    chestDepth: chestDepth * w,
    waistHalf: waistHalf * w,
    waistDepth: waistDepth * w,
    hipHalf: hipHalf * w,
    hipDepth: hipDepth * w,
    thighW: 6.4 * wf * w,
    kneeW: 4.7 * wf * w,
    ankleW: 3.4 * w,
    upperArmW: 4.4 * wf * w,
    elbowW: 3.7 * wf * w,
    wristW: 3.0 * w,
    footLen: 6.4 * s,
    footW: 3.4 * w,
    neckW: 4.0 * wf * w,
  };
}

// ---- pose --------------------------------------------------------------------------------------------

// A pose is a flat numeric vector so poses can be blended, smoothed and layered cheaply.
export const PI_ = {
  pelvisF: 0,
  pelvisR: 1,
  pelvisU: 2,
  pelvisYaw: 3,
  pelvisRoll: 4,
  spinePitch: 5,
  spineRoll: 6,
  chestYaw: 7,
  headPitch: 8,
  headYaw: 9,
  headRoll: 10,
  // hand targets relative to the shoulder, in chest space; r is OUTWARD for both sides
  handLF: 11,
  handLR: 12,
  handLU: 13,
  handRF: 14,
  handRR: 15,
  handRU: 16,
  // 0..1: use the body-space anchor instead (keyboard, counter, mouth...)
  anchorL: 17,
  anchorR: 18,
  anchorLF: 19,
  anchorLR: 20,
  anchorLU: 21,
  anchorRF: 22,
  anchorRR: 23,
  anchorRU: 24,
  elbowOut: 25,
  shrug: 26,
  // 0 standing .. 1 seated (pelvis on the seat, thighs forward)
  sit: 27,
  kneeSpread: 28,
  footForward: 29,
  // seated recline / lounge: the pelvis slides forward, the back rests
  recline: 30,
  // crouch: knees bend, pelvis drops (standing only)
  crouch: 31,
} as const;
export const POSE_SIZE = 32;
export type Pose = Float64Array;

export function newPose(): Pose {
  return new Float64Array(POSE_SIZE);
}

export function copyPose(out: Pose, src: Pose): Pose {
  out.set(src);
  return out;
}

// per-field smoothing toward a target pose; `tau` per field group (seconds)
export function smoothPose(cur: Pose, target: Pose, dt: number, tauBody: number, tauHands: number, tauSit: number) {
  const kb = approach(dt, tauBody);
  const kh = approach(dt, tauHands);
  const ks = approach(dt, tauSit);
  for (let i = 0; i < POSE_SIZE; i++) {
    const k = i >= PI_.handLF && i <= PI_.anchorRU ? kh : i === PI_.sit || i === PI_.recline ? ks : kb;
    cur[i] += (target[i] - cur[i]) * k;
  }
}

// blend `layer` over `base` with weight w (in place on base) for a set of indices
export function overlayPose(base: Pose, layer: Pose, w: number, indices: readonly number[]) {
  if (w <= 0) return;
  for (const i of indices) base[i] += (layer[i] - base[i]) * w;
}

// ---- skeleton -----------------------------------------------------------------------------------------

export interface FootInput {
  // ankle target in body-local space (u is the height of the ANKLE joint)
  ankle: V3;
  // foot pitch: negative lifts the heel, positive lifts the toe
  pitch: number;
  // foot yaw relative to the body
  yaw: number;
}

export interface Skeleton {
  pelvis: V3;
  pelvisFrame: Frame;
  chest: V3; // top of the spine (shoulder line centre)
  chestFrame: Frame;
  neckBase: V3;
  head: V3;
  headFrame: Frame;
  shoulderL: V3;
  shoulderR: V3;
  elbowL: V3;
  elbowR: V3;
  wristL: V3;
  wristR: V3;
  handL: V3;
  handR: V3;
  hipL: V3;
  hipR: V3;
  kneeL: V3;
  kneeR: V3;
  ankleL: V3;
  ankleR: V3;
  heelL: V3;
  heelR: V3;
  toeL: V3;
  toeR: V3;
  // the wrist IK targets the arms were asked to reach (for tests and debugging; additive fields)
  targetL?: V3;
  targetR?: V3;
  // torso cross-sections from hip to shoulder: centre, right axis, forward axis, half width, half depth
  sections: Array<{ c: V3; r: V3; f: V3; w: number; d: number }>;
}

const SECTION_FRACTIONS = [-0.12, 0.36, 0.74, 1.0];

export function solveSkeleton(pose: Pose, dims: BodyDims, feet: [FootInput, FootInput], breath: number, out?: Skeleton): Skeleton {
  const P = PI_;
  const sit = clamp(pose[P.sit], 0, 1);
  const standPelvisU = dims.hipH + dims.pelvisAboveHip;
  const sitPelvisU = 3.6 + dims.pelvisAboveHip;
  const pelvisU = lerp(standPelvisU, sitPelvisU, sit) + pose[P.pelvisU] - pose[P.crouch] * 7;
  const pelvis: V3 = [pose[P.pelvisF] - sit * 2.2 + pose[P.recline] * 3.5, pose[P.pelvisR], pelvisU];
  const pelvisFrame = makeFrame(pose[P.pelvisYaw], pose[P.recline] * -0.25, pose[P.pelvisRoll]);
  const chestFrame = makeFrame(
    pose[P.pelvisYaw] + pose[P.chestYaw],
    pose[P.spinePitch] - pose[P.recline] * 0.42,
    pose[P.spineRoll] + pose[P.pelvisRoll] * 0.4
  );
  const midFrame = lerpFrame(pelvisFrame, chestFrame, 0.5);
  // the spine is a gentle curve: half the length along the mid frame, half along the chest frame
  const torso = dims.torso;
  const spineMid = madd(pelvis, midFrame.u, torso * 0.5);
  const chest = madd(spineMid, chestFrame.u, torso * 0.5 + pose[P.shrug] * 0.6 + breath * 0.25);
  const neckBase = madd(chest, chestFrame.u, 0.4);
  // the head stays closer to upright than the chest (vestibular stabilisation)
  const headFrame = makeFrame(
    pose[P.pelvisYaw] + pose[P.chestYaw] + pose[P.headYaw],
    pose[P.spinePitch] * 0.35 - pose[P.recline] * 0.15 + pose[P.headPitch],
    pose[P.spineRoll] * 0.3 + pose[P.headRoll]
  );
  const neckDir = norm(lerp3(chestFrame.u, headFrame.u, 0.5));
  const head = madd(madd(neckBase, neckDir, dims.neck), headFrame.u, dims.headRy * 0.92);

  // shoulders: just inside the shoulder cross-section, lifted by the shrug
  const shoulderDrop = 1.6 - pose[P.shrug] * 1.2 - breath * 0.15;
  const shoulderBase = madd(chest, chestFrame.u, -shoulderDrop);
  const shoulderL = madd(shoulderBase, chestFrame.r, -(dims.shoulderHalf - 1.3));
  const shoulderR = madd(shoulderBase, chestFrame.r, dims.shoulderHalf - 1.3);

  const hipL = madd(madd(pelvis, pelvisFrame.u, -dims.pelvisAboveHip), pelvisFrame.r, -dims.hipSpread);
  const hipR = madd(madd(pelvis, pelvisFrame.u, -dims.pelvisAboveHip), pelvisFrame.r, dims.hipSpread);

  // ---- arms ----
  const reach = dims.upperArm + dims.forearm;
  const armTarget = (side: -1 | 1, shoulder: V3): V3 => {
    const o = side < 0 ? P.handLF : P.handRF;
    const local = madd(madd(madd(shoulder, chestFrame.f, pose[o]), chestFrame.r, pose[o + 1] * side), chestFrame.u, pose[o + 2]);
    const a = side < 0 ? pose[P.anchorL] : pose[P.anchorR];
    if (a <= 0) return local;
    const ao = side < 0 ? P.anchorLF : P.anchorRF;
    return lerp3(local, [pose[ao], pose[ao + 1], pose[ao + 2]], clamp(a, 0, 1));
  };
  const elbowPole = (side: -1 | 1): V3 =>
    norm(add(add(scale(chestFrame.f, -0.55), scale(chestFrame.r, side * (0.45 + pose[P.elbowOut]))), scale(chestFrame.u, -0.5)));
  const targetL = armTarget(-1, shoulderL);
  const targetR = armTarget(1, shoulderR);
  const [elbowL, wristL] = twoBoneIK(shoulderL, targetL, dims.upperArm, dims.forearm, elbowPole(-1));
  const [elbowR, wristR] = twoBoneIK(shoulderR, targetR, dims.upperArm, dims.forearm, elbowPole(1));
  const handDir = (elbow: V3, wrist: V3) => norm(sub(wrist, elbow));
  const handL = madd(wristL, handDir(elbowL, wristL), dims.hand);
  const handR = madd(wristR, handDir(elbowR, wristR), dims.hand);
  void reach;

  // ---- legs ----
  const legLen = dims.thigh + dims.shin;
  const kneePole = (side: -1 | 1, foot: FootInput): V3 => {
    const spread = sit * pose[P.kneeSpread] * side;
    return norm([Math.cos(foot.yaw) * (1 + sit), Math.sin(foot.yaw) * 0.6 + spread + side * 0.12, sit * 0.9 + 0.05]);
  };
  const [kneeL, ankleL] = twoBoneIK(hipL, feet[0].ankle, dims.thigh, dims.shin, kneePole(-1, feet[0]));
  const [kneeR, ankleR] = twoBoneIK(hipR, feet[1].ankle, dims.thigh, dims.shin, kneePole(1, feet[1]));
  void legLen;

  const footPoints = (ankle: V3, foot: FootInput): [V3, V3] => {
    const dir: V3 = [Math.cos(foot.yaw) * Math.cos(foot.pitch), Math.sin(foot.yaw) * Math.cos(foot.pitch), Math.sin(foot.pitch)];
    // heel sits just behind and below the ankle, the toe well ahead
    const heel = madd(madd(ankle, dir, -dims.footLen * 0.28), [0, 0, 1], -dims.ankleH * 0.85);
    const toe = madd(heel, dir, dims.footLen);
    return [heel, toe];
  };
  const [heelL, toeL] = footPoints(ankleL, feet[0]);
  const [heelR, toeR] = footPoints(ankleR, feet[1]);

  // ---- torso cross-sections ----
  const widths = [dims.hipHalf, dims.waistHalf, dims.shoulderHalf * 0.93, dims.shoulderHalf];
  const depths = [dims.hipDepth, dims.waistDepth, dims.chestDepth * (1 + breath * 0.04), dims.chestDepth * 0.85];
  const sections = SECTION_FRACTIONS.map((fr, i) => {
    const frame = fr <= 0 ? pelvisFrame : fr >= 1 ? chestFrame : lerpFrame(pelvisFrame, chestFrame, fr);
    const along = fr <= 0.5 ? madd(pelvis, midFrame.u, torso * fr) : madd(spineMid, chestFrame.u, torso * (fr - 0.5));
    const c = fr >= 1 ? madd(chest, chestFrame.u, -1.9) : along;
    return { c, r: frame.r, f: frame.f, w: widths[i], d: depths[i] };
  });

  const skel: Skeleton = out ?? ({} as Skeleton);
  skel.pelvis = pelvis;
  skel.pelvisFrame = pelvisFrame;
  skel.chest = chest;
  skel.chestFrame = chestFrame;
  skel.neckBase = neckBase;
  skel.head = head;
  skel.headFrame = headFrame;
  skel.shoulderL = shoulderL;
  skel.shoulderR = shoulderR;
  skel.elbowL = elbowL;
  skel.elbowR = elbowR;
  skel.wristL = wristL;
  skel.wristR = wristR;
  skel.handL = handL;
  skel.handR = handR;
  skel.hipL = hipL;
  skel.hipR = hipR;
  skel.kneeL = kneeL;
  skel.kneeR = kneeR;
  skel.ankleL = ankleL;
  skel.ankleR = ankleR;
  skel.heelL = heelL;
  skel.heelR = heelR;
  skel.toeL = toeL;
  skel.toeR = toeR;
  skel.targetL = targetL;
  skel.targetR = targetR;
  skel.sections = sections;
  return skel;
}

// the lowest the pelvis can sit so that neither planted ankle is out of reach (IK-driven bob)
export function maxPelvisU(dims: BodyDims, pose: Pose, ankles: [V3, V3]): number {
  const reach = (dims.thigh + dims.shin) * 0.995;
  let limit = Infinity;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const hipF = pose[PI_.pelvisF];
    const hipR = pose[PI_.pelvisR] + side * dims.hipSpread;
    const a = ankles[i];
    const h = Math.hypot(a[0] - hipF, a[1] - hipR);
    if (h >= reach) {
      limit = Math.min(limit, a[2] + dims.pelvisAboveHip);
      continue;
    }
    limit = Math.min(limit, a[2] + Math.sqrt(reach * reach - h * h) + dims.pelvisAboveHip);
  }
  return limit;
}

// ---- path building ----------------------------------------------------------------------------------

// path coordinates are rounded to 0.1 unit (≈0.2 px at the closest zoom): an idle body then often
// produces the same string twice and the attribute write (style + repaint) is skipped
const r2 = (n: number) => Math.round(n * 10) / 10;

// TAPERED LIMB OUTLINE through 2-3 screen points with rounded caps (one closed path, fill + stroke)
export function limbPath(pts: P2[], widths: number[]): string {
  const n = pts.length;
  const normals: P2[] = [];
  const segN = (a: P2, b: P2): P2 => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1e-6;
    return { x: -dy / l, y: dx / l };
  };
  const segs: P2[] = [];
  for (let i = 0; i < n - 1; i++) segs.push(segN(pts[i], pts[i + 1]));
  for (let i = 0; i < n; i++) {
    if (i === 0) normals.push(segs[0]);
    else if (i === n - 1) normals.push(segs[n - 2]);
    else {
      const a = segs[i - 1];
      const b = segs[i];
      let mx = a.x + b.x;
      let my = a.y + b.y;
      const ml = Math.hypot(mx, my);
      if (ml < 1e-4) {
        mx = a.x;
        my = a.y;
      } else {
        mx /= ml;
        my /= ml;
      }
      // keep the joint as thick as the limb on a bend (miter), capped so it never spikes
      const k = 1 / Math.max(0.6, mx * a.x + my * a.y);
      normals.push({ x: mx * k, y: my * k });
    }
  }
  const left: P2[] = [];
  const right: P2[] = [];
  for (let i = 0; i < n; i++) {
    const h = widths[i] / 2;
    left.push({ x: pts[i].x + normals[i].x * h, y: pts[i].y + normals[i].y * h });
    right.push({ x: pts[i].x - normals[i].x * h, y: pts[i].y - normals[i].y * h });
  }
  const cap = (from: P2, to: P2, center: P2, dirX: number, dirY: number, rad: number) => {
    // semicircle from `from` to `to` bulging along (dirX, dirY)
    const k = 0.5523 * rad;
    const tip = { x: center.x + dirX * rad, y: center.y + dirY * rad };
    const nx = (from.x - center.x) / (rad || 1);
    const ny = (from.y - center.y) / (rad || 1);
    return (
      `C${r2(from.x + dirX * k)} ${r2(from.y + dirY * k)} ${r2(tip.x + nx * k)} ${r2(tip.y + ny * k)} ${r2(tip.x)} ${r2(tip.y)}` +
      `C${r2(tip.x - nx * k)} ${r2(tip.y - ny * k)} ${r2(to.x + dirX * k)} ${r2(to.y + dirY * k)} ${r2(to.x)} ${r2(to.y)}`
    );
  };
  const curve = (side: P2[], reverse: boolean) => {
    const s = reverse ? [...side].reverse() : side;
    if (s.length === 2) return `L${r2(s[1].x)} ${r2(s[1].y)}`;
    // quadratic through the middle point (control = 2*mid - (start+end)/2)
    const c = { x: 2 * s[1].x - (s[0].x + s[2].x) / 2, y: 2 * s[1].y - (s[0].y + s[2].y) / 2 };
    return `Q${r2(c.x)} ${r2(c.y)} ${r2(s[2].x)} ${r2(s[2].y)}`;
  };
  const endDir = (a: P2, b: P2) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  };
  const de = endDir(pts[n - 2], pts[n - 1]);
  const ds = endDir(pts[1], pts[0]);
  return (
    `M${r2(left[0].x)} ${r2(left[0].y)}` +
    curve(left, false) +
    cap(left[n - 1], right[n - 1], pts[n - 1], de.x, de.y, widths[n - 1] / 2) +
    curve(right, true) +
    cap(right[0], left[0], pts[0], ds.x, ds.y, widths[0] / 2) +
    "Z"
  );
}

// SMOOTH CLOSED CURVE through screen points (Catmull-Rom converted to cubic Béziers)
export function smoothClosedPath(pts: P2[], tension = 0.5): string {
  const n = pts.length;
  if (n < 3) return "";
  let d = `M${r2(pts[0].x)} ${r2(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const t = tension / 3;
    d += `C${r2(p1.x + (p2.x - p0.x) * t)} ${r2(p1.y + (p2.y - p0.y) * t)} ${r2(p2.x - (p3.x - p1.x) * t)} ${r2(p2.y - (p3.y - p1.y) * t)} ${r2(p2.x)} ${r2(p2.y)}`;
  }
  return d + "Z";
}

export function smoothOpenPath(pts: P2[], tension = 0.5): string {
  const n = pts.length;
  if (n < 2) return "";
  let d = `M${r2(pts[0].x)} ${r2(pts[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const t = tension / 3;
    d += `C${r2(p1.x + (p2.x - p0.x) * t)} ${r2(p1.y + (p2.y - p0.y) * t)} ${r2(p2.x - (p3.x - p1.x) * t)} ${r2(p2.y - (p3.y - p1.y) * t)} ${r2(p2.x)} ${r2(p2.y)}`;
  }
  return d;
}

// screen-space silhouette of a horizontal cross-section ellipse: the two horizontal extremes, plus
// samples along its far (upper on screen) or near (lower) arc
export function sectionExtremes(proj: Projector, c: V3, r: V3, f: V3, w: number, d: number): { left: P2; right: P2; pr: P2; pf: P2; center: P2 } {
  const center = proj.screen(c);
  const R = proj.screen(add(c, scale(r, w)));
  const F = proj.screen(add(c, scale(f, d)));
  const pr = { x: R.x - center.x, y: R.y - center.y };
  const pf = { x: F.x - center.x, y: F.y - center.y };
  const t = Math.atan2(pf.x, pr.x);
  const ex = { x: pr.x * Math.cos(t) + pf.x * Math.sin(t), y: pr.y * Math.cos(t) + pf.y * Math.sin(t) };
  const a = { x: center.x + ex.x, y: center.y + ex.y };
  const b = { x: center.x - ex.x, y: center.y - ex.y };
  return a.x >= b.x ? { left: b, right: a, pr, pf, center } : { left: a, right: b, pr, pf, center };
}

export function ellipseArc(center: P2, pr: P2, pf: P2, from: P2, upper: boolean, samples: number): P2[] {
  // parameter of the extreme point `from`, then walk half an ellipse on the requested side
  const t0 = Math.atan2(pf.x, pr.x);
  const pt = (t: number) => ({ x: center.x + pr.x * Math.cos(t) + pf.x * Math.sin(t), y: center.y + pr.y * Math.cos(t) + pf.y * Math.sin(t) });
  const a = pt(t0);
  const startT = Math.abs(a.x - from.x) < 1e-3 && Math.abs(a.y - from.y) < 1e-3 ? t0 : t0 + Math.PI;
  const mid1 = pt(startT + Math.PI / 2);
  const dir = (mid1.y < center.y) === upper ? 1 : -1;
  const out: P2[] = [];
  for (let i = 1; i < samples; i++) out.push(pt(startT + (dir * Math.PI * i) / samples));
  return out;
}
