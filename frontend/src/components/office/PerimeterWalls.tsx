import { memo } from "react";
import IsoBox from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { useInteriorStrings } from "../../i18n/interiorStrings";
import { project } from "./isoMath";
import { WayfindingPlaque } from "./OfficeProps";
import { DOOR_HEIGHT_Z, WALL_HEIGHT } from "./officeGeometry";

interface PerimeterWallsProps {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  height?: number;
}

const PLASTER = "#e9e2d6";
const FEATURE = "#3c4a5a";
const SKIRTING = "#7a6a5a";
const FRAME = "#8a949e";
const THICKNESS = 0.06;
// the window band: a plaster sill up to ~75 cm, glazing to ~3.2 m, a header to the ceiling line
const SILL_Z = 0.42;
const HEAD_Z = 1.82;

type Segment = { from: number; to: number; kind: "window" | "plaster" | "feature" };

// SPLIT A WALL RUN INTO PLASTER PIERS, FEATURE PAINT AND WINDOW BAYS
function segmentsFor(from: number, to: number, solids: Array<[number, number, "plaster" | "feature"]>): Segment[] {
  const out: Segment[] = [];
  let cursor = from;
  for (const [a, b, kind] of [...solids].sort((p, q) => p[0] - q[0])) {
    const s = Math.max(a, from);
    const e = Math.min(b, to);
    if (e <= s) continue;
    if (s > cursor) out.push({ from: cursor, to: s, kind: "window" });
    out.push({ from: s, to: e, kind });
    cursor = e;
  }
  if (cursor < to) out.push({ from: cursor, to, kind: "window" });
  return out;
}

interface WallRunProps {
  axis: "x" | "y";
  fixed: number;
  from: number;
  to: number;
  height: number;
  solids: Array<[number, number, "plaster" | "feature"]>;
}

function box(axis: "x" | "y", fixed: number, a: number, b: number) {
  return axis === "x" ? { x: a, y: fixed, w: b - a, d: THICKNESS } : { x: fixed, y: a, w: THICKNESS, d: b - a };
}

// MULLIONS: aluminium posts every ~1.1 tiles and a transom, drawn as two-tone strokes on the glazing
function Mullions({ axis, fixed, from, to }: { axis: "x" | "y"; fixed: number; from: number; to: number }) {
  const face = fixed + THICKNESS;
  const at = (along: number, z: number) => (axis === "x" ? project(along, face, z) : project(face, along, z));
  const panes = Math.max(1, Math.round((to - from) / 1.1));
  let posts = "";
  let lights = "";
  for (let i = 0; i <= panes; i++) {
    const along = from + ((to - from) * i) / panes;
    const top = at(along, HEAD_Z);
    const bottom = at(along, SILL_Z);
    posts += `M${top.x},${top.y}L${bottom.x},${bottom.y}`;
    lights += `M${top.x + 1},${top.y}L${bottom.x + 1},${bottom.y}`;
  }
  const transomZ = SILL_Z + (HEAD_Z - SILL_Z) * 0.68;
  const tA = at(from, transomZ);
  const tB = at(to, transomZ);
  // a soft diagonal reflection on every other pane
  let streaks = "";
  for (let i = 0; i < panes; i += 2) {
    const a = from + ((to - from) * (i + 0.25)) / panes;
    const b = from + ((to - from) * (i + 0.55)) / panes;
    const p1 = at(a, HEAD_Z - 0.1);
    const p2 = at(a + (b - a) * 0.35, HEAD_Z - 0.1);
    const p3 = at(b, SILL_Z + 0.15);
    const p4 = at(b - (b - a) * 0.35, SILL_Z + 0.15);
    streaks += `M${p1.x},${p1.y}L${p2.x},${p2.y}L${p3.x},${p3.y}L${p4.x},${p4.y}Z`;
  }
  return (
    <g pointerEvents="none">
      <path d={streaks} fill="#ffffff" opacity={0.12} />
      <path d={posts} stroke={FRAME} strokeWidth={2.4} />
      <path d={lights} stroke="#d7dde2" strokeWidth={0.6} opacity={0.8} />
      <path d={`M${tA.x},${tA.y}L${tB.x},${tB.y}`} stroke={FRAME} strokeWidth={1.4} />
    </g>
  );
}

