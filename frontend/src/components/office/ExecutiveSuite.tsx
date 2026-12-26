import { memo } from "react";
import { useGameStore } from "../../store/useGameStore";
import IsoBox, { IsoCylinder, Slab, facePoints, quadPoints } from "./IsoBox";
import { project } from "./isoMath";
import { useLightScope } from "./lightingBus";
import { GridFloor } from "./FloorDecals";
import { Armchair, Bookshelf, Credenza, FABRIC, METAL, NightGlow, OfficePlant, Rug, Sofa, WallArt, useRichInterior } from "./OfficeProps";
import { DESK_TOP_Z, EAST_WING_X, EXECUTIVE_ORIGIN, EXECUTIVE_SIZE, FLOOR, SEAT_Z } from "./officeGeometry";

// where everything in the suite stands (absolute grid units). officeGeometry.walkBlockers mirrors
// the footprints, so keep the two in step.
const O = EXECUTIVE_ORIGIN;
export const EXEC_LAYOUT = {
  desk: { x: O.x + 2.1, y: O.y + 0.75, w: 1.5, d: 0.68 },
  credenza: { x: O.x + 1.8, y: FLOOR.minY + 0.08, len: 2.2 },
  shelves: { x: EAST_WING_X + 0.06, y: O.y + 0.1, len: 1.9 },
  trophies: { x: EAST_WING_X + 0.06, y: O.y + 2.2, len: 0.9 },
  lounge: { x: O.x + 3.1, y: O.y + 2.4 },
};
// the wing's floor runs from the partition to the edge of the diorama
export const EAST_WING_FLOOR = { x0: EAST_WING_X, x1: FLOOR.maxX };

const T = DESK_TOP_Z;
const LEATHER = "#6e3b26";

// TROPHY CABINET: a glass-fronted walnut case whose shelves fill up with awards as the company grows
function TrophyCabinet({ x, y, len, awards }: { x: number; y: number; len: number; awards: number }) {
  const D = 0.28;
  const H = 1.0;
  const items = Array.from({ length: awards }, (_, i) => ({ shelf: Math.floor(i / 3), slot: i % 3, kind: i % 3 }));
  return (
    <g>
      <IsoBox x={x} y={y} z={0} w={D} d={len} h={H} fillTop="#7a4c32" fillLeft="url(#mat-walnut)" fillRight="#5a3826" stroke="rgba(29,27,38,0.55)" />
      <polygon points={facePoints("y", x + D, y + 0.05, len - 0.1, 0.06, H - 0.12)} fill="#2a1d16" />
      {[0.38, 0.68].map((z) => (
        <polygon key={z} points={facePoints("y", x + D + 0.001, y + 0.05, len - 0.1, z, 0.015)} fill="#c99a6b" />
      ))}
      {items.map((it, i) => {
        const yy = y + 0.17 + it.slot * ((len - 0.3) / 2);
        const z = 0.08 + it.shelf * 0.3;
        if (it.kind === 0) {
          // gold cup
          const c = project(x + D * 0.55, yy, z + 0.13);
          return (
            <g key={i}>
              <Slab x={x + D * 0.4} y={yy - 0.03} z={z} w={0.08} d={0.06} h={0.04} color="#3a2f28" stroke="none" />
              <path d={`M${c.x - 3},${c.y - 2} q0,5 3,5 q3,0 3,-5 Z`} fill="#e0b13a" stroke="#9a7420" strokeWidth={0.4} />
            </g>
          );
        }
        if (it.kind === 1) {
          // glass obelisk
          return <Slab key={i} x={x + D * 0.45} y={yy - 0.02} z={z} w={0.05} d={0.04} h={0.17} color="#bfe3ec" stroke="rgba(29,27,38,0.3)" />;
        }
        // framed certificate leaning on the back
        return <Slab key={i} x={x + 0.04} y={yy - 0.07} z={z} w={0.02} d={0.14} h={0.11} color="#3a2f28" left="#f6f1e7" />;
      })}
      <polygon points={facePoints("y", x + D + 0.004, y + 0.04, len - 0.08, 0.05, H - 0.1)} fill="url(#mat-glass)" opacity={0.7} />
    </g>
  );
}

