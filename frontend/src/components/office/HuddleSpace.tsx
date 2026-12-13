import { memo } from "react";
import { useGameStore } from "../../store/useGameStore";
import IsoBox, { IsoCylinder, Slab, quadPoints } from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { BarStool, FABRIC, METAL, Rug } from "./OfficeProps";
import { project } from "./isoMath";
import { COUNTER_TOP_Z, HUDDLE_ORIGIN, HUDDLE_SIZE } from "./officeGeometry";

// sticky-note colours for the planning wall
const NOTE = ["#f7d65a", "#f2a6b5", "#9fd8c4", "#a7c7f2", "#f6b26b"];

// MOBILE WHITEBOARD with a hand-drawn architecture sketch (boxes, arrows, a sequence of steps)
function Whiteboard({ x, y }: { x: number; y: number }) {
  const W = 1.1;
  const Z0 = 0.28;
  const H = 0.62;
  return (
    <g>
      {/* A-frame legs on castors */}
      {[0.04, W - 0.08].map((dx) => (
        <g key={dx}>
          <Slab x={x + dx} y={y - 0.12} z={0} w={0.04} d={0.3} h={0.02} color={METAL.aluDark} />
          <Slab x={x + dx} y={y + 0.01} z={0.02} w={0.04} d={0.03} h={Z0 + H} color={METAL.alu} />
        </g>
      ))}
      <IsoBox x={x} y={y} z={Z0} w={W} d={0.03} h={H} color="#f4f2ee" fillRight="#fbfaf7" chamfer />
      {/* marker tray */}
      <Slab x={x + 0.1} y={y + 0.03} z={Z0 - 0.01} w={W - 0.2} d={0.04} h={0.015} color={METAL.alu} stroke="none" />
      <IsoFaceDecal x={x} y={y + 0.03} z={Z0 + H} axis="x">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x={3} y={4} width={7} height={5} stroke="#2f6aa3" strokeWidth={0.7} />
          <rect x={14} y={4} width={7} height={5} stroke="#2f6aa3" strokeWidth={0.7} />
          <rect x={25} y={4} width={7} height={5} stroke="#c8674a" strokeWidth={0.7} />
          <path d="M10 6.5h4M21 6.5h4" stroke="#1d1b26" strokeWidth={0.5} />
          <path d="M17.5 9v5M17.5 14h-9v3M17.5 14h9v3" stroke="#1d1b26" strokeWidth={0.5} />
          <ellipse cx={8.5} cy={19} rx={3.5} ry={1.4} stroke="#3f7f7a" strokeWidth={0.7} />
          <path d="M5 19v4c0 1.8 7 1.8 7 0v-4" stroke="#3f7f7a" strokeWidth={0.7} />
          <rect x={23} y={17} width={7} height={5} stroke="#3f7f7a" strokeWidth={0.7} />
          <path d="M28.5 4.5l2 3M30.5 4.5l-2 3" stroke="#c8674a" strokeWidth={0.6} />
          <path d="M4 28h9M4 30.5h14M4 33h7" stroke="#6b7280" strokeWidth={0.5} />
        </g>
        <rect x={29} y={25} width={3.4} height={3.4} fill="#f7d65a" />
        <rect x={25} y={27} width={3.4} height={3.4} fill="#9fd8c4" />
      </IsoFaceDecal>
    </g>
  );
}

// FREESTANDING FELT PINBOARD covered in sticky notes, laid out as kanban columns. The board fills
// up as the team grows: more people, more tickets in flight.
function PlanningWall({ x, y, notes }: { x: number; y: number; notes: number }) {
  const W = 1.05;
  const Z0 = 0.12;
  const H = 0.78;
  const columns = 4;
  const cells: Array<{ c: number; r: number; color: string }> = [];
  for (let i = 0; i < notes; i++) cells.push({ c: i % columns, r: Math.floor(i / columns), color: NOTE[(i * 7 + 3) % NOTE.length] });
  return (
    <g>
      {[0.02, W - 0.06].map((dx) => (
        <Slab key={dx} x={x + dx} y={y - 0.1} z={0} w={0.04} d={0.25} h={0.025} color={METAL.graphite} />
      ))}
      <IsoBox x={x} y={y} z={Z0} w={W} d={0.04} h={H} color={FABRIC.ink} fillRight="#3b4a5c" chamfer />
      <IsoFaceDecal x={x} y={y + 0.04} z={Z0 + H} axis="x">
        {["TODO", "DOING", "REVIEW", "DONE"].map((label, i) => (
          <g key={label}>
            <text x={2 + i * 8.2} y={4} fill="#e9e2d6" style={{ fontSize: 2.2, fontFamily: "monospace", fontWeight: 700 }}>
              {label}
            </text>
            {i > 0 && <rect x={1 + i * 8.2} y={2} width={0.3} height={39} fill="#e9e2d6" opacity={0.25} />}
          </g>
        ))}
        {cells.map((cell, i) => (
          <rect key={i} x={2 + cell.c * 8.2 + (i % 2) * 0.6} y={6 + cell.r * 4.6} width={3.6} height={3.6} fill={cell.color} />
        ))}
      </IsoFaceDecal>
    </g>
  );
}

