// SHAPE BUILDERS FOR THE CHARACTER PAINTER (renderFigure.ts). Everything here runs every frame for
// every visible person, so it works on preallocated scratch buffers and plain numbers: the only
// thing a call allocates is the SVG path string it returns.
//
// Coordinates: "screen" = the figure's local SVG user units (x right, y down). Head builders work in
// the head's billboard space (origin = head centre, before the roll transform).

import { TILE_UNITS, type V3 } from "./rig";
import type { CharacterAppearance, HairStyle } from "./appearance";

// path coordinates are rounded to 0.1 unit (≈0.2 px at the closest zoom): an idle body then often
// produces the same string twice and the attribute write (style + repaint) is skipped
export const r2 = (n: number) => Math.round(n * 10) / 10;

const KX = 32 / TILE_UNITS;
const KY = 16 / TILE_UNITS;

// ---- allocation-free projector ------------------------------------------------------------------

// Same projection as rig.Projector.screen, but it writes the result into `x`/`y` and accepts up to
// two scaled direction offsets, so `a + d1*k1 + d2*k2` never builds an intermediate vector.
export class Pen {
  private c = 1;
  private s = 0;
  x = 0;
  y = 0;

  setYaw(yaw: number) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  at(a: V3, d1: V3 | null = null, k1 = 0, d2: V3 | null = null, k2 = 0): this {
    let f = a[0];
    let r = a[1];
    let u = a[2];
    if (d1) {
      f += d1[0] * k1;
      r += d1[1] * k1;
      u += d1[2] * k1;
    }
    if (d2) {
      f += d2[0] * k2;
      r += d2[1] * k2;
      u += d2[2] * k2;
    }
    const gx = f * this.c - r * this.s;
    const gy = f * this.s + r * this.c;
    this.x = (gx - gy) * KX;
    this.y = (gx + gy) * KY - u;
    return this;
  }

  // point between a and b (t = 0..1), plus an optional offset
  lerp(a: V3, b: V3, t: number, d1: V3 | null = null, k1 = 0): this {
    const f = a[0] + (b[0] - a[0]) * t + (d1 ? d1[0] * k1 : 0);
    const r = a[1] + (b[1] - a[1]) * t + (d1 ? d1[1] * k1 : 0);
    const u = a[2] + (b[2] - a[2]) * t + (d1 ? d1[2] * k1 : 0);
    const gx = f * this.c - r * this.s;
    const gy = f * this.s + r * this.c;
    this.x = (gx - gy) * KX;
    this.y = (gx + gy) * KY - u;
    return this;
  }
}

// ---- scratch polylines ----------------------------------------------------------------------------

export class Poly {
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  n = 0;
  constructor(cap = 48) {
    this.xs = new Float64Array(cap);
    this.ys = new Float64Array(cap);
  }
  reset(): this {
    this.n = 0;
    return this;
  }
  push(x: number, y: number): this {
    if (this.n < this.xs.length) {
      this.xs[this.n] = x;
      this.ys[this.n] = y;
      this.n++;
    }
    return this;
  }
  pen(p: Pen): this {
    return this.push(p.x, p.y);
  }
}

// Catmull-Rom segments through p[from..to] (inclusive, either direction), as cubic Bézier commands
// without the leading move-to
function segments(p: Poly, from: number, to: number, tension: number): string {
  const step = to >= from ? 1 : -1;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const t = tension / 3;
  const X = p.xs;
  const Y = p.ys;
  let d = "";
  for (let i = from; i !== to; i += step) {
    const i0 = Math.min(hi, Math.max(lo, i - step));
    const i2 = i + step;
    const i3 = Math.min(hi, Math.max(lo, i2 + step));
    d += `C${r2(X[i] + (X[i2] - X[i0]) * t)} ${r2(Y[i] + (Y[i2] - Y[i0]) * t)} ${r2(X[i2] - (X[i3] - X[i]) * t)} ${r2(Y[i2] - (Y[i3] - Y[i]) * t)} ${r2(X[i2])} ${r2(Y[i2])}`;
  }
  return d;
}

