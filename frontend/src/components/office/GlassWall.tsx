import { memo } from "react";
import IsoBox, { Slab } from "./IsoBox";
import { project } from "./isoMath";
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
      <path d={`M${band0.x},${band0.y}L${band1.x},${band1.y}L${band2.x},${band2.y}L${band3.x},${band3.y}Z`} fill="#f6f8f9" opacity={0.45} />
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
function GlassWall({ axis, fixed, from, to, height = 0.95, doorFrom, doorTo, doorLeaf = false }: GlassWallProps) {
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
