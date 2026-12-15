import { useEffect, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { hopDurationMs } from "./waypointGraph";
import { useRedAlert } from "../../hooks/useRedAlert";
import BoardroomMetricsDisplay from "./BoardroomMetricsDisplay";
import { ChairBackrest, ChairSeat } from "./EngineerDesk";
import { Credenza, GroundShadow, METAL, OfficePlant, useRichInterior } from "./OfficeProps";
import IsoBox, { IsoCylinder, Slab, quadPoints } from "./IsoBox";
import { project } from "./isoMath";
import { SEAT_Z, TABLE_TOP_Z, WALL_HEIGHT } from "./officeGeometry";
import IsoFaceDecal from "./IsoFaceDecal";
import OfficeWorker from "./OfficeWorker";

interface BoardRoomProps {
  originX: number;
  originY: number;
}

// conference table footprint (relative to the room origin) and the near-side seats
const TABLE = { x: 0.55, y: 0.62, w: 1.95, d: 0.62 };
const EXEC_SEATS = [0.95, 1.75];
const EXEC_SEAT_Y = 1.48;
const FAR_SEAT_Y = 0.34;
const LEATHER = "#7a4630";

// The aisle runs along the front of the boardroom table. The executive closest
// to the exit leads on the way out. The other leads on the return trip.
function Executive({ originX, originY, action, redAlert }: BoardRoomProps & { action: "point" | "stomp"; redAlert: boolean }) {
  const reduced = useReducedMotion();
  const pointer = action === "point";
  // seats on the near side of the table, facing it (and the display beyond it)
  const seat = { x: pointer ? EXEC_SEATS[0] : EXEC_SEATS[1], y: EXEC_SEAT_Y };
  const aisle = { x: pointer ? 2.45 : 2.76, y: pointer ? 2.0 : 1.9 };
  const tv = { x: pointer ? 2.8 : 3.45, y: pointer ? 0.88 : 0.82 };
  const [leg, setLeg] = useState(() => ({
    position: redAlert ? tv : seat,
    destination: redAlert ? "tv" : "seat",
    duration: 0,
    turning: false,
  }));
  const { destination, position } = leg;
  const settled = destination === "seat" || destination === "tv";
  const goal = redAlert ? "tv" : "seat";

  useEffect(() => {
    if (goal === destination) return;
    const target = { x: redAlert ? tv.x : seat.x, y: redAlert ? tv.y : seat.y };
    if (reduced) {
      setLeg({ position: target, destination: goal, duration: 0, turning: false });
      return;
    }
    const speed = redAlert ? 1.86 : 1.36;
    const pause = settled ? (pointer === redAlert ? 470 : 140) : leg.duration;
    const timer = setTimeout(() => {
      if (settled) {
        const bend = { x: aisle.x, y: aisle.y };
        setLeg({ position: bend, destination: "aisle", duration: hopDurationMs(position, bend, speed), turning: true });
      } else if (destination === "aisle") {
        setLeg({ position: target, destination: "approach-" + goal, duration: hopDurationMs(position, target, speed), turning: false });
      } else {
        // Finish the current leg if the alert changed on the way back.
        setLeg({ position, destination: destination.slice("approach-".length), duration: 0, turning: false });
      }
    }, pause);
    return () => clearTimeout(timer);
  }, [goal, redAlert, destination, reduced, leg.duration, position, pointer, settled, aisle.x, aisle.y, tv.x, tv.y, seat.x, seat.y]);

  return (
    <OfficeWorker
      actor="executive"
      x={originX + position.x}
      y={originY + position.y}
      z={destination === "seat" ? SEAT_Z : 0}
      shirtColor={pointer ? "#1f2937" : "#374151"}
      hairColor={pointer ? "#1c1917" : "#4a2e19"}
      role="executive"
      seated={destination === "seat"}
      heading={destination === "tv" || destination === "seat" ? "ne" : undefined}
      transitionMs={leg.duration || 210}
      transitionEasing={leg.turning ? "ease-in" : "ease-out"}
      mood={destination === "tv" && redAlert ? "panic" : "idle"}
      alarmed={redAlert}
      action={destination === "tv" && redAlert ? action : undefined}
    />
  );
}

function qp(x: number, y: number, z: number) {
  const q = project(x, y, z);
  return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
}

// rolling whiteboard geometry: the board box is 0.52 wide, 0.04 deep and 0.46 tall from z=0.04,
// so its viewer-facing plane sits at y + 0.04 and spans ~16.6 x 25.8 screen px
const WB_FRONT_Y = 1.55 + 0.04;
const WB_TOP_Z = 0.04 + 0.46;
const INK = "#1e3a5f";

// pixel C4 sketch in whiteboard-local px (u across, v down), every coordinate on a whole or half
// pixel so crispEdges lands it on the grid; sized to stay inside the 16px-wide board face
function C4Sketch({ x, y, z, redAlert }: { x: number; y: number; z: number; redAlert: boolean }) {
  const svcB = redAlert ? { fill: "#dc2626", stroke: "#f87171" } : { fill: "#059669", stroke: "#34d399" };
  return (
    <IsoFaceDecal x={x} y={y} z={z} axis="x" opacity={0.9}>
      {/* title scribble */}
      <rect x={1.5} y={1.5} width={6} height={0.75} fill={INK} opacity={0.6} />
      {/* api gateway */}
      <rect x={5} y={3.5} width={6} height={3} fill="#0284c7" stroke="#38bdf8" strokeWidth={0.5} />
      {/* fan-out connectors */}
      <rect x={7.75} y={6.5} width={0.5} height={2} fill={INK} />
      <rect x={3.5} y={8.5} width={9.5} height={0.5} fill={INK} />
      <rect x={3.5} y={8.5} width={0.5} height={1.5} fill={INK} />
      <rect x={12.5} y={8.5} width={0.5} height={1.5} fill={INK} />
      {/* two services */}
      <rect x={1.5} y={10} width={4.5} height={3} fill="#059669" stroke="#34d399" strokeWidth={0.5} />
      <rect x={10.5} y={10} width={4.5} height={3} fill={svcB.fill} stroke={svcB.stroke} strokeWidth={0.5} />
      {/* fan-in to the datastore */}
      <rect x={3.5} y={13} width={0.5} height={2} fill={INK} />
      <rect x={12.5} y={13} width={0.5} height={2} fill={INK} />
      <rect x={3.5} y={14.5} width={9.5} height={0.5} fill={INK} />
      <rect x={7.75} y={15} width={0.5} height={1} fill={INK} />
      {/* datastore cylinder: body plus a lighter lid band */}
      <rect x={5.5} y={16} width={5} height={4} fill="#d97706" stroke="#fbbf24" strokeWidth={0.5} />
      <rect x={5.5} y={16} width={5} height={1} fill="#fbbf24" />
      {/* incident marker over the failing service */}
      {redAlert && <rect className="animate-blink" x={14} y={8.5} width={1.5} height={1.5} fill="#ef4444" />}
    </IsoFaceDecal>
  );
}

// EXECUTIVE BOARDROOM WITH A LARGE CONFERENCE TABLE, LEATHER CHAIRS AND A LIVE METRICS TV
export default function BoardRoom({ originX, originY }: BoardRoomProps) {
  // on red alert the executives get up and stand at the metrics tv
  const redAlert = useRedAlert();
  const rich = useRichInterior();
  const tbl = { x: originX + TABLE.x, y: originY + TABLE.y };
  const lampA = project(tbl.x + 0.45, tbl.y + TABLE.d / 2, 1.18);
  const lampB = project(tbl.x + TABLE.w - 0.45, tbl.y + TABLE.d / 2, 1.18);
  const ceilA = project(tbl.x + 0.45, tbl.y + TABLE.d / 2, WALL_HEIGHT - 0.05);
  const ceilB = project(tbl.x + TABLE.w - 0.45, tbl.y + TABLE.d / 2, WALL_HEIGHT - 0.05);
  const pool = project(tbl.x + TABLE.w / 2, tbl.y + TABLE.d / 2, TABLE_TOP_Z + 0.002);
  return (
    <g>
      {/* rolling whiteboard: a white board on an aluminium frame and castor base */}
      <IsoBox x={originX + 0.13} y={originY + 1.5} z={0} w={0.56} d={0.14} h={0.03} color={METAL.aluDark} />
      <Slab x={originX + 0.14} y={originY + 1.55} z={0.03} w={0.03} d={0.03} h={0.5} color={METAL.alu} />
      <Slab x={originX + 0.65} y={originY + 1.55} z={0.03} w={0.03} d={0.03} h={0.5} color={METAL.alu} />
      <IsoBox x={originX + 0.15} y={originY + 1.55} z={0.04} w={0.52} d={0.04} h={0.46} color="#f4f2ee" fillRight="#fbfaf7" stroke="rgba(29,27,38,0.5)" strokeWidth={0.5} />
      <IsoBox x={originX + 0.15} y={originY + 1.59} z={0.04} w={0.52} d={0.03} h={0.015} color={METAL.alu} />

      {/* SRE C4 container diagram sketched on the whiteboard, laid flat on its front face: gateway on
          top, two services, a datastore underneath. On red alert the failing service is marked. */}
      <C4Sketch x={originX + 0.15} y={originY + WB_FRONT_Y} z={WB_TOP_Z} redAlert={redAlert} />

      {/* sideboard against the side wall with a lamp and a plant */}
      <Credenza x={originX - 0.94} y={originY + 2.0} len={1.4} axis="y" body="#3a404a" top="url(#mat-walnut)" />
      <IsoCylinder x={originX - 0.79} y={originY + 2.3} z={0.415} r={0.05} h={0.12} color="#d4a23c" />
      <ellipse cx={project(originX - 0.79, originY + 2.3, 0.62).x} cy={project(originX - 0.79, originY + 2.3, 0.62).y} rx={5} ry={3} fill="#f6f1e7" stroke="rgba(29,27,38,0.4)" strokeWidth={0.4} />
      <OfficePlant x={originX - 0.9} y={originY + 3.55} kind="fiddle" />

      {/* presentation display on a floor stand, angled to the table */}
      <Slab x={originX + 2.95} y={originY + 0.02} z={0} w={0.7} d={0.32} h={0.03} color={METAL.graphite} />
      <Slab x={originX + 3.24} y={originY + 0.1} z={0.03} w={0.06} d={0.05} h={0.62} color={METAL.graphite} />
      <IsoBox x={originX + 2.6} y={originY + 0.12} z={0.43} w={1.36} d={0.04} h={0.42} color="#1d1b26" />
      <BoardroomMetricsDisplay x={originX + 2.62} y={originY + 0.16} z={0.84} hasP1={redAlert} scale={0.54} />

      <GroundShadow x={originX + 1.5} y={originY + 0.95} rx={40} ry={16} />

      {/* far side of the table: empty leather chairs facing the room */}
      {[0.9, 1.6, 2.2].map((cx) => (
        <ChairSeat key={cx} cx={originX + cx} cy={originY + FAR_SEAT_Y} ergonomic={false} tone={LEATHER} facing="+y" />
      ))}
      <ChairSeat cx={originX + 0.3} cy={originY + 0.93} ergonomic={false} tone={LEATHER} facing="+y" />

      {/* conference table: walnut top at table height on two slab legs */}
      <Slab x={originX + TABLE.x + 0.25} y={originY + TABLE.y + 0.12} z={0} w={0.06} d={TABLE.d - 0.24} h={TABLE_TOP_Z - 0.03} color={METAL.graphite} />
      <Slab x={originX + TABLE.x + TABLE.w - 0.31} y={originY + TABLE.y + 0.12} z={0} w={0.06} d={TABLE.d - 0.24} h={TABLE_TOP_Z - 0.03} color={METAL.graphite} />
      <IsoBox x={originX + TABLE.x} y={originY + TABLE.y} z={TABLE_TOP_Z - 0.03} w={TABLE.w} d={TABLE.d} h={0.03} fillTop="url(#mat-walnut)" color="#6e4630" chamfer />
      <polygon points={quadPoints(originX + TABLE.x + 0.2, originY + TABLE.y + 0.27, TABLE_TOP_Z + 0.001, TABLE.w - 0.4, 0.08)} fill="#3a2f28" opacity={0.5} />
      {/* pale edge banding on the lit edges and the warm pool of the linear pendant on the walnut */}
      <polyline points={`${qp(tbl.x + 0.03, tbl.y + TABLE.d, TABLE_TOP_Z - 0.003)} ${qp(tbl.x + TABLE.w, tbl.y + TABLE.d, TABLE_TOP_Z - 0.003)} ${qp(tbl.x + TABLE.w, tbl.y + 0.03, TABLE_TOP_Z - 0.003)}`} stroke="#c9a27a" strokeWidth={0.6} fill="none" opacity={0.8} />
      <ellipse cx={pool.x} cy={pool.y} rx={34} ry={10} fill="url(#lightPool-warm)" opacity={0.35} />
      {/* speakerphone, notepads, glasses and a laptop on the table */}
      <IsoCylinder x={originX + TABLE.x + TABLE.w / 2} y={originY + TABLE.y + TABLE.d / 2} z={TABLE_TOP_Z} r={0.07} h={0.015} color="#2f3540" />
      {EXEC_SEATS.map((sx) => (
        <g key={sx}>
          <polygon points={quadPoints(originX + sx - 0.08, originY + TABLE.y + TABLE.d - 0.2, TABLE_TOP_Z + 0.002, 0.14, 0.11)} fill="#f6f3ec" stroke="rgba(29,27,38,0.3)" strokeWidth={0.4} />
          <IsoCylinder x={originX + sx + 0.14} y={originY + TABLE.y + TABLE.d - 0.12} z={TABLE_TOP_Z} r={0.025} h={0.05} color="#cfe6ee" opacity={0.85} gloss={false} />
        </g>
      ))}
      <Slab x={originX + 1.25} y={originY + TABLE.y + 0.08} z={TABLE_TOP_Z} w={0.24} d={0.16} h={0.01} color={METAL.alu} />
      {rich && <IsoCylinder x={tbl.x + 1.3} y={tbl.y + 0.42} z={TABLE_TOP_Z} r={0.035} h={0.11} color="#d9eef2" opacity={0.85} />}

      {/* near side: the executive chairs, drawn in two layers around the people sitting in them */}
      {EXEC_SEATS.map((cx) => (
        <ChairSeat key={cx} cx={originX + cx} cy={originY + EXEC_SEAT_Y} ergonomic tone={LEATHER} />
      ))}

      <Executive originX={originX} originY={originY} action="point" redAlert={redAlert} />
      <Executive originX={originX} originY={originY} action="stomp" redAlert={redAlert} />

      {EXEC_SEATS.map((cx) => (
        <ChairBackrest key={cx} cx={originX + cx} cy={originY + EXEC_SEAT_Y} ergonomic tone={LEATHER} />
      ))}

      {/* linear pendant over the table: two drop cords and a slim graphite bar */}
      <path d={`M${ceilA.x},${ceilA.y}L${lampA.x},${lampA.y}M${ceilB.x},${ceilB.y}L${lampB.x},${lampB.y}`} stroke="#1d1b26" strokeWidth={0.5} opacity={0.6} />
      <Slab x={tbl.x + 0.4} y={tbl.y + TABLE.d / 2 - 0.03} z={1.14} w={TABLE.w - 0.8} d={0.06} h={0.04} color={METAL.graphite} />

      {/* standing visitor with a briefcase, waiting by the display */}
      <OfficeWorker x={originX + 3.9} y={originY + 1.6} shirtColor="#111827" hairColor="#1c1917" role="executive" mood="idle" />
      <IsoBox x={originX + 4.02} y={originY + 1.66} z={0} w={0.18} d={0.08} h={0.14} color="#6e4630" chamfer />
    </g>
  );
}
