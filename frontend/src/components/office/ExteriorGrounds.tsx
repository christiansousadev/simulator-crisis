import { memo, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { boxFaces, project, shade, TILE_HEIGHT, TILE_WIDTH, Z_SCALE } from "./isoMath";
import { useLightScope, useSceneAmbience } from "./lightingBus";
import { FLOOR } from "./officeGeometry";

// THE CITY BLOCK AROUND THE BUILDING, in world space (same projection as the office), so the office
// stops reading as a slab floating over the skyline: a paved plaza ring a step below the floor plate,
// curbs, a street along each of the two camera-facing edges with lanes, crosswalks, parked and passing
// cars, streetlights that come on at dusk, trees, hedges, benches, a parking court behind, a garden on
// the west side and a park across the street. The ground fades out softly toward the far edges (a
// radial fade baked into every ground material), where the city backdrop's haze takes over.
//
//  <ExteriorGrounds />    ground + everything that is never in front of the interior. Draw it FIRST
//                         inside the camera rig, before the office floor.
//  <ExteriorForeground /> the low street furniture on the two near plaza strips (bollards, benches,
//                         planters, bike rack, the entrance sign). Draw it AFTER the interior; nothing
//                         in it is taller than half a person, so it never hides the office.
//
// Lighting reads the shared lighting variables (night, dusk, overcast, rain, interior, day) through a
// light scope on each root group. Moving traffic uses cheap CSS transforms, stops under .office-paused,
// and is not mounted under reduced motion or when the graphics tier has no ambient traffic.

// ---- layout (grid units) ---------------------------------------------------------------------

export const PLAZA_Z = -0.14;
export const ROAD_Z = -0.22;
const NEAR_Y = FLOOR.maxY;
const NEAR_X = FLOOR.maxX;
const RING = 2.5;
const PARKING_LANE = 1.7;
const LANE = 2.0;
const WALK = 1.8;

export const EXTERIOR = {
  // near (south) street, running along x in front of the +y edge
  southCurb: NEAR_Y + RING,
  southLaneA: NEAR_Y + RING + PARKING_LANE,
  southLaneB: NEAR_Y + RING + PARKING_LANE + LANE,
  southFarCurb: NEAR_Y + RING + PARKING_LANE + 2 * LANE,
  // near (east) street, running along y in front of the +x edge
  eastCurb: NEAR_X + RING,
  eastLaneA: NEAR_X + RING + PARKING_LANE,
  eastLaneB: NEAR_X + RING + PARKING_LANE + LANE,
  eastFarCurb: NEAR_X + RING + PARKING_LANE + 2 * LANE,
  // back plaza edges and the parking court behind the north wall
  westPlaza: FLOOR.minX - RING,
  northPlaza: FLOOR.minY - RING,
  lotNear: FLOOR.minY - RING - 1.5,
  lotFar: FLOOR.minY - RING - 7.5,
  // drawn extent
  minX: -16,
  minY: -16,
  maxX: 62,
  maxY: 48,
} as const;
const E = EXTERIOR;

// the ground fades out with the distance BEHIND the building (beyond the back walls, and toward the far
// ends of the two streets): opaque up to FADE.start tiles past the back edges, transparent from FADE.end.
// The ground is drawn twice, clipped at the diagonal through the back corner (screen x = 0): the west
// half fades along x, the north half along y, so the two linear fades meet seamlessly.
export const FADE = { start: 3.5, end: 11 } as const;

export function fadeAlpha(x: number, y: number): number {
  const m = Math.min(x - FLOOR.minX, y - FLOOR.minY);
  return Math.min(1, Math.max(0, (m + FADE.end) / (FADE.end - FADE.start)));
}

// SCREEN OVERLAP CHECK used by the tests: a point is over the office floor when its projection falls
// inside the floor plate's screen diamond
export function overFloor(x: number, y: number, z: number): boolean {
  const p = project(x, y, z);
  // invert the projection at z = 0 and test the footprint
  const gx = (p.x / (TILE_WIDTH / 2) + p.y / (TILE_HEIGHT / 2)) / 2;
  const gy = (p.y / (TILE_HEIGHT / 2) - p.x / (TILE_WIDTH / 2)) / 2;
  return gx > FLOOR.minX && gx < FLOOR.maxX && gy > FLOOR.minY && gy < FLOOR.maxY;
}

// ---- palette (warm, matte; art direction §3) ------------------------------------------------------

const MAT = {
  lawn: "#8c9c60",
  lawnStripe: "#7f9056",
  plaza: "#c6bdab",
  plazaJoint: "#a79e8d",
  plazaInlay: "#b0a48d",
  walk: "#b5aea1",
  walkJoint: "#9b9487",
  curbTop: "#ddd6c7",
  curbFace: "#8e8a83",
  asphalt: "#5a5d60",
  lot: "#62645f",
  marking: "#e8e2d2",
  centre: "#d8b04a",
  path: "#cdbf9f",
  soil: "#6e5440",
  night: "#0c1428",
  dusk: "#e9a066",
  overcast: "#56606a",
  wet: "#22303e",
} as const;

const GRID = (z: number) => `matrix(${TILE_WIDTH / 2} ${TILE_HEIGHT / 2} ${-TILE_WIDTH / 2} ${TILE_HEIGHT / 2} 0 ${-z * Z_SCALE})`;
const pts = (list: Array<{ x: number; y: number }>) => list.map((p) => `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`).join(" ");
const DAY_SHADOW: CSSProperties = { opacity: "calc(.06 + .16 * var(--day, 1))" };

type Half = "w" | "n";

// one fade gradient per material and half; userSpaceOnUse, so it lives in each grid group's own space
function FadeGradient({ half, name, color }: { half: Half; name: string; color: string }) {
  const a = (half === "w" ? FLOOR.minX : FLOOR.minY) - FADE.end;
  const b = (half === "w" ? FLOOR.minX : FLOOR.minY) - FADE.start;
  const axis = half === "w" ? { x1: a, x2: b, y1: 0, y2: 0 } : { x1: 0, x2: 0, y1: a, y2: b };
  return (
    <linearGradient id={`izx-${half}-${name}`} gradientUnits="userSpaceOnUse" {...axis}>
      <stop offset={0} stopColor={color} stopOpacity={0} />
      <stop offset={0.55} stopColor={color} stopOpacity={0.6} />
      <stop offset={1} stopColor={color} />
    </linearGradient>
  );
}

// the two clip halves, in projected space: the diagonal x = y through the back corner is screen x = 0
const HALF_CLIP: Record<Half, string> = { w: "url(#izx-clip-w)", n: "url(#izx-clip-n)" };

function Halves({ render }: { render: (half: Half) => ReactNode }) {
  return (
    <>
      <g clipPath={HALF_CLIP.w}>{render("w")}</g>
      <g clipPath={HALF_CLIP.n}>{render("n")}</g>
    </>
  );
}

const fillOf = (half: Half) => (name: keyof typeof MAT) => `url(#izx-${half}-${name})`;

function rect(x0: number, y0: number, x1: number, y1: number): string {
  return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
}

// ---- small iso helpers -----------------------------------------------------------------------------

interface BoxOpts {
  top?: number;
  right?: number;
  left?: number;
  opacity?: number;
}

function Box({ x, y, z, w, d, h, color, o = {} }: { x: number; y: number; z: number; w: number; d: number; h: number; color: string; o?: BoxOpts }) {
  const f = boxFaces(x, y, z, w, d, h);
  return (
    <g opacity={o.opacity}>
      <polygon points={f.faceRight} fill={shade(color, o.right ?? 0.9)} />
      <polygon points={f.faceLeft} fill={shade(color, o.left ?? 0.72)} />
      <polygon points={f.top} fill={shade(color, o.top ?? 1.08)} />
    </g>
  );
}

// ---- trees, hedges, furniture ------------------------------------------------------------------

const TREE_PALETTES = [
  ["#6f8f4e", "#56743f", "#9bb46a"],
  ["#7d8b4c", "#63703c", "#a7b06a"],
  ["#5d8250", "#46663e", "#86a96a"],
  ["#b08a46", "#8a6a37", "#cfab64"],
] as const;

interface TreeSpec {
  x: number;
  y: number;
  z?: number;
  s?: number;
  v?: number;
  planter?: boolean;
  cypress?: boolean;
}

function Tree({ x, y, z = PLAZA_Z, s = 1, v = 0, planter = false, cypress = false }: TreeSpec) {
  const base = project(x, y, z + (planter ? 0.3 : 0));
  const sh = project(x + 0.75, y + 0.25, z);
  const [c0, c1, c2] = TREE_PALETTES[v % TREE_PALETTES.length];
  const cx = base.x;
  const cy = base.y - 1.55 * Z_SCALE * s;
  return (
    <g>
      <ellipse cx={sh.x} cy={sh.y} rx={30 * s} ry={13 * s} fill="#2a2a22" style={DAY_SHADOW} />
      {planter && (
        <>
          <Box x={x - 0.55} y={y - 0.55} z={z} w={1.1} d={1.1} h={0.3} color="#a39b8e" />
          <polygon points={pts([project(x - 0.45, y - 0.45, z + 0.3), project(x + 0.45, y - 0.45, z + 0.3), project(x + 0.45, y + 0.45, z + 0.3), project(x - 0.45, y + 0.45, z + 0.3)])} fill={MAT.soil} />
        </>
      )}
      <path d={`M${cx - 2.2} ${base.y}V${cy + 10}h4.4V${base.y}z`} fill="#6b4a36" />
      <path d={`M${cx + 0.4} ${base.y}V${cy + 10}h1.8V${base.y}z`} fill="#4f3627" />
      {cypress ? (
        <>
          <ellipse cx={cx} cy={cy - 6 * s} rx={10 * s} ry={30 * s} fill={c0} />
          <ellipse cx={cx + 4 * s} cy={cy - 2 * s} rx={6 * s} ry={24 * s} fill={c1} />
          <ellipse cx={cx - 3.5 * s} cy={cy - 16 * s} rx={4 * s} ry={13 * s} fill={c2} opacity={0.8} />
        </>
      ) : (
        <>
          <circle cx={cx + 8 * s} cy={cy + 6 * s} r={17 * s} fill={c1} />
          <circle cx={cx - 9 * s} cy={cy + 3 * s} r={16 * s} fill={c0} />
          <circle cx={cx + 2 * s} cy={cy - 8 * s} r={19 * s} fill={c0} />
          <circle cx={cx + 12 * s} cy={cy - 1 * s} r={12 * s} fill={c1} />
          <circle cx={cx - 6 * s} cy={cy - 13 * s} r={10 * s} fill={c2} opacity={0.85} />
          <circle cx={cx - 13 * s} cy={cy + 1 * s} r={6 * s} fill={c2} opacity={0.5} />
        </>
      )}
    </g>
  );
}

function Hedge({ x, y, w, d, z = PLAZA_Z, h = 0.42 }: { x: number; y: number; w: number; d: number; z?: number; h?: number }) {
  return <Box x={x} y={y} z={z} w={w} d={d} h={h} color="#5f7f4a" o={{ top: 1.22, right: 0.92, left: 0.74 }} />;
}

function Bench({ x, y, axis = "x", z = PLAZA_Z }: { x: number; y: number; axis?: "x" | "y"; z?: number }) {
  const along = axis === "x";
  const w = along ? 1.3 : 0.45;
  const d = along ? 0.45 : 1.3;
  return (
    <g>
      <Box x={x + (along ? 0.1 : 0.1)} y={y + (along ? 0.1 : 0.1)} z={z} w={along ? 0.12 : 0.25} d={along ? 0.25 : 0.12} h={0.22} color="#3a404a" />
      <Box x={x + (along ? w - 0.22 : 0.1)} y={y + (along ? 0.1 : d - 0.22)} z={z} w={along ? 0.12 : 0.25} d={along ? 0.25 : 0.12} h={0.22} color="#3a404a" />
      <Box x={x} y={y} z={z + 0.22} w={w} d={d} h={0.05} color="#b9824f" />
      <Box x={along ? x : x - 0.02} y={along ? y - 0.02 : y} z={z + 0.27} w={along ? w : 0.06} d={along ? 0.06 : d} h={0.22} color="#a8733f" />
    </g>
  );
}

function StreetLamp({ x, y, toward }: { x: number; y: number; toward: "-x" | "-y" | "+x" | "+y" }) {
  const z = PLAZA_Z;
  const base = project(x, y, z);
  const top = project(x, y, z + 2.45);
  const dx = toward === "-x" ? -0.9 : toward === "+x" ? 0.9 : 0;
  const dy = toward === "-y" ? -0.9 : toward === "+y" ? 0.9 : 0;
  const head = project(x + dx, y + dy, z + 2.42);
  return (
    <g>
      <ellipse cx={base.x} cy={base.y} rx={5} ry={2.5} fill="#2c3038" />
      <path d={`M${base.x} ${base.y}L${top.x} ${top.y}`} stroke="#3a404a" strokeWidth={3} />
      <path d={`M${base.x + 1} ${base.y}L${top.x + 1} ${top.y}`} stroke="#6d747e" strokeWidth={0.8} />
      <path d={`M${top.x} ${top.y}Q${(top.x + head.x) / 2} ${top.y - 6} ${head.x} ${head.y}`} stroke="#3a404a" strokeWidth={2.2} fill="none" />
      <path d={`M${head.x - 6} ${head.y}h12l-2 3h-8z`} fill="#2f343c" />
    </g>
  );
}

function lampHead(x: number, y: number, toward: "-x" | "-y" | "+x" | "+y") {
  const dx = toward === "-x" ? -0.9 : toward === "+x" ? 0.9 : 0;
  const dy = toward === "-y" ? -0.9 : toward === "+y" ? 0.9 : 0;
  return { x: x + dx, y: y + dy };
}

function TrafficSignal({ x, y, face }: { x: number; y: number; face: "x" | "y" }) {
  const z = PLAZA_Z;
  const base = project(x, y, z);
  const top = project(x, y, z + 1.45);
  return (
    <g>
      <path d={`M${base.x} ${base.y}L${top.x} ${top.y}`} stroke="#3a404a" strokeWidth={2.4} />
      <rect x={top.x - 3.5} y={top.y - 2} width={7} height={17} rx={1.5} fill="#2b2f36" />
      <circle cx={top.x} cy={top.y + 2} r={1.8} fill={face === "x" ? "#5a2a22" : "#e0624c"} />
      <circle cx={top.x} cy={top.y + 6.5} r={1.8} fill="#5a4a22" />
      <circle cx={top.x} cy={top.y + 11} r={1.8} fill={face === "x" ? "#62c08a" : "#25402e"} />
    </g>
  );
}

function BusStop({ x, y }: { x: number; y: number }) {
  const z = PLAZA_Z;
  return (
    <g>
      <Box x={x} y={y + 0.55} z={z} w={2.6} d={0.08} h={1.15} color="#b9c6cc" o={{ opacity: 0.55 }} />
      <Box x={x + 0.1} y={y + 0.3} z={z} w={1.4} d={0.3} h={0.24} color="#3a404a" />
      <Box x={x + 2.5} y={y} z={z} w={0.1} d={0.6} h={1.15} color="#4a525c" />
      <Box x={x - 0.05} y={y - 0.05} z={z + 1.15} w={2.75} d={0.75} h={0.07} color="#3f7f7a" />
    </g>
  );
}

function Kiosk({ x, y }: { x: number; y: number }) {
  const z = PLAZA_Z;
  return (
    <g>
      <Box x={x} y={y} z={z} w={1.2} d={1.0} h={0.85} color="#d9cdb6" />
      <Box x={x - 0.08} y={y - 0.08} z={z + 0.85} w={1.36} d={1.16} h={0.08} color="#c8674a" />
      <Box x={x + 0.15} y={y + 1.0} z={z + 0.35} w={0.9} d={0.02} h={0.38} color="#e2bd8f" />
    </g>
  );
}

function Bin({ x, y }: { x: number; y: number }) {
  return <Box x={x} y={y} z={PLAZA_Z} w={0.32} d={0.32} h={0.42} color="#4a525c" />;
}

function Hydrant({ x, y }: { x: number; y: number }) {
  return <Box x={x} y={y} z={PLAZA_Z} w={0.18} d={0.18} h={0.32} color="#c8674a" />;
}

// ---- cars --------------------------------------------------------------------------------------------


interface CarSpec {
  x: number;
  y: number;
  axis: "x" | "y";
  color: string;
  z?: number;
  len?: number;
  kind?: "car" | "van" | "bus" | "scooter";
}

// a car along `axis` whose footprint starts at (x, y); faces lit like the office (top / +y / +x)
function CarArt({ x, y, axis, color, z = ROAD_Z, len, kind = "car" }: CarSpec) {
  if (kind === "scooter") {
    const L = 0.9;
    const w = 0.3;
    const p0 = project(x, y, z);
    return (
      <g>
        <ellipse cx={p0.x + 6} cy={p0.y + 8} rx={14} ry={5} fill="#1d1b26" opacity={0.18} />
        <Box x={x} y={y} z={z + 0.08} w={axis === "x" ? L : w} d={axis === "x" ? w : L} h={0.16} color={color} />
        <Box x={x + (axis === "x" ? 0.25 : 0.05)} y={y + (axis === "x" ? 0.05 : 0.25)} z={z + 0.24} w={0.22} d={0.22} h={0.42} color="#2f3a4a" />
        <circle cx={project(x + 0.12, y + 0.15, z + 0.66).x} cy={project(x + 0.12, y + 0.15, z + 0.66).y} r={3.4} fill="#e9e2d6" />
      </g>
    );
  }
  const L = len ?? (kind === "bus" ? 5.2 : kind === "van" ? 2.9 : 2.6);
  const W = kind === "bus" ? 1.35 : 1.15;
  const H = kind === "bus" ? 0.95 : kind === "van" ? 0.62 : 0.34;
  const w = axis === "x" ? L : W;
  const d = axis === "x" ? W : L;
  const cabinInset = kind === "car" ? 0.55 : 0.12;
  const cw = axis === "x" ? L - cabinInset - 0.4 : W - 0.16;
  const cd = axis === "x" ? W - 0.16 : L - cabinInset - 0.4;
  const cx = x + (axis === "x" ? 0.4 : 0.08);
  const cy = y + (axis === "x" ? 0.08 : 0.4);
  const cabin = boxFaces(cx, cy, z + 0.07 + H, cw, cd, kind === "car" ? 0.3 : 0.24);
  const wheel = (wx: number, wy: number) => {
    const p = project(wx, wy, z + 0.07);
    return <ellipse key={`${wx}-${wy}`} cx={p.x} cy={p.y} rx={5} ry={4} fill="#1d1b26" />;
  };
  const wheels =
    axis === "x"
      ? [wheel(x + 0.5, y + W), wheel(x + L - 0.55, y + W), wheel(x + L, y + W - 0.25)]
      : [wheel(x + W, y + 0.5), wheel(x + W, y + L - 0.55), wheel(x + W - 0.25, y + L)];
  const sh = boxFaces(x + 0.18, y + 0.18, z, w, d, 0);
  return (
    <g>
      <polygon points={sh.top} fill="#1d1b26" opacity={0.22} />
      {wheels}
      <Box x={x} y={y} z={z + 0.07} w={w} d={d} h={H} color={color} o={{ top: 1.12 }} />
      <polygon points={cabin.faceRight} fill="#2c3a48" />
      <polygon points={cabin.faceLeft} fill="#233040" />
      <polygon points={cabin.top} fill={shade(color, 1.02)} />
      {/* window glint */}
      <polygon points={cabin.faceRight} fill="url(#izx-glass)" />
    </g>
  );
}

// ---- traffic -----------------------------------------------------------------------------------------

export const TRAFFIC_CYCLE_S = 40;
// share of the cycle spent driving (iz-drive keyframes: 0% .. 56%)
export const TRAFFIC_DRIVE_SHARE = 0.56;

export interface VehicleSpec {
  id: string;
  axis: "x" | "y";
  // fixed coordinate of the footprint's near-left edge across the street
  lane: number;
  from: number;
  to: number;
  color: string;
  kind: CarSpec["kind"];
  // seconds into the shared cycle when the vehicle sets off
  start: number;
}

export const VEHICLES: VehicleSpec[] = [
  { id: "east-sedan", axis: "x", lane: E.southLaneB + 0.42, from: -8, to: 48, color: "#d4a23c", kind: "car", start: 0 },
  { id: "west-van", axis: "x", lane: E.southLaneA + 0.42, from: 48, to: -8, color: "#e9e2d6", kind: "van", start: 13 },
  { id: "south-taxi", axis: "y", lane: E.eastLaneB + 0.42, from: -10, to: 46, color: "#c8674a", kind: "car", start: 24 },
  { id: "north-hatch", axis: "y", lane: E.eastLaneA + 0.42, from: 46, to: -10, color: "#5b7f9a", kind: "car", start: 31.68 },
  { id: "east-scooter", axis: "x", lane: E.southLaneB + 1.1, from: -8, to: 48, color: "#3f7f7a", kind: "scooter", start: 6 },
  { id: "west-bus", axis: "x", lane: E.southLaneA + 0.32, from: 48, to: -8, color: "#3f7f7a", kind: "bus", start: 24 },
];

function vehicleLength(v: VehicleSpec): number {
  return v.kind === "bus" ? 5.2 : v.kind === "van" ? 2.9 : v.kind === "scooter" ? 0.9 : 2.6;
}

// seconds of the cycle (start, end) during which a vehicle occupies the intersection box
export function intersectionWindow(v: VehicleSpec): [number, number] {
  const drive = TRAFFIC_CYCLE_S * TRAFFIC_DRIVE_SHARE;
  const speed = Math.abs(v.to - v.from) / drive;
  const [lo, hi] = v.axis === "x" ? [E.eastCurb, E.eastFarCurb] : [E.southCurb, E.southFarCurb];
  const len = vehicleLength(v);
  // the footprint spans [pos, pos + len]; pos moves linearly from `from` to `to`
  const dir = Math.sign(v.to - v.from);
  const tEnter = dir > 0 ? (lo - len - v.from) / speed : (v.from - hi) / speed;
  const tExit = dir > 0 ? (hi - v.from) / speed : (v.from - (lo - len)) / speed;
  return [v.start + tEnter, v.start + tExit];
}

function MovingVehicle({ v, lightsOnly = false }: { v: VehicleSpec; lightsOnly?: boolean }) {
  const delta = v.to - v.from;
  const d = v.axis === "x" ? project(delta, 0, 0) : project(0, delta, 0);
  const x = v.axis === "x" ? v.from : v.lane;
  const y = v.axis === "x" ? v.lane : v.from;
  const style = {
    "--dx": `${d.x}px`,
    "--dy": `${d.y}px`,
    "--drive-s": `${TRAFFIC_CYCLE_S}s`,
    // negative delay: the loop is already running when the scene mounts
    "--drive-delay": `${v.start - TRAFFIC_CYCLE_S}s`,
  } as CSSProperties;
  const len = vehicleLength(v);
  const forward = Math.sign(delta);
  if (lightsOnly) {
    // headlight beam on the road ahead + tail lights, both only after dusk
    const nose = forward > 0 ? len : 0;
    const beamFrom = v.axis === "x" ? { x: x + nose, y: y + 0.55 } : { x: x + 0.55, y: y + nose };
    const beam =
      v.axis === "x"
        ? [project(beamFrom.x, y + 0.1, ROAD_Z), project(beamFrom.x + 2.6 * forward, y - 0.3, ROAD_Z), project(beamFrom.x + 2.6 * forward, y + 1.4, ROAD_Z), project(beamFrom.x, y + 1.05, ROAD_Z)]
        : [project(x + 0.1, beamFrom.y, ROAD_Z), project(x - 0.3, beamFrom.y + 2.6 * forward, ROAD_Z), project(x + 1.4, beamFrom.y + 2.6 * forward, ROAD_Z), project(x + 1.05, beamFrom.y, ROAD_Z)];
    const tail = v.axis === "x" ? project(x + (forward > 0 ? 0 : len), y + 1.1, ROAD_Z + 0.3) : project(x + 1.1, y + (forward > 0 ? 0 : len), ROAD_Z + 0.3);
    const tailVisible = forward < 0; // the rear faces the camera when driving toward -x / -y
    return (
      <g className="iz-vehicle" style={style}>
        <polygon points={pts(beam)} fill="url(#izx-beam)" />
        {tailVisible && v.kind !== "scooter" && <circle cx={tail.x} cy={tail.y} r={2.4} fill="#ff6a55" />}
      </g>
    );
  }
  return (
    <g className="iz-vehicle" style={style} data-testid="exterior-vehicle">
      <CarArt x={x} y={y} axis={v.axis} color={v.color} kind={v.kind} />
    </g>
  );
}

// ---- static scene data --------------------------------------------------------------------------------

const SOUTH_LAMPS = [-6, 2, 10, 18.4, 26, 42, 50].map((x) => ({ x, y: E.southFarCurb + 0.35, toward: "-y" as const }));
const EAST_LAMPS = [-10, -2, 6, 14, 28, 36].map((y) => ({ x: E.eastFarCurb + 0.35, y, toward: "-x" as const }));
const BACK_LAMPS = [
  { x: E.westPlaza + 0.3, y: 3, toward: "+x" as const },
  { x: E.westPlaza + 0.3, y: 11, toward: "+x" as const },
  { x: 6, y: E.northPlaza + 0.3, toward: "+y" as const },
  { x: 17, y: E.northPlaza + 0.3, toward: "+y" as const },
  { x: 28, y: E.northPlaza + 0.3, toward: "+y" as const },
];
export const STREET_LAMPS = [...BACK_LAMPS, ...SOUTH_LAMPS, ...EAST_LAMPS];

const ENTRANCE_X = 17.4;

interface Placed {
  depth: number;
  alpha: number;
  node: ReactNode;
  // for the overlap tests: anchor and height of the tallest point
  x: number;
  y: number;
  top: number;
}

function place(x: number, y: number, top: number, node: ReactNode): Placed {
  return { depth: x + y, alpha: fadeAlpha(x, y), node, x, y, top };
}

// items behind or beside the building (never in front of the interior)
function backItems(): Placed[] {
  const out: Placed[] = [];
  // west garden
  const westTrees: TreeSpec[] = [
    { x: -5.2, y: 1.5, s: 1.1, v: 0 },
    { x: -7.8, y: 5.2, s: 1.25, v: 2 },
    { x: -5.0, y: 8.4, s: 0.95, v: 1, cypress: true },
    { x: -6.2, y: 12.4, s: 1.15, v: 0 },
    { x: -9.5, y: 10.0, s: 1.3, v: 3 },
    { x: -4.6, y: 16.0, s: 1.0, v: 2 },
    { x: -10.5, y: 1.0, s: 1.2, v: 1 },
  ];
  for (const t of westTrees) out.push(place(t.x, t.y, 2.4 * (t.s ?? 1), <Tree {...t} />));
  out.push(place(E.westPlaza - 0.7, 6.0, 0.42, <Hedge x={E.westPlaza - 0.7} y={-2.5} w={0.5} d={17} />));
  out.push(place(-6.5, 3.0, 0.5, <Bench x={-6.5} y={3.0} axis="y" />));
  // north: hedge line between plaza and parking court, parked cars, trees along the lot
  out.push(place(6, E.lotNear + 0.6, 0.42, <Hedge x={-2.5} y={E.lotNear + 0.6} w={33.5} d={0.5} />));
  const lot: Array<[number, string]> = [
    [1.0, "#b8c0c8"],
    [4.4, "#c8674a"],
    [11.2, "#2f3a4a"],
    [14.6, "#e9e2d6"],
    [21.4, "#d4a23c"],
    [28.2, "#5b7f9a"],
  ];
  for (const [lx, color] of lot) {
    out.push(place(lx + 0.6, E.lotNear - 3.4, 0.7, <CarArt x={lx} y={E.lotNear - 2.9} axis="y" color={color} />));
  }
  for (const [tx, v] of [[-1.5, 0], [8, 2], [18, 1], [25.5, 0], [33.5, 2]] as const) {
    out.push(place(tx, E.lotFar - 0.8, 2.6, <Tree x={tx} y={E.lotFar - 0.8} s={1.1} v={v} />));
  }
  // north plaza trees in planters, behind the north glazing
  for (const tx of [3.5, 12.5, 21.5]) out.push(place(tx, E.northPlaza + 1.0, 2.4, <Tree x={tx} y={E.northPlaza + 1.0} planter s={0.9} v={1} />));
  // the east sidewalk north of the building
  out.push(place(E.eastCurb - 0.6, -6, 2.4, <Tree x={E.eastCurb - 0.9} y={-6} s={1.0} v={0} />));
  for (const l of BACK_LAMPS) out.push(place(l.x, l.y, 2.45, <StreetLamp {...l} />));
  return out;
}

// parked cars on the near streets (between the plaza and the traffic lanes)
function parkedItems(): Placed[] {
  const out: Placed[] = [];
  const south: Array<[number, string]> = [
    [1.2, "#2f3a4a"],
    [4.3, "#d4a23c"],
    [9.6, "#b8c0c8"],
    [22.4, "#c8674a"],
    [25.6, "#e9e2d6"],
  ];
  for (const [x, color] of south) out.push(place(x + 1.3, E.southCurb + 0.3, 0.7, <CarArt x={x} y={E.southCurb + 0.28} axis="x" color={color} />));
  const east: Array<[number, string]> = [
    [-6.5, "#8a5a6a"],
    [2.2, "#3f7f7a"],
    [9.0, "#b8c0c8"],
  ];
  for (const [y, color] of east) out.push(place(E.eastCurb + 0.3, y + 1.3, 0.7, <CarArt x={E.eastCurb + 0.28} y={y} axis="y" color={color} />));
  return out;
}

// far sidewalks and the park across the streets
function farItems(): Placed[] {
  const out: Placed[] = [];
  const sy = E.southFarCurb + 1.05;
  for (const [x, v] of [[-2, 0], [6, 2], [14, 1], [22.5, 0], [43, 2], [51, 1]] as const) {
    out.push(place(x, sy, 2.6, <Tree x={x} y={sy} s={1.05} v={v} planter />));
  }
  const ex = E.eastFarCurb + 1.05;
  for (const [y, v] of [[-8, 1], [0, 0], [8, 2], [30, 1], [38, 0]] as const) {
    out.push(place(ex, y, 2.6, <Tree x={ex} y={y} s={1.05} v={v} planter />));
  }
  for (const l of [...SOUTH_LAMPS, ...EAST_LAMPS]) out.push(place(l.x, l.y, 2.45, <StreetLamp {...l} />));
  out.push(place(28.5, E.southFarCurb + 0.25, 1.3, <BusStop x={27.2} y={E.southFarCurb + 0.15} />));
  out.push(place(10.0, E.southFarCurb + 0.8, 0.95, <Kiosk x={9.4} y={E.southFarCurb + 0.35} />));
  out.push(place(31.2, E.southFarCurb + 0.5, 0.4, <Bin x={31.0} y={E.southFarCurb + 0.4} />));
  out.push(place(E.eastFarCurb + 0.4, 12.5, 0.35, <Hydrant x={E.eastFarCurb + 0.35} y={12.5} />));
  // traffic signals on the intersection corners
  out.push(place(E.eastCurb - 0.3, E.southFarCurb + 0.3, 1.5, <TrafficSignal x={E.eastCurb - 0.3} y={E.southFarCurb + 0.3} face="x" />));
  out.push(place(E.eastFarCurb + 0.3, E.southFarCurb + 0.3, 1.5, <TrafficSignal x={E.eastFarCurb + 0.3} y={E.southFarCurb + 0.3} face="y" />));
  out.push(place(E.eastFarCurb + 0.3, E.southCurb - 0.3, 1.5, <TrafficSignal x={E.eastFarCurb + 0.3} y={E.southCurb - 0.3} face="x" />));
  // park across the south street
  const park: TreeSpec[] = [
    { x: 3.5, y: 28.5, s: 1.3, v: 0 },
    { x: 9.0, y: 31.5, s: 1.15, v: 3 },
    { x: 15.5, y: 28.0, s: 1.2, v: 2 },
    { x: 21.0, y: 32.5, s: 1.35, v: 1 },
    { x: -3.5, y: 31.0, s: 1.25, v: 2 },
    { x: 27.0, y: 29.0, s: 1.0, v: 0, cypress: true },
    { x: 29.0, y: 29.6, s: 1.0, v: 2, cypress: true },
    // the block across the intersection and the east side
    { x: 43.5, y: 27.5, s: 1.25, v: 0 },
    { x: 47.0, y: 31.0, s: 1.1, v: 1 },
    { x: 44.5, y: 8.0, s: 1.3, v: 2 },
    { x: 45.0, y: 16.5, s: 1.15, v: 3 },
    { x: 48.5, y: 1.5, s: 1.2, v: 0 },
  ];
  for (const t of park) out.push(place(t.x, t.y, 2.6 * (t.s ?? 1), <Tree {...t} />));
  out.push(place(12, E.southFarCurb + 2.4, 0.42, <Hedge x={0.5} y={E.southFarCurb + 2.3} w={7.5} d={0.55} />));
  out.push(place(12, E.southFarCurb + 2.4, 0.42, <Hedge x={11.5} y={E.southFarCurb + 2.3} w={6} d={0.55} />));
  out.push(place(E.eastFarCurb + 2.4, 0, 0.42, <Hedge x={E.eastFarCurb + 2.3} y={-4} w={0.55} d={9} />));
  out.push(place(13.5, 26.4, 0.5, <Bench x={13.0} y={26.2} />));
  out.push(place(19.5, 26.4, 0.5, <Bench x={19.0} y={26.2} />));
  return out;
}

// low street furniture on the two near plaza strips, drawn after the interior
function foregroundItems(): Placed[] {
  const out: Placed[] = [];
  const by = E.southCurb - 0.45;
  const bollards: Array<[number, number]> = [];
  for (let x = 1.5; x <= 28.5; x += 2.25) if (Math.abs(x - (ENTRANCE_X + 1)) > 1.6) bollards.push([x, by]);
  for (let y = 0.5; y <= 13.5; y += 2.25) bollards.push([E.eastCurb - 0.45, y]);
  for (const [x, y] of bollards) out.push(place(x, y, 0.36, <Bollard x={x} y={y} />));
  out.push(place(6.0, NEAR_Y + 1.25, 0.5, <Bench x={5.4} y={NEAR_Y + 1.05} />));
  out.push(place(12.4, NEAR_Y + 1.25, 0.5, <Bench x={11.8} y={NEAR_Y + 1.05} />));
  out.push(place(NEAR_X + 1.25, 5.2, 0.5, <Bench x={NEAR_X + 1.05} y={4.6} axis="y" />));
  // low planters with clipped shrubs either side of the entrance walk
  for (const px of [ENTRANCE_X - 2.7, ENTRANCE_X + 2.4]) {
    out.push(place(px + 0.8, NEAR_Y + 1.2, 0.52, <Planter x={px} y={NEAR_Y + 0.9} />));
  }
  out.push(place(NEAR_X + 1.0, 10.5, 0.52, <Planter x={NEAR_X + 0.7} y={9.6} axis="y" />));
  out.push(place(25.0, NEAR_Y + 1.2, 0.42, <BikeRack x={24.0} y={NEAR_Y + 1.0} />));
  out.push(place(ENTRANCE_X - 4.0, NEAR_Y + 1.45, 0.48, <EntranceSign x={ENTRANCE_X - 5.0} y={NEAR_Y + 1.3} />));
  return out;
}

function Bollard({ x, y }: { x: number; y: number }) {
  const b = project(x, y, PLAZA_Z);
  const h = 0.32 * Z_SCALE;
  return (
    <g>
      <rect x={b.x - 3} y={b.y - h} width={6} height={h} fill="#4a525c" />
      <rect x={b.x} y={b.y - h} width={3} height={h} fill="#3a404a" />
      <ellipse cx={b.x} cy={b.y - h} rx={3} ry={1.5} fill="#8a949e" />
      <rect x={b.x - 3} y={b.y - h + 3} width={6} height={1.6} fill="#c9cdd2" />
    </g>
  );
}

function Planter({ x, y, axis = "x" }: { x: number; y: number; axis?: "x" | "y" }) {
  const w = axis === "x" ? 1.6 : 0.7;
  const d = axis === "x" ? 0.7 : 1.6;
  return (
    <g>
      <Box x={x} y={y} z={PLAZA_Z} w={w} d={d} h={0.3} color="#a39b8e" />
      <Box x={x + 0.08} y={y + 0.08} z={PLAZA_Z + 0.3} w={w - 0.16} d={d - 0.16} h={0.2} color="#5f7f4a" o={{ top: 1.25 }} />
    </g>
  );
}

function BikeRack({ x, y }: { x: number; y: number }) {
  const ring = (gx: number) => {
    const a = project(gx, y + 0.2, PLAZA_Z);
    return <path key={gx} d={`M${a.x - 5} ${a.y}v-9a5 5 0 0 1 10 0v9`} stroke="#8a949e" strokeWidth={1.6} fill="none" />;
  };
  const bike = (gx: number, color: string) => {
    const a = project(gx, y + 0.05, PLAZA_Z);
    const b = project(gx, y + 0.75, PLAZA_Z);
    return (
      <g key={`b${gx}`}>
        <ellipse cx={a.x} cy={a.y - 5} rx={3} ry={5} fill="none" stroke="#2f343c" strokeWidth={1.3} />
        <ellipse cx={b.x} cy={b.y - 5} rx={3} ry={5} fill="none" stroke="#2f343c" strokeWidth={1.3} />
        <path d={`M${a.x} ${a.y - 5}L${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - 12}L${b.x} ${b.y - 5}`} stroke={color} strokeWidth={1.8} fill="none" />
      </g>
    );
  };
  return (
    <g>
      {bike(0.55 + x, "#c8674a")}
      {bike(1.25 + x, "#3f7f7a")}
      {[0.2, 0.9, 1.6].map((o) => ring(x + o))}
    </g>
  );
}

function EntranceSign({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <Box x={x} y={y} z={PLAZA_Z} w={2.2} d={0.4} h={0.42} color="#8e8a83" />
      <Box x={x + 0.1} y={y + 0.4} z={PLAZA_Z + 0.16} w={2.0} d={0.01} h={0.1} color="#d4a23c" o={{ right: 1.1 }} />
    </g>
  );
}

// ---- ground ------------------------------------------------------------------------------------------

function joints(x0: number, y0: number, x1: number, y1: number, step: number): string {
  let d = "";
  for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) d += `M${x} ${y0}V${y1}`;
  for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) d += `M${x0} ${y}H${x1}`;
  return d;
}