// EXECUTIVE DESK: a walnut slab with a leather inlay, a modesty panel toward the visitors, a monitor,
// a banker's lamp, a closed laptop, a pen pot and a nameplate
function ExecutiveDesk({ x, y, w, d }: { x: number; y: number; w: number; d: number }) {
  const lamp = project(x + 0.2, y + 0.2, T + 0.16);
  const pen = project(x + 1.28, y + 0.55, T + 0.01);
  return (
    <g>
      {/* two solid side panels and a front modesty panel facing the visitors (+y) */}
      <IsoBox x={x + 0.03} y={y + 0.05} z={0} w={0.06} d={d - 0.1} h={T - 0.03} color="#5a3826" />
      <IsoBox x={x + 0.12} y={y + d - 0.12} z={0.12} w={w - 0.24} d={0.04} h={T - 0.15} fillRight="url(#mat-walnut)" color="#6e4630" />
      <IsoBox x={x + w - 0.09} y={y + 0.05} z={0} w={0.06} d={d - 0.1} h={T - 0.03} color="#5a3826" />
      <IsoBox x={x} y={y} z={T - 0.035} w={w} d={d} h={0.035} fillTop="url(#mat-walnut)" color="#6e4630" chamfer />
      <polygon points={quadPoints(x + 0.45, y + 0.12, T + 0.001, 0.6, 0.3)} fill="#3a2f28" opacity={0.8} stroke="#b8873a" strokeWidth={0.4} />
      {/* brass edge banding along the two lit edges of the top */}
      <polyline points={`${pp(x + 0.02, y + d, T - 0.004)} ${pp(x + w, y + d, T - 0.004)} ${pp(x + w, y + 0.02, T - 0.004)}`} stroke="#d9b066" strokeWidth={0.6} fill="none" opacity={0.85} />
      {/* monitor turned toward the director's chair (screen faces -y, the back faces the room) */}
      <Slab x={x + 0.62} y={y + 0.34} z={T} w={0.04} d={0.04} h={0.1} color={METAL.graphite} stroke="none" />
      <IsoBox x={x + 0.45} y={y + 0.36} z={T + 0.08} w={0.42} d={0.03} h={0.2} color="#2b3038" chamfer />
      {/* banker's lamp with a green shade */}
      <Slab x={x + 0.18} y={y + 0.18} z={T} w={0.04} d={0.04} h={0.12} color="#b8873a" stroke="none" />
      <path d={`M${lamp.x - 5},${lamp.y + 2} L${lamp.x - 3},${lamp.y - 1.5} L${lamp.x + 3},${lamp.y - 1.5} L${lamp.x + 5},${lamp.y + 2} Z`} fill="#2f6a4a" stroke="rgba(29,27,38,0.5)" strokeWidth={0.4} />
      <Slab x={x + 1.05} y={y + 0.22} z={T} w={0.26} d={0.18} h={0.015} color={METAL.alu} />
      {/* leather document tray with a signed memo and a fountain pen beside it */}
      <Slab x={x + 0.98} y={y + 0.44} z={T} w={0.2} d={0.15} h={0.02} color="#4a2c1c" top="#f6f1e7" />
      <line x1={pen.x - 3} y1={pen.y + 1.5} x2={pen.x + 3} y2={pen.y - 1.5} stroke="#1d1b26" strokeWidth={0.9} strokeLinecap="round" />
      <IsoCylinder x={x + 1.32} y={y + 0.5} z={T} r={0.03} h={0.07} color="#2f3a4a" />
      {/* nameplate on the visitor side */}
      <Slab x={x + 0.6} y={y + d - 0.1} z={T} w={0.26} d={0.04} h={0.035} color="#3a2f28" right="#d4a23c" />
    </g>
  );
}

function pp(x: number, y: number, z: number) {
  const q = project(x, y, z);
  return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
}

// ARC FLOOR LAMP: a marble foot, a brushed brass arc and a drum shade over the reading corner
function ArcLamp({ x, y, reachX, reachY }: { x: number; y: number; reachX: number; reachY: number }) {
  const foot = project(x, y, 0.02);
  const top = project(x, y, 1.2);
  const head = project(x + reachX, y + reachY, 1.02);
  return (
    <g>
      <ellipse cx={foot.x} cy={foot.y} rx={5} ry={2.5} fill="#e9e2d6" stroke="rgba(29,27,38,0.45)" strokeWidth={0.5} />
      <path d={`M${foot.x},${foot.y - 1}L${top.x},${top.y + 6}Q${top.x},${top.y - 4} ${head.x},${head.y - 2}`} stroke="#c9a25a" strokeWidth={1.1} fill="none" />
      <path d={`M${head.x - 5},${head.y + 4}L${head.x - 3.5},${head.y - 2}L${head.x + 3.5},${head.y - 2}L${head.x + 5},${head.y + 4}Z`} fill="#efe3c6" stroke="rgba(29,27,38,0.45)" strokeWidth={0.4} />
    </g>
  );
}

