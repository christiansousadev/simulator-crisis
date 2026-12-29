import { memo, type ReactNode } from "react";
import { project, shade, type Point } from "./isoMath";
import { MOTORCYCLE, VEHICLE_SPECS, vehicleLength, vehicleWidth, type EdgeMaterial, type ProfileVertex, type VehicleModel, type VehicleSpec } from "./vehicleModels";

// STYLISED VEHICLES IN THE OFFICE'S ISOMETRIC LANGUAGE. A body is a rounded side profile (vehicleModels)
// extruded over its width: every profile segment becomes a "ribbon" across the car (bonnet, windscreen,
// roof, rear glass, fascia), back faces are culled from the projected winding, and each ribbon is lit
// like the office (key light from the upper left: tops bright, +y faces mid, +x faces in shade). The
// projection is affine, so the profile's quadratic corners stay true curves on screen. Then: side
// glazing with a sky streak, pillars, door seams, rocker trim, wheel arches, tyres with rims, mirrors,
// lamps on the visible end, a soft contact shadow.
//
// Art is drawn in world space with its along-axis extent at [0, L]; the traffic loop moves it with a
// single translate per vehicle. Night lamps live in a separate component (VehicleLamps) drawn in the
// glow layer above the night shade, so they cut through the dark.

export type Axis = "x" | "y";

export interface Placement {
  axis: Axis;
  // +1: the nose points to +axis (toward the camera's side, front end visible); -1: rear visible
  dir: 1 | -1;
  // world coordinate of the near-left edge across the lane (v = 0)
  lateral: number;
  // ground height (z)
  z: number;
}

type World = (u: number, v: number, z: number) => Point;

const r1 = (n: number) => Math.round(n * 10) / 10;
const pt = (p: Point) => `${r1(p.x)} ${r1(p.y)}`;

export function worldOf(L: number, { axis, dir, lateral, z }: Placement): World {
  return (u, v, h) => {
    const along = dir > 0 ? u : L - u;
    return axis === "x" ? project(along, lateral + v, z + h) : project(lateral + v, along, z + h);
  };
}

// ---- rounded profile ------------------------------------------------------------------------------

type UZ = [number, number];

interface Seg {
  a: UZ;
  c?: UZ;
  b: UZ;
  m: EdgeMaterial;
}

// z is 1.37x a tile in metres: measure corner cuts in a metric space so roundings look even
const ZK = 1.37;

function towards(from: UZ, to: UZ, d: number): UZ {
  const du = to[0] - from[0];
  const dz = (to[1] - from[1]) * ZK;
  const len = Math.hypot(du, dz) || 1;
  const k = Math.min(d, len * 0.45) / len;
  return [from[0] + du * k, from[1] + ((to[1] - from[1]) * k)];
}

export function profileSegments(profile: ProfileVertex[]): Seg[] {
  const n = profile.length;
  const at = (i: number) => profile[(i + n) % n];
  const A: UZ[] = [];
  const B: UZ[] = [];
  for (let i = 0; i < n; i++) {
    const p = at(i);
    const here: UZ = [p.u, p.z];
    A.push(towards(here, [at(i - 1).u, at(i - 1).z], p.r));
    B.push(towards(here, [at(i + 1).u, at(i + 1).z], p.r));
  }
  const segs: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const p = at(i);
    const prevM = at(i - 1).m;
    const cornerM: EdgeMaterial = prevM === "glass" && p.m === "glass" ? "glass" : prevM === "bottom" && p.m === "bottom" ? "bottom" : "body";
    segs.push({ a: A[i], c: [p.u, p.z], b: B[i], m: cornerM });
    segs.push({ a: B[i], b: A[(i + 1) % n], m: p.m });
  }
  return segs;
}

function segPath(world: World, segs: Seg[], v: number): string {
  let d = `M${pt(world(segs[0].a[0], v, segs[0].a[1]))}`;
  for (const s of segs) {
    const b = world(s.b[0], v, s.b[1]);
    if (s.c) d += `Q${pt(world(s.c[0], v, s.c[1]))} ${pt(b)}`;
    else d += `L${pt(b)}`;
  }
  return `${d}Z`;
}

