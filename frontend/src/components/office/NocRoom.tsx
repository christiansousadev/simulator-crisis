import { memo } from "react";
import { useGameStore } from "../../store/useGameStore";
import { ChairBackrest, ChairSeat } from "./EngineerDesk";
import GlassWall from "./GlassWall";
import IsoBox, { IsoCylinder, Slab, facePoints, quadPoints } from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { project } from "./isoMath";
import { useLightScope } from "./lightingBus";
import { useInteriorStrings } from "../../i18n/interiorStrings";
import { GridFloor } from "./FloorDecals";
import { FABRIC, FloorFinish, METAL, NightGlow, OfficePlant, useRichInterior } from "./OfficeProps";
import { DESK_TOP_Z, EAST_WING_X, FLOOR, NOC_ORIGIN, NOC_SIZE, SEAT_OFFSET } from "./officeGeometry";

const O = NOC_ORIGIN;
const T = DESK_TOP_Z;
const STATUS = { healthy: "#38bdf8", degraded: "#f59e0b", down: "#ef4444" } as const;

// the NOC's fit-out stage, from the monitoring upgrades the company has bought
export type NocStage = "construction" | "operational" | "full";
export function nocStage(upgrades: readonly string[]): NocStage {
  if (upgrades.includes("predictive_anomaly_detection")) return "full";
  if (upgrades.includes("apm_tracing")) return "operational";
  return "construction";
}

// layout (absolute grid units); officeGeometry.walkBlockers mirrors these footprints
export const NOC_LAYOUT = {
  wallGlassY: O.y - 0.3,
  videoWall: { x: O.x + 1.0, y: O.y + 0.05, w: 4.0, d: 0.1 },
  consoleCenter: { x: O.x + 3.1, y: O.y + 3.35 },
  console: { rIn: 1.25, rOut: 1.72, a0: 228, a1: 312 },
  crisisTable: { x: O.x + 4.3, y: O.y + 3.5, w: 0.95, d: 0.75 },
};

// ARC CONSOLE GEOMETRY: points along an arc around the console centre (angles in degrees, world xy)
function arcPoint(r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: NOC_LAYOUT.consoleCenter.x + Math.cos(a) * r, y: NOC_LAYOUT.consoleCenter.y + Math.sin(a) * r };
}