export function openCurve(p: Poly, tension = 0.5): string {
  if (p.n < 2) return "";
  return `M${r2(p.xs[0])} ${r2(p.ys[0])}` + segments(p, 0, p.n - 1, tension);
}

export function closedCurve(p: Poly, tension = 0.5): string {
  const n = p.n;
  if (n < 3) return "";
  const X = p.xs;
  const Y = p.ys;
  const t = tension / 3;
  let d = `M${r2(X[0])} ${r2(Y[0])}`;
  for (let i = 0; i < n; i++) {
    const i0 = (i - 1 + n) % n;
    const i2 = (i + 1) % n;
    const i3 = (i + 2) % n;
    d += `C${r2(X[i] + (X[i2] - X[i0]) * t)} ${r2(Y[i] + (Y[i2] - Y[i0]) * t)} ${r2(X[i2] - (X[i3] - X[i]) * t)} ${r2(Y[i2] - (Y[i3] - Y[i]) * t)} ${r2(X[i2])} ${r2(Y[i2])}`;
  }
  return d + "Z";
}

// ---- tapered limbs with any number of stations ------------------------------------------------------

const LC = new Poly(16);
const LW = new Float64Array(16);
const LL = new Poly(16);
const LR = new Poly(16);
const NX = new Float64Array(16);
const NY = new Float64Array(16);

export function limbBegin() {
  LC.reset();
}

export function limbAdd(x: number, y: number, w: number) {
  if (LC.n < 16) LW[LC.n] = w;
  LC.push(x, y);
}

export function limbAddPen(p: Pen, w: number) {
  limbAdd(p.x, p.y, w);
}

function cap(fx: number, fy: number, tx: number, ty: number, cx: number, cy: number, dx: number, dy: number, rad: number): string {
  const k = 0.5523 * rad;
  const tipX = cx + dx * rad;
  const tipY = cy + dy * rad;
  const inv = 1 / (rad || 1);
  const nx = (fx - cx) * inv;
  const ny = (fy - cy) * inv;
  return (
    `C${r2(fx + dx * k)} ${r2(fy + dy * k)} ${r2(tipX + nx * k)} ${r2(tipY + ny * k)} ${r2(tipX)} ${r2(tipY)}` +
    `C${r2(tipX - nx * k)} ${r2(tipY - ny * k)} ${r2(tx + dx * k)} ${r2(ty + dy * k)} ${r2(tx)} ${r2(ty)}`
  );
}

// closed outline of the limb added since limbBegin(): smooth sides, round caps at both ends
export function limbEnd(tension = 0.55): string {
  const n = LC.n;
  if (n < 2) return "";
  const X = LC.xs;
  const Y = LC.ys;
  // per-station normals: segment normals averaged at the joints, mitred so a bent knee keeps its width
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let ax = 0;
    let ay = 0;
    let bx = 0;
    let by = 0;
    if (i > 0) {
      const dx = X[i] - X[a];
      const dy = Y[i] - Y[a];
      const l = Math.hypot(dx, dy) || 1e-6;
      ax = -dy / l;
      ay = dx / l;
    }
    if (i < n - 1) {
      const dx = X[b] - X[i];
      const dy = Y[b] - Y[i];
      const l = Math.hypot(dx, dy) || 1e-6;
      bx = -dy / l;
      by = dx / l;
    }
    if (i === 0) {
      ax = bx;
      ay = by;
    } else if (i === n - 1) {
      bx = ax;
      by = ay;
    }
    let mx = ax + bx;
    let my = ay + by;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-4) {
      mx = ax;
      my = ay;
    } else {
      mx /= ml;
      my /= ml;
    }
    const k = 1 / Math.max(0.62, mx * ax + my * ay);
    NX[i] = mx * k;
    NY[i] = my * k;
  }
  LL.reset();
  LR.reset();
  for (let i = 0; i < n; i++) {
    const h = LW[i] / 2;
    LL.push(X[i] + NX[i] * h, Y[i] + NY[i] * h);
    LR.push(X[i] - NX[i] * h, Y[i] - NY[i] * h);
  }
  let ex = X[n - 1] - X[n - 2];
  let ey = Y[n - 1] - Y[n - 2];
  let el = Math.hypot(ex, ey) || 1;
  ex /= el;
  ey /= el;
  let sx = X[0] - X[1];
  let sy = Y[0] - Y[1];
  el = Math.hypot(sx, sy) || 1;
  sx /= el;
  sy /= el;
  return (
    `M${r2(LL.xs[0])} ${r2(LL.ys[0])}` +
    segments(LL, 0, n - 1, tension) +
    cap(LL.xs[n - 1], LL.ys[n - 1], LR.xs[n - 1], LR.ys[n - 1], X[n - 1], Y[n - 1], ex, ey, LW[n - 1] / 2) +
    segments(LR, n - 1, 0, tension) +
    cap(LR.xs[0], LR.ys[0], LL.xs[0], LL.ys[0], X[0], Y[0], sx, sy, LW[0] / 2) +
    "Z"
  );
}