// ONE BACK WALL: plaster piers, a feature-paint section and aluminium window bays with a sill and
// a header, skirting along the floor and a soft contact shadow on the floor in front of it
function WallRun({ axis, fixed, from, to, height, solids }: WallRunProps) {
  const segments = segmentsFor(from, to, solids);
  const shadowA = axis === "x" ? project(from, fixed + THICKNESS, 0.02) : project(fixed + THICKNESS, from, 0.02);
  const shadowB = axis === "x" ? project(to, fixed + THICKNESS, 0.02) : project(fixed + THICKNESS, to, 0.02);
  const fp = box(axis, fixed, from, to);
  return (
    <g>
      {segments.map((seg, i) => {
        const b = box(axis, fixed, seg.from, seg.to);
        if (seg.kind !== "window") {
          const feature = seg.kind === "feature";
          return (
            <IsoBox key={i} {...b} z={0} h={height} color={feature ? FEATURE : PLASTER} topFactor={1.05} rightFactor={0.98} leftFactor={0.86} strokeWidth={0.4}
              fillRight={feature ? "url(#wall-feature)" : "url(#wall-plaster)"} fillLeft={feature ? undefined : "url(#wall-plaster-shade)"} />
          );
        }
        return (
          <g key={i}>
            <IsoBox {...b} z={0} h={SILL_Z} color={PLASTER} topFactor={1.05} rightFactor={0.98} leftFactor={0.86} strokeWidth={0.4} fillRight="url(#wall-plaster)" fillLeft="url(#wall-plaster-shade)" />
            <IsoBox {...b} z={SILL_Z} h={0.025} color="#c9b49a" strokeWidth={0.4} />
            <IsoBox {...b} z={SILL_Z + 0.025} h={HEAD_Z - SILL_Z - 0.025} color="#a9d2df" topFactor={1.2} rightFactor={1.05} leftFactor={0.95} opacity={0.32} stroke="none" />
            <IsoBox {...b} z={HEAD_Z} h={height - HEAD_Z} color={PLASTER} topFactor={1.05} rightFactor={0.98} leftFactor={0.86} strokeWidth={0.4} />
            <Mullions axis={axis} fixed={fixed} from={seg.from} to={seg.to} />
          </g>
        );
      })}
      {/* skirting board along the floor line */}
      <IsoBox x={fp.x} y={fp.y} z={0} w={axis === "x" ? fp.w : THICKNESS + 0.012} d={axis === "x" ? THICKNESS + 0.012 : fp.d} h={0.06} color={SKIRTING} strokeWidth={0.3} />
      {/* lit top edge of the skirting and the wall cap (coping) catching the ceiling light */}
      <path d={edgeLine(axis, fixed + THICKNESS + 0.012, from, to, 0.06) + edgeLine(axis, fixed + THICKNESS, from, to, height)} stroke="#fff8ec" strokeWidth={0.7} opacity={0.55} fill="none" />
      <line x1={shadowA.x} y1={shadowA.y} x2={shadowB.x} y2={shadowB.y} stroke="rgba(29,27,38,0.16)" strokeWidth={8} />
    </g>
  );
}