// DIRECTOR'S HIGH-BACK LEATHER CHAIR behind the desk, facing the room (back on the window side)
function DirectorChair({ cx, cy }: { cx: number; cy: number }) {
  const hub = project(cx, cy, 0.05);
  const legs = [0, 72, 144, 216, 288].map((deg) => {
    const a = ((deg + 18) * Math.PI) / 180;
    return project(cx + Math.cos(a) * 0.22, cy + Math.sin(a) * 0.22, 0.025);
  });
  return (
    <g>
      <path d={legs.map((l) => `M${hub.x},${hub.y}L${l.x},${l.y}`).join("")} stroke="#2b3038" strokeWidth={2} strokeLinecap="round" />
      <IsoBox x={cx - 0.19} y={cy - 0.26} z={SEAT_Z + 0.02} w={0.38} d={0.09} h={0.56} color={LEATHER} fillRight="url(#mat-tufted)" chamfer />
      <Slab x={cx - 0.02} y={cy - 0.02} z={0.05} w={0.04} d={0.04} h={SEAT_Z - 0.08} color={METAL.alu} stroke="none" />
      <IsoBox x={cx - 0.2} y={cy - 0.17} z={SEAT_Z - 0.06} w={0.4} d={0.36} h={0.08} color={LEATHER} chamfer />
      <IsoBox x={cx - 0.24} y={cy - 0.15} z={SEAT_Z + 0.02} w={0.05} d={0.3} h={0.14} color={LEATHER} chamfer />
      <IsoBox x={cx + 0.19} y={cy - 0.15} z={SEAT_Z + 0.02} w={0.05} d={0.3} h={0.14} color={LEATHER} chamfer />
    </g>
  );
}

