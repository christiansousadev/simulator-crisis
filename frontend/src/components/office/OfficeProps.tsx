import type { ReactNode } from "react";
import { memo, useRef } from "react";
import { useRedAlert } from "../../hooks/useRedAlert";
import { useGameStore } from "../../store/useGameStore";
import { useGraphicsStore } from "../../store/useGraphicsStore";
import { getHourOfDay } from "../../utils/officeClock";
import IsoBox, { IsoCylinder, Slab, quadPoints } from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { project, shade } from "./isoMath";
import { COUNTER_TOP_Z, DOOR_HEIGHT_Z, SOFA_SEAT_Z } from "./officeGeometry";
import { clockHandAngles } from "./officeLifeUtils";
import { useRosterStage } from "./rosterStage";
import "./officeLife.css";

// SHARED PROP KIT FOR THE OFFICE DIORAMA. Everything is authored against the world scale contract
// (officeGeometry.ts / ART_DIRECTION.md): one z unit is ~1.78 m, a tile ~1.3 m. Warm materials, a
// thin warm-ink contour and at most one glowing accent per object.

interface PropPosition {
  x: number;
  y: number;
  z?: number;
}

export const INK = "rgba(29,27,38,0.55)";

// LIGHTEN / DARKEN A HEX COLOUR AND RETURN HEX (shade() returns rgb(), which IsoBox cannot re-shade)
export function tint(hex: string, factor: number): string {
  const clean = hex.replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
// OPTIONAL SMALL DECORATION (slice-of-life props, cable spines, extra desk objects) is skipped on the
// "low" graphics tier so Economy stays lean. A boolean selector: re-renders only when the tier crosses it.
export function useRichInterior(): boolean {
  return useGraphicsStore((s) => s.tier !== "low");
}

// WAYFINDING PLAQUE: a flat sign plate on a vertical face (a wall pier, a door header, the window
// header band). Text comes from i18n/interiorStrings. `x, y, z` is the plate's top-left corner as the
// viewer reads it (IsoFaceDecal convention); the width follows the text.
export function WayfindingPlaque({ x, y, z, axis = "x", text, accent = "#38bdf8", plate = "#2b3038", ink = "#f6f1e7", size = 4 }: { x: number; y: number; z: number; axis?: "x" | "y"; text: string; accent?: string; plate?: string; ink?: string; size?: number }) {
  const w = Math.round(text.length * size * 0.74 + 11);
  const h = Math.round(size * 2.1);
  return (
    <IsoFaceDecal x={x} y={y} z={z} axis={axis} className="iz-plaque">
      <rect x={0.8} y={0.8} width={w} height={h} fill="#1d1b26" opacity={0.25} />
      <rect x={0} y={0} width={w} height={h} fill={plate} />
      <rect x={1.6} y={h * 0.25} width={1.6} height={h * 0.5} fill={accent} />
      <text x={5.5} y={h * 0.5 + size * 0.36} fill={ink} style={{ fontSize: size, fontFamily: "'Rajdhani', 'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.14em" }}>
        {text}
      </text>
    </IsoFaceDecal>
  );
}

export const FABRIC = { teal: "#3f7f7a", mustard: "#d4a23c", terracotta: "#c8674a", ink: "#2f3a4a", linen: "#d8cdb9", sage: "#8aa27c" };
export const METAL = { alu: "#b8c0c8", aluDark: "#8a949e", graphite: "#3a404a" };

// ---- plants ------------------------------------------------------------------------------------

export type PlantKind = "fiddle" | "snake" | "palm";
const POT_COLORS = ["#c8674a", "#e9e2d6", "#2f3a4a", "#b8873a"];

// LEAF CLUSTERS IN SCREEN SPACE AROUND THE CANOPY ANCHOR, ONE PATH PER TONE (dark under, mid, lit)
function Foliage({ kind, cx, cy, scale = 1 }: { kind: PlantKind; cx: number; cy: number; scale?: number }) {
  const s = scale;
  if (kind === "snake") {
    const blades = [-6, -2.5, 1, 4.5, 7];
    return (
      <g>
        {blades.map((dx, i) => {
          const h = (16 + ((i * 7) % 9)) * s;
          const lean = (dx * 0.25) * s;
          return (
            <path
              key={i}
              d={`M${cx + dx * s - 1.6 * s},${cy + 10 * s} Q${cx + dx * s + lean - 2.4 * s},${cy + 10 * s - h * 0.55} ${cx + dx * s + lean},${cy + 10 * s - h} Q${cx + dx * s + lean + 2.4 * s},${cy + 10 * s - h * 0.55} ${cx + dx * s + 1.6 * s},${cy + 10 * s} Z`}
              fill={i % 2 ? "#4f8a4c" : "#3c6f43"}
              stroke="#c9c46a"
              strokeWidth={0.5}
            />
          );
        })}
      </g>
    );
  }
  if (kind === "palm") {
    const fronds = [
      [-13, -6],
      [-8, -15],
      [0, -19],
      [8, -14],
      [13, -5],
      [-4, -10],
      [5, -9],
    ];
    // each frond: a feathered band of leaflets (a dashed wide stroke reads as pinnae) over a thin rib
    const frond = (dx: number, dy: number) => `M${cx},${cy + 8 * s} Q${cx + dx * 0.4 * s},${cy + (dy - 4) * s} ${cx + dx * s},${cy + dy * s}`;
    const back = fronds.slice(0, 5).map(([dx, dy]) => frond(dx, dy)).join("");
    const front = fronds.slice(5).map(([dx, dy]) => frond(dx, dy)).join("");
    return (
      <g fill="none" strokeLinecap="round">
        <path d={back} stroke="#3f7a45" strokeWidth={4.6 * s} strokeDasharray="1.2 0.6" strokeLinecap="butt" />
        <path d={front} stroke="#6fae63" strokeWidth={4.2 * s} strokeDasharray="1.2 0.6" strokeLinecap="butt" />
        <path d={back + front} stroke="#2f5e3a" strokeWidth={0.7 * s} />
      </g>
    );
  }
  // fiddle-leaf fig: broad violin-shaped leaves stacked up a short trunk, one path per tone plus the
  // pale midribs (fewer nodes than one ellipse per leaf, and they read as leaves, not blobs)
  const leaves: Array<[number, number, number, number]> = [
    [-6, 2, -55, 0],
    [6, 1, 55, 0],
    [-4, -5, -32, 1],
    [5, -6, 36, 1],
    [0, -1, 6, 1],
    [-2, -11, -16, 2],
    [3, -13, 20, 2],
  ];
  const tones = ["#2f5e3a", "#3f7f4a", "#5aa65c"];
  const paths = ["", "", ""];
  let ribs = "";
  const f = (v: number) => v.toFixed(1);
  for (const [dx, dy, rot, tone] of leaves) {
    const a = (rot * Math.PI) / 180;
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const L = 7 * s;
    const W = 3.3 * s;
    const bx = cx + dx * s - ux * L * 0.45;
    const by = cy + dy * s - uy * L * 0.45;
    const tx = bx + ux * L;
    const ty = by + uy * L;
    const nx = -uy * W;
    const ny = ux * W;
    // base -> one shoulder -> tip -> other shoulder: a broad leaf, widest near the tip
    paths[tone] += `M${f(bx)},${f(by)}C${f(bx + nx * 0.7 + ux * 2)},${f(by + ny * 0.7 + uy * 2)} ${f(tx + nx * 1.1 - ux * 1.5)},${f(ty + ny * 1.1 - uy * 1.5)} ${f(tx)},${f(ty)}C${f(tx - nx * 1.1 - ux * 1.5)},${f(ty - ny * 1.1 - uy * 1.5)} ${f(bx - nx * 0.7 + ux * 2)},${f(by - ny * 0.7 + uy * 2)} ${f(bx)},${f(by)}Z`;
    ribs += `M${f(bx)},${f(by)}L${f(tx - ux * 1.4)},${f(ty - uy * 1.4)}`;
  }
  return (
    <g>
      <path d={`M${cx},${cy + 9 * s}L${cx},${cy - 6 * s}`} stroke="#6b4a32" strokeWidth={1.2 * s} />
      {paths.map((d, i) => (
        <path key={i} d={d} fill={tones[i]} stroke="rgba(29,27,38,0.28)" strokeWidth={0.4} />
      ))}
      <path d={ribs} stroke="#b9e3a4" strokeWidth={0.45} fill="none" opacity={0.55} />
    </g>
  );
}

// how close (in tiles, manhattan) a running walker must pass for the foliage to rustle
const PLANT_RUSTLE_RADIUS = 1.4;

// POTTED FLOOR PLANT: a ceramic planter and one of three foliage shapes, varied by position so the
// same scene never repeats the same pot twice in a row. Footprint 0.3 x 0.3 (walkBlockers "plant").
export function OfficePlant({ x, y, z = 0, kind, small = false }: PropPosition & { kind?: PlantKind; small?: boolean }) {
  const seed = Math.abs(Math.round(x * 7 + y * 13));
  const plantKind: PlantKind = kind ?? (["fiddle", "snake", "palm"] as const)[seed % 3];
  const pot = POT_COLORS[seed % POT_COLORS.length];
  const potH = small ? 0.12 : 0.2;
  const canopy = project(x + 0.15, y + 0.15, z + potH + (small ? 0.12 : 0.22));
  // somebody is dashing past it on red alert: a boolean selector, so plants only re-render on the edge
  const redAlert = useRedAlert();
  const brushedPast = useRosterStage((s) =>
    s.walkers.some((w) => !w.seated && w.hopMs > 0 && Math.abs(w.x - (x + 0.15)) + Math.abs(w.y - (y + 0.15)) < PLANT_RUSTLE_RADIUS)
  );
  const rustling = redAlert && brushedPast;
  const rim = project(x + 0.15, y + 0.15, z + potH);
  return (
    <g data-testid="office-plant" data-rustling={rustling ? "" : undefined} pointerEvents="none">
      <ellipse cx={rim.x + 3} cy={project(x + 0.15, y + 0.15, z).y + 1} rx={small ? 7 : 10} ry={small ? 3.5 : 5} fill="rgba(29,27,38,0.22)" />
      <IsoCylinder x={x + 0.15} y={y + 0.15} z={z} r={small ? 0.09 : 0.13} h={potH} color={pot} taper={0.78} />
      <ellipse cx={rim.x} cy={rim.y} rx={small ? 3.4 : 5} ry={small ? 1.7 : 2.5} fill="#4a3426" />
      <g className={rustling ? "ol-plant-sway" : undefined}>
        <Foliage kind={plantKind} cx={canopy.x} cy={canopy.y} scale={small ? 0.6 : 1} />
      </g>
    </g>
  );
}

// SMALL WASTE BIN, A QUIET DENSITY PROP FOR THE OPEN FLOOR
export function WasteBin({ x, y, z = 0 }: PropPosition) {
  const rim = project(x + 0.1, y + 0.1, z + 0.2);
  return (
    <g pointerEvents="none">
      <IsoCylinder x={x + 0.1} y={y + 0.1} z={z} r={0.09} h={0.2} color={METAL.graphite} taper={0.85} />
      <ellipse cx={rim.x} cy={rim.y} rx={3} ry={1.5} fill="#1d1b26" opacity={0.6} />
    </g>
  );
}

// WALL CLOCK hung flat on a wall face (axis "x": the back wall along x; "y": the side wall along y).
// The hands follow the game hour (one tick is one game hour), agreeing with the top bar clock.
export function WallClock({ x, y, z = 0.6, axis = "x" }: PropPosition & { axis?: "x" | "y" }) {
  const p = project(x, y, z);
  const hour = useGameStore((s) => getHourOfDay(s.telemetry.tick));
  const angles = clockHandAngles(hour);
  // keep the angle growing across 12 o'clock so the hand never whips backwards through a full turn
  const turns = useRef({ last: angles.hour, extra: 0 });
  if (angles.hour < turns.current.last) turns.current.extra += 360;
  turns.current.last = angles.hour;
  const skew = axis === "x" ? 0.5 : -0.5;
  return (
    <g transform={`translate(${p.x} ${p.y}) matrix(1 ${skew} 0 1 0 0)`} pointerEvents="none">
      <circle r={7.5} fill="#3a2f28" />
      <circle r={6.4} fill="#f6f1e7" stroke="#b8a68c" strokeWidth={0.5} />
      {[0, 90, 180, 270].map((deg) => (
        <line key={deg} x1={0} y1={-5.4} x2={0} y2={-4.4} stroke="#2f3a4a" strokeWidth={0.8} transform={`rotate(${deg})`} />
      ))}
      <line x1={0} y1={0} x2={0} y2={-3.2} stroke="#2f3a4a" strokeWidth={1.3} strokeLinecap="round" className="ol-clock-hand"
        style={{ transform: `rotate(${angles.hour + turns.current.extra}deg)`, transformOrigin: "0px 0px" }} />
      <line x1={0} y1={0} x2={0} y2={-5} stroke="#c8674a" strokeWidth={0.8} strokeLinecap="round" className="ol-clock-hand"
        style={{ transform: `rotate(${angles.minute}deg)`, transformOrigin: "0px 0px" }} />
      <circle r={0.9} fill="#c8674a" />
    </g>
  );
}

// ---- seating -------------------------------------------------------------------------------------

// LOUNGE SOFA (1.85 x 0.55): oak legs, a felt (or cognac leather) body, the back on the far (-y) side
// so whoever lounges on it faces the camera. Seat cushions top out at SOFA_SEAT_Z.
// `occupied`: somebody is lounging on it, so the seat cushion sinks a pixel with a small elastic settle
export function Sofa({ x, y, z = 0, isExecutive = false, occupied = false, fabric }: PropPosition & { isExecutive?: boolean; occupied?: boolean; fabric?: string }) {
  const body = isExecutive ? "#8a4b2a" : fabric ?? FABRIC.teal;
  const W = 1.85;
  const D = 0.55;
  const legZ = 0.05;
  const seatTop = z + SOFA_SEAT_Z;
  const pillows = isExecutive ? ["#d4a23c", "#e9e2d6"] : ["#d4a23c", "#c8674a", "#e9e2d6"];
  return (
    <g pointerEvents="none">
      <ellipse cx={project(x + W / 2, y + D / 2, z).x + 6} cy={project(x + W / 2, y + D / 2, z).y + 3} rx={58} ry={20} fill="rgba(29,27,38,0.18)" />
      {[0.06, W - 0.1].map((dx) => (
        <Slab key={dx} x={x + dx} y={y + D - 0.1} z={z} w={0.04} d={0.04} h={legZ} color="#8a5a3c" stroke="none" />
      ))}
      {/* back and the far arm */}
      <IsoBox x={x} y={y} z={z + legZ} w={W} d={0.14} h={0.4} color={body} fillRight={isExecutive ? "url(#mat-tufted)" : undefined} chamfer />
      {/* back cushion splits and the top piping of the back */}
      <path d={sofaBackSeams(x, y, z + legZ, W, seatTop)} stroke={isExecutive ? "rgba(255,220,180,0.25)" : "rgba(29,27,38,0.22)"} strokeWidth={0.6} fill="none" />
      <IsoBox x={x} y={y} z={z + legZ} w={0.12} d={D} h={0.25} color={body} chamfer />
      <g className="ol-cushion" data-testid="sofa-cushion" data-sunk={occupied ? "" : undefined}>
        <IsoBox x={x + 0.12} y={y + 0.12} z={z + legZ} w={W - 0.24} d={D - 0.12} h={seatTop - z - legZ} color={tint(body, 1.08)} chamfer />
        {/* cushion seams */}
        {[1 / 3, 2 / 3].map((f) => {
          const a = project(x + 0.12 + (W - 0.24) * f, y + 0.14, seatTop);
          const b = project(x + 0.12 + (W - 0.24) * f, y + D, seatTop);
          return <line key={f} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(29,27,38,0.3)" strokeWidth={0.6} />;
        })}
      </g>
      {/* throw pillows leaning on the back */}
      {pillows.map((c, i) => (
        <IsoBox key={i} x={x + 0.22 + i * 0.5} y={y + 0.13} z={seatTop} w={0.24} d={0.07} h={0.15} color={c} chamfer />
      ))}
      {/* the near arm last, with a piping highlight along its top */}
      <IsoBox x={x + W - 0.12} y={y} z={z + legZ} w={0.12} d={D} h={0.25} color={body} chamfer />
      <polyline points={`${pPt(x + W - 0.11, y + D - 0.01, z + legZ + 0.25)} ${pPt(x + W - 0.11, y + 0.02, z + legZ + 0.25)}`} stroke="rgba(255,255,255,0.28)" strokeWidth={0.7} fill="none" />
    </g>
  );
}

function sofaBackSeams(x: number, y: number, z: number, W: number, seatTop: number): string {
  let d = "";
  for (const f of [1 / 3, 2 / 3]) {
    const a = project(x + W * f, y + 0.14, z + 0.4);
    const b = project(x + W * f, y + 0.14, seatTop);
    d += `M${a.x},${a.y}L${b.x},${b.y}`;
  }
  const a = project(x + 0.04, y + 0.14, z + 0.385);
  const b = project(x + W - 0.04, y + 0.14, z + 0.385);
  return `${d}M${a.x},${a.y}L${b.x},${b.y}`;
}

// UPHOLSTERED ARMCHAIR (0.42 square). `facing` is where the sitter looks: "+y" puts the back on the
// far side (sitter faces the camera), "-y" turns it away, "+x" / "-x" sideways.
export function Armchair({ x, y, z = 0, fabric = FABRIC.mustard, facing = "+y", leather = false }: PropPosition & { fabric?: string; facing?: "+y" | "-y" | "+x" | "-x"; leather?: boolean }) {
  const S = 0.42;
  const color = leather ? "#8a4b2a" : fabric;
  const seat = z + SOFA_SEAT_Z + 0.02;
  const back = facing === "+y" ? { x, y, w: S, d: 0.1 } : facing === "-y" ? { x, y: y + S - 0.1, w: S, d: 0.1 } : facing === "+x" ? { x, y, w: 0.1, d: S } : { x: x + S - 0.1, y, w: 0.1, d: S };
  const sideArms = facing === "+y" || facing === "-y"
    ? [{ x, y, w: 0.08, d: S }, { x: x + S - 0.08, y, w: 0.08, d: S }]
    : [{ x, y, w: S, d: 0.08 }, { x, y: y + S - 0.08, w: S, d: 0.08 }];
  const backFirst = facing === "+y" || facing === "+x";
  const backBox = <IsoBox x={back.x} y={back.y} z={z + 0.05} w={back.w} d={back.d} h={0.42} color={tint(color, 0.95)} chamfer />;
  return (
    <g pointerEvents="none">
      <ellipse cx={project(x + S / 2, y + S / 2, z).x + 3} cy={project(x + S / 2, y + S / 2, z).y + 2} rx={16} ry={7} fill="rgba(29,27,38,0.2)" />
      {[[0.04, 0.04], [S - 0.07, 0.04], [0.04, S - 0.07], [S - 0.07, S - 0.07]].map(([dx, dy], i) => (
        <Slab key={i} x={x + dx} y={y + dy} z={z} w={0.03} d={0.03} h={0.05} color="#6e4630" stroke="none" />
      ))}
      {backFirst && backBox}
      <IsoBox x={sideArms[0].x} y={sideArms[0].y} z={z + 0.05} w={sideArms[0].w} d={sideArms[0].d} h={0.25} color={color} chamfer />
      <IsoBox x={x + 0.06} y={y + 0.06} z={z + 0.05} w={S - 0.12} d={S - 0.12} h={seat - z - 0.05} color={tint(color, 1.08)} chamfer />
      {/* welt seam along the front edges of the seat cushion */}
      <polyline points={`${pPt(x + 0.07, y + S - 0.07, seat - 0.005)} ${pPt(x + S - 0.07, y + S - 0.07, seat - 0.005)} ${pPt(x + S - 0.07, y + 0.07, seat - 0.005)}`} stroke={leather ? "rgba(255,220,180,0.3)" : "rgba(29,27,38,0.25)"} strokeWidth={0.5} fill="none" />
      {!backFirst && backBox}
      <IsoBox x={sideArms[1].x} y={sideArms[1].y} z={z + 0.05} w={sideArms[1].w} d={sideArms[1].d} h={0.25} color={color} chamfer />
    </g>
  );
}

// BAR / COUNTER STOOL: round seat on a chrome column, seat just below the counter top
export function BarStool({ x, y, z = 0, seat = FABRIC.terracotta }: PropPosition & { seat?: string }) {
  const top = COUNTER_TOP_Z - 0.12;
  const ring = project(x, y, z + top * 0.4);
  return (
    <g pointerEvents="none">
      <IsoCylinder x={x} y={y} z={z} r={0.1} h={0.015} color={METAL.aluDark} gloss={false} />
      <Slab x={x - 0.015} y={y - 0.015} z={z} w={0.03} d={0.03} h={top - 0.03} color={METAL.alu} stroke="none" />
      <ellipse cx={ring.x} cy={ring.y} rx={4} ry={2} fill="none" stroke={METAL.alu} strokeWidth={0.9} />
      <IsoCylinder x={x} y={y} z={z + top - 0.03} r={0.11} h={0.04} color={seat} />
    </g>
  );
}

// BEAN BAG: a slouched teardrop of fabric on the floor
export function BeanBag({ x, y, color = FABRIC.mustard }: { x: number; y: number; color?: string }) {
  const c = project(x, y, 0);
  return (
    <g pointerEvents="none">
      <ellipse cx={c.x + 2} cy={c.y + 1} rx={13} ry={6} fill="rgba(29,27,38,0.22)" />
      <path d={`M${c.x - 12},${c.y} C${c.x - 13},${c.y - 9} ${c.x - 6},${c.y - 15} ${c.x + 1},${c.y - 14} C${c.x + 9},${c.y - 13} ${c.x + 13},${c.y - 6} ${c.x + 12},${c.y} C${c.x + 8},${c.y + 5} ${c.x - 8},${c.y + 5} ${c.x - 12},${c.y} Z`}
        fill={color} stroke={INK} strokeWidth={0.6} />
      <path d={`M${c.x - 8},${c.y - 5} C${c.x - 4},${c.y - 1} ${c.x + 4},${c.y - 1} ${c.x + 8},${c.y - 6}`} fill="none" stroke="rgba(29,27,38,0.35)" strokeWidth={0.8} />
      <path d={`M${c.x - 6},${c.y - 12} C${c.x - 2},${c.y - 14} ${c.x + 3},${c.y - 14} ${c.x + 6},${c.y - 11}`} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8} />
    </g>
  );
}