const PLAZA_RECTS: Array<[number, number, number, number]> = [
  [E.westPlaza, E.northPlaza, FLOOR.minX, E.southCurb],
  [FLOOR.minX, E.northPlaza, E.eastCurb, FLOOR.minY],
  [FLOOR.minX, NEAR_Y, E.eastCurb, E.southCurb],
  [NEAR_X, FLOOR.minY, E.eastCurb, NEAR_Y],
];
const WALK_RECTS: Array<[number, number, number, number]> = [
  // building-side sidewalks continuing past the plaza
  [E.minX, NEAR_Y + 0.7, E.westPlaza, E.southCurb],
  [NEAR_X + 0.7, E.minY, E.eastCurb, E.lotFar],
  [NEAR_X + 0.7, E.lotNear, E.eastCurb, E.northPlaza],
  // far sidewalks
  [E.minX, E.southFarCurb, E.maxX, E.southFarCurb + WALK],
  [E.eastFarCurb, E.minY, E.eastFarCurb + WALK, E.maxY],
];
const ROAD_RECTS: Array<[number, number, number, number]> = [
  [E.minX, E.southCurb, E.maxX, E.southFarCurb],
  [E.eastCurb, E.minY, E.eastFarCurb, E.maxY],
];
const LOT_RECT: [number, number, number, number] = [E.westPlaza + 0.5, E.lotFar, E.eastCurb, E.lotNear];