function ribbonPath(world: World, s: Seg, W: number): string {
  const na = world(s.a[0], W, s.a[1]);
  const nb = world(s.b[0], W, s.b[1]);
  const fa = world(s.a[0], 0, s.a[1]);
  const fb = world(s.b[0], 0, s.b[1]);
  const near = s.c ? `Q${pt(world(s.c[0], W, s.c[1]))} ${pt(nb)}` : `L${pt(nb)}`;
  const far = s.c ? `Q${pt(world(s.c[0], 0, s.c[1]))} ${pt(fa)}` : `L${pt(fa)}`;
  return `M${pt(na)}${near}L${pt(fb)}${far}Z`;
}

function quadArea(p: Point[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return a / 2;
}

function ribbonArea(world: World, s: Seg, W: number): number {
  return quadArea([world(s.a[0], W, s.a[1]), world(s.b[0], W, s.b[1]), world(s.b[0], 0, s.b[1]), world(s.a[0], 0, s.a[1])]);
}

// polygon in (u, z) with every corner rounded by r, on the side plane v
function roundedPoly(world: World, pts: UZ[], v: number, r: number): string {
  return segPath(world, profileSegments(pts.map(([u, z]) => ({ u, z, r, m: "body" as const }))), v);
}

// an ellipse in the (u, z) plane (a wheel) or the (u, v) ground plane, as four projected cubic arcs
const K = 0.5523;
function ellipseUZ(world: World, cu: number, v: number, cz: number, ru: number, rz: number): string {
  const P = (u: number, z: number) => pt(world(u, v, z));
  return (
    `M${P(cu + ru, cz)}C${P(cu + ru, cz + K * rz)} ${P(cu + K * ru, cz + rz)} ${P(cu, cz + rz)}` +
    `C${P(cu - K * ru, cz + rz)} ${P(cu - ru, cz + K * rz)} ${P(cu - ru, cz)}` +
    `C${P(cu - ru, cz - K * rz)} ${P(cu - K * ru, cz - rz)} ${P(cu, cz - rz)}` +
    `C${P(cu + K * ru, cz - rz)} ${P(cu + ru, cz - K * rz)} ${P(cu + ru, cz)}Z`
  );
}

function ellipseUV(world: World, cu: number, cv: number, ru: number, rv: number, z = 0): string {
  const P = (u: number, v: number) => pt(world(u, v, z));
  return (
    `M${P(cu + ru, cv)}C${P(cu + ru, cv + K * rv)} ${P(cu + K * ru, cv + rv)} ${P(cu, cv + rv)}` +
    `C${P(cu - K * ru, cv + rv)} ${P(cu - ru, cv + K * rv)} ${P(cu - ru, cv)}` +
    `C${P(cu - ru, cv - K * rv)} ${P(cu - K * ru, cv - rv)} ${P(cu, cv - rv)}` +
    `C${P(cu + K * ru, cv - rv)} ${P(cu + ru, cv - K * rv)} ${P(cu + ru, cv)}Z`
  );
}

// a quad on the end plane u (lamps, grille, plate), spanning v0..v1 and z0..z1
function endQuad(world: World, u: number, v0: number, v1: number, z0: number, z1: number): string {
  return `M${pt(world(u, v0, z0))}L${pt(world(u, v1, z0))}L${pt(world(u, v1, z1))}L${pt(world(u, v0, z1))}Z`;
}

function sideQuad(world: World, v: number, u0: number, u1: number, z0: number, z1: number): string {
  return `M${pt(world(u0, v, z0))}L${pt(world(u1, v, z0))}L${pt(world(u1, v, z1))}L${pt(world(u0, v, z1))}Z`;
}

// ---- lighting of a ribbon -----------------------------------------------------------------------

const TOP = 1.1;

function faceLight(axis: Axis) {
  // art direction §7: +y faces mid, +x faces in shade
  return axis === "x" ? { side: 0.9, end: 0.74 } : { side: 0.74, end: 0.9 };
}

function ribbonBrightness(s: Seg, dir: 1 | -1, axis: Axis): number {
  const du = (s.b[0] - s.a[0]) * 1.3;
  const dz = (s.b[1] - s.a[1]) * 1.78;
  const len = Math.hypot(du, dz) || 1;
  // outward normal of a clockwise profile
  const nu = (-dz / len) * dir;
  const nz = du / len;
  const { end } = faceLight(axis);
  return TOP * nz * nz + (nu >= 0 ? end : 0.62) * nu * nu;
}

const GLASS = "#27333f";
const TYRE = "#1b1d22";
const RIM = "#b3bac2";
const TRIM = "#262a31";

// ---- the body ---------------------------------------------------------------------------------------

interface BodyProps {
  spec: VehicleSpec;
  color: string;
  place: Placement;
  accent?: string;
}

function Body({ spec, color, place, accent = "#d4a23c" }: BodyProps) {
  const { L, W } = spec;
  const world = worldOf(L, place);
  const segs = profileSegments(spec.profile);
  const ref = Math.sign(ribbonArea(world, { a: [0, 1], b: [1, 1], m: "body" }, W));
  const light = faceLight(place.axis);
  const frontVisible = place.dir > 0;
  const out: ReactNode[] = [];

  // contact shadow: a soft ring and a darker core under the chassis
  out.push(
    <path key="sh" d={`M${pt(world(-0.1, -0.04, 0))}L${pt(world(L + 0.1, -0.04, 0))}L${pt(world(L + 0.16, W + 0.16, 0))}L${pt(world(-0.04, W + 0.16, 0))}Z`} fill="#10141b" opacity={0.2} />,
    <path key="shc" d={`M${pt(world(0.2, 0.12, 0))}L${pt(world(L - 0.2, 0.12, 0))}L${pt(world(L - 0.16, W - 0.02, 0))}L${pt(world(0.24, W - 0.02, 0))}Z`} fill="#0b0e14" opacity={0.3} />
  );

  // far tyres peek under the body
  for (const w of spec.wheels) out.push(<path key={`fw${w.u}`} d={ellipseUZ(world, w.u, 0.1, w.rz, w.ru, w.rz)} fill={TYRE} />);

  // ribbons that face the camera, far end first
  const order = frontVisible ? segs : [...segs].reverse();
  order.forEach((s, i) => {
    if (s.m === "bottom") return;
    const area = ribbonArea(world, s, W);
    if (Math.sign(area) !== ref || Math.abs(area) < 0.2) return;
    const b = ribbonBrightness(s, place.dir, place.axis);
    const d = ribbonPath(world, s, W);
    if (s.m === "glass") {
      out.push(<path key={`g${i}`} d={d} fill={shade(GLASS, 0.8 + 0.35 * b)} />, <path key={`gr${i}`} d={d} fill="url(#izv-glass)" opacity={0.7} />);
    } else {
      out.push(<path key={`r${i}`} d={d} fill={shade(color, b)} />);
      // bevel highlight along the near edge of the flat tops (roof, bonnet, deck)
      const flat = Math.abs(s.b[1] - s.a[1]) < 0.06 && s.b[0] - s.a[0] > 0.3;
      if (flat) out.push(<path key={`h${i}`} d={`M${pt(world(s.a[0], W - 0.03, s.a[1]))}L${pt(world(s.b[0], W - 0.03, s.b[1]))}`} stroke={shade(color, 1.32)} strokeWidth={0.9} opacity={0.55} fill="none" />);
    }
  });

  // near side
  out.push(<path key="side" d={segPath(world, segs, W)} fill={shade(color, light.side)} />);
  // shoulder crease and rocker trim
  out.push(
    <path key="crease" d={`M${pt(world(0.1, W, spec.belt - 0.03))}L${pt(world(L - 0.15, W, spec.belt - 0.06))}`} stroke={shade(color, 1.18)} strokeWidth={0.8} opacity={0.6} fill="none" />,
    <path key="rocker" d={sideQuad(world, W, 0.16, L - 0.16, 0.11, 0.17)} fill={TRIM} opacity={0.5} />
  );
  if (accent && (spec.model === "utility" || spec.model === "bus")) {
    out.push(<path key="livery" d={sideQuad(world, W, 0.1, L - 0.2, spec.belt - 0.2, spec.belt - 0.1)} fill={accent} opacity={0.92} />);
  }
  // glazing with a sky streak, pillars
  spec.windows.forEach((poly, i) => {
    const d = roundedPoly(world, poly, W, 0.07);
    out.push(<path key={`w${i}`} d={d} fill={shade(GLASS, 1.12)} />, <path key={`ws${i}`} d={d} fill="url(#izv-side-glass)" />);
  });
  for (const u of spec.pillars) {
    out.push(<path key={`p${u}`} d={sideQuad(world, W, u - 0.05, u + 0.05, spec.belt, spec.H - 0.06)} fill={shade(color, light.side * 0.92)} />);
    out.push(<path key={`seam${u}`} d={`M${pt(world(u, W, spec.belt))}L${pt(world(u, W, 0.18))}`} stroke="#141820" strokeOpacity={0.35} strokeWidth={0.6} />);
    out.push(<path key={`hd${u}`} d={`M${pt(world(u - 0.32, W, spec.belt - 0.07))}L${pt(world(u - 0.18, W, spec.belt - 0.07))}`} stroke="#141820" strokeOpacity={0.45} strokeWidth={1} />);
  }
  // wheel arches, tyres, rims
  for (const w of spec.wheels) {
    out.push(<path key={`a${w.u}`} d={ellipseUZ(world, w.u, W + 0.01, w.rz, w.ru * 1.16, w.rz * 1.16)} fill="#15181d" opacity={0.85} />);
  }
  for (const w of spec.wheels) {
    out.push(
      <path key={`t${w.u}`} d={ellipseUZ(world, w.u, W - 0.06, w.rz, w.ru, w.rz)} fill={TYRE} />,
      <path key={`tn${w.u}`} d={ellipseUZ(world, w.u, W + 0.02, w.rz, w.ru, w.rz)} fill="#24272d" />,
      <path key={`rim${w.u}`} d={ellipseUZ(world, w.u, W + 0.03, w.rz, w.ru * 0.58, w.rz * 0.58)} fill={RIM} />,
      <path key={`hub${w.u}`} d={ellipseUZ(world, w.u, W + 0.04, w.rz, w.ru * 0.2, w.rz * 0.2)} fill="#5d646d" />
    );
  }
  // side lamps at the corners: amber at the nose, red at the tail
  out.push(
    <path key="sl-f" d={sideQuad(world, W, L - 0.16, L - 0.04, spec.headZ[0], spec.headZ[1])} fill="#f0b45a" />,
    <path key="sl-r" d={sideQuad(world, W, 0.03, 0.12, spec.tailZ[0], spec.tailZ[1])} fill="#b8322c" />
  );
  // mirror
  if (spec.mirror !== undefined) {
    const m = spec.mirror;
    out.push(
      <path
        key="mirror"
        d={`M${pt(world(m, W, spec.belt + 0.02))}L${pt(world(m, W + 0.14, spec.belt + 0.05))}L${pt(world(m, W + 0.14, spec.belt + 0.13))}L${pt(world(m, W, spec.belt + 0.12))}Z`}
        fill={shade(color, 0.7)}
      />
    );
  }
  // lamps, grille and plate on the visible end
  const endU = frontVisible ? L - 0.005 : 0.005;
  if (frontVisible) {
    const [z0, z1] = spec.headZ;
    out.push(
      <path key="grille" d={endQuad(world, endU, 0.42, W - 0.42, z0 - 0.05, z1 - 0.02)} fill={TRIM} opacity={0.85} />,
      <path key="hl0" d={endQuad(world, endU, 0.08, 0.36, z0, z1)} fill="#f6f2e6" />,
      <path key="hl1" d={endQuad(world, endU, W - 0.36, W - 0.08, z0, z1)} fill="#f6f2e6" />,
      <path key="plate" d={endQuad(world, endU, W / 2 - 0.18, W / 2 + 0.18, 0.17, 0.24)} fill="#e9e5da" />
    );
  } else {
    const [z0, z1] = spec.tailZ;
    out.push(
      <path key="tl0" d={endQuad(world, endU, 0.06, 0.34, z0, z1)} fill="#b8322c" />,
      <path key="tl1" d={endQuad(world, endU, W - 0.34, W - 0.06, z0, z1)} fill="#b8322c" />,
      <path key="plate" d={endQuad(world, endU, W / 2 - 0.18, W / 2 + 0.18, z0 - 0.1, z0 - 0.03)} fill="#e9e5da" />
    );
  }
  out.push(...modelExtras(spec, color, world, accent, frontVisible));
  return <>{out}</>;
}

function modelExtras(spec: VehicleSpec, color: string, world: World, accent: string, frontVisible: boolean): ReactNode[] {
  const { L, W, H } = spec;
  const out: ReactNode[] = [];
  if (spec.model === "suv") {
    // roof rails
    for (const v of [0.18, W - 0.18]) {
      out.push(<path key={`rail${v}`} d={`M${pt(world(0.5, v, H + 0.02))}L${pt(world(2.1, v, H + 0.03))}`} stroke="#2a2f37" strokeWidth={1.4} strokeLinecap="round" />);
    }
  }
  if (spec.model === "utility") {
    // ladder rack on the roof, a work ladder on it, an amber beacon over the cab and a generic emblem
    const z = H + 0.07;
    for (const v of [0.22, W - 0.22]) out.push(<path key={`rack${v}`} d={`M${pt(world(0.2, v, z))}L${pt(world(3.0, v, z))}`} stroke="#3a404a" strokeWidth={1.3} />);
    let rungs = "";
    for (let u = 0.35; u < 2.9; u += 0.32) rungs += `M${pt(world(u, 0.42, z + 0.03))}L${pt(world(u, W - 0.42, z + 0.03))}`;
    out.push(
      <path key="ladder-rails" d={`M${pt(world(0.3, 0.42, z + 0.03))}L${pt(world(2.95, 0.42, z + 0.03))}M${pt(world(0.3, W - 0.42, z + 0.03))}L${pt(world(2.95, W - 0.42, z + 0.03))}`} stroke="#c9ced4" strokeWidth={1.3} />,
      <path key="ladder-rungs" d={rungs} stroke="#c9ced4" strokeWidth={0.8} />,
      <path key="beacon" d={ellipseUZ(world, 3.05, W / 2, H + 0.08, 0.1, 0.06)} fill="#f0a43a" />
    );
    const c = world(1.6, W + 0.01, 0.82);
    out.push(
      <g key="emblem">
        <circle cx={c.x} cy={c.y} r={6.5} fill="#f4efe6" />
        <path d={`M${c.x + 1.2} ${c.y - 4.2}l-3.6 4.6h2.6l-1.4 4l3.8-5h-2.6z`} fill={accent} />
      </g>
    );
  }
  if (spec.model === "bus") {
    // doors and the destination display
    for (const u0 of [3.55, 7.05]) {
      out.push(
        <path key={`door${u0}`} d={sideQuad(world, W + 0.005, u0, u0 + 0.78, 0.16, 1.44)} fill="#1f2a35" />,
        <path key={`dg${u0}`} d={sideQuad(world, W + 0.006, u0 + 0.06, u0 + 0.72, 0.5, 1.38)} fill="url(#izv-side-glass)" />,
        <path key={`ds${u0}`} d={`M${pt(world(u0 + 0.39, W + 0.007, 0.18))}L${pt(world(u0 + 0.39, W + 0.007, 1.42))}`} stroke="#0f141a" strokeWidth={0.7} />
      );
    }
    if (frontVisible) out.push(<path key="dest" d={endQuad(world, L - 0.12, 0.3, W - 0.3, 1.44, 1.54)} fill="#f2b14a" opacity={0.9} />);
  }
  return out;
}

// ---- the motorcycle ---------------------------------------------------------------------------------

function Motorcycle({ color, place, rider }: { color: string; place: Placement; rider: string }) {
  const { L, W } = MOTORCYCLE;
  const world = worldOf(L, place);
  const v = W / 2;
  const P = (u: number, z: number) => pt(world(u, v, z));
  const head = world(1.0, v, 0.98);
  return (
    <g>
      <path d={`M${pt(world(0.05, 0.05, 0))}L${pt(world(L, 0.05, 0))}L${pt(world(L + 0.05, W + 0.1, 0))}L${pt(world(0.05, W + 0.1, 0))}Z`} fill="#10141b" opacity={0.25} />
      <path d={ellipseUZ(world, 0.26, v, 0.17, 0.24, 0.17)} fill={TYRE} />
      <path d={ellipseUZ(world, 1.34, v, 0.17, 0.24, 0.17)} fill={TYRE} />
      <path d={ellipseUZ(world, 0.26, v + 0.02, 0.17, 0.12, 0.09)} fill={RIM} />
      <path d={ellipseUZ(world, 1.34, v + 0.02, 0.17, 0.12, 0.09)} fill={RIM} />
      {/* frame, tank and seat */}
      <path d={`M${P(0.26, 0.17)}L${P(0.7, 0.36)}L${P(1.34, 0.17)}`} stroke="#3a404a" strokeWidth={1.6} fill="none" />
      <path d={`M${P(0.5, 0.36)}Q${P(0.6, 0.5)} ${P(0.9, 0.52)}Q${P(1.2, 0.5)} ${P(1.22, 0.4)}L${P(1.0, 0.34)}Z`} fill={color} />
      <path d={`M${P(0.32, 0.42)}L${P(0.78, 0.46)}L${P(0.78, 0.5)}L${P(0.36, 0.47)}Z`} fill="#22262d" />
      <path d={`M${P(1.22, 0.4)}L${P(1.34, 0.17)}M${P(1.18, 0.62)}L${P(1.3, 0.62)}`} stroke="#3a404a" strokeWidth={1.3} />
      {/* rider */}
      <path d={`M${P(0.62, 0.48)}L${P(0.92, 0.3)}L${P(1.02, 0.3)}`} stroke="#2f3a4a" strokeWidth={3} strokeLinecap="round" fill="none" />
      <path d={`M${P(0.58, 0.5)}Q${P(0.66, 0.84)} ${P(0.92, 0.86)}L${P(0.82, 0.48)}Z`} fill={rider} />
      <path d={`M${P(0.86, 0.8)}L${P(1.2, 0.64)}`} stroke={rider} strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={head.x} cy={head.y} r={4.6} fill="#2b2f36" />
      <path d={`M${head.x - 2} ${head.y - 1.5}a3 2 0 0 1 4.2 -1`} stroke="#9fb3c4" strokeWidth={1.1} fill="none" />
      <path d={place.dir > 0 ? endQuad(world, L - 0.02, v - 0.08, v + 0.08, 0.48, 0.56) : endQuad(world, 0.03, v - 0.08, v + 0.08, 0.42, 0.48)} fill={place.dir > 0 ? "#f6f2e6" : "#b8322c"} />
    </g>
  );
}

// ---- public -------------------------------------------------------------------------------------------

export interface VehicleArtProps {
  model: VehicleModel;
  color: string;
  place: Placement;
  accent?: string;
}

// ONE VEHICLE, with its along-axis extent at [0, L] in world space
export const VehicleArt = memo(function VehicleArt({ model, color, place, accent }: VehicleArtProps) {
  if (model === "motorcycle") return <Motorcycle color={color} place={place} rider={accent ?? "#3f7f7a"} />;
  return <Body spec={VEHICLE_SPECS[model]} color={color} place={place} accent={accent} />;
});

// NIGHT / RAIN LAMPS OF ONE VEHICLE, drawn in the glow layer: headlamp glows and the pool of light on
// the road ahead, tail lamps when the rear faces the camera (brighter while braking: `brakeRef`), and
// their streaky reflections on wet asphalt (var(--rain)).
export function VehicleLamps({ model, place, brakeRef }: { model: VehicleModel; place: Placement; brakeRef?: (el: SVGGElement | null) => void }) {
  const L = vehicleLength(model);
  const W = vehicleWidth(model);
  const world = worldOf(L, place);
  const moto = model === "motorcycle";
  const spec = moto ? null : VEHICLE_SPECS[model];
  const headZ = spec ? (spec.headZ[0] + spec.headZ[1]) / 2 : 0.52;
  const tailZ = spec ? (spec.tailZ[0] + spec.tailZ[1]) / 2 : 0.45;
  const heads = moto ? [W / 2] : [0.22, W - 0.22];
  const front = place.dir > 0;
  const lamps = heads.map((v) => world(front ? L : 0, v, front ? headZ : tailZ));
  const beam = ellipseUV(world, L + 1.25, W / 2, 1.45, W * 0.62);
  return (
    <>
      <path d={beam} fill="url(#izv-beam)" />
      {front &&
        lamps.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={6} fill="url(#izv-headglow)" />
            <rect x={p.x - 2} y={p.y + 3} width={4} height={26} fill="url(#izv-wet-white)" style={{ opacity: "var(--rain, 0)" }} />
          </g>
        ))}
      {!front && (
        <g ref={brakeRef} opacity={0.65}>
          {lamps.map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={4.5} fill="url(#izv-tailglow)" />
              <rect x={p.x - 1.6} y={p.y + 3} width={3.2} height={22} fill="url(#izv-wet-red)" style={{ opacity: "var(--rain, 0)" }} />
            </g>
          ))}
        </g>
      )}
    </>
  );
}