// ---- small furniture --------------------------------------------------------------------------

export function GroundShadow({ x, y, z = 0.001, rx = 14, ry = 7 }: GroundShadowProps) {
  const p = project(x, y, z);
  return <ellipse cx={p.x + rx * 0.22} cy={p.y + ry * 0.2} rx={rx * 1.15} ry={ry * 0.95} fill="url(#groundShadowGradient)" />;
}

interface GroundShadowProps extends PropPosition {
  rx?: number;
  ry?: number;
}

// COMPACT PC TOWER UNDER A DESK (≈45 cm): matte case, a vented front and one small power light
export function PcTower({ x, y, z = 0 }: PropPosition) {
  const led = project(x + 0.03, y + 0.2, z + 0.22);
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={0.12} d={0.2} h={0.25} color="#3a404a" chamfer />
      <circle cx={led.x} cy={led.y} r={0.8} fill="#38bdf8" />
    </g>
  );
}

// ARTICULATED TASK LAMP clamped on a desk. `lit`: switched on for the night shift, with two quick
// flicker frames as it comes on, throwing a warm pool on the desk top.
export function DeskLamp({ x, y, z = 0, lit = false, color = "#2f3a4a" }: PropPosition & { lit?: boolean; color?: string }) {
  const base = project(x + 0.05, y + 0.05, z);
  const elbow = project(x + 0.02, y + 0.06, z + 0.2);
  const head = project(x + 0.09, y + 0.14, z + 0.24);
  return (
    <g pointerEvents="none">
      <ellipse cx={base.x} cy={base.y} rx={3.2} ry={1.6} fill={color} stroke={INK} strokeWidth={0.4} />
      <path d={`M${base.x},${base.y - 0.5}L${elbow.x},${elbow.y}L${head.x},${head.y}`} stroke={color} strokeWidth={1.1} fill="none" strokeLinejoin="round" />
      <path d={`M${head.x - 3.4},${head.y + 1.6} L${head.x - 1},${head.y - 2} L${head.x + 2},${head.y - 1.2} L${head.x + 3.2},${head.y + 2.4} Z`} fill={color} stroke={INK} strokeWidth={0.4} />
      {lit ? (
        <g className="ol-lamp-on" data-testid="desk-lamp-light">
          <ellipse cx={head.x} cy={head.y + 2.2} rx={2.2} ry={0.9} fill="#fff3c4" />
          <ellipse cx={head.x - 1} cy={base.y + 3} rx={14} ry={6} fill="#ffd98a" opacity={0.22} />
        </g>
      ) : (
        <ellipse cx={head.x} cy={head.y + 2.2} rx={2} ry={0.8} fill="#6b7280" />
      )}
    </g>
  );
}

