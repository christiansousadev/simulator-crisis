import { memo } from "react";
import IsoBox, { Slab } from "./IsoBox";
import { project } from "./isoMath";
import { WayfindingPlaque } from "./OfficeProps";
import { DOOR_HEIGHT_Z, EAST_WING_X, FLOOR } from "./officeGeometry";

interface GlassWallProps {
  axis: "x" | "y";
  fixed: number;
  from: number;
  to: number;
  height?: number;
  doorFrom?: number;
  doorTo?: number;
  /** draw a glazed door leaf standing ajar in the doorway */
  doorLeaf?: boolean;
  /** wayfinding plaque over the door header (already translated text) */
  sign?: { text: string; accent?: string };
}

const FRAME_COLOR = "#8a949e";
const THICKNESS = 0.04;
const POST = 0.05;

function spanBox(axis: "x" | "y", fixed: number, from: number, to: number, t: number) {
  return axis === "x" ? { x: from, y: fixed, w: to - from, d: t } : { x: fixed, y: from, w: t, d: to - from };
}

function at(axis: "x" | "y", fixed: number, along: number, z: number) {
  return axis === "x" ? project(along, fixed + THICKNESS, z) : project(fixed + THICKNESS, along, z);
}

// TWO DIAGONAL REFLECTION STREAKS PER PANE RUN (one path): a wide soft one and a thin one beside it,
// leaning the same way on every partition so the glass reads as one material across the office
function sheen(axis: "x" | "y", fixed: number, a: number, b: number, height: number): string {
  const len = b - a;
  let d = "";
  const panes = Math.max(1, Math.round(len / 1.2));
  for (let i = 0; i < panes; i++) {
    const p0 = a + (len * i) / panes;
    const pw = len / panes;
    for (const [s0, w] of [[0.18, 0.22], [0.48, 0.07]] as const) {
      const lo = p0 + pw * s0;
      const q1 = at(axis, fixed, lo + pw * 0.18, height - 0.04);
      const q2 = at(axis, fixed, lo + pw * (0.18 + w), height - 0.04);
      const q3 = at(axis, fixed, lo + pw * w, 0.08);
      const q4 = at(axis, fixed, lo, 0.08);
      d += `M${q1.x.toFixed(1)},${q1.y.toFixed(1)}L${q2.x.toFixed(1)},${q2.y.toFixed(1)}L${q3.x.toFixed(1)},${q3.y.toFixed(1)}L${q4.x.toFixed(1)},${q4.y.toFixed(1)}Z`;
    }
  }
  return d;
}

// ONE GLAZED SPAN: tinted glass, a frosted privacy band at eye level, a top rail and posts
function GlassSpan({ axis, fixed, a, b, height }: { axis: "x" | "y"; fixed: number; a: number; b: number; height: number }) {
  const fp = spanBox(axis, fixed, a, b, THICKNESS);
  const posts: number[] = [];
  const n = Math.max(1, Math.round((b - a) / 1.2));
  for (let i = 0; i <= n; i++) posts.push(a + ((b - a) * i) / n);
  const band0 = at(axis, fixed, a, 0.5);
  const band1 = at(axis, fixed, b, 0.5);
  const band2 = at(axis, fixed, b, 0.56);
  const band3 = at(axis, fixed, a, 0.56);
  return (
    <g>
      <IsoBox {...fp} z={0} h={height} fillLeft="url(#mat-glass)" fillRight="url(#mat-glass)" fillTop="#cfe6ee" stroke="rgba(58,64,74,0.35)" strokeWidth={0.4} />
      <path d={`M${band0.x},${band0.y}L${band1.x},${band1.y}L${band2.x},${band2.y}L${band3.x},${band3.y}Z`} fill="url(#mat-frost)" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={0.4} />
      <path d={sheen(axis, fixed, a, b, height)} fill="url(#glass-sheen)" />
      {posts.map((p, i) => {
        const pb = spanBox(axis, fixed, p - POST / 2, p + POST / 2, POST);
        return <Slab key={i} x={pb.x - (axis === "y" ? 0.005 : 0)} y={pb.y - (axis === "x" ? 0.005 : 0)} z={0} w={pb.w} d={pb.d} h={height} color={FRAME_COLOR} strokeWidth={0.3} />;
      })}
      <Slab {...spanBox(axis, fixed - 0.005, a, b, POST)} z={height} h={0.03} color={FRAME_COLOR} strokeWidth={0.3} />
      <Slab {...spanBox(axis, fixed - 0.005, a, b, POST)} z={0} h={0.03} color="#5b636e" strokeWidth={0.3} />
    </g>
  );
}

