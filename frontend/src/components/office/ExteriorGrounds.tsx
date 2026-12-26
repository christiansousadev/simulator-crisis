import { memo, type ReactNode } from "react";
import { floorWallPath } from "./EmergencyFx";
import { ENTRANCE_X, EXTERIOR, FADE, NEAR_X, NEAR_Y, PLAZA_Z, ROAD_Z, WALK, fadeAlpha } from "./exteriorLayout";
import { boxFaces, project, shade, TILE_HEIGHT, TILE_WIDTH, Z_SCALE } from "./isoMath";
import { useSunShadow } from "./lightingBus";
import type { SunShadow } from "./lighting";
import { FLOOR, WALL_HEIGHT } from "./officeGeometry";
import { VehicleArt, VehicleDefs, worldOf } from "./vehicles";
import { VEHICLE_SPECS, type VehicleModel } from "./vehicleModels";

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
//  Elsewhere (so this static layer never re-rasterizes for the clock or the traffic):
//   ExteriorSidewalks / ExteriorPark / RainGround -> the street layer, with the traffic (streetLayer.tsx)
//   ExteriorSheet -> the night shade and tint layers; ExteriorGlow -> the glow layer (lightLayers.tsx)

// ---- layout (grid units): exteriorLayout.ts --------------------------------------------------------

export { EXTERIOR, FADE, PLAZA_Z, ROAD_Z, fadeAlpha, overFloor } from "./exteriorLayout";
const E = EXTERIOR;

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
  wet: "#22303e",
} as const;

const GRID = (z: number) => `matrix(${TILE_WIDTH / 2} ${TILE_HEIGHT / 2} ${-TILE_WIDTH / 2} ${TILE_HEIGHT / 2} 0 ${-z * Z_SCALE})`;
const pts = (list: Array<{ x: number; y: number }>) => list.map((p) => `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`).join(" ");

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

export interface TreeSpec {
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
  const [c0, c1, c2] = TREE_PALETTES[v % TREE_PALETTES.length];
  const cx = base.x;
  const cy = base.y - 1.55 * Z_SCALE * s;
  return (
    <g>
      {/* soft occlusion pool at the foot (the sun-directed cast shadow is drawn separately) */}
      <ellipse cx={base.x + 2} cy={base.y + 1} rx={11 * s} ry={4.5 * s} fill="#2a2a22" opacity={0.16} />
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
          {/* the sun-away underside of the crown */}
          <path d={`M${cx + 20 * s} ${cy + 6 * s}a20 15 0 0 1 -32 12a24 17 0 0 0 32 -12z`} fill="#24301c" opacity={0.2} />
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
      <Box x={x + 0.1} y={y + 0.1} z={z} w={along ? 0.12 : 0.25} d={along ? 0.25 : 0.12} h={0.22} color="#3a404a" />
      <Box x={x + (along ? w - 0.22 : 0.1)} y={y + (along ? 0.1 : d - 0.22)} z={z} w={along ? 0.12 : 0.25} d={along ? 0.25 : 0.12} h={0.22} color="#3a404a" />
      <Box x={x} y={y} z={z + 0.22} w={w} d={d} h={0.05} color="#b9824f" />
      <Box x={along ? x : x - 0.02} y={along ? y - 0.02 : y} z={z + 0.27} w={along ? w : 0.06} d={along ? 0.06 : d} h={0.22} color="#a8733f" />
    </g>
  );
}

type Toward = "-x" | "-y" | "+x" | "+y";

export function lampHead(x: number, y: number, toward: Toward) {
  const dx = toward === "-x" ? -0.9 : toward === "+x" ? 0.9 : 0;
  const dy = toward === "-y" ? -0.9 : toward === "+y" ? 0.9 : 0;
  return { x: x + dx, y: y + dy };
}

// a slim pole on a plinth, a swan-neck arm and a rounded luminaire (its lens glows in the glow layer)
function StreetLamp({ x, y, toward }: { x: number; y: number; toward: Toward }) {
  const z = PLAZA_Z;
  const base = project(x, y, z);
  const top = project(x, y, z + 2.45);
  const h = lampHead(x, y, toward);
  const head = project(h.x, h.y, z + 2.42);
  const mid = { x: (top.x + head.x) / 2, y: Math.min(top.y, head.y) - 7 };
  return (
    <g>
      <ellipse cx={base.x} cy={base.y} rx={5} ry={2.5} fill="#2c3038" />
      <path d={`M${base.x - 2.3} ${base.y}V${base.y - 9}h4.6V${base.y}z`} fill="#30353d" />
      <path d={`M${base.x} ${base.y}L${top.x} ${top.y}`} stroke="#3a404a" strokeWidth={2.6} />
      <path d={`M${base.x + 0.9} ${base.y - 8}L${top.x + 0.9} ${top.y + 4}`} stroke="#717983" strokeWidth={0.7} />
      <path d={`M${top.x} ${top.y}Q${top.x} ${mid.y} ${mid.x} ${mid.y}Q${head.x} ${mid.y} ${head.x} ${head.y - 2}`} stroke="#3a404a" strokeWidth={2} fill="none" />
      <path d={`M${head.x - 7} ${head.y}q7 -6.5 14 0q-1.5 3 -7 3.2q-5.5 -.2 -7 -3.2z`} fill="#2f343c" />
      <ellipse cx={head.x} cy={head.y + 1.2} rx={5} ry={1.4} fill="#d9d3c3" />
    </g>
  );
}