// STICKY NOTE ON A MONITOR BEZEL OR WHITEBOARD (flat on a +y facing face)
export function StickyNote({ x, y, z = 0, color = "#f7d65a" }: PropPosition & { color?: string }) {
  const p = project(x, y, z);
  return <rect x={0} y={0} width={2.6} height={2.6} fill={color} transform={`translate(${p.x} ${p.y}) matrix(1 0.5 0 1 0 0)`} pointerEvents="none" />;
}

// MINI KPI DASHBOARD SCREEN, WALL-MOUNTED
export function KpiDisplay({ x, y, z = 0 }: PropPosition) {
  const bars = [0.5, 0.8, 0.35, 0.65];
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={0.04} d={0.7} h={0.4} color="#2f3540" />
      <IsoFaceDecal x={x + 0.04} y={y + 0.7} z={z + 0.4} axis="y">
        <rect x={1} y={1} width={20} height={20} fill="#10202c" />
        {bars.map((h, i) => (
          <rect key={i} x={3 + i * 4.5} y={19 - h * 15} width={3} height={h * 15} fill={i % 2 === 0 ? "#38bdf8" : "#7ccf8a"} />
        ))}
      </IsoFaceDecal>
    </g>
  );
}

// ---- kitchen -----------------------------------------------------------------------------------