// a crease at a bent joint: two short arcs on the inside of the bend (elbow pit, back of the knee),
// plus a hint of the kneecap / elbow point on the outside. Empty when the limb is nearly straight.
export function jointCrease(ax: number, ay: number, jx: number, jy: number, bx: number, by: number, w: number, minBend = 0.28): string {
  const ux = jx - ax;
  const uy = jy - ay;
  const vx = bx - jx;
  const vy = by - jy;
  const lu = Math.hypot(ux, uy) || 1;
  const lv = Math.hypot(vx, vy) || 1;
  const cross = (ux * vy - uy * vx) / (lu * lv);
  const dotp = (ux * vx + uy * vy) / (lu * lv);
  const bend = Math.atan2(Math.abs(cross), dotp);
  if (bend < minBend) return "";
  // inside of the bend = the side the second segment turns toward
  const side = cross > 0 ? 1 : -1;
  let nx = -(uy / lu + vy / lv);
  let ny = ux / lu + vx / lv;
  const nl = Math.hypot(nx, ny) || 1;
  nx = (nx / nl) * side;
  ny = (ny / nl) * side;
  const k = Math.min(1, (bend - minBend) * 1.6 + 0.35);
  const h = w * 0.5;
  // arcs start on the inner edge and point toward the joint centre
  const px = jx + nx * h * 0.92;
  const py = jy + ny * h * 0.92;
  const tx = ux / lu;
  const ty = uy / lu;
  const sx = vx / lv;
  const sy = vy / lv;
  const l1 = w * 0.42 * k;
  const l2 = w * 0.3 * k;
  return (
    `M${r2(px - tx * l1)} ${r2(py - ty * l1)}Q${r2(jx + nx * h * 0.35)} ${r2(jy + ny * h * 0.35)} ${r2(px + sx * l2)} ${r2(py + sy * l2)}` +
    `M${r2(px - tx * l1 * 0.5 - nx * w * 0.16)} ${r2(py - ty * l1 * 0.5 - ny * w * 0.16)}Q${r2(jx + nx * h * 0.1)} ${r2(jy + ny * h * 0.1)} ${r2(px + sx * l2 * 0.4 - nx * w * 0.2)} ${r2(py + sy * l2 * 0.4 - ny * w * 0.2)}`
  );
}

// ---- hands -------------------------------------------------------------------------------------------