function arcPath(r: number, a0: number, a1: number, z: number, steps = 10): string {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = arcPoint(r, a0 + ((a1 - a0) * i) / steps);
    const q = project(p.x, p.y, z);
    pts.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`);
  }
  return pts.join(" ");
}

// THE CURVED OPERATOR CONSOLE: a dark top with an oak lip, a front panel toward the operators, three
// workstations of paired monitors on the outer edge and a cool LED strip under the lip
function OperatorConsole({ screens }: { screens: string[] }) {
  const { rIn, rOut, a0, a1 } = NOC_LAYOUT.console;
  const outer = arcPath(rOut, a0, a1, T);
  const inner = arcPath(rIn, a1, a0, T);
  const innerLow = arcPath(rIn, a0, a1, 0.12);
  const innerTop = arcPath(rIn, a1, a0, T - 0.03);
  const strip = arcPath(rIn + 0.005, a0, a1, T - 0.05);
  const stations = [a0 + 14, (a0 + a1) / 2, a1 - 14];
  return (
    <g>
      {/* operator-side front panel (the visible inner face of the arc) */}
      <polygon points={`${innerLow} ${innerTop}`} fill="#2b3038" stroke="rgba(29,27,38,0.6)" strokeWidth={0.6} />
      <polyline points={strip} fill="none" stroke="#38bdf8" strokeWidth={1} opacity={0.7} />
      {/* desk top */}
      <polygon points={`${outer} ${inner}`} fill="#3a404a" stroke="rgba(29,27,38,0.7)" strokeWidth={0.6} />
      <polyline points={arcPath(rIn + 0.03, a0, a1, T + 0.001)} fill="none" stroke="#c99a6b" strokeWidth={2.2} strokeLinecap="round" />
      {stations.map((deg, i) => {
        const m = arcPoint(rOut - 0.12, deg);
        const kb = arcPoint(rIn + 0.14, deg);
        return (
          <g key={deg}>
            {[-0.2, 0.2].map((off, j) => (
              <g key={off}>
                <Slab x={m.x + off - 0.02} y={m.y - 0.04} z={T} w={0.04} d={0.03} h={0.09} color={METAL.graphite} stroke="none" />
                <IsoBox x={m.x + off - 0.18} y={m.y - 0.02} z={T + 0.08} w={0.34} d={0.025} h={0.18} color="#1d1b26" />
                <polygon points={facePoints("x", m.y + 0.006, m.x + off - 0.17, 0.32, T + 0.09, 0.16)} fill={screens[(i * 2 + j) % screens.length]} opacity={0.88} />
                <polygon points={facePoints("x", m.y + 0.006, m.x + off - 0.17, 0.32, T + 0.09, 0.16)} fill="url(#mat-screen)" />
              </g>
            ))}
            <Slab x={kb.x - 0.15} y={kb.y - 0.04} z={T} w={0.3} d={0.08} h={0.01} color="#2b3038" />
            {i !== 1 && <IsoCylinder x={kb.x + 0.24} y={kb.y - 0.1} z={T} r={0.028} h={0.055} color={i ? "#c8674a" : "#f4efe6"} gloss={false} />}
          </g>
        );
      })}
    </g>
  );
}

// VIDEO WALL: a grid of thin-bezel panels. Under construction only the empty mounting frame and a
// couple of panels still in their wrapping; operational fills two rows of live service tiles;
// full adds the top ticker row, a world map and the anomaly radar.
function VideoWall({ stage, tiles, live }: { stage: NocStage; tiles: Array<{ name: string; status: keyof typeof STATUS }>; live: string }) {
  const { x, y, w, d } = NOC_LAYOUT.videoWall;
  const cols = 4;
  const rows = stage === "full" ? 3 : 2;
  const z0 = 0.32;
  const cellH = 0.3;
  const face = y + d;
  return (
    <g>
      {/* steel mounting frame on two feet */}
      {[0.15, w - 0.2].map((dx) => (
        <Slab key={dx} x={x + dx} y={y - 0.12} z={0} w={0.05} d={0.4} h={0.03} color={METAL.graphite} />
      ))}
      {stage === "construction" ? (
        // bare mounting frame: two uprights and the top and bottom rails, waiting for its panels
        <>
          <Slab x={x + 0.15} y={y + 0.04} z={0.03} w={0.05} d={0.05} h={z0 + cellH * 3} color={METAL.alu} />
          <Slab x={x + w - 0.2} y={y + 0.04} z={0.03} w={0.05} d={0.05} h={z0 + cellH * 3} color={METAL.alu} />
          <Slab x={x} y={y + 0.04} z={z0 - 0.03} w={w} d={0.05} h={0.04} color={METAL.alu} />
          <Slab x={x} y={y + 0.04} z={z0 + cellH * 3} w={w} d={0.05} h={0.04} color={METAL.alu} />
        </>
      ) : (
        <>
          <IsoBox x={x} y={y} z={0.03} w={w} d={d} h={z0 + cellH * rows + 0.04 - 0.03} color="#3a404a" fillRight="#262b33" />
          {/* on-air tag in the bottom bezel: the room is always watching */}
          <IsoFaceDecal x={x + w - 0.62} y={face + 0.004} z={z0 - 0.02} axis="x">
            <circle cx={2.4} cy={2.4} r={1.3} fill="#ef4444" className="animate-blink" />
            <text x={4.8} y={3.6} fill="#fca5a5" style={{ fontSize: 3, fontFamily: "monospace", fontWeight: 800, letterSpacing: "0.12em" }}>{live}</text>
          </IsoFaceDecal>
        </>
      )}
      {stage === "construction" ? (
        <g data-testid="noc-wall-bare">
          {Array.from({ length: cols + 1 }, (_, i) => {
            const a = project(x + (w * i) / cols, face + 0.002, z0);
            const b = project(x + (w * i) / cols, face + 0.002, z0 + cellH * 3);
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8a949e" strokeWidth={1.2} />;
          })}
          {/* one panel hung, still wrapped in protective film */}
          <polygon points={facePoints("x", face + 0.004, x + 1.02, 0.96, z0 + 0.02, cellH - 0.04)} fill="#cfd5da" opacity={0.85} />
          <IsoFaceDecal x={x + 1.1} y={face + 0.006} z={z0 + cellH - 0.04} axis="x">
            <path d="M1 2l26 10M27 2L1 12" stroke="#e0b13a" strokeWidth={0.8} />
          </IsoFaceDecal>
        </g>
      ) : (
        <g data-testid="noc-wall-live">
          {Array.from({ length: cols * 2 }, (_, i) => {
            const c = i % cols;
            const r = Math.floor(i / cols);
            const tile = tiles[i % Math.max(1, tiles.length)];
            const zz = z0 + r * cellH;
            const tileColor = tile ? STATUS[tile.status] : STATUS.healthy;
            return (
              <g key={i}>
                <polygon points={facePoints("x", face + 0.003, x + c + 0.03, 0.94, zz + 0.02, cellH - 0.04)} fill="#0c1a24" />
                <IsoFaceDecal x={x + c + 0.03} y={face + 0.005} z={zz + cellH - 0.02} axis="x">
                  <rect x={1} y={1} width={28} height={2.2} fill={tileColor} opacity={0.9} />
                  <text x={1.5} y={6.4} fill="#e6f6fb" style={{ fontSize: 2.6, fontFamily: "monospace", fontWeight: 700 }}>
                    {tile ? tile.name.toUpperCase().slice(0, 12) : "LINK"}
                  </text>
                  <path d={`M1.5 13 L6 ${10 - (i % 3)} L10 12 L14 ${8 + (i % 4)} L19 10 L23 ${7 + (i % 2) * 3} L28 9`} fill="none" stroke={tileColor} strokeWidth={0.7} />
                </IsoFaceDecal>
              </g>
            );
          })}
          {stage === "full" && <WorldClocks x={x + 1.1} y={face} z={z0 + cellH * 3 + 0.06} />}
          {stage === "full" && (
            <g data-testid="noc-wall-full">
              <polygon points={facePoints("x", face + 0.003, x + 0.03, w - 0.06, z0 + 2 * cellH + 0.02, cellH - 0.04)} fill="#0c1a24" />
              <IsoFaceDecal x={x + 0.03} y={face + 0.005} z={z0 + 3 * cellH - 0.02} axis="x">
                {/* world map dots and the anomaly radar */}
                {Array.from({ length: 30 }, (_, i) => (
                  <circle key={i} cx={8 + ((i * 37) % 70)} cy={3 + ((i * 13) % 9)} r={0.7} fill="#3f7f7a" />
                ))}
                <circle cx={100} cy={7.5} r={6} fill="none" stroke="#7beaa4" strokeWidth={0.6} />
                <path className="radar-sweep" d="M100 7.5V1.5A6 6 0 0 0 94 7.5Z" fill="#8ff5b3" opacity={0.6} />
                <text x={86} y={14} fill="#7beaa4" style={{ fontSize: 2.4, fontFamily: "monospace" }}>ANOMALY WATCH</text>
              </IsoFaceDecal>
            </g>
          )}
        </g>
      )}
    </g>
  );
}

// THREE WORLD CLOCKS on a slim bar over the video wall (local, a US and a European office): the
// hour hands are fixed offsets, it is the row of clocks that says "follow-the-sun operations"
function WorldClocks({ x, y, z }: { x: number; y: number; z: number }) {
  // hands: each clock a different hour, minutes together (offices one or more whole hours apart)
  const hands = [7, 28, 49]
    .map((u, i) => {
      const a = ((i * 5 + 2) / 12) * Math.PI * 2;
      return `M${u} 5l${(Math.sin(a) * 2.2).toFixed(1)} ${(-Math.cos(a) * 2.2).toFixed(1)}M${u} 5v-3`;
    })
    .join("");
  return (
    <IsoFaceDecal x={x} y={y + 0.004} z={z + 0.18} axis="x">
      <rect x={0} y={0} width={56} height={10} rx={1} fill="#262b33" />
      {[7, 28, 49].map((u) => (
        <circle key={u} cx={u} cy={5} r={3.8} fill="#f6f1e7" stroke="#8a949e" strokeWidth={0.5} />
      ))}
      <path d={hands} stroke="#1d1b26" strokeWidth={0.6} strokeLinecap="round" />
    </IsoFaceDecal>
  );
}

// DOME CAMERA under the ceiling line in the room's far corner, a red recording LED
function DomeCamera({ x, y }: { x: number; y: number }) {
  const top = project(x, y, 2.05);
  const dome = project(x, y, 1.86);
  return (
    <g>
      <path d={`M${top.x},${top.y}L${dome.x},${dome.y - 3}`} stroke="#8a949e" strokeWidth={1.2} />
      <path d={`M${dome.x - 4},${dome.y - 3}h8a4 4 0 0 1 -8 0z`} fill="#2b3038" stroke="rgba(29,27,38,0.6)" strokeWidth={0.4} />
      <circle cx={dome.x + 1.5} cy={dome.y - 1} r={0.8} fill="#ef4444" />
    </g>
  );
}

// UNDER-CONSTRUCTION DRESSING: taped floor marks, boxes, a step ladder, a cable drum and a sign
function FitOutSite() {
  const c = NOC_LAYOUT.consoleCenter;
  const tapeA = project(c.x - 1.6, c.y - 1.5, 0.025);
  const tapeB = project(c.x + 1.6, c.y - 1.5, 0.025);
  const tapeC = project(c.x + 1.6, c.y - 0.7, 0.025);
  const tapeD = project(c.x - 1.6, c.y - 0.7, 0.025);
  return (
    <g data-testid="noc-construction">
      <path d={`M${tapeA.x},${tapeA.y}L${tapeB.x},${tapeB.y}L${tapeC.x},${tapeC.y}L${tapeD.x},${tapeD.y}Z`} fill="none" stroke="#e0b13a" strokeWidth={1.4} strokeDasharray="5 3" />
      {/* stacked boxes of monitors still in their cartons */}
      <IsoBox x={O.x + 0.6} y={O.y + 1.5} z={0} w={0.5} d={0.4} h={0.28} color="#b8956a" />
      <IsoBox x={O.x + 0.65} y={O.y + 1.55} z={0.28} w={0.42} d={0.32} h={0.22} color="#c4a274" />
      <IsoBox x={O.x + 1.2} y={O.y + 1.7} z={0} w={0.4} d={0.36} h={0.2} color="#b8956a" />
      {/* step ladder */}
      <IsoBox x={O.x + 2.6} y={O.y + 1.2} z={0} w={0.06} d={0.36} h={0.75} color="#d4a23c" />
      <IsoBox x={O.x + 2.9} y={O.y + 1.2} z={0} w={0.06} d={0.36} h={0.75} color="#d4a23c" />
      {[0.2, 0.4, 0.6].map((z) => (
        <Slab key={z} x={O.x + 2.66} y={O.y + 1.25} z={z} w={0.24} d={0.26} h={0.02} color="#b8c0c8" stroke="none" />
      ))}
      {/* cable drum */}
      <IsoCylinder x={O.x + 4.3} y={O.y + 2.6} z={0} r={0.2} h={0.12} color="#8a5a3c" />
      <IsoCylinder x={O.x + 4.3} y={O.y + 2.6} z={0.12} r={0.12} h={0.08} color="#3f7fbf" />
      {/* folding work table with a laptop and a roll of plans */}
      <Slab x={O.x + 3.2} y={O.y + 2.5} z={0} w={0.04} d={0.04} h={T} color={METAL.aluDark} />
      <Slab x={O.x + 3.95} y={O.y + 2.5} z={0} w={0.04} d={0.04} h={T} color={METAL.aluDark} />
      <IsoBox x={O.x + 3.1} y={O.y + 2.35} z={T} w={1.0} d={0.45} h={0.02} color="#e7e0d5" />
      <IsoCylinder x={O.x + 3.4} y={O.y + 2.55} z={T + 0.02} r={0.03} h={0.03} color="#a7c7f2" />
      {/* "fit-out in progress" sign on an easel */}
      <Slab x={O.x + 0.4} y={O.y + 3.95} z={0} w={0.04} d={0.2} h={0.7} color="#8a5a3c" />
      <IsoBox x={O.x + 0.2} y={O.y + 4.05} z={0.35} w={0.5} d={0.03} h={0.36} color="#f6f1e7" />
      <IsoFaceDecal x={O.x + 0.2} y={O.y + 4.08} z={0.71} axis="x">
        <rect x={1} y={1} width={14} height={4} fill="#e0b13a" />
        <text x={2} y={4.2} fill="#1d1b26" style={{ fontSize: 2.6, fontFamily: "monospace", fontWeight: 800 }}>NOC</text>
        <text x={1.5} y={10} fill="#3a404a" style={{ fontSize: 2.1, fontFamily: "monospace" }}>FIT-OUT</text>
        <text x={1.5} y={13.5} fill="#3a404a" style={{ fontSize: 2.1, fontFamily: "monospace" }}>Q-NEXT</text>
      </IsoFaceDecal>
    </g>
  );
}

// CRISIS TABLE (full fit-out): a standing-height table with a lit map surface and four stools
function CrisisTable({ alert }: { alert: boolean }) {
  const { x, y, w, d } = NOC_LAYOUT.crisisTable;
  const top = T + 0.12;
  return (
    <g data-testid="noc-crisis-table">
      <Slab x={x + w / 2 - 0.05} y={y + d / 2 - 0.05} z={0} w={0.1} d={0.1} h={top - 0.03} color={METAL.graphite} />
      <IsoBox x={x} y={y} z={top - 0.03} w={w} d={d} h={0.03} color="#2b3038" chamfer />
      <polygon points={facePoints("x", y + d, x + 0.04, w - 0.08, top - 0.025, 0.015)} fill={alert ? "#ef4444" : "#38bdf8"} opacity={0.8} />
      <polygon points={quadPoints(x + 0.07, y + 0.07, top + 0.001, w - 0.14, d - 0.14)} fill="#0c1a24" />
      {[0.2, 0.45, 0.62].map((f, i) => {
        const p = project(x + 0.1 + (w - 0.2) * f, y + 0.15 + (d - 0.3) * ((i * 0.37) % 1), top + 0.002);
        return <circle key={f} cx={p.x} cy={p.y} r={1.2} fill={alert && i === 1 ? "#ef4444" : "#7beaa4"} />;
      })}
      {[0, 1].map((i) => (
        <IsoCylinder key={i} x={x + 0.2 + i * 0.55} y={y + d + 0.25} z={0} r={0.11} h={T + 0.02} color={i ? FABRIC.teal : FABRIC.ink} />
      ))}
    </g>
  );
}

// NETWORK OPERATIONS & CRISIS CENTRE (east wing, middle). Its fit-out follows the monitoring
// upgrades: a taped-out construction site until apm_tracing, then the video wall and a curved
// three-seat operator console, and with predictive_anomaly_detection the full wall with the anomaly
// radar, the crisis table, ambient lighting and plants.
function NocRoom() {
  const scope = useLightScope();
  const t = useInteriorStrings();
  const rich = useRichInterior();
  const stage = useGameStore((s) => nocStage(s.telemetry.purchased_upgrades));
  // a primitive signature: the room re-renders when a status or the fleet changes, not every tick
  const signature = useGameStore((s) => s.telemetry.services.map((sv) => `${sv.name}:${sv.status}`).join("|"));
  const tiles = signature
    ? signature.split("|").map((part) => {
        const [name, status] = part.split(":");
        return { name, status: (status in STATUS ? status : "healthy") as keyof typeof STATUS };
      })
    : [];
  const alert = tiles.some((t) => t.status === "down");
  const screens = tiles.length ? tiles.map((t) => STATUS[t.status]) : [STATUS.healthy];
  const c = NOC_LAYOUT.consoleCenter;
  const seats = [248, 270, 292].map((deg) => {
    const a = (deg * Math.PI) / 180;
    // the seat sits as far in front of the console edge as a desk seat sits in front of its desk
    const r = NOC_LAYOUT.console.rIn - (SEAT_OFFSET.y - 0.55);
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
  });
  const y0 = NOC_LAYOUT.wallGlassY;
  return (
    <g ref={scope} pointerEvents="none" data-testid="noc-room" data-stage={stage}>
      {/* dark quarter-turn carpet tiles once fitted out; bare screed while it is a building site */}
      {stage === "construction" ? (
        <FloorFinish x={EAST_WING_X + 0.04} y={y0} w={FLOOR.maxX - EAST_WING_X - 0.04} d={NOC_SIZE.depth + 0.6} tile={0.5} a="#9a958c" b="#a29d94" line="rgba(0,0,0,0.12)" />
      ) : (
        <GridFloor x={EAST_WING_X + 0.04} y={y0} w={FLOOR.maxX - EAST_WING_X - 0.04} d={NOC_SIZE.depth + 0.6} fill="url(#fl-noc)" />
      )}
      {/* glass wall to the executive suite, with its door near the partition */}
      <GlassWall axis="x" fixed={y0} from={EAST_WING_X + 0.02} to={FLOOR.maxX} height={1.05} doorFrom={EAST_WING_X + 0.55} doorTo={EAST_WING_X + 1.45} doorLeaf sign={{ text: t.plaqueNoc, accent: "#38bdf8" }} />

      {/* the video wall spills its light onto the carpet in front of it, red while a service is down */}
      {stage !== "construction" && (
        <ellipse cx={project(c.x, O.y + 1.2, 0.02).x} cy={project(c.x, O.y + 1.2, 0.02).y} rx={120} ry={42} fill={alert ? "url(#lightPool-red)" : "url(#lightPool-blue)"} opacity={0.42} />
      )}
      <VideoWall stage={stage} tiles={tiles} live={t.live} />
      {rich && stage !== "construction" && <DomeCamera x={FLOOR.maxX - 0.2} y={y0 + 0.25} />}
      {stage === "construction" ? (
        <FitOutSite />
      ) : (
        <>
          {stage === "full" && <NightGlow x={c.x} y={c.y - 1.6} rx={110} ry={40} color={alert ? "#ef4444" : "#38bdf8"} strength={0.25} />}
          <OperatorConsole screens={screens} />
          {seats.map((s, i) => (
            <ChairSeat key={i} cx={s.x} cy={s.y} ergonomic />
          ))}
          {seats.map((s, i) => (
            <ChairBackrest key={i} cx={s.x} cy={s.y} ergonomic />
          ))}
          {stage === "full" && (
            <>
              <CrisisTable alert={alert} />
              <OfficePlant x={FLOOR.maxX - 0.45} y={O.y + 0.3} kind="snake" />
              <OfficePlant x={EAST_WING_X + 0.15} y={O.y + 3.9} kind="palm" />
            </>
          )}
        </>
      )}
    </g>
  );
}

export default memo(NocRoom);