// TALL FRIDGE (1.8 m): brushed aluminium doors with a freezer split and two bar handles
export function Fridge({ x, y, z = 0 }: PropPosition) {
  const H = 1.0;
  const split = project(x, y + 0.4, z + 0.66);
  const splitR = project(x + 0.42, y + 0.4, z + 0.66);
  const h1 = project(x + 0.36, y + 0.4, z + 0.9);
  const h2 = project(x + 0.36, y + 0.4, z + 0.6);
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={0.42} d={0.4} h={H} color="#d7dbdf" chamfer />
      <line x1={split.x} y1={split.y} x2={splitR.x} y2={splitR.y} stroke="rgba(29,27,38,0.45)" strokeWidth={0.7} />
      <line x1={h1.x} y1={h1.y} x2={h1.x} y2={h1.y + 8} stroke="#7a838c" strokeWidth={1.2} strokeLinecap="round" />
      <line x1={h2.x} y1={h2.y} x2={h2.x} y2={h2.y + 14} stroke="#7a838c" strokeWidth={1.2} strokeLinecap="round" />
      {/* a couple of magnets and a team photo on the door */}
      <IsoFaceDecal x={x + 0.04} y={y + 0.4} z={z + 0.6} axis="x">
        <rect x={1} y={2} width={4} height={3} fill="#e9e2d6" stroke="#8a7a66" strokeWidth={0.3} />
        <circle cx={7} cy={3} r={0.8} fill="#c8674a" />
        <circle cx={8.5} cy={6} r={0.8} fill="#3f7f7a" />
      </IsoFaceDecal>
    </g>
  );
}