const HP = new Poly(12);
let hwx = 0;
let hwy = 0;
let hdx = 0;
let hdy = 0;
let hnx = 0;
let hny = 0;
let hlen = 0;
function hp(u: number, v: number) {
  HP.push(hwx + hdx * u * hlen + hnx * v, hwy + hdy * u * hlen + hny * v);
}
// A stylised hand: palm, a soft rounded finger block and a thumb lobe merged into ONE silhouette
// (a separate round thumb used to read as an eye at close zoom). `thumb` = +1/-1 picks the side.
export function handPath(wx: number, wy: number, tx: number, ty: number, ww: number, thumb: number, fist = 0): string {
  let dx = tx - wx;
  let dy = ty - wy;
  const L = Math.hypot(dx, dy) || 1;
  dx /= L;
  dy /= L;
  hwx = wx;
  hwy = wy;
  hdx = dx;
  hdy = dy;
  hnx = -dy * thumb;
  hny = dx * thumb;
  hlen = L * (1.08 - fist * 0.25);
  const kw = ww * 1.12;
  HP.reset();
  hp(0, -ww * 0.48);
  hp(0.5, -kw * 0.52);
  hp(0.86, -kw * 0.4);
  hp(1, -kw * 0.08);
  hp(0.97, kw * 0.22);
  hp(0.78, kw * 0.44);
  // thumb: out from the base of the palm, tip pointing toward the fingers
  hp(0.62, kw * 0.5 + ww * 0.12);
  hp(0.52, kw * 0.5 + ww * 0.42);
  hp(0.3, kw * 0.5 + ww * 0.3);
  hp(0, ww * 0.5);
  return closedCurve(HP, 0.55);
}

// ---- shoes -------------------------------------------------------------------------------------------

const SB = new Poly(16);
const ST = new Poly(16);
const SO = new Poly(34);
export interface ShoeOut {
  body: string;
  sole: string;
}
// A shoe is the foot's footprint (heel narrow, ball wide, round toe) extruded upward; its silhouette is
// the lower arc of the sole plus the upper arc of the top, which gives a flat sole, a rounded toe box
// and a heel that rises toward the ankle. Works for any yaw, heel lift and toe-off pitch.
export function shoePath(pen: Pen, heel: V3, toe: V3, halfW: number, hHeel: number, hToe: number, out: ShoeOut) {
  const cf = (heel[0] + toe[0]) / 2;
  const cr = (heel[1] + toe[1]) / 2;
  const cu = (heel[2] + toe[2]) / 2;
  const af = (toe[0] - heel[0]) / 2;
  const ar = (toe[1] - heel[1]) / 2;
  const au = (toe[2] - heel[2]) / 2;
  const hl = Math.hypot(af, ar) || 1;
  // lateral axis: horizontal, perpendicular to the foot
  const bf = -ar / hl;
  const br = af / hl;
  const N = 16;
  SB.reset();
  ST.reset();
  let iL = 0;
  let iR = 0;
  const tmp: V3 = SCRATCH_V3;
  for (let k = 0; k < N; k++) {
    const t = (k / N) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    // footprint: wider at the ball (toe side), narrower heel, slightly squared toe
    const wk = halfW * (0.84 + 0.2 * Math.max(0, c) - 0.06 * c * c);
    const along = c >= 0 ? Math.pow(c, 0.85) : c;
    tmp[0] = cf + af * along + bf * s * wk;
    tmp[1] = cr + ar * along + br * s * wk;
    tmp[2] = cu + au * along;
    pen.at(tmp);
    SB.push(pen.x, pen.y);
    const h = hHeel + (hToe - hHeel) * Math.pow((1 + c) / 2, 1.4);
    ST.push(pen.x, pen.y - h);
    if (pen.x < SB.xs[iL]) iL = k;
    if (pen.x > SB.xs[iR]) iR = k;
  }
  // which way round (iL -> iR) passes through the lower half of the sole?
  const stepsPos = (iR - iL + N) % N;
  const midPos = (iL + Math.floor(stepsPos / 2)) % N;
  const midNeg = (iL - Math.floor((N - stepsPos) / 2) + N) % N;
  const fwd = SB.ys[midPos] >= SB.ys[midNeg] ? 1 : -1;
  SO.reset();
  for (let k = iL; ; k = (k + fwd + N) % N) {
    SO.push(SB.xs[k], SB.ys[k]);
    if (k === iR) break;
  }
  out.sole = openCurve(SO, 0.45);
  for (let k = iR; ; k = (k + fwd + N) % N) {
    SO.push(ST.xs[k], ST.ys[k]);
    if (k === iL) break;
  }
  out.body = closedCurve(SO, 0.45);
}
const SCRATCH_V3: V3 = [0, 0, 0];