// gradients shared by the vehicle art and lamps (each layer that draws vehicles mounts them once)
export function VehicleDefs() {
  return (
    <defs>
      <linearGradient id="izv-glass" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#dfeaf2" stopOpacity={0.34} />
        <stop offset=".38" stopColor="#dfeaf2" stopOpacity={0.05} />
        <stop offset=".62" stopColor="#dfeaf2" stopOpacity={0.16} />
        <stop offset="1" stopColor="#dfeaf2" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izv-side-glass" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#cfe0ec" stopOpacity={0.3} />
        <stop offset=".3" stopColor="#cfe0ec" stopOpacity={0.06} />
        <stop offset=".46" stopColor="#cfe0ec" stopOpacity={0.24} />
        <stop offset=".56" stopColor="#cfe0ec" stopOpacity={0.04} />
        <stop offset="1" stopColor="#cfe0ec" stopOpacity={0.1} />
      </linearGradient>
      <radialGradient id="izv-beam">
        <stop stopColor="#fff2cc" stopOpacity={0.42} />
        <stop offset=".55" stopColor="#ffe8b0" stopOpacity={0.16} />
        <stop offset="1" stopColor="#ffe8b0" stopOpacity={0} />
      </radialGradient>
      <radialGradient id="izv-headglow">
        <stop stopColor="#ffffff" />
        <stop offset=".35" stopColor="#fff2cc" stopOpacity={0.8} />
        <stop offset="1" stopColor="#fff2cc" stopOpacity={0} />
      </radialGradient>
      <radialGradient id="izv-tailglow">
        <stop stopColor="#ffd2c8" />
        <stop offset=".3" stopColor="#ff5a46" stopOpacity={0.85} />
        <stop offset="1" stopColor="#ff3a2a" stopOpacity={0} />
      </radialGradient>
      <linearGradient id="izv-wet-white" x2="0" y2="1">
        <stop stopColor="#fff0cc" stopOpacity={0.5} />
        <stop offset="1" stopColor="#fff0cc" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izv-wet-red" x2="0" y2="1">
        <stop stopColor="#ff6a55" stopOpacity={0.5} />
        <stop offset="1" stopColor="#ff6a55" stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}