// ESPRESSO MACHINE ON A COUNTER. tier "drip": a compact single-group machine; "pro" (the espresso
// upgrade): a twin-group dual boiler with pressure gauges and a cup rack. `brewing` lights the brew
// LED and pours a coffee stream; `steam` sets the idle plume. isGolden is the cosmetic gold finish.
export function EspressoMachine({
  x,
  y,
  z = 0,
  steam = "light",
  isGolden = false,
  brewing = false,
  tier = "pro",
}: PropPosition & { steam?: "off" | "light" | "full"; isGolden?: boolean; brewing?: boolean; tier?: "drip" | "pro" }) {
  const pro = tier === "pro";
  const w = pro ? 0.3 : 0.18;
  const body = isGolden ? "#c9962e" : pro ? "#c8cdd2" : "#2f3a4a";
  const accent = isGolden ? "#fde68a" : pro ? "#c8674a" : "#8a949e";
  const spout = project(x + w * 0.3, y + 0.08, z + 0.27);
  const head = project(x + w / 2, y + 0.22, z + 0.11);
  const face = project(x + w / 2, y + 0.22, z + 0.19);
  const puffs = brewing ? 3 : steam === "full" ? 3 : steam === "light" ? 1 : 0;
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={w} d={0.22} h={0.03} color="#3a404a" />
      <IsoBox x={x} y={y} z={z + 0.03} w={w} d={0.14} h={0.22} color={body} chamfer fillTop={isGolden ? "url(#goldMetal)" : undefined} />
      {/* group heads on the front */}
      <IsoBox x={x + w * 0.2} y={y + 0.14} z={z + 0.1} w={0.05} d={0.05} h={0.04} color="#4b5563" />
      {pro && <IsoBox x={x + w * 0.62} y={y + 0.14} z={z + 0.1} w={0.05} d={0.05} h={0.04} color="#4b5563" />}
      {/* cups warming on top */}
      <IsoCylinder x={x + 0.06} y={y + 0.06} z={z + 0.25} r={0.025} h={0.035} color="#f6f1e7" gloss={false} />
      {pro && <IsoCylinder x={x + 0.13} y={y + 0.07} z={z + 0.25} r={0.025} h={0.035} color={isGolden ? "#2f3a4a" : "#c8674a"} gloss={false} />}
      {pro && (
        <>
          <circle cx={face.x - 4} cy={face.y - 1} r={1.8} fill="#f6f1e7" stroke="#3a404a" strokeWidth={0.4} />
          <circle cx={face.x + 3} cy={face.y + 2.5} r={1.8} fill="#f6f1e7" stroke="#3a404a" strokeWidth={0.4} />
        </>
      )}
      <rect x={face.x - 1} y={face.y + 4} width={2} height={1.2} fill={accent} />
      {brewing && (
        <g data-testid="espresso-brewing">
          <rect x={face.x + 3} y={face.y - 4} width={1.6} height={1.2} fill={isGolden ? "#fde047" : "#f59e0b"} />
          <rect x={head.x - 0.5} y={head.y + 2} width={1} height={4} fill="#4a2c18" className="animate-blink" />
        </g>
      )}
      {Array.from({ length: puffs }).map((_, i) => (
        <ellipse key={i} cx={spout.x + (i - 1) * 2.2} cy={spout.y} rx={1.5} ry={2.5} fill="#f4f1ea" opacity={0.6}
          className="animate-steam-rise motion-only" style={{ animationDelay: `${i * 0.55}s` }} />
      ))}
    </g>
  );
}

// WATER COOLER (≈1.05 m): a pale cabinet with a blue refill bottle on top
export function WaterCooler({ x, y, z = 0 }: PropPosition) {
  const tap = project(x + 0.12, y + 0.24, z + 0.4);
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={0.24} d={0.24} h={0.46} color="#e7e3dc" chamfer />
      <rect x={tap.x - 3} y={tap.y - 2} width={2} height={2} fill="#3f7fbf" />
      <rect x={tap.x + 1} y={tap.y} width={2} height={2} fill="#c8674a" />
      <IsoCylinder x={x + 0.12} y={y + 0.12} z={z + 0.46} r={0.1} h={0.18} color="#9fd0ee" opacity={0.85} />
    </g>
  );
}

// ---- doors and partitions ---------------------------------------------------------------------

// GLASS SLIDING DOOR WITH AN ACCESS READER, MARKING THE SERVER VAULT ENTRANCE. door-height frame,
// a single glazed leaf that slides along the frame while someone passes through.
export function SlidingGlassDoor({ x, y, z = 0, height = DOOR_HEIGHT_Z, open = false }: PropPosition & { height?: number; open?: boolean }) {
  const reader = project(x - 0.03, y - 0.08, z + 0.55);
  return (
    <g pointerEvents="none">
      {/* frame: two jambs and a header */}
      <Slab x={x - 0.03} y={y - 0.04} z={z} w={0.08} d={0.04} h={height + 0.06} color={METAL.graphite} />
      <Slab x={x - 0.03} y={y + 0.5} z={z} w={0.08} d={0.04} h={height + 0.06} color={METAL.graphite} />
      <g className="ol-door-slide" data-testid="vault-door" data-open={open ? "" : undefined} style={{ transform: open ? "translate(-10px, 5px)" : "translate(0, 0)" }}>
        <IsoBox x={x} y={y} z={z} w={0.03} d={0.5} h={height} fillLeft="url(#mat-glass)" fillRight="url(#mat-glass)" fillTop="#cfe6ee" stroke="rgba(58,64,74,0.7)" strokeWidth={0.8} />
        <Slab x={x - 0.005} y={y + 0.08} z={z + 0.45} w={0.04} d={0.02} h={0.18} color={METAL.alu} stroke="none" />
      </g>
      <Slab x={x - 0.03} y={y - 0.04} z={z + height} w={0.08} d={0.58} h={0.06} color={METAL.graphite} />
      <rect x={reader.x - 2} y={reader.y - 3} width={4} height={6} rx={0.8} fill="#2f3540" stroke={INK} strokeWidth={0.4} />
      <circle cx={reader.x} cy={reader.y - 1} r={1} fill={open ? "#38bdf8" : "#7ccf8a"} />
    </g>
  );
}