// ---- head ----------------------------------------------------------------------------------------------

// Head silhouette levels: [y (fraction of ry), then radius factors at azimuth 0 (face), ±0.6, ±PI/2
// (ears), ±2.2, PI (back)]. Projected per frame, the silhouette is the extreme x of every level, so
// the nose and chin show in profile and the occiput at the back, without any sprite swapping.
const HEAD_LEVELS: ReadonlyArray<readonly number[]> = [
  [-0.74, 0.74, 0.76, 0.78, 0.78, 0.76],
  [-0.36, 0.95, 0.98, 1.0, 1.02, 1.03],
  [0.04, 1.0, 0.99, 0.99, 0.99, 0.97],
  [0.3, 1.13, 0.94, 0.95, 0.9, 0.86],
  [0.6, 0.86, 0.84, 0.84, 0.74, 0.66],
  [0.86, 0.6, 0.6, 0.6, 0.5, 0.45],
];
const AZ = [0, 0.6, -0.6, Math.PI / 2, -Math.PI / 2, 2.2, -2.2, Math.PI];
const AZ_COL = [1, 2, 2, 3, 3, 4, 4, 5];
const HL = new Poly(20);
const HR = new Poly(10);

export interface HeadShape {
  // jaw width (fraction of the default), chin drop
  jaw: number;
  chin: number;
  // beard volume extends the chin
  beard: number;
}

export function headOutline(rx: number, ry: number, phi: number, shape: HeadShape): string {
  HL.reset();
  HR.reset();
  const sp = Math.sin(phi);
  // crown sits a touch behind the face
  HL.push(-rx * 0.06 * sp, -ry);
  for (let li = 0; li < HEAD_LEVELS.length; li++) {
    const lv = HEAD_LEVELS[li];
    const lower = lv[0] > 0.5;
    let maxX = -1e9;
    let minX = 1e9;
    for (let j = 0; j < AZ.length; j++) {
      let k = lv[AZ_COL[j]];
      if (lower && (j === 3 || j === 4 || j === 1 || j === 2)) k *= shape.jaw;
      if (li === HEAD_LEVELS.length - 1 && j === 0) k += shape.beard * 0.12;
      const x = -rx * k * Math.sin(AZ[j] - phi);
      if (x > maxX) maxX = x;
      if (x < minX) minX = x;
    }
    const y = ry * (lv[0] + (lower ? shape.chin * 0.06 : 0));
    HL.push(maxX, y);
    HR.push(minX, y);
  }
  // chin
  const chinX = rx * 0.42 * sp;
  HL.push(chinX, ry * (1.0 + shape.chin * 0.05 + shape.beard * 0.12) - Math.abs(sp) * ry * 0.04);
  for (let i = HR.n - 1; i >= 0; i--) HL.push(HR.xs[i], HR.ys[i]);
  return closedCurve(HL, 0.5);
}

// ---- hairlines -------------------------------------------------------------------------------------------

// [front, temple, ear, back] heights of the hairline (fraction of ry, + = lower on the head)
export const HAIRLINE: Record<HairStyle, readonly [number, number, number, number]> = {
  bald: [-2, -2, -2, -2],
  buzz: [-0.4, -0.18, 0.08, 0.55],
  short: [-0.44, -0.16, 0.06, 0.62],
  sidePart: [-0.4, -0.12, 0.08, 0.62],
  quiff: [-0.5, -0.2, 0.06, 0.62],
  curly: [-0.38, -0.08, 0.2, 0.7],
  coily: [-0.44, -0.16, 0.12, 0.62],
  afro: [-0.4, -0.08, 0.26, 0.74],
  bun: [-0.46, -0.12, 0.16, 0.56],
  topBun: [-0.46, -0.12, 0.12, 0.55],
  ponytail: [-0.46, -0.12, 0.16, 0.58],
  long: [-0.36, 0.02, 0.8, 1.05],
  wavy: [-0.34, 0.04, 0.7, 1.0],
  bob: [-0.12, 0.24, 0.8, 0.95],
  braids: [-0.44, -0.14, 0.22, 0.7],
  locs: [-0.4, -0.06, 0.6, 1.0],
};