// EXECUTIVE SUITE (director's office) in the north of the east wing: carpet, a walnut desk with a
// high-back leather chair, two visitor chairs, a credenza under the windows with a lamp and awards,
// floor-to-ceiling bookshelves, a trophy cabinet that fills up as the company grows, and a leather
// sofa corner on a rug with art on the wall. Static apart from the awards count.
function ExecutiveSuite() {
  const scope = useLightScope();
  const rich = useRichInterior();
  // awards: one per bought upgrade plus one per two hires, capped to what the cabinet holds
  const awards = useGameStore((s) => Math.min(6, 1 + s.telemetry.purchased_upgrades.length + Math.floor(s.telemetry.engineers.length / 2)));
  const L = EXEC_LAYOUT;
  const roomY1 = O.y + EXECUTIVE_SIZE.depth + 0.3;
  return (
    <g ref={scope} pointerEvents="none" data-testid="executive-suite" data-awards={awards}>
      {/* wide walnut planks across the suite (one patterned rect), a lozenge rug under the desk */}
      <GridFloor x={EAST_WING_FLOOR.x0 + 0.04} y={FLOOR.minY + 0.06} w={EAST_WING_FLOOR.x1 - EAST_WING_FLOOR.x0 - 0.04} d={roomY1 - FLOOR.minY - 0.06} fill="url(#fl-walnut)" />
      <Rug x={O.x + 1.6} y={O.y + 0.35} w={2.6} d={2.0} field="url(#mat-rug-exec)" border="#b8873a" />
      {/* warm daylight pools from the lamps: the suite always reads a touch warmer than the floor */}
      <ellipse cx={project(L.desk.x + 0.4, L.desk.y + 0.5, 0.02).x} cy={project(L.desk.x + 0.4, L.desk.y + 0.5, 0.02).y} rx={70} ry={30} fill="url(#lightPool-warm)" opacity={0.22} />
      <ellipse cx={project(L.lounge.x + 0.3, L.lounge.y + 0.6, 0.02).x} cy={project(L.lounge.x + 0.3, L.lounge.y + 0.6, 0.02).y} rx={55} ry={24} fill="url(#lightPool-warm)" opacity={0.2} />
      <Rug x={L.lounge.x - 0.2} y={L.lounge.y - 0.15} w={2.5} d={1.75} field="#c8674a" border="#8a4b2a" />

      {/* art on the wall pier above the credenza, between the windows */}
      <WallArt x={L.credenza.x + 0.55} y={FLOOR.minY + 0.07} z={1.62} axis="x" w={34} h={22} motif={1} />
      <Credenza x={L.credenza.x} y={L.credenza.y} len={L.credenza.len} body="#5a3826" top="url(#mat-walnut)" />
      {/* on the credenza: a globe, a table lamp and a row of books */}
      <IsoCylinder x={L.credenza.x + 0.3} y={L.credenza.y + 0.15} z={0.415} r={0.03} h={0.06} color="#b8873a" />
      <circle cx={project(L.credenza.x + 0.3, L.credenza.y + 0.15, 0.56).x} cy={project(L.credenza.x + 0.3, L.credenza.y + 0.15, 0.56).y} r={5} fill="#3f7fbf" stroke="#b8873a" strokeWidth={0.8} />
      <IsoBox x={L.credenza.x + 1.0} y={L.credenza.y + 0.05} z={0.415} w={0.5} d={0.18} h={0.13} fillRight="url(#mat-books)" color="#7c4a2c" />
      {rich && (
        <g>
          {/* a crystal decanter and two tumblers on a walnut tray */}
          <polygon points={quadPoints(L.credenza.x + 1.45, L.credenza.y + 0.06, 0.417, 0.3, 0.18)} fill="#4a2c1c" />
          <IsoCylinder x={L.credenza.x + 1.52} y={L.credenza.y + 0.14} z={0.417} r={0.035} h={0.11} color="#d9eef2" side="rgba(200,150,80,0.75)" />
          <IsoCylinder x={L.credenza.x + 1.64} y={L.credenza.y + 0.18} z={0.417} r={0.022} h={0.04} color="#e8f4f6" gloss={false} />
        </g>
      )}
      <IsoCylinder x={L.credenza.x + 1.85} y={L.credenza.y + 0.15} z={0.415} r={0.05} h={0.16} color="#e9e2d6" />
      <ellipse cx={project(L.credenza.x + 1.85, L.credenza.y + 0.15, 0.62).x} cy={project(L.credenza.x + 1.85, L.credenza.y + 0.15, 0.62).y} rx={6} ry={3.5} fill="#f0d9a8" stroke="rgba(29,27,38,0.4)" strokeWidth={0.4} />

      {/* library wall along the glass partition */}
      <Bookshelf x={L.shelves.x} y={L.shelves.y} len={0.95} h={1.15} axis="y" wood="#6e4630" />
      <Bookshelf x={L.shelves.x} y={L.shelves.y + 0.95} len={0.95} h={1.15} axis="y" wood="#6e4630" />
      <TrophyCabinet x={L.trophies.x} y={L.trophies.y} len={L.trophies.len} awards={awards} />
      <OfficePlant x={EAST_WING_X + 0.1} y={O.y + 3.3} kind="fiddle" />

      {/* the director's desk */}
      <DirectorChair cx={L.desk.x + L.desk.w / 2} cy={L.desk.y - 0.18} />
      <ExecutiveDesk {...L.desk} />
      <NightGlow x={L.desk.x + 0.2} y={L.desk.y + 0.3} z={T} rx={22} ry={10} strength={0.45} />
      {/* two visitor chairs facing the desk */}
      <Armchair x={L.desk.x + 0.15} y={L.desk.y + L.desk.d + 0.3} fabric={FABRIC.ink} facing="-y" />
      <Armchair x={L.desk.x + 0.95} y={L.desk.y + L.desk.d + 0.3} fabric={FABRIC.ink} facing="-y" />

      {/* lounge corner: leather sofa, a low table and a reading chair */}
      <Sofa x={L.lounge.x} y={L.lounge.y} isExecutive />
      <IsoBox x={L.lounge.x + 0.55} y={L.lounge.y + 0.85} z={0} w={0.8} d={0.42} h={0.2} fillTop="url(#mat-walnut)" color="#6e4630" chamfer />
      <IsoCylinder x={L.lounge.x + 0.8} y={L.lounge.y + 1.05} z={0.2} r={0.06} h={0.05} color="#e9e2d6" />
      <Armchair x={L.lounge.x + 1.85} y={L.lounge.y + 0.95} leather facing="-x" />
      {rich && <ArcLamp x={L.lounge.x + 2.25} y={L.lounge.y + 0.2} reachX={-0.55} reachY={0.35} />}
      <OfficePlant x={O.x + 5.0} y={O.y + 1.2} kind="palm" />
    </g>
  );
}

export default memo(ExecutiveSuite);