// signal head on a pole; the street layer lights the lamp matching the live signal cycle
function TrafficSignal({ x, y, axis }: { x: number; y: number; axis: "x" | "y" }) {
  const z = PLAZA_Z;
  const base = project(x, y, z);
  const top = project(x, y, z + 1.45);
  const lamp = (dy: number, on: string, off: string, key: string) => (
    <g key={key}>
      <circle cx={top.x} cy={top.y + dy} r={1.9} fill={off} />
      <circle cx={top.x} cy={top.y + dy} r={1.9} fill={on} data-signal={axis} data-lamp={key} opacity={key === "red" ? 1 : 0} />
    </g>
  );
  return (
    <g>
      <path d={`M${base.x} ${base.y}L${top.x} ${top.y}`} stroke="#3a404a" strokeWidth={2.4} />
      <rect x={top.x - 3.6} y={top.y - 2.2} width={7.2} height={17.4} rx={2} fill="#2b2f36" />
      {lamp(2, "#ef6450", "#4a2622", "red")}
      {lamp(6.6, "#f2b24a", "#4a3d22", "amber")}
      {lamp(11.2, "#62d08e", "#22402e", "green")}
      <rect x={base.x - 1.6} y={base.y - 20} width={3.2} height={4} rx={0.8} fill="#d4a23c" />
    </g>
  );
}