function smooth01(t: number) {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

export function hairlineY(style: HairStyle, a: number): number {
  const k = HAIRLINE[style];
  const x = Math.abs(a);
  if (x < 0.9) return k[0] + (k[1] - k[0]) * smooth01(x / 0.9);
  if (x < Math.PI / 2) return k[1] + (k[2] - k[1]) * smooth01((x - 0.9) / (Math.PI / 2 - 0.9));
  return k[2] + (k[3] - k[2]) * smooth01((x - Math.PI / 2) / (Math.PI / 2));
}

const CAP = new Poly(20);
// The hair cap: everything on the head ABOVE the hairline, as seen from the current yaw. Meant to be
// clipped by the head silhouette. A side part dips the fringe toward one side.
export function hairCapPath(style: HairStyle, rx: number, ry: number, phi: number, pitchY: number, partSide: number): string {
  if (style === "bald") return "";
  CAP.reset();
  const N = 12;
  const R = rx * 1.08;
  for (let i = 0; i <= N; i++) {
    const d = -Math.PI / 2 + (i / N) * Math.PI;
    let a = d + phi;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    let y = hairlineY(style, a) * ry + pitchY * Math.cos(d) * 0.55;
    // a swept fringe: lower on the part side of the forehead
    if (partSide !== 0 && Math.abs(a) < 1.1) y += Math.max(0, Math.sin(a) * partSide) * ry * 0.22 * (1 - Math.abs(a) / 1.1);
    CAP.push(-R * Math.sin(d), y);
  }
  const top = -ry * 2;
  let d = `M${r2(R + 2)} ${r2(top)}L${r2(R + 2)} ${r2(CAP.ys[0])}L${r2(CAP.xs[0])} ${r2(CAP.ys[0])}`;
  d += segments(CAP, 0, CAP.n - 1, 0.5);
  d += `L${r2(-R - 2)} ${r2(CAP.ys[CAP.n - 1])}L${r2(-R - 2)} ${r2(top)}Z`;
  return d;
}

// Beard / stubble / goatee: the face below a jaw-line boundary, limited to the front of the head
export function beardPath(kind: CharacterAppearance["facialHair"], rx: number, ry: number, phi: number, pitchY: number): string {
  if (kind === "none" || kind === "mustache") return "";
  const amax = kind === "goatee" ? 0.42 : 1.62;
  CAP.reset();
  const N = 16;
  const R = rx * 1.08;
  for (let i = 0; i <= N; i++) {
    const d = -Math.PI / 2 + (i / N) * Math.PI;
    let a = d + phi;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    const x = Math.abs(a);
    if (x > amax) continue;
    // boundary: under the nose at the front, along the cheekbone, up to the sideburn by the ear
    let y: number;
    if (kind === "goatee") y = 0.66 + x * 0.15;
    else y = x < 0.5 ? 0.5 + x * 0.1 : x < 1.2 ? 0.55 - (x - 0.5) * 0.36 : 0.3 - (x - 1.2) * 0.55;
    CAP.push(-R * Math.sin(d), y * ry + pitchY * Math.cos(d) * 0.6);
  }
  if (CAP.n < 2) return "";
  const bottom = ry * 2;
  let d = `M${r2(CAP.xs[0])} ${r2(bottom)}L${r2(CAP.xs[0])} ${r2(CAP.ys[0])}`;
  d += segments(CAP, 0, CAP.n - 1, 0.5);
  d += `L${r2(CAP.xs[CAP.n - 1])} ${r2(bottom)}Z`;
  return d;
}