// a line along a wall run's room-facing plane at height z
function edgeLine(axis: "x" | "y", face: number, from: number, to: number, z: number): string {
  const a = axis === "x" ? project(from, face, z) : project(face, from, z);
  const b = axis === "x" ? project(to, face, z) : project(face, to, z);
  return `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
}

// back-wall layout: the data centre and the war-room wall are solid (screens hang on the feature
// paint), the rest of the facade is glazed. Exported for the lighting/minimap code that may care.
export const BACK_WALL_SOLIDS: Array<[number, number, "plaster" | "feature"]> = [
  [-0.6, 9.2, "plaster"],
  [10.3, 20.0, "feature"],
];
export const SIDE_WALL_SOLIDS: Array<[number, number, "plaster" | "feature"]> = [
  [-0.6, 4.3, "plaster"],
  [9.0, 10.9, "plaster"],
];
// the fire exit door on the back wall, between the vault and the war room
export const EXIT_DOOR = { from: 8.15, to: 8.85 };

// PERIMETER BACK WALLS (≈3.7 m) WITH WINDOW BAYS, A FIRE EXIT, SAFETY GEAR, ART AND A SHELF
// night is handled by the ambient light overlay, not by re-tinting the glazing here
function PerimeterWalls({ minX, minY, maxX, maxY, height = WALL_HEIGHT }: PerimeterWallsProps) {
  const wallFront = minY + THICKNESS;
  const sideFront = minX + THICKNESS;
  return (
    <g>
      <WallRun axis="x" fixed={minY} from={minX} to={maxX} height={height} solids={BACK_WALL_SOLIDS} />
      <WallRun axis="y" fixed={minX} from={minY} to={maxY} height={height} solids={SIDE_WALL_SOLIDS} />

      {/* the corner where the two runs meet: a plaster pilaster with its own cap, so the junction
          reads as built rather than two boxes overlapping */}
      <IsoBox x={minX} y={minY} z={0} w={THICKNESS + 0.1} d={THICKNESS + 0.1} h={height + 0.02} color={PLASTER} topFactor={1.08} fillRight="url(#wall-plaster)" fillLeft="url(#wall-plaster-shade)" strokeWidth={0.4} />
      <WallPlaques wallFront={wallFront} />

      <ExitDoor from={EXIT_DOOR.from} to={EXIT_DOOR.to} wallFront={wallFront} />
      <SafetyStation x={minX + 2.8} wallFront={wallFront} />
      <FirstAidCabinet x={minX + 3.3} wallFront={wallFront} />
      <ExitSign x={EXIT_DOOR.from + 0.19} wallFront={wallFront} />

      {/* wall art and a floating shelf on the solid pier of the side wall, by the boardroom */}
      <g pointerEvents="none">
        <SideShelf x={sideFront} y={9.25} />
        <IsoFaceDecal x={sideFront} y={10.75} z={1.45} axis="y">
          <rect x={0} y={0} width={30} height={20} fill="#3a2f28" />
          <rect x={1.5} y={1.5} width={27} height={17} fill="#f6f1e7" />
          <circle cx={11} cy={10} r={5} fill="#d4a23c" />
          <path d="M3 17L12 9L18 14L22 11L27 17Z" fill="#3f7f7a" />
        </IsoFaceDecal>
        {/* a print and a team photo grid on the plaster beside the vault */}
        <IsoFaceDecal x={minX + 0.7} y={wallFront} z={1.55} axis="x">
          <rect x={0} y={0} width={22} height={28} fill="#3a2f28" />
          <rect x={1.5} y={1.5} width={19} height={25} fill="#2f3a4a" />
          <path d="M5 20l5 -9 4 6 3 -4 3 7z" fill="#d4a23c" />
          <circle cx={15} cy={7} r={2.5} fill="#f6f1e7" />
        </IsoFaceDecal>
      </g>
    </g>
  );
}

// WAYFINDING ON THE PERIMETER: the data centre plaque on the vault's plaster wall and a brass
// executive plaque on the window header band of the director's suite
function WallPlaques({ wallFront }: { wallFront: number }) {
  const t = useInteriorStrings();
  return (
    <g pointerEvents="none" data-testid="wall-plaques">
      <WayfindingPlaque x={5.3} y={wallFront + 0.002} z={1.78} text={t.plaqueDataCenter} accent="#38bdf8" />
      <WayfindingPlaque x={24.6} y={wallFront + 0.002} z={2.02} text={t.plaqueExecutive} plate="#3a2a1e" ink="#e8c98a" accent="#b8873a" />
    </g>
  );
}

// a floating oak shelf on the side wall with books, a plant and a trophy
function SideShelf({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <IsoBox x={x} y={y} z={1.0} w={0.18} d={1.2} h={0.025} fillTop="url(#mat-oak)" color="#b5845a" />
      <IsoBox x={x + 0.02} y={y + 0.1} z={1.025} w={0.13} d={0.4} h={0.14} fillLeft="url(#mat-books)" color="#7c4a2c" />
      <IsoBox x={x + 0.03} y={y + 0.62} z={1.025} w={0.12} d={0.12} h={0.09} color="#e9e2d6" />
      <ellipse cx={project(x + 0.09, y + 0.68, 1.15).x} cy={project(x + 0.09, y + 0.68, 1.15).y} rx={5} ry={3.4} fill="#4f9a55" />
      <IsoBox x={x + 0.05} y={y + 0.95} z={1.025} w={0.07} d={0.07} h={0.11} color="#d4a23c" />
    </g>
  );
}

// FIRE EXIT DOOR on the back wall: an oak leaf in a steel frame, a push bar and a kick plate
function ExitDoor({ from, to, wallFront }: { from: number; to: number; wallFront: number }) {
  const w = to - from;
  return (
    <g pointerEvents="none" data-testid="wall-exit-door">
      <IsoBox x={from - 0.05} y={wallFront - 0.01} z={0} w={w + 0.1} d={0.03} h={DOOR_HEIGHT_Z + 0.05} color="#5b636e" strokeWidth={0.4} />
      <IsoBox x={from} y={wallFront} z={0} w={w} d={0.025} h={DOOR_HEIGHT_Z} fillRight="url(#mat-oak)" color="#b5845a" strokeWidth={0.4} />
      <IsoFaceDecal x={from} y={wallFront + 0.025} z={DOOR_HEIGHT_Z} axis="x">
        <rect x={2} y={28} width={w * 32 - 4} height={2} fill="#b8c0c8" />
        <rect x={1} y={DOOR_HEIGHT_Z * 56 - 8} width={w * 32 - 2} height={6} fill="#b8c0c8" opacity={0.7} />
        <rect x={w * 32 - 8} y={6} width={5} height={8} fill="#f6f1e7" opacity={0.85} />
      </IsoFaceDecal>
    </g>
  );
}

// all wall gear hangs on the x-axis wall's room-facing plane (y = minY + THICKNESS)

// FIRE EXTINGUISHER ON A WALL BRACKET, WITH ITS RED LOCATOR SIGN ABOVE, A HOSE AND A GREEN GAUGE
function SafetyStation({ x, wallFront }: { x: number; wallFront: number }) {
  return (
    <g data-testid="wall-extinguisher" shapeRendering="crispEdges" pointerEvents="none">
      <IsoBox x={x - 0.01} y={wallFront} z={0.3} w={0.12} d={0.008} h={0.32} color="#8a949e" strokeWidth={0.3} />
      <IsoBox x={x} y={wallFront} z={0.32} w={0.1} d={0.08} h={0.26} color="#c0453a" strokeWidth={0.4} highlightTop />
      <IsoBox x={x + 0.03} y={wallFront + 0.02} z={0.58} w={0.04} d={0.04} h={0.05} color="#2f3540" strokeWidth={0.3} />
      <IsoBox x={x + 0.035} y={wallFront + 0.08} z={0.5} w={0.03} d={0.004} h={0.03} color="#7ccf8a" strokeWidth={0.2} />
      <IsoBox x={x + 0.1} y={wallFront + 0.03} z={0.35} w={0.016} d={0.016} h={0.24} color="#2f3540" stroke="none" strokeWidth={0} />
      <IsoBox x={x - 0.01} y={wallFront} z={0.72} w={0.12} d={0.006} h={0.14} color="#c0453a" strokeWidth={0.3} />
      <IsoFaceDecal x={x - 0.01} y={wallFront + 0.006} z={0.86} axis="x">
        <rect x={1.5} y={2} width={1} height={1} fill="#fef2f2" />
        <rect x={1.5} y={3} width={1} height={3.5} fill="#fef2f2" />
        <rect x={0.5} y={2} width={1} height={0.5} fill="#fef2f2" />
      </IsoFaceDecal>
    </g>
  );
}

// WHITE FIRST-AID CABINET WITH A GREEN CROSS
function FirstAidCabinet({ x, wallFront }: { x: number; wallFront: number }) {
  return (
    <g data-testid="wall-first-aid" shapeRendering="crispEdges" pointerEvents="none">
      <IsoBox x={x} y={wallFront} z={0.6} w={0.2} d={0.05} h={0.2} color="#f6f1e7" strokeWidth={0.4} highlightTop />
      <IsoFaceDecal x={x} y={wallFront + 0.05} z={0.8} axis="x">
        <rect x={2.5} y={3} width={1.5} height={5} fill="#3f9a5a" />
        <rect x={1} y={4.75} width={4.5} height={1.5} fill="#3f9a5a" />
      </IsoFaceDecal>
    </g>
  );
}

// EMERGENCY EXIT SIGN over the fire door: green lightbox with a running figure heading for a door
function ExitSign({ x, wallFront }: { x: number; wallFront: number }) {
  return (
    <g data-testid="wall-exit-sign" shapeRendering="crispEdges" pointerEvents="none">
      <IsoBox x={x} y={wallFront} z={DOOR_HEIGHT_Z + 0.12} w={0.32} d={0.04} h={0.12} color="#2f8a5a" strokeWidth={0.4} highlightTop />
      <IsoFaceDecal x={x} y={wallFront + 0.04} z={DOOR_HEIGHT_Z + 0.24} axis="x">
        <rect x={7} y={1.2} width={2.5} height={4.5} fill="none" stroke="#ecfdf5" strokeWidth={0.5} />
        <rect x={3} y={1.2} width={1} height={1} fill="#ecfdf5" />
        <rect x={2.5} y={2.2} width={1.5} height={2} fill="#ecfdf5" />
        <rect x={1.5} y={4.2} width={1} height={1.3} fill="#ecfdf5" />
        <rect x={4} y={4.2} width={1} height={1.3} fill="#ecfdf5" />
        <rect x={5} y={3} width={1.5} height={0.5} fill="#ecfdf5" />
      </IsoFaceDecal>
    </g>
  );
}

export default memo(PerimeterWalls);