function zebra(axis: "x" | "y", from: number, a: number, b: number): string {
  // bars across the street: for a crossing over the south street (axis "x"), bars are long in y
  let d = "";
  for (let i = 0; i < 5; i++) {
    const p = from + i * 0.42;
    d += axis === "x" ? rect(p, a, p + 0.24, b) : rect(a, p, b, p + 0.24);
  }
  return d;
}

const GroundPlane = memo(function GroundPlane({ half }: { half: Half }) {
  const fill = fillOf(half);
  const plaza = PLAZA_RECTS.map((r) => rect(...r)).join("");
  const walks = WALK_RECTS.map((r) => rect(...r)).join("");
  const roads = ROAD_RECTS.map((r) => rect(...r)).join("");
  const plazaJoints = PLAZA_RECTS.map((r) => joints(r[0], r[1], r[2], r[3], 1.25)).join("");
  const walkJoints = WALK_RECTS.map((r) => joints(r[0], r[1], r[2], r[3], 1.3)).join("");
  const lawnStripes = Array.from({ length: 40 }, (_, i) => rect(E.minX, E.minY + i * 1.6, E.maxX, E.minY + i * 1.6 + 0.8)).join("");
  const sx = E.southCurb;
  const ex = E.eastCurb;
  // lane markings (skipping the intersection box)
  const southDash = `M${E.minX} ${E.southLaneB}H${ex - 0.6}M${E.eastFarCurb + 0.6} ${E.southLaneB}H${E.maxX}`;
  const eastDash = `M${E.eastLaneB} ${E.minY}V${sx - 0.6}M${E.eastLaneB} ${E.southFarCurb + 0.6}V${E.maxY}`;
  const parkingEdge = `M${E.minX} ${E.southLaneA}H${ex - 2.2}M${E.eastLaneA} ${E.minY}V${sx - 2.2}`;
  let stalls = "";
  for (let x = -12; x < ex - 2; x += 3.2) stalls += `M${x} ${sx + 0.1}V${E.southLaneA}`;
  for (let y = -12; y < sx - 2; y += 3.2) stalls += `M${ex + 0.1} ${y}H${E.eastLaneA}`;
  let lotLines = "";
  for (let x = LOT_RECT[0] + 0.3; x < LOT_RECT[2] - 1; x += 1.7) lotLines += `M${x} ${E.lotNear - 0.2}v-3.2`;
  const crossings =
    zebra("x", ENTRANCE_X, sx + 0.25, E.southFarCurb - 0.25) +
    zebra("x", ex - 2.3, sx + 0.25, E.southFarCurb - 0.25) +
    zebra("x", E.eastFarCurb + 0.3, sx + 0.25, E.southFarCurb - 0.25) +
    zebra("y", sx - 2.3, ex + 0.25, E.eastFarCurb - 0.25) +
    zebra("y", E.southFarCurb + 0.3, ex + 0.25, E.eastFarCurb - 0.25);
  const stops = `M${ex - 2.55} ${E.southLaneB}V${E.southFarCurb - 0.2}M${E.eastFarCurb + 2.55} ${sx + 0.2}V${E.southLaneB}M${E.eastLaneB} ${sx - 2.55}H${E.eastFarCurb - 0.2}M${ex + 0.2} ${E.southFarCurb + 2.55}H${E.eastLaneB}`;
  // park paths across the lawn beyond the south street
  const parkPaths =
    `M6 ${E.southFarCurb + WALK}L7.2 ${E.southFarCurb + WALK}L11.5 ${E.maxY}L10.3 ${E.maxY}Z` +
    `M${E.minX} 33.2L${E.maxX} 33.2L${E.maxX} 34.3L${E.minX} 34.3Z` +
    `M${E.eastFarCurb + WALK} 21.5L${E.maxX} 23.5L${E.maxX} 24.6L${E.eastFarCurb + WALK} 22.6Z` +
    // west garden: grid-aligned walks (a slanted strip reads as a light beam in this projection)
    rect(-12, 6.6, E.westPlaza, 7.5) +
    rect(-8.6, -2, -7.7, 6.6);
  const entranceWalk = rect(ENTRANCE_X - 0.6, NEAR_Y, ENTRANCE_X + 2.6, E.southCurb);
  // a vertical curb face, seen from the camera, covers exactly the strip of road-level grid space
  // `step` deep in front of the curb line (a z drop of dz shifts the projection by dz * Z_SCALE / 32)
  const step = ((PLAZA_Z - ROAD_Z) * Z_SCALE) / TILE_HEIGHT;
  return (
    <g>
      {/* lawn base everywhere, then the asphalt a step lower, then pavements on top */}
      <g transform={GRID(PLAZA_Z)}>
        <rect x={E.minX} y={E.minY} width={E.maxX - E.minX} height={E.maxY - E.minY} fill={fill("lawn")} />
        <path d={lawnStripes} fill={fill("lawnStripe")} opacity={0.5} />
      </g>
      <g transform={GRID(ROAD_Z)}>
        <path d={roads} fill={fill("asphalt")} />
        <path d={rect(...LOT_RECT)} fill={fill("lot")} />
        <path d={`${southDash}${eastDash}`} stroke={fill("marking")} strokeWidth={0.07} strokeDasharray="1.2 1.4" fill="none" />
        <path d={`${parkingEdge}${stalls}${lotLines}${stops}`} stroke={fill("marking")} strokeWidth={0.06} fill="none" opacity={0.75} />
        <path d={crossings} fill={fill("marking")} opacity={0.85} />
        {/* manhole covers and patched asphalt */}
        {[[6.5, 20.4], [24.0, 19.2], [34.8, 8.0], [34.6, 26.5]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={0.32} fill="#4a4d50" stroke="#6b6e70" strokeWidth={0.04} />
        ))}
        <path d={`${rect(12, 19.4, 15.5, 20.3)}${rect(33.9, 1.5, 35.1, 4.8)}`} fill="#505356" opacity={0.6} />
      </g>
      {/* curb faces toward the camera, where the pavement steps down to the street */}
      <g transform={GRID(ROAD_Z)}>
        <path d={rect(E.minX, sx - step, ex, sx)} fill={fill("curbFace")} />
        <path d={rect(ex - step, E.minY, ex, sx - step)} fill={fill("curbFace")} opacity={0.82} />
      </g>
      <g transform={GRID(PLAZA_Z)}>
        <path d={walks} fill={fill("walk")} />
        <path d={walkJoints} stroke={fill("walkJoint")} strokeWidth={0.035} fill="none" />
        <path d={parkPaths} fill={fill("path")} />
        <path d={plaza} fill={fill("plaza")} />
        <path d={plazaJoints} stroke={fill("plazaJoint")} strokeWidth={0.03} fill="none" />
        <path d={entranceWalk} fill={fill("plazaInlay")} />
        <path d={joints(ENTRANCE_X - 0.6, NEAR_Y, ENTRANCE_X + 2.6, E.southCurb, 0.4)} stroke={fill("plazaJoint")} strokeWidth={0.025} fill="none" />
        {/* curb lips */}
        <path
          d={`M${E.minX} ${sx - 0.12}H${ex - 0.12}V${E.minY}M${E.minX} ${E.southFarCurb + 0.12}H${E.maxX}M${E.eastFarCurb + 0.12} ${E.minY}V${E.maxY}`}
          stroke={fill("curbTop")}
          strokeWidth={0.2}
          fill="none"
        />
        {/* soft contact shadow of the floor plate on the plaza (key light from the upper left) */}
        <path d={rect(FLOOR.minX, NEAR_Y, NEAR_X, NEAR_Y + 0.55)} fill="url(#izx-plinth-shadow-s)" />
        <path d={rect(NEAR_X, FLOOR.minY, NEAR_X + 0.9, NEAR_Y + 0.4)} fill="url(#izx-plinth-shadow-e)" style={DAY_SHADOW} />
      </g>
    </g>
  );
});