// GLASS PARTITION WALL WITH ALUMINIUM POSTS, OPTIONALLY SPLIT BY A DOORWAY GAP (with a door frame
// across the top of the gap and, optionally, a glazed leaf standing open against the wall)
function GlassWall({ axis, fixed, from, to, height = 0.95, doorFrom, doorTo, doorLeaf = false, sign }: GlassWallProps) {
  const hasDoor = doorFrom !== undefined && doorTo !== undefined;
  const spans: [number, number][] = hasDoor ? [[from, doorFrom], [doorTo, to]] : [[from, to]];
  const headerZ = Math.max(height, DOOR_HEIGHT_Z);
  return (
    <g pointerEvents="none">
      {spans.map(([a, b], i) => (b > a ? <GlassSpan key={i} axis={axis} fixed={fixed} a={a} b={b} height={height} /> : null))}
      {hasDoor && (
        <>
          {[doorFrom, doorTo].map((p, i) => {
            const pb = spanBox(axis, fixed, p - POST / 2, p + POST / 2, POST);
            return <Slab key={i} x={pb.x} y={pb.y} z={0} w={pb.w} d={pb.d} h={headerZ} color={FRAME_COLOR} strokeWidth={0.3} />;
          })}
          <Slab {...spanBox(axis, fixed - 0.005, doorFrom, doorTo, POST)} z={headerZ} h={0.04} color={FRAME_COLOR} strokeWidth={0.3} />
          <path d={doorDetail(axis, fixed, doorFrom, doorTo)} stroke="#d7dde2" strokeWidth={1.1} strokeLinecap="round" fill="none" />
          {sign && (
            <WayfindingPlaque
              x={axis === "x" ? doorFrom + 0.05 : fixed + THICKNESS + 0.01}
              y={axis === "x" ? fixed + THICKNESS + 0.01 : doorTo - 0.05}
              z={headerZ + 0.17}
              axis={axis}
              text={sign.text}
              accent={sign.accent}
              size={3.4}
            />
          )}
          {doorLeaf && (
            // the leaf swung fully open, parked flat along the wall beside the gap (+along side)
            <IsoBox
              {...spanBox(axis, fixed + THICKNESS + 0.01, doorTo + 0.03, doorTo + 0.03 + (doorTo - doorFrom) * 0.92, 0.025)}
              z={0.01}
              h={DOOR_HEIGHT_Z - 0.02}
              fillLeft="url(#mat-glass)"
              fillRight="url(#mat-glass)"
              fillTop="#cfe6ee"
              stroke={FRAME_COLOR}
              strokeWidth={0.8}
            />
          )}
        </>
      )}
    </g>
  );
}

// door hardware as one path: a vertical pull bar beside each jamb and the threshold line on the floor
function doorDetail(axis: "x" | "y", fixed: number, from: number, to: number): string {
  let d = "";
  for (const p of [from + 0.07, to - 0.07]) {
    const top = at(axis, fixed + 0.02, p, 0.62);
    const bot = at(axis, fixed + 0.02, p, 0.38);
    d += `M${top.x.toFixed(1)},${top.y.toFixed(1)}L${bot.x.toFixed(1)},${bot.y.toFixed(1)}`;
  }
  const t0 = at(axis, fixed - 0.02, from, 0.004);
  const t1 = at(axis, fixed - 0.02, to, 0.004);
  return `${d}M${t0.x.toFixed(1)},${t0.y.toFixed(1)}L${t1.x.toFixed(1)},${t1.y.toFixed(1)}`;
}

export default memo(GlassWall);

// the doorway through the east-wing partition: the main hallway (y ≈ 8.4) continues into the wing
export const EAST_WING_DOOR = { from: 7.85, to: 8.95 };

// GLASS PARTITION AT x = EAST_WING_X between the open floor and the east wing (executive suite, NOC,
// cafe), door-height glazing with a doorway on the main hallway. Mount it before the east-wing rooms.
export const EastWingPartition = memo(function EastWingPartition() {
  return (
    <g data-testid="east-wing-partition">
      <GlassWall axis="y" fixed={EAST_WING_X - 0.02} from={FLOOR.minY + 0.06} to={FLOOR.maxY} height={DOOR_HEIGHT_Z} doorFrom={EAST_WING_DOOR.from} doorTo={EAST_WING_DOOR.to} />
    </g>
  );
});