// ---- games -------------------------------------------------------------------------------------

// PING-PONG TABLE (2.7 x 1.5 m, 76 cm high): blue top with white lines on a folding steel frame
export function PingPongTable({ x, y, z = 0 }: PropPosition) {
  const width = 1.1;
  const depth = 0.6;
  const topZ = z + 0.39;
  return (
    <g pointerEvents="none">
      <ellipse cx={project(x + width / 2, y + depth / 2, z).x + 4} cy={project(x + width / 2, y + depth / 2, z).y + 2} rx={36} ry={14} fill="rgba(29,27,38,0.2)" />
      {[[0.12, 0.06], [width - 0.16, 0.06], [0.12, depth - 0.1], [width - 0.16, depth - 0.1]].map(([dx, dy], i) => (
        <Slab key={i} x={x + dx} y={y + dy} z={z} w={0.04} d={0.04} h={topZ - z} color={METAL.graphite} stroke="none" />
      ))}
      <Slab x={x + 0.14} y={y + depth / 2 - 0.02} z={z + 0.12} w={width - 0.28} d={0.04} h={0.03} color={METAL.graphite} stroke="none" />
      <IsoBox x={x} y={y} z={topZ} w={width} d={depth} h={0.03} fillTop="#2f6aa3" fillRight="#244f7a" fillLeft="#1c3f63" stroke="#f6f1e7" strokeWidth={0.5} />
      <polygon points={quadPoints(x + 0.02, y + depth / 2 - 0.006, topZ + 0.031, width - 0.04, 0.012)} fill="#f6f1e7" opacity={0.9} />
      {/* net across the midline */}
      <IsoBox x={x + width / 2 - 0.01} y={y - 0.03} z={topZ + 0.03} w={0.02} d={depth + 0.06} h={0.06} fillLeft="rgba(246,241,231,0.75)" fillRight="rgba(246,241,231,0.75)" fillTop="#f6f1e7" stroke="rgba(29,27,38,0.4)" strokeWidth={0.3} />
    </g>
  );
}

// SMALL ANIMATED BALL VOLLEYING ACROSS THE PING-PONG TABLE
export function PingPongBall({ x, y, z = 0 }: PropPosition) {
  const p = project(x, y, z);
  return (
    <g style={{ transformOrigin: `${p.x}px ${p.y}px` }} className="animate-ball-volley">
      <circle cx={p.x} cy={p.y} r={1.5} fill="#fff7e8" stroke="#d9b98c" strokeWidth={0.4} />
    </g>
  );
}

// ---- reception ---------------------------------------------------------------------------------

// control point of the quadratic that passes through m halfway between a and b
function ctl(a: { x: number; y: number }, m: { x: number; y: number }, b: { x: number; y: number }) {
  return `${2 * m.x - (a.x + b.x) / 2},${2 * m.y - (a.y + b.y) / 2}`;
}

// RECEPTION COUNTER: a bowed oak (or carrara marble) front with a raised visitor ledge at
// COUNTER_TOP_Z and a lower work surface behind it. Front bows toward the visitor side (+y).
export function ReceptionDesk({ x, y, z = 0, isMarble = false }: PropPosition & { isMarble?: boolean }) {
  const width = 1.5;
  const depth = 0.42;
  const height = COUNTER_TOP_Z;
  const bow = 0.16;
  const p = (dx: number, dy: number, dz: number) => project(x + dx, y + dy, z + dz);
  const botL = p(0, depth, 0);
  const botM = p(width / 2, depth + bow, 0);
  const botR = p(width, depth, 0);
  const topL = p(0, depth, height);
  const topM = p(width / 2, depth + bow, height);
  const topR = p(width, depth, height);
  const ledgeBackL = p(0, depth - 0.12, height);
  const ledgeBackR = p(width, depth - 0.12, height);
  const ledgeBackM = p(width / 2, depth - 0.12 + bow, height);
  const capFar = p(width, 0, 0);
  const capFarTop = p(width, 0, 0.42);
  const capNearTop = p(width, depth - 0.12, 0.42);
  const stripZ = 0.08;
  const sL = p(0, depth, stripZ);
  const sM = p(width / 2, depth + bow, stripZ);
  const sR = p(width, depth, stripZ);

  const frontFill = isMarble ? "url(#marbleStone)" : "url(#mat-oak)";
  const sideFill = isMarble ? "#c9cdd2" : "#b5845a";
  const topFill = isMarble ? "#f6f4f0" : "#f1ebe1";
  return (
    <g pointerEvents="none">
      <ellipse cx={botM.x} cy={botM.y + 2} rx={52} ry={12} fill="rgba(29,27,38,0.2)" />
      {/* low work surface behind the ledge */}
      <polygon points={quadPoints(x, y, z + 0.42, width, depth - 0.12)} fill="#e7e0d5" stroke={INK} strokeWidth={0.5} />
      {/* right-hand return cap (the +x end) */}
      <path d={`M${capFar.x},${capFar.y}L${capFarTop.x},${capFarTop.y}L${capNearTop.x},${capNearTop.y}L${topR.x},${topR.y}L${botR.x},${botR.y}Z`} fill={sideFill} stroke={INK} strokeWidth={0.5} />
      {/* bowed front */}
      <path d={`M${botL.x},${botL.y} Q${ctl(botL, botM, botR)} ${botR.x},${botR.y} L${topR.x},${topR.y} Q${ctl(topL, topM, topR)} ${topL.x},${topL.y}Z`} fill={frontFill} stroke={INK} strokeWidth={0.6} />
      {/* vertical slats on the front */}
      {[0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((f) => {
        const b = p(width * f, depth + bow * Math.sin(Math.PI * f) * 1.0, 0.1);
        const t = p(width * f, depth + bow * Math.sin(Math.PI * f) * 1.0, height - 0.04);
        return <line key={f} x1={b.x} y1={b.y} x2={t.x} y2={t.y} stroke="rgba(29,27,38,0.18)" strokeWidth={0.7} />;
      })}
      {/* visitor ledge */}
      <path d={`M${ledgeBackL.x},${ledgeBackL.y} Q${ctl(ledgeBackL, ledgeBackM, ledgeBackR)} ${ledgeBackR.x},${ledgeBackR.y} L${topR.x},${topR.y} Q${ctl(topL, topM, topR)} ${topL.x},${topL.y}Z`} fill={topFill} stroke={INK} strokeWidth={0.6} />
      {/* warm under-ledge light strip */}
      <path d={`M${sL.x},${sL.y} Q${ctl(sL, sM, sR)} ${sR.x},${sR.y}`} fill="none" stroke={isMarble ? "#7ccf8a" : "#ffd98a"} strokeWidth={1.2} opacity={0.75} />
    </g>
  );
}

// RECEPTION MONITOR on the work surface, turned toward the receptionist (its screen faces -y)
export function ReceptionMonitor({ x, y, z = 0 }: PropPosition) {
  return (
    <g pointerEvents="none">
      <Slab x={x + 0.1} y={y + 0.04} z={z} w={0.03} d={0.03} h={0.08} color={METAL.graphite} stroke="none" />
      <IsoBox x={x} y={y} z={z + 0.08} w={0.26} d={0.03} h={0.15} color="#2f3540" chamfer />
    </g>
  );
}

// LOGO FEATURE WALL BEHIND THE RECEPTION COUNTER: oak slats, a backlit company mark and lettering
export function LogoPartitionWall({ x, y, z = 0 }: PropPosition) {
  const height = 1.15;
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={1.1} d={0.08} h={height} fillTop="#d4a575" fillRight="url(#mat-oak)" fillLeft="#9a6a48" stroke={INK} />
      <IsoFaceDecal x={x} y={y + 0.08} z={z + height} axis="x">
        {Array.from({ length: 11 }, (_, i) => (
          <rect key={i} x={1.6 + i * 3.1} y={1} width={0.5} height={62} fill="rgba(110,70,48,0.35)" />
        ))}
        <rect x={9} y={12} width={17} height={17} rx={3} fill="#2f3a4a" />
        <path d="M13 20.5l3.5 -6h3l-2 4h4l-6 8 1.5 -6z" fill="#f0c35a" />
        <rect x={5} y={33} width={25} height={2.4} fill="#2f3a4a" />
        <rect x={8} y={37.5} width={19} height={1.4} fill="#6e4630" />
      </IsoFaceDecal>
    </g>
  );
}