// STANDING-HEIGHT HUDDLE TABLE: oak top on a steel pedestal, a laptop and two coffees on it
function StandingTable({ x, y }: { x: number; y: number }) {
  const top = COUNTER_TOP_Z + 0.06;
  const lid = project(x + 0.2, y + 0.18, top + 0.12);
  return (
    <g>
      <Slab x={x + 0.25} y={y + 0.15} z={0} w={0.4} d={0.2} h={0.02} color={METAL.graphite} />
      <Slab x={x + 0.42} y={y + 0.22} z={0.02} w={0.06} d={0.06} h={top - 0.05} color={METAL.graphite} />
      <IsoBox x={x} y={y} z={top - 0.03} w={0.9} d={0.5} h={0.03} fillTop="url(#mat-oak)" color="#b5845a" chamfer />
      <Slab x={x + 0.12} y={y + 0.12} z={top} w={0.24} d={0.16} h={0.01} color={METAL.alu} />
      <polygon points={`${p(x + 0.12, y + 0.12, top + 0.01)} ${p(x + 0.36, y + 0.12, top + 0.01)} ${p(x + 0.36, y + 0.1, top + 0.13)} ${p(x + 0.12, y + 0.1, top + 0.13)}`} fill="#2b3038" stroke={METAL.aluDark} strokeWidth={0.6} />
      <circle cx={lid.x} cy={lid.y} r={0.8} fill="#e9e2d6" opacity={0.7} />
      <IsoCylinder x={x + 0.6} y={y + 0.3} z={top} r={0.03} h={0.06} color="#f4efe6" />
      <IsoCylinder x={x + 0.72} y={y + 0.2} z={top} r={0.03} h={0.06} color={FABRIC.terracotta} />
    </g>
  );
}

function p(x: number, y: number, z: number) {
  const q = project(x, y, z);
  return `${q.x},${q.y}`;
}

// TEAM HUDDLE SPACE in the open area of the engineering bay (HUDDLE_ORIGIN / HUDDLE_SIZE): a soft rug,
// a mobile whiteboard with an architecture sketch, a standing table and the kanban sticky-note wall.
// Rendered by EngineeringFloor between the first desk row's band and the pods, so walkers in the
// aisles in front of it are painted over it.
function HuddleSpace() {
  // a coarse bucket, so the space only re-renders when the team size crosses a line
  const team = useGameStore((s) => Math.min(8, s.telemetry.engineers.length));
  const o = HUDDLE_ORIGIN;
  const notes = 5 + team * 2;
  return (
    <g pointerEvents="none" data-testid="huddle-space" data-notes={notes}>
      <Rug x={o.x + 0.1} y={o.y + 0.15} w={HUDDLE_SIZE.width - 0.2} d={HUDDLE_SIZE.depth - 0.2} field="#9fb38f" border="#7f9470" />
      <polygon points={quadPoints(o.x + 0.3, o.y + 0.35, 0.024, HUDDLE_SIZE.width - 0.6, HUDDLE_SIZE.depth - 0.6)} fill="none" stroke="#e9e2d6" strokeWidth={0.6} strokeDasharray="3 2" opacity={0.6} />
      <Whiteboard x={o.x + 0.3} y={o.y + 0.12} />
      <PlanningWall x={o.x + 3.05} y={o.y + 0.08} notes={notes} />
      <StandingTable x={o.x + 1.85} y={o.y + 0.5} />
      <BarStool x={o.x + 2.95} y={o.y + 0.95} seat={FABRIC.mustard} />
      {team >= 4 && <BarStool x={o.x + 1.7} y={o.y + 1.15} seat={FABRIC.teal} />}
    </g>
  );
}

export default memo(HuddleSpace);