// glazed shelter: roof, rear glass, an unbranded poster panel, a bench and a round stop sign
function BusStop({ x, y }: { x: number; y: number }) {
  const z = PLAZA_Z;
  const sign = project(x - 0.4, y + 0.1, z);
  return (
    <g>
      <Box x={x} y={y + 0.55} z={z} w={2.6} d={0.06} h={1.15} color="#c4d2d8" o={{ opacity: 0.5 }} />
      <Box x={x + 0.12} y={y + 0.5} z={z + 0.25} w={0.9} d={0.04} h={0.7} color="#e9e2d6" o={{ right: 1.05 }} />
      <Box x={x + 0.22} y={y + 0.51} z={z + 0.35} w={0.7} d={0.03} h={0.5} color="#5b7f9a" o={{ right: 1.0 }} />
      <Box x={x + 1.2} y={y + 0.3} z={z} w={1.2} d={0.26} h={0.24} color="#3a404a" />
      <Box x={x + 2.5} y={y} z={z} w={0.08} d={0.6} h={1.15} color="#4a525c" />
      <Box x={x - 0.05} y={y - 0.05} z={z + 1.15} w={2.75} d={0.75} h={0.07} color="#3f7f7a" />
      <path d={`M${sign.x} ${sign.y}V${sign.y - 74}`} stroke="#4a525c" strokeWidth={1.6} />
      <circle cx={sign.x} cy={sign.y - 76} r={5} fill="#3f7f7a" stroke="#f1eee8" strokeWidth={1.2} />
      <rect x={sign.x - 2.6} y={sign.y - 78} width={5.2} height={3.6} rx={0.8} fill="#f1eee8" />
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
  return (
    <g>
      <Box x={x} y={y} z={PLAZA_Z} w={0.32} d={0.32} h={0.42} color="#4a525c" />
      <Box x={x - 0.02} y={y - 0.02} z={PLAZA_Z + 0.42} w={0.36} d={0.36} h={0.04} color="#3a404a" />
    </g>
  );
}

function Hydrant({ x, y }: { x: number; y: number }) {
  const b = project(x + 0.09, y + 0.09, PLAZA_Z);
  return (
    <g>
      <path d={`M${b.x - 3.4} ${b.y}v-11a3.4 2.6 0 0 1 6.8 0v11z`} fill="#c8674a" />
      <path d={`M${b.x + 0.6} ${b.y}v-12a2.8 2.4 0 0 0 2.2 -.8v12.8z`} fill="#a4503a" />
      <rect x={b.x - 5} y={b.y - 9} width={10} height={2.4} rx={1.2} fill="#a4503a" />
    </g>
  );
}

// parking pay station and a blank street-name sign (no brands, no text)
function PayStation({ x, y }: { x: number; y: number }) {
  const z = PLAZA_Z;
  return (
    <g>
      <Box x={x} y={y} z={z} w={0.22} d={0.18} h={0.62} color="#3f7f7a" />
      <Box x={x + 0.04} y={y + 0.18} z={z + 0.38} w={0.14} d={0.01} h={0.14} color="#cfe6f2" o={{ right: 1 }} />
    </g>
  );
}

function StreetSign({ x, y }: { x: number; y: number }) {
  const b = project(x, y, PLAZA_Z);
  return (
    <g>
      <path d={`M${b.x} ${b.y}V${b.y - 96}`} stroke="#4a525c" strokeWidth={1.6} />
      <path d={`M${b.x + 1} ${b.y - 94}l22 11v7l-22 -11z`} fill="#3f6f5a" />
      <path d={`M${b.x - 1} ${b.y - 86}l-22 11v7l22 -11z`} fill="#3f6f5a" />
      <path d={`M${b.x + 3} ${b.y - 89}l16 8M${b.x - 3} ${b.y - 81}l-16 8`} stroke="#e9f0ea" strokeWidth={1.1} opacity={0.75} />
    </g>
  );
}

// ---- parked vehicles --------------------------------------------------------------------------------

interface Parked {
  model: VehicleModel;
  color: string;
  axis: "x" | "y";
  dir: 1 | -1;
  // lateral (v = 0) coordinate and the along-axis start of the footprint
  lateral: number;
  at: number;
}

function ParkedVehicle({ model, color, axis, dir, lateral, at }: Parked) {
  const d = axis === "x" ? project(at, 0, 0) : project(0, at, 0);
  return (
    <g transform={`translate(${Math.round(d.x * 10) / 10} ${Math.round(d.y * 10) / 10})`}>
      <VehicleArt model={model} color={color} place={{ axis, dir, lateral, z: ROAD_Z }} accent="#d9772e" />
    </g>
  );
}

// ---- static scene data --------------------------------------------------------------------------------

const SOUTH_LAMPS = [-6, 2, 10, 20.4, 26, 42, 50].map((x) => ({ x, y: E.southFarCurb + 0.35, toward: "-y" as const }));
const EAST_LAMPS = [-10, -2, 6, 14, 28, 36].map((y) => ({ x: E.eastFarCurb + 0.35, y, toward: "-x" as const }));
const BACK_LAMPS = [
  { x: E.westPlaza + 0.3, y: 3, toward: "+x" as const },
  { x: E.westPlaza + 0.3, y: 11, toward: "+x" as const },
  { x: 6, y: E.northPlaza + 0.3, toward: "+y" as const },
  { x: 17, y: E.northPlaza + 0.3, toward: "+y" as const },
  { x: 28, y: E.northPlaza + 0.3, toward: "+y" as const },
];
export const STREET_LAMPS = [...BACK_LAMPS, ...SOUTH_LAMPS, ...EAST_LAMPS];
export const ROAD_LAMPS = [...SOUTH_LAMPS, ...EAST_LAMPS];

export interface Placed {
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

// SUN-SHADOW CASTERS (sun-directed shadows, drawn per quantized sun step)
export interface Caster {
  kind: "tree" | "pole" | "box";
  x: number;
  y: number;
  // height (z); crown radius (tiles) for trees; footprint for boxes
  h: number;
  r?: number;
  w?: number;
  d?: number;
  // a parked vehicle: its silhouette is the hull of its own profile
  vehicle?: { model: VehicleModel; dir: 1 | -1; axis: "x" | "y" };
}

const BACK_CASTERS: Caster[] = [];
const STREET_CASTERS: Caster[] = [];

function treeCaster(list: Caster[], t: TreeSpec) {
  const s = t.s ?? 1;
  list.push({ kind: "tree", x: t.x, y: t.y, h: (t.cypress ? 1.4 : 1.55) * s + (t.planter ? 0.3 : 0), r: (t.cypress ? 0.32 : 0.62) * s });
}

// a seeded hash for the static variety (lot occupancy, models, colours)
function hashN(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const LOT_MODELS: VehicleModel[] = ["hatchback", "sedan", "suv", "sedan", "van", "hatchback"];
const LOT_PAINTS = ["#b8c0c8", "#c8674a", "#2f3a4a", "#e9e2d6", "#d4a23c", "#5b7f9a", "#8a5a6a", "#f1eee8", "#3f7f7a"];

// items behind or beside the building (never in front of the interior)
function backItems(): Placed[] {
  const out: Placed[] = [];
  const westTrees: TreeSpec[] = [
    { x: -5.2, y: 1.5, s: 1.1, v: 0 },
    { x: -7.8, y: 5.2, s: 1.25, v: 2 },
    { x: -5.0, y: 8.4, s: 0.95, v: 1, cypress: true },
    { x: -6.2, y: 12.4, s: 1.15, v: 0 },
    { x: -9.5, y: 10.0, s: 1.3, v: 3 },
    { x: -4.6, y: 16.0, s: 1.0, v: 2 },
    { x: -10.5, y: 1.0, s: 1.2, v: 1 },
  ];
  for (const t of westTrees) {
    out.push(place(t.x, t.y, 2.4 * (t.s ?? 1), <Tree {...t} />));
    treeCaster(BACK_CASTERS, t);
  }
  out.push(place(E.westPlaza - 0.7, 6.0, 0.42, <Hedge x={E.westPlaza - 0.7} y={-2.5} w={0.5} d={17} />));
  out.push(place(-6.5, 3.0, 0.5, <Bench x={-6.5} y={3.0} axis="y" />));
  // north: hedge line between plaza and parking court, the lot with its stalls, trees along it
  out.push(place(6, E.lotNear + 0.6, 0.42, <Hedge x={-2.5} y={E.lotNear + 0.6} w={33.5} d={0.5} />));
  for (let k = 0, x = LOT_RECT[0] + 0.3; x < LOT_RECT[2] - 2; k++, x += 1.7) {
    if (hashN(k * 31 + 7) < 0.5) continue;
    const model = LOT_MODELS[Math.floor(hashN(k * 17 + 3) * LOT_MODELS.length)];
    const W = model === "van" ? 1.5 : model === "suv" ? 1.45 : 1.36;
    const L = model === "van" ? 3.9 : model === "suv" ? 3.6 : model === "sedan" ? 3.5 : 3.0;
    const lateral = x + (1.7 - W) / 2;
    const at = E.lotNear - 0.25 - L;
    const dir: 1 | -1 = hashN(k * 13 + 1) < 0.7 ? 1 : -1;
    const color = LOT_PAINTS[Math.floor(hashN(k * 7 + 5) * LOT_PAINTS.length)];
    out.push(place(lateral + W / 2, at + L / 2, 1.1, <ParkedVehicle model={model} color={color} axis="y" dir={dir} lateral={lateral} at={at} />));
    BACK_CASTERS.push({ kind: "box", x: lateral, y: at, w: W, d: L, h: 0.8, vehicle: { model, dir, axis: "y" } });
  }
  out.push(place(E.eastCurb - 1.2, E.lotNear - 0.4, 0.62, <PayStation x={E.eastCurb - 1.4} y={E.lotNear - 0.5} />));
  for (const [tx, v] of [[-1.5, 0], [8, 2], [18, 1], [25.5, 0], [33.5, 2]] as const) {
    const t = { x: tx, y: E.lotFar - 0.8, s: 1.1, v };
    out.push(place(tx, E.lotFar - 0.8, 2.6, <Tree {...t} />));
    treeCaster(BACK_CASTERS, t);
  }
  for (const tx of [3.5, 12.5, 21.5]) {
    const t = { x: tx, y: E.northPlaza + 1.0, planter: true, s: 0.9, v: 1 };
    out.push(place(tx, E.northPlaza + 1.0, 2.4, <Tree {...t} />));
    treeCaster(BACK_CASTERS, t);
  }
  const eastTree = { x: E.eastCurb - 0.9, y: -6, s: 1.0, v: 0 };
  out.push(place(E.eastCurb - 0.6, -6, 2.4, <Tree {...eastTree} />));
  treeCaster(BACK_CASTERS, eastTree);
  for (const l of BACK_LAMPS) {
    out.push(place(l.x, l.y, 2.45, <StreetLamp {...l} />));
    BACK_CASTERS.push({ kind: "pole", x: l.x, y: l.y, h: 2.45 });
  }
  return out;
}

// parallel-parked cars on the near streets (between the plaza and the traffic lanes): low models only,
// so nothing in front of the building rises over the office floor
function parkedItems(): Placed[] {
  const out: Placed[] = [];
  const south: Array<[number, VehicleModel, string]> = [
    [-1.0, "hatchback", "#2f3a4a"],
    [2.6, "sedan", "#d4a23c"],
    [9.4, "hatchback", "#b8c0c8"],
    [22.0, "sedan", "#c8674a"],
    [25.8, "hatchback", "#f1eee8"],
  ];
  for (const [x, model, color] of south) {
    const W = model === "sedan" ? 1.36 : 1.3;
    const L = model === "sedan" ? 3.5 : 3.0;
    const lateral = E.southCurb + (1.7 - W) / 2 - 0.05;
    out.push(place(x + L / 2, lateral + W, 0.8, <ParkedVehicle model={model} color={color} axis="x" dir={-1} lateral={lateral} at={x} />));
    BACK_CASTERS.push({ kind: "box", x, y: lateral, w: L, d: W, h: 0.78 });
  }
  const east: Array<[number, VehicleModel, string]> = [
    [-7.0, "sedan", "#8a5a6a"],
    [2.0, "hatchback", "#3f7f7a"],
    [8.4, "sedan", "#b8c0c8"],
  ];
  for (const [y, model, color] of east) {
    const W = model === "sedan" ? 1.36 : 1.3;
    const L = model === "sedan" ? 3.5 : 3.0;
    const lateral = E.eastCurb + (1.7 - W) / 2 - 0.05;
    out.push(place(lateral + W, y + L / 2, 0.8, <ParkedVehicle model={model} color={color} axis="y" dir={-1} lateral={lateral} at={y} />));
    BACK_CASTERS.push({ kind: "box", x: lateral, y, w: W, d: L, h: 0.78 });
  }
  return out;
}

// the far sidewalks across both streets (drawn in the street layer, over the passing traffic)
function sidewalkItems(): Placed[] {
  const out: Placed[] = [];
  const sy = E.southFarCurb + 1.05;
  for (const [x, v] of [[-2, 0], [6, 2], [14, 1], [23.5, 0], [43, 2], [51, 1]] as const) {
    const t = { x, y: sy, s: 1.05, v, planter: true };
    out.push(place(x, sy, 2.6, <Tree {...t} />));
    treeCaster(STREET_CASTERS, t);
  }
  const ex = E.eastFarCurb + 1.05;
  for (const [y, v] of [[-8, 1], [0, 0], [8, 2], [30, 1], [38, 0]] as const) {
    const t = { x: ex, y, s: 1.05, v, planter: true };
    out.push(place(ex, y, 2.6, <Tree {...t} />));
    treeCaster(STREET_CASTERS, t);
  }
  for (const l of ROAD_LAMPS) {
    out.push(place(l.x, l.y, 2.45, <StreetLamp {...l} />));
    STREET_CASTERS.push({ kind: "pole", x: l.x, y: l.y, h: 2.45 });
  }
  out.push(place(28.5, E.southFarCurb + 0.25, 1.3, <BusStop x={27.2} y={E.southFarCurb + 0.15} />));
  STREET_CASTERS.push({ kind: "box", x: 27.2, y: E.southFarCurb + 0.15, w: 2.6, d: 0.7, h: 1.2 });
  out.push(place(10.0, E.southFarCurb + 0.8, 0.95, <Kiosk x={9.4} y={E.southFarCurb + 0.35} />));
  STREET_CASTERS.push({ kind: "box", x: 9.4, y: E.southFarCurb + 0.35, w: 1.2, d: 1.0, h: 0.9 });
  out.push(place(31.2, E.southFarCurb + 0.5, 0.4, <Bin x={31.0} y={E.southFarCurb + 0.4} />));
  out.push(place(16.2, E.southFarCurb + 0.4, 0.4, <Bin x={16.0} y={E.southFarCurb + 0.3} />));
  out.push(place(E.eastFarCurb + 0.4, 12.5, 0.35, <Hydrant x={E.eastFarCurb + 0.35} y={12.5} />));
  out.push(place(E.eastFarCurb + 0.5, E.southFarCurb + 0.5, 1.75, <StreetSign x={E.eastFarCurb + 0.55} y={E.southFarCurb + 0.6} />));
  // traffic signals on the intersection corners (lit by the street layer's signal cycle)
  out.push(place(E.eastCurb - 0.3, E.southFarCurb + 0.3, 1.5, <TrafficSignal x={E.eastCurb - 0.3} y={E.southFarCurb + 0.3} axis="x" />));
  out.push(place(E.eastFarCurb + 0.3, E.southFarCurb + 0.3, 1.5, <TrafficSignal x={E.eastFarCurb + 0.3} y={E.southFarCurb + 0.3} axis="y" />));
  out.push(place(E.eastFarCurb + 0.3, E.southCurb - 0.3, 1.5, <TrafficSignal x={E.eastFarCurb + 0.3} y={E.southCurb - 0.3} axis="x" />));
  return out;
}

// the park across the south street and the block across the intersection
function parkItems(): Placed[] {
  const out: Placed[] = [];
  const park: TreeSpec[] = [
    { x: 3.5, y: 28.5, s: 1.3, v: 0 },
    { x: 9.0, y: 31.5, s: 1.15, v: 3 },
    { x: 15.5, y: 28.0, s: 1.2, v: 2 },
    { x: 21.0, y: 32.5, s: 1.35, v: 1 },
    { x: -3.5, y: 31.0, s: 1.25, v: 2 },
    { x: 27.0, y: 29.0, s: 1.0, v: 0, cypress: true },
    { x: 29.0, y: 29.6, s: 1.0, v: 2, cypress: true },
    { x: 43.5, y: 27.5, s: 1.25, v: 0 },
    { x: 47.0, y: 31.0, s: 1.1, v: 1 },
    { x: 44.5, y: 8.0, s: 1.3, v: 2 },
    { x: 45.0, y: 16.5, s: 1.15, v: 3 },
    { x: 48.5, y: 1.5, s: 1.2, v: 0 },
  ];
  for (const t of park) {
    out.push(place(t.x, t.y, 2.6 * (t.s ?? 1), <Tree {...t} />));
    treeCaster(STREET_CASTERS, t);
  }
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
        <path d={rect(NEAR_X, FLOOR.minY, NEAR_X + 0.9, NEAR_Y + 0.4)} fill="url(#izx-plinth-shadow-e)" opacity={0.7} />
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
      {/* overlaps the west half by a pixel: the opaque ground in front of the building shows no seam */}
      <clipPath id="izx-clip-n">
        <rect x={-1} y={-6000} width={6001} height={12000} />
      </clipPath>
      <linearGradient id="izx-plinth-shadow-s" x2="0" y2="1">
        <stop stopColor="#2a2622" stopOpacity={0.32} />
        <stop offset="1" stopColor="#2a2622" stopOpacity={0} />
      </linearGradient>
      <linearGradient id="izx-plinth-shadow-e" x1="0" x2="1" y1="0" y2="0">
        <stop stopColor="#2a2622" stopOpacity={0.5} />
        <stop offset="1" stopColor="#2a2622" stopOpacity={0} />
      </linearGradient>
      <VehicleDefs />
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
const SIDEWALK = sidewalkItems();
const PARK = parkItems();
const FRONT = foregroundItems();
// exposed for the overlap tests
export const EXTERIOR_ITEMS = { back: BACK, parked: PARKED, far: [...SIDEWALK, ...PARK], sidewalk: SIDEWALK, park: PARK, front: FRONT };
export const SHADOW_CASTERS = { back: BACK_CASTERS, street: STREET_CASTERS };

// ---- sun shadows ----------------------------------------------------------------------------------------

// CAST SHADOWS THAT POINT AWAY FROM THE SUN, re-drawn only when the quantized sun step changes (a handful
// of times per in-game day): crowns as long soft ellipses, poles as thin lines, boxes swept along the light
export function castShadowShapes(casters: Caster[], sun: SunShadow): ReactNode[] {
  if (sun.step < 0) return [];
  const angle = (Math.atan2(sun.dy, sun.dx) * 180) / Math.PI;
  return casters.map((c, i) => {
    const a = fadeAlpha(c.x, c.y);
    if (a <= 0.02) return null;
    const len = sun.reach * c.h;
    if (c.kind === "tree") {
      const r = c.r ?? 0.6;
      const cx = c.x + sun.dx * len;
      const cy = c.y + sun.dy * len;
      return (
        <g key={i} opacity={Math.round(a * 100) / 100}>
          <path d={`M${c.x} ${c.y}L${cx - sun.dx * r * 0.6} ${cy - sun.dy * r * 0.6}`} stroke="#2a2a22" strokeWidth={0.09} opacity={0.7} />
          <ellipse cx={cx} cy={cy} rx={r + Math.min(1.2, sun.reach * 0.3)} ry={r * 0.92} transform={`rotate(${angle.toFixed(1)} ${cx} ${cy})`} fill="#2a2a22" />
        </g>
      );
    }
    if (c.kind === "pole") {
      return <path key={i} d={`M${c.x} ${c.y}L${c.x + sun.dx * len} ${c.y + sun.dy * len}`} stroke="#2a2a22" strokeWidth={0.07} strokeLinecap="round" opacity={Math.round(a * 100) / 100} />;
    }
    const w = c.w ?? 1;
    const d = c.d ?? 1;
    const tx = sun.dx * len;
    const ty = sun.dy * len;
    const hull = [
      [c.x, c.y],
      [c.x + w, c.y],
      [c.x + w + tx, c.y + ty],
      [c.x + w + tx, c.y + d + ty],
      [c.x + tx, c.y + d + ty],
      [c.x, c.y + d],
    ];
    return <polygon key={i} points={hull.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ")} fill="#2a2a22" opacity={Math.round(a * 100) / 100} />;
  });
}

export const SunShadows = memo(function SunShadows({ casters, z = PLAZA_Z }: { casters: "back" | "street"; z?: number }) {
  const sun = useSunShadow();
  if (sun.step < 0) return null;
  return (
    <g transform={GRID(z)} opacity={Math.round(sun.alpha * 0.2 * 1000) / 1000} data-testid={`sun-shadows-${casters}`}>
      {castShadowShapes(SHADOW_CASTERS[casters], sun)}
    </g>
  );
});

// ---- static layers ----------------------------------------------------------------------------------------

const StaticGround = memo(function StaticGround() {
  return (
    <>
      <Halves render={(half) => <GroundPlane half={half} />} />
      <Plinth />
    </>
  );
});

const StaticBackItems = memo(function StaticBackItems() {
  return <>{renderPlaced(BACK)}</>;
});

// cars parked along the two near streets: in the street layer, so the near-plaza bollards (foreground)
// stay behind them
export const ExteriorParked = memo(function ExteriorParked() {
  return <>{renderPlaced(PARKED)}</>;
});

// the far sidewalks and the park: drawn in the street layer, over the passing traffic
export const ExteriorSidewalks = memo(function ExteriorSidewalks() {
  return <>{renderPlaced(SIDEWALK)}</>;
});

export const ExteriorPark = memo(function ExteriorPark() {
  return <>{renderPlaced(PARK)}</>;
});

// ---- the night shade / tint sheet over the exterior (lightLayers.tsx) ---------------------------------

const SHEET = rect(E.minX, E.minY - 6, E.maxX, E.maxY);
const SHEET_SOLID = rect(FLOOR.minX - FADE.start, FLOOR.minY - FADE.start, E.maxX, E.maxY);
let raisedCache: [string, string, string] | null = null;
const RAISED_GET = () => (raisedCache ??= raisedSilhouettes());

// THE EXTERIOR GROUND AS ONE FLAT SHEET, fading out with the ground behind the building and with a hole
// where the office floor and walls are (the office has its own sheet), filled with one colour. Used by
// the opacity-only light layers: its content never changes.
export function ExteriorSheet({ id, color }: { id: string; color: string }) {
  const hole = floorWallPath(FLOOR, WALL_HEIGHT);
  const stop = color.startsWith("var(") ? { style: { stopColor: color } } : { stopColor: color };
  const grad = (half: Half) => {
    const a = (half === "w" ? FLOOR.minX : FLOOR.minY) - FADE.end;
    const b = (half === "w" ? FLOOR.minX : FLOOR.minY) - FADE.start;
    const axis = half === "w" ? { x1: a, x2: b, y1: 0, y2: 0 } : { x1: 0, x2: 0, y1: a, y2: b };
    return (
      <linearGradient key={half} id={`${id}-${half}`} gradientUnits="userSpaceOnUse" {...axis}>
        <stop offset={0} {...stop} stopOpacity={0} />
        <stop offset={0.55} {...stop} stopOpacity={0.6} />
        <stop offset={1} {...stop} />
      </linearGradient>
    );
  };
  return (
    <>
      <defs>
        {grad("w")}
        {grad("n")}
        <clipPath id={`${id}-hole`}>
          <path clipRule="evenodd" d={`M-8000 -8000H8000V8000H-8000Z${hole}`} />
        </clipPath>
        <clipPath id={`${id}-cw`}>
          <rect x={-8000} y={-8000} width={8000} height={16000} />
        </clipPath>
        <clipPath id={`${id}-cn`}>
          <rect x={0} y={-8000} width={8000} height={16000} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-hole)`}>
        {/* the solid part in one piece (no seam where the two fades meet), the fading rim in two halves */}
        <path transform={GRID(PLAZA_Z)} d={SHEET_SOLID} {...(color.startsWith("var(") ? { style: { fill: color } } : { fill: color })} />
        {(["w", "n"] as const).map((half) => (
          <g key={half} clipPath={`url(#${id}-c${half})`}>
            <path transform={GRID(PLAZA_Z)} d={SHEET + SHEET_SOLID} fillRule="evenodd" fill={`url(#${id}-${half})`} />
          </g>
        ))}
      </g>
      {/* things standing behind the building rise above the (fading) ground they stand on: shade their
          own silhouettes with the strength of the ground at their base */}
      <path d={RAISED_GET()[0]} {...(color.startsWith("var(") ? { style: { fill: color } } : { fill: color })} />
      <path d={RAISED_GET()[1]} {...(color.startsWith("var(") ? { style: { fill: color } } : { fill: color })} opacity={0.9} />
      <path d={RAISED_GET()[2]} {...(color.startsWith("var(") ? { style: { fill: color } } : { fill: color })} opacity={0.8} />
    </>
  );
}

function convexHull(points: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: typeof pts = [];
  for (const q of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: typeof pts = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const q = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

// silhouettes of the back casters (lot cars, trees) in three bands of the ground fade: the ground there
// fades into the dark sky, so the things standing on it must darken almost fully to match
function raisedSilhouettes(): [string, string, string] {
  const bands: [string, string, string] = ["", "", ""];
  const r = (n: number) => Math.round(n * 10) / 10;
  for (const c of BACK_CASTERS) {
    const a = fadeAlpha(c.x, c.y);
    if (a >= 0.999 || a < 0.15) continue;
    const band = a > 0.75 ? 0 : a > 0.45 ? 1 : 2;
    if (c.kind === "box" && c.vehicle && c.vehicle.model !== "motorcycle") {
      const spec = VEHICLE_SPECS[c.vehicle.model];
      const world = worldOf(spec.L, { axis: c.vehicle.axis, dir: c.vehicle.dir, lateral: c.vehicle.axis === "y" ? c.x : c.y, z: ROAD_Z });
      const along = c.vehicle.axis === "y" ? c.y : c.x;
      const shift = c.vehicle.axis === "y" ? project(0, along, 0) : project(along, 0, 0);
      const pts = spec.profile.flatMap((pv) => [world(pv.u, 0, pv.z), world(pv.u, spec.W, pv.z)]).map((q) => ({ x: q.x + shift.x, y: q.y + shift.y }));
      const hull = convexHull(pts);
      bands[band] += `M${hull.map((q) => `${r(q.x)} ${r(q.y)}`).join("L")}Z`;
    } else if (c.kind === "box") {
      const w = c.w ?? 1;
      const d = c.d ?? 1;
      const z0 = ROAD_Z;
      const z1 = ROAD_Z + c.h;
      // hull of the box: its screen outline
      const P = (x: number, y: number, z: number) => project(x, y, z);
      const pts = [P(c.x, c.y + d, z0), P(c.x + w, c.y + d, z0), P(c.x + w, c.y, z0), P(c.x + w, c.y, z1), P(c.x, c.y, z1), P(c.x, c.y + d, z1)];
      bands[band] += `M${pts.map((p) => `${r(p.x)} ${r(p.y)}`).join("L")}Z`;
    } else if (c.kind === "tree") {
      const sc = (c.r ?? 0.62) / 0.62;
      const base = project(c.x, c.y, PLAZA_Z);
      const cy = base.y - 1.55 * Z_SCALE * sc;
      const circle = (dx: number, dy: number, rad: number) => `M${r(base.x + dx * sc - rad * sc)} ${r(cy + dy * sc)}a${r(rad * sc)} ${r(rad * sc)} 0 1 0 ${r(2 * rad * sc)} 0a${r(rad * sc)} ${r(rad * sc)} 0 1 0 ${r(-2 * rad * sc)} 0z`;
      bands[band] += circle(8, 6, 17) + circle(-9, 3, 16) + circle(2, -8, 19) + circle(12, -1, 12) + `M${r(base.x - 2.2)} ${r(base.y)}V${r(cy + 10)}h4.4V${r(base.y)}z`;
    }
  }
  return bands;
}

// ---- exterior lights (the glow layer, above the night shade) -----------------------------------------

export function ExteriorGlowDefs() {
  return (
    <defs>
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
      <linearGradient id="izx-cone" x2="0" y2="1">
        <stop stopColor="#ffe2b0" stopOpacity={0.3} />
        <stop offset="1" stopColor="#ffe2b0" stopOpacity={0.02} />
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
        <stop stopColor="#ffd9a0" stopOpacity={0.6} />
        <stop offset=".45" stopColor="#ffd9a0" stopOpacity={0.22} />
        <stop offset="1" stopColor="#ffd9a0" stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

// window streaks of the lit office mirrored on the wet plaza, every few metres along the two near edges
const WINDOW_REFLECTIONS = [
  ...Array.from({ length: 9 }, (_, i) => project(FLOOR.minX + 1.6 + i * 3.3, NEAR_Y + 0.15, PLAZA_Z)),
  ...Array.from({ length: 4 }, (_, i) => project(NEAR_X + 0.15, FLOOR.minY + 1.6 + i * 3.4, PLAZA_Z)),
];

// STREET LIGHTS, THE OFFICE'S SPILL ON THE PLAZA AND THEIR REFLECTIONS ON WET GROUND. Reads --night,
// --interior and --rain; each lamp switches on at a slightly different moment as the night deepens.
export const ExteriorGlow = memo(function ExteriorGlow({ rain }: { rain: boolean }) {
  return (
    <g data-testid="exterior-glow">
      <g transform={GRID(PLAZA_Z)} style={{ opacity: "calc(var(--interior, 0) * .9)" }}>
        <path d={rect(FLOOR.minX, NEAR_Y, NEAR_X, NEAR_Y + 2.2)} fill="url(#izx-spill-s)" />
        <path d={rect(NEAR_X, FLOOR.minY, NEAR_X + 2.0, NEAR_Y)} fill="url(#izx-spill-e)" />
        <circle cx={ENTRANCE_X + 1} cy={NEAR_Y + 0.6} r={2.4} fill="url(#izx-lamp)" />
      </g>
      {STREET_LAMPS.map((l, i) => {
        const h = lampHead(l.x, l.y, l.toward);
        const bulb = project(h.x, h.y, PLAZA_Z + 2.38);
        const foot = project(h.x, h.y, ROAD_Z);
        const alpha = fadeAlpha(h.x, h.y);
        if (alpha <= 0.02) return null;
        const on = `clamp(0, (var(--night, 0) - ${(0.3 + ((i * 7) % 11) * 0.02).toFixed(2)}) * 5, 1)`;
        return (
          <g key={i} className="iz-streetlamp-glow" style={{ opacity: `calc(${on} * ${alpha.toFixed(2)})` }}>
            <g transform={GRID(ROAD_Z)}>
              <circle cx={h.x} cy={h.y} r={2.7} fill="url(#izx-lamp)" />
            </g>
            {/* the cone of light under the luminaire: denser in rain (droplets catch the light) */}
            <path
              d={`M${bulb.x - 3} ${bulb.y + 2}L${foot.x - 26} ${foot.y}Q${foot.x} ${foot.y + 9} ${foot.x + 26} ${foot.y}L${bulb.x + 3} ${bulb.y + 2}Z`}
              fill="url(#izx-cone)"
              style={{ opacity: "calc(.35 + var(--rain, 0) * .65)" }}
            />
            <circle cx={bulb.x} cy={bulb.y + 2} r={9} fill="url(#izx-bulb)" />
          </g>
        );
      })}
      {rain && (
        <g data-testid="exterior-wet-reflections" style={{ opacity: "var(--rain, 0)" }}>
          <g style={{ opacity: "var(--night, 0)" }}>
            {ROAD_LAMPS.map((l, i) => {
              const h = lampHead(l.x, l.y, l.toward);
              const p = project(h.x, h.y, ROAD_Z);
              if (fadeAlpha(h.x, h.y) < 0.5) return null;
              return <rect key={i} x={p.x - 3.5} y={p.y - 4} width={7} height={48} rx={3} fill="url(#izx-reflect)" opacity={0.75} />;
            })}
          </g>
          <g style={{ opacity: "var(--interior, 0)" }}>
            {WINDOW_REFLECTIONS.map((p, i) => (
              <rect key={i} x={p.x - 6} y={p.y + 2} width={12} height={26} fill="url(#izx-reflect)" opacity={0.28} />
            ))}
          </g>
        </g>
      )}
    </g>
  );
});

// ---- rain on the ground (street layer) ----------------------------------------------------------------

const PUDDLES: Array<[number, number, number]> = [
  [4.5, 19.6, 0.7],
  [15.8, 21.2, 0.5],
  [26.4, 18.6, 0.8],
  [34.6, 4.4, 0.6],
  [35.8, 27.0, 0.75],
  [9.5, 15.9, 0.45],
  [NEAR_X + 1.3, 2.4, 0.5],
  [41.5, 21.5, 0.6],
  [21.5, 24.0, 0.4],
  [E.eastFarCurb + 0.9, 18.5, 0.45],
];

// WET GROUND: darker, glossier asphalt with a sheen band along each lane, damp paving, puddles that
// mirror the sky (--haze), and ripples in the puddles (motion only). Its opacity follows --rain.
export const RainGround = memo(function RainGround({ ripples }: { ripples: boolean }) {
  const roads = ROAD_RECTS.map((r) => rect(...r)).join("");
  const sheen =
    rect(E.minX, E.southLaneA + 0.6, E.maxX, E.southLaneA + 1.2) +
    rect(E.minX, E.southLaneB + 0.7, E.maxX, E.southLaneB + 1.3) +
    rect(E.eastLaneA + 0.6, E.minY, E.eastLaneA + 1.2, E.maxY) +
    rect(E.eastLaneB + 0.7, E.minY, E.eastLaneB + 1.3, E.maxY);
  return (
    <g data-testid="exterior-rain" style={{ opacity: "var(--rain, 0)" }}>
      <g transform={GRID(ROAD_Z)}>
        <path d={roads} fill={MAT.wet} opacity={0.34} />
        <path d={sheen} fill="#b7c8d6" opacity={0.07} />
      </g>
      <g transform={GRID(PLAZA_Z)}>
        <path d={PLAZA_RECTS.map((r) => rect(...r)).join("") + WALK_RECTS.map((r) => rect(...r)).join("")} fill="#5d6f80" opacity={0.12} />
        {PUDDLES.map(([x, y, r]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={r * 1.4} ry={r} style={{ fill: "var(--haze)" }} opacity={0.5} />
        ))}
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
});

// ---- public components ---------------------------------------------------------------------------------

// GROUND + EVERYTHING THAT NEVER STANDS IN FRONT OF THE INTERIOR. Draw first inside the camera rig of the
// static background layer. Reads NO lighting variable: night, tints and lights are separate layers
// (lightLayers.tsx), traffic and the far sidewalks live in the street layer (streetLayer.tsx). Only the
// sun-directed shadows re-render, on a quantized sun step.
function ExteriorGroundsImpl() {
  return (
    <g data-testid="exterior-grounds" pointerEvents="none">
      <Defs />
      <StaticGround />
      <SunShadows casters="back" />
      <StaticBackItems />
    </g>
  );
}

const ForegroundArt = memo(function ForegroundArt() {
  return <>{renderPlaced(FRONT)}</>;
});

// LOW STREET FURNITURE ON THE TWO NEAR PLAZA STRIPS. Draw after the interior (the night shade layer
// darkens it with the rest of the exterior, so it needs no night copy of its own).
function ExteriorForegroundImpl() {
  return (
    <g data-testid="exterior-foreground" pointerEvents="none">
      <ForegroundArt />
    </g>
  );
}

export const ExteriorForeground = memo(ExteriorForegroundImpl);
export default memo(ExteriorGroundsImpl);