// SPEED-GATE TURNSTILE PAIR (≈1 m): steel pedestals with glass wings and a green lane light
export function SecurityTurnstile({ x, y, z = 0 }: PropPosition) {
  const beacon = project(x + 0.03, y + 0.26, z + 0.5);
  const beacon2 = project(x + 0.52, y + 0.26, z + 0.5);
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={0.06} d={0.28} h={0.52} color={METAL.alu} chamfer />
      <IsoBox x={x + 0.06} y={y + 0.08} z={z + 0.24} w={0.16} d={0.02} h={0.18} fillLeft="url(#mat-glass)" fillRight="url(#mat-glass)" fillTop="#cfe6ee" stroke="rgba(58,64,74,0.4)" />
      <IsoBox x={x + 0.49} y={y} z={z} w={0.06} d={0.28} h={0.52} color={METAL.alu} chamfer />
      <IsoBox x={x + 0.33} y={y + 0.08} z={z + 0.24} w={0.16} d={0.02} h={0.18} fillLeft="url(#mat-glass)" fillRight="url(#mat-glass)" fillTop="#cfe6ee" stroke="rgba(58,64,74,0.4)" />
      <circle cx={beacon.x} cy={beacon.y} r={1.1} fill="#7ccf8a" />
      <circle cx={beacon2.x} cy={beacon2.y} r={1.1} fill="#7ccf8a" />
    </g>
  );
}

// VISITOR ARMCHAIR (kept for callers): a cognac leather club chair facing the camera
export function LobbyArmchair({ x, y, z = 0, facing = "+y" }: PropPosition & { facing?: "+y" | "-y" | "+x" | "-x" }) {
  return <Armchair x={x} y={y} z={z} leather facing={facing} />;
}

// LOW COFFEE TABLE (oak top on a black steel frame) with a couple of magazines
export function GlassCoffeeTable({ x, y, z = 0 }: PropPosition) {
  const top = project(x + 0.25, y + 0.2, z + 0.2);
  return (
    <g pointerEvents="none">
      {[[0, 0], [0.46, 0], [0, 0.36], [0.46, 0.36]].map(([dx, dy], i) => (
        <Slab key={i} x={x + dx} y={y + dy} z={z} w={0.03} d={0.03} h={0.18} color={METAL.graphite} stroke="none" />
      ))}
      <IsoBox x={x} y={y} z={z + 0.18} w={0.5} d={0.4} h={0.025} fillTop="url(#mat-oak)" color="#b5845a" chamfer />
      <rect x={0} y={0} width={9} height={6} fill="#c8674a" transform={`translate(${top.x - 8} ${top.y - 3}) matrix(1 0.5 -1 0.5 0 0)`} />
      <rect x={0} y={0} width={8} height={6} fill="#e9e2d6" transform={`translate(${top.x + 2} ${top.y - 2}) matrix(1 0.5 -1 0.5 0 0)`} />
    </g>
  );
}

// ROUND CAFE TABLE WITH TWO CHAIRS, A FILLER FOR THE OPEN FLOOR (footprint ~1.0 x 0.6)
export function MeetingNook({ x, y, z = 0 }: PropPosition) {
  return (
    <g pointerEvents="none">
      <Armchair x={x - 0.12} y={y + 0.18} z={z} fabric={FABRIC.sage} facing="+x" />
      <IsoCylinder x={x + 0.48} y={y + 0.3} z={z} r={0.08} h={0.02} color={METAL.graphite} gloss={false} />
      <Slab x={x + 0.465} y={y + 0.285} z={z} w={0.03} d={0.03} h={0.4} color={METAL.graphite} stroke="none" />
      <IsoCylinder x={x + 0.48} y={y + 0.3} z={z + 0.4} r={0.26} h={0.025} color="#d4a575" />
      <IsoCylinder x={x + 0.42} y={y + 0.26} z={z + 0.425} r={0.03} h={0.05} color="#f6f1e7" gloss={false} />
      <Armchair x={x + 0.62} y={y - 0.05} z={z} fabric={FABRIC.terracotta} facing="+y" />
    </g>
  );
}

// ---- storage, books and decor ------------------------------------------------------------------