// the building's own plinth: the edge of the floor slab between the floor (z 0) and the plaza
function Plinth() {
  const s = [project(FLOOR.minX, NEAR_Y, 0), project(NEAR_X, NEAR_Y, 0), project(NEAR_X, NEAR_Y, PLAZA_Z), project(FLOOR.minX, NEAR_Y, PLAZA_Z)];
  const e = [project(NEAR_X, FLOOR.minY, 0), project(NEAR_X, NEAR_Y, 0), project(NEAR_X, NEAR_Y, PLAZA_Z), project(NEAR_X, FLOOR.minY, PLAZA_Z)];
  const lipS = [project(FLOOR.minX, NEAR_Y, 0), project(NEAR_X, NEAR_Y, 0)];
  const lipE = [project(NEAR_X, FLOOR.minY, 0), project(NEAR_X, NEAR_Y, 0)];
  return (
    <g>
      <polygon points={pts(s)} fill="#8e8a83" />
      <polygon points={pts(e)} fill="#74716b" />
      <path d={`M${pts(lipS).replace(" ", "L")}M${pts(lipE).replace(" ", "L")}`} stroke="#d8d1c2" strokeWidth={1.2} fill="none" />
    </g>
  );
}

function Defs() {
  return (
    <defs>
      {(["w", "n"] as const).map((half) =>
        (Object.keys(MAT) as Array<keyof typeof MAT>).map((k) => <FadeGradient key={`${half}-${k}`} half={half} name={k} color={MAT[k]} />)
      )}
      <clipPath id="izx-clip-w">
        <rect x={-6000} y={-6000} width={6000} height={12000} />
      </clipPath>
      <clipPath id="izx-clip-n">
        <rect x={0} y={-6000} width={6000} height={12000} />
      </clipPath>
      <linearGradient id="izx-plinth-shadow-s" x2="0" y2="1">
        <stop stopColor="#2a2622" stopOpacity={0.32} />
        <stop offset="1" stopColor="#2a2622" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izx-plinth-shadow-e" x1="0" x2="1" y1="0" y2="0">
        <stop stopColor="#2a2622" stopOpacity={0.5} />
        <stop offset="1" stopColor="#2a2622" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izx-glass" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ffffff" stopOpacity={0.35} />
        <stop offset=".45" stopColor="#ffffff" stopOpacity={0} />
      </linearGradient>
      <radialGradient id="izx-lamp">
        <stop stopColor="#ffdca6" stopOpacity={0.62} />
        <stop offset=".5" stopColor="#ffd394" stopOpacity={0.26} />
        <stop offset="1" stopColor="#ffd394" stopOpacity={0} />
      </radialGradient>
      <radialGradient id="izx-bulb">
        <stop stopColor="#fff6e0" />
        <stop offset=".3" stopColor="#ffe0a8" stopOpacity={0.7} />
        <stop offset="1" stopColor="#ffd394" stopOpacity={0} />
      </radialGradient>
      <linearGradient id="izx-beam" x1="0" x2="1">
        <stop stopColor="#fff0c8" stopOpacity={0.55} />
        <stop offset="1" stopColor="#fff0c8" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izx-spill-s" x2="0" y2="1">
        <stop stopColor="#ffd7a0" stopOpacity={0.55} />
        <stop offset="1" stopColor="#ffd7a0" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izx-spill-e" x1="0" x2="1" y1="0" y2="0">
        <stop stopColor="#ffd7a0" stopOpacity={0.45} />
        <stop offset="1" stopColor="#ffd7a0" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izx-reflect" x2="0" y2="1">
        <stop stopColor="#ffd9a0" stopOpacity={0.55} />
        <stop offset="1" stopColor="#ffd9a0" stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

function renderPlaced(list: Placed[]) {
  return [...list]
    .sort((a, b) => a.depth - b.depth)
    .map((p, i) => (
      <g key={i} opacity={p.alpha < 0.999 ? Math.round(p.alpha * 100) / 100 : undefined}>
        {p.node}
      </g>
    ));
}

const BACK = backItems();
const PARKED = parkedItems();
const FAR = farItems();
const FRONT = foregroundItems();
// exposed for the overlap tests
export const EXTERIOR_ITEMS = { back: BACK, parked: PARKED, far: FAR, front: FRONT };

const StaticBack = memo(function StaticBack() {
  return (
    <>
      <Halves render={(half) => <GroundPlane half={half} />} />
      <Plinth />
      {renderPlaced(BACK)}
      {renderPlaced(PARKED)}
    </>
  );
});

const StaticFar = memo(function StaticFar() {
  return <>{renderPlaced(FAR)}</>;
});

// night: one darkening sheet over the whole exterior (fading out with the ground), then the lights
const NightAndLights = memo(function NightAndLights() {
  const nightSheet = rect(E.minX, E.minY - 6, E.maxX, E.maxY);
  return (
    <>
      <Halves
        render={(half) => (
          <g transform={GRID(PLAZA_Z)}>
            <path d={nightSheet} fill={fillOf(half)("night")} style={{ opacity: "calc(var(--night, 0) * .6 + var(--late, 0) * .08)" }} />
            <path d={nightSheet} fill={fillOf(half)("dusk")} style={{ opacity: "calc(var(--dusk, 0) * .1 + var(--dawn, 0) * .06)" }} />
            <path d={nightSheet} fill={fillOf(half)("overcast")} style={{ opacity: "calc(var(--overcast, 0) * .16)" }} />
          </g>
        )}
      />
      <g transform={GRID(PLAZA_Z)}>
        {/* warm spill from the lit office onto the plaza at night */}
        <g style={{ opacity: "calc(var(--interior, 0) * .9)" }}>
          <path d={rect(FLOOR.minX, NEAR_Y, NEAR_X, NEAR_Y + 2.2)} fill="url(#izx-spill-s)" />
          <path d={rect(NEAR_X, FLOOR.minY, NEAR_X + 2.0, NEAR_Y)} fill="url(#izx-spill-e)" />
          <circle cx={ENTRANCE_X + 1} cy={NEAR_Y + 0.6} r={2.4} fill="url(#izx-lamp)" />
        </g>
      </g>
      {/* street lights: the pool on the ground, then the bulb; each lamp switches on at a slightly
          different moment as the night deepens */}
      {STREET_LAMPS.map((l, i) => {
        const h = lampHead(l.x, l.y, l.toward);
        const bulb = project(h.x, h.y, PLAZA_Z + 2.38);
        const alpha = fadeAlpha(h.x, h.y);
        const on = `clamp(0, (var(--night, 0) - ${(0.3 + ((i * 7) % 11) * 0.02).toFixed(2)}) * 5, 1)`;
        return (
          <g key={i} className="iz-streetlamp-glow" style={{ opacity: `calc(${on} * ${alpha.toFixed(2)})` }}>
            <g transform={GRID(ROAD_Z)}>
              <circle cx={h.x} cy={h.y} r={2.7} fill="url(#izx-lamp)" />
            </g>
            <circle cx={bulb.x} cy={bulb.y + 2} r={9} fill="url(#izx-bulb)" />
          </g>
        );
      })}
    </>
  );
});

// rain: wet, darker asphalt, sheen on the paving, puddles that mirror the sky (--haze), street lights
// reflected as long streaks on the wet road, and ripples in the puddles (motion only)
const PUDDLES: Array<[number, number, number]> = [
  [4.5, 19.6, 0.7],
  [15.8, 21.2, 0.5],
  [26.4, 18.6, 0.8],
  [34.6, 4.4, 0.6],
  [35.8, 27.0, 0.75],
  [9.5, 15.9, 0.45],
  [NEAR_X + 1.3, 2.4, 0.5],
  [41.5, 21.5, 0.6],
];

function RainLayer({ ripples }: { ripples: boolean }) {
  const roads = ROAD_RECTS.map((r) => rect(...r)).join("");
  return (
    <g data-testid="exterior-rain" style={{ opacity: "var(--rain, 0)" }}>
      <g transform={GRID(ROAD_Z)}>
        <path d={roads} fill={MAT.wet} opacity={0.3} />
      </g>
      <g transform={GRID(PLAZA_Z)}>
        <path d={PLAZA_RECTS.map((r) => rect(...r)).join("")} fill="#9fb3c4" opacity={0.1} />
        {PUDDLES.map(([x, y, r]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={r * 1.4} ry={r} style={{ fill: "var(--haze)" }} opacity={0.55} />
        ))}
      </g>
      <g style={{ opacity: "var(--night, 0)" }}>
        {[...SOUTH_LAMPS, ...EAST_LAMPS].map((l, i) => {
          const h = lampHead(l.x, l.y, l.toward);
          const p = project(h.x, h.y, ROAD_Z);
          return <rect key={i} x={p.x - 3} y={p.y - 4} width={6} height={42} fill="url(#izx-reflect)" opacity={0.7} />;
        })}
      </g>
      {ripples &&
        PUDDLES.map(([x, y, r], i) => {
          const p = project(x, y, PLAZA_Z);
          return (
            <ellipse
              key={i}
              className="iz-ripple motion-only"
              cx={p.x + ((i * 13) % 9) - 4}
              cy={p.y}
              rx={r * 14}
              ry={r * 7}
              fill="none"
              stroke="#e3edf3"
              strokeWidth={0.8}
              style={{ animationDelay: `${(i * 0.37) % 1.4}s` }}
            />
          );
        })}
    </g>
  );
}

// ---- public components ---------------------------------------------------------------------------------

// GROUND + EVERYTHING THAT NEVER STANDS IN FRONT OF THE INTERIOR. Draw first inside the camera rig.
function ExteriorGroundsImpl() {
  const scope = useLightScope();
  const reduced = useReducedMotion();
  const { traffic, rainDay } = useSceneAmbience();
  const moving = traffic && !reduced;
  return (
    <g ref={scope} data-testid="exterior-grounds" pointerEvents="none">
      <Defs />
      <StaticBack />
      {moving && VEHICLES.map((v) => <MovingVehicle key={v.id} v={v} />)}
      <StaticFar />
      <NightAndLights />
      {moving && (
        <g style={{ opacity: "clamp(0, (var(--night, 0) - .2) * 3, 1)" }}>
          {VEHICLES.map((v) => (
            <MovingVehicle key={v.id} v={v} lightsOnly />
          ))}
        </g>
      )}
      {rainDay && <RainLayer ripples={!reduced} />}
    </g>
  );
}

const ForegroundArt = memo(function ForegroundArt() {
  return <>{renderPlaced(FRONT)}</>;
});

// LOW STREET FURNITURE ON THE TWO NEAR PLAZA STRIPS. Draw after the interior.
function ExteriorForegroundImpl() {
  const scope = useLightScope();
  return (
    <g ref={scope} data-testid="exterior-foreground" pointerEvents="none">
      <ForegroundArt />
      {/* night: the same art again as a flat silhouette (scene.css .izx-veil), faded in as one group */}
      <g className="izx-veil" style={{ opacity: "calc(var(--night, 0) * .55)" }}>
        <ForegroundArt />
      </g>
    </g>
  );
}

export const ExteriorForeground = memo(ExteriorForegroundImpl);
export default memo(ExteriorGroundsImpl);