// OPEN BOOKSHELF standing against a wall. `axis` is the wall it backs onto: "x" = the back wall (its
// shelves face +y), "y" = the side wall (shelves face +x). Books are a shared pattern, so a full
// shelf costs a handful of nodes.
export function Bookshelf({ x, y, z = 0, len = 0.9, h = 1.05, axis = "x", wood = "#8a5a3c", sparse = false }: PropPosition & { len?: number; h?: number; axis?: "x" | "y"; wood?: string; sparse?: boolean }) {
  const D = 0.26;
  const w = axis === "x" ? len : D;
  const d = axis === "x" ? D : len;
  const shelves = Math.max(2, Math.round(h / 0.26));
  const step = h / shelves;
  const faceFixed = axis === "x" ? y + D : x + D;
  const along0 = axis === "x" ? x : y;
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z} w={w} d={d} h={h} color={wood} chamfer />
      {Array.from({ length: shelves }, (_, i) => {
        const z0 = z + 0.03 + i * step;
        const pts = axis === "x"
          ? `${pPt(along0 + 0.04, faceFixed, z0)} ${pPt(along0 + len - 0.04, faceFixed, z0)} ${pPt(along0 + len - 0.04, faceFixed, z0 + step - 0.04)} ${pPt(along0 + 0.04, faceFixed, z0 + step - 0.04)}`
          : `${pPt(faceFixed, along0 + 0.04, z0)} ${pPt(faceFixed, along0 + len - 0.04, z0)} ${pPt(faceFixed, along0 + len - 0.04, z0 + step - 0.04)} ${pPt(faceFixed, along0 + 0.04, z0 + step - 0.04)}`;
        const fill = sparse && i % 2 === 1 ? shade(wood, 0.55) : (i + Math.round(x + y)) % 2 ? "url(#mat-books-b)" : "url(#mat-books)";
        return <polygon key={i} points={pts} fill={fill} stroke="rgba(29,27,38,0.45)" strokeWidth={0.5} />;
      })}
    </g>
  );
}

function pPt(x: number, y: number, z: number) {
  const p = project(x, y, z);
  return `${p.x},${p.y}`;
}

// LOW CREDENZA / SIDEBOARD (≈75 cm) with sliding doors, standing against a wall
export function Credenza({ x, y, z = 0, len = 1.2, axis = "x", top = "url(#mat-oak)", body = "#e7e0d5" }: PropPosition & { len?: number; axis?: "x" | "y"; top?: string; body?: string }) {
  const D = 0.3;
  const w = axis === "x" ? len : D;
  const d = axis === "x" ? D : len;
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={z + 0.03} w={w} d={d} h={0.36} color={body} chamfer />
      <IsoBox x={x - 0.01} y={y - 0.01} z={z + 0.39} w={w + 0.02} d={d + 0.02} h={0.025} fillTop={top} color="#b5845a" />
      {[0.25, 0.5, 0.75].map((f) => {
        const a = axis === "x" ? project(x + len * f, y + D, z + 0.05) : project(x + D, y + len * f, z + 0.05);
        const b = axis === "x" ? project(x + len * f, y + D, z + 0.37) : project(x + D, y + len * f, z + 0.37);
        return <line key={f} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(29,27,38,0.3)" strokeWidth={0.6} />;
      })}
    </g>
  );
}

// FRAMED ART PRINT hung flat on a wall. axis "x": the back wall (faces +y), "y": the side wall (+x).
// `w`, `h` in face px. Motifs are simple shapes in the warm palette.
export function WallArt({ x, y, z, axis = "x", w = 22, h = 16, motif = 0 }: { x: number; y: number; z: number; axis?: "x" | "y"; w?: number; h?: number; motif?: number }) {
  const m = motif % 4;
  return (
    <IsoFaceDecal x={x} y={y} z={z} axis={axis}>
      <rect x={0} y={0} width={w} height={h} fill="#3a2f28" />
      <rect x={1.2} y={1.2} width={w - 2.4} height={h - 2.4} fill="#f6f1e7" />
      {m === 0 && (
        <>
          <circle cx={w * 0.38} cy={h * 0.45} r={h * 0.24} fill="#d4a23c" />
          <rect x={w * 0.5} y={h * 0.3} width={w * 0.3} height={h * 0.45} fill="#3f7f7a" />
        </>
      )}
      {m === 1 && <path d={`M2 ${h - 3} L${w * 0.35} ${h * 0.35} L${w * 0.55} ${h * 0.6} L${w * 0.7} ${h * 0.4} L${w - 2} ${h - 3}Z`} fill="#3f7f7a" />}
      {m === 2 && (
        <>
          <rect x={3} y={3} width={w * 0.4} height={h - 6} fill="#c8674a" />
          <rect x={w * 0.5} y={h * 0.5} width={w * 0.38} height={h * 0.38} fill="#2f3a4a" />
        </>
      )}
      {m === 3 && <path d={`M3 ${h * 0.7} C${w * 0.3} ${h * 0.2}, ${w * 0.6} ${h * 0.9}, ${w - 3} ${h * 0.3}`} stroke="#c8674a" strokeWidth={1.6} fill="none" />}
    </IsoFaceDecal>
  );
}

// a floor RUG as a flat quad with a border band
export function Rug({ x, y, w, d, field, border, z = 0.022 }: { x: number; y: number; w: number; d: number; field: string; border: string; z?: number }) {
  return (
    <g pointerEvents="none">
      <polygon points={quadPoints(x, y, z, w, d)} fill={border} stroke="rgba(29,27,38,0.3)" strokeWidth={0.6} />
      <polygon points={quadPoints(x + 0.1, y + 0.1, z + 0.001, w - 0.2, d - 0.2)} fill={field} />
    </g>
  );
}

// A FLAT FLOOR FINISH: a tiled field drawn as two paths (cheap, any size)
export function FloorFinish({ x, y, w, d, tile, a, b, line = "rgba(29,27,38,0.12)", z = 0.02 }: { x: number; y: number; w: number; d: number; tile: number; a: string; b: string; line?: string; z?: number }) {
  const cols = Math.ceil(w / tile);
  const rows = Math.ceil(d / tile);
  let dA = "";
  let dB = "";
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tw = Math.min(tile, w - c * tile);
      const td = Math.min(tile, d - r * tile);
      const q = `M${quadPoints(x + c * tile, y + r * tile, z, tw, td).replace(/ /g, "L")}Z`;
      if ((r + c) % 2 === 0) dA += q;
      else dB += q;
    }
  }
  return (
    <g pointerEvents="none">
      <path d={dA} fill={a} stroke={line} strokeWidth={0.5} />
      <path d={dB} fill={b} stroke={line} strokeWidth={0.5} />
    </g>
  );
}

// a warm light pool at night, driven by the lighting scope's --night variable (no React render)
export function NightGlow({ x, y, z = 0.03, rx = 30, ry = 14, color = "#ffd98a", strength = 0.35 }: { x: number; y: number; z?: number; rx?: number; ry?: number; color?: string; strength?: number }) {
  const p = project(x, y, z);
  return <ellipse cx={p.x} cy={p.y} rx={rx} ry={ry} fill={color} pointerEvents="none" style={{ opacity: `calc(${strength} * var(--night, 0))` }} />;
}

// a group of props that never react to the pointer
export const PropGroup = memo(function PropGroup({ children }: { children: ReactNode }) {
  return <g pointerEvents="none">{children}</g>;
});
