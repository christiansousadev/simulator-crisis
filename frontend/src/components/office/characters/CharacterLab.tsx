import { useEffect, useState } from "react";
import OfficeWorker, { type WorkerMood } from "../OfficeWorker";
import { ACTIVITIES } from "./animator";
import { project } from "../isoMath";
import { DESK_KEYBOARD_OFFSET, DESK_TOP_Z, SEAT_OFFSET, SEAT_Z } from "../officeGeometry";
import type { Heading } from "../waypointGraph";

// DEV-ONLY CHARACTER LAB (/character-lab): every animation state of the character system side by
// side at close range, on a simple floor, for art review and for the visual regression captures.

function Floor() {
  const tiles = [];
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 10; y++) {
      const a = project(x, y);
      const b = project(x + 1, y);
      const c = project(x + 1, y + 1);
      const d = project(x, y + 1);
      tiles.push(<polygon key={`${x}-${y}`} points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`} fill={(x + y) % 2 ? "#cfa173" : "#c79a6c"} stroke="rgba(90,60,40,.18)" strokeWidth={0.5} />);
    }
  }
  return <g>{tiles}</g>;
}

function Box({ x, y, z, w, d, h, top, left, right }: { x: number; y: number; z: number; w: number; d: number; h: number; top: string; left: string; right: string }) {
  const p = (dx: number, dy: number, dz: number) => project(x + dx, y + dy, z + dz);
  const pts = (arr: { x: number; y: number }[]) => arr.map((q) => `${q.x},${q.y}`).join(" ");
  return (
    <g>
      <polygon points={pts([p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)])} fill={right} />
      <polygon points={pts([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)])} fill={left} />
      <polygon points={pts([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)])} fill={top} />
    </g>
  );
}

function Desk({ x, y }: { x: number; y: number }) {
  return (
    <g>
      {[0.05, 0.9].map((dx) => (
        <Box key={dx} x={x + dx} y={y + 0.05} z={0} w={0.05} d={0.45} h={DESK_TOP_Z - 0.03} top="#8a949e" left="#6b7480" right="#7d8692" />
      ))}
      <Box x={x} y={y} z={DESK_TOP_Z - 0.03} w={1} d={0.55} h={0.03} top="#e9e2d6" left="#b9b0a2" right="#cfc6b8" />
      <Box x={x + DESK_KEYBOARD_OFFSET.x - 0.2} y={y + DESK_KEYBOARD_OFFSET.y - 0.05} z={DESK_TOP_Z} w={0.4} d={0.1} h={0.01} top="#3a404a" left="#2e3440" right="#2e3440" />
      <Box x={x + 0.15} y={y + 0.08} z={DESK_TOP_Z} w={0.7} d={0.04} h={0.28} top="#2e3440" left="#22262d" right="#38bdf8" />
    </g>
  );
}

function Chair({ x, y, back }: { x: number; y: number; back: boolean }) {
  const sx = x + SEAT_OFFSET.x - 0.17;
  const sy = y + SEAT_OFFSET.y - 0.12;
  if (back) return <Box x={sx} y={sy + 0.28} z={SEAT_Z} w={0.34} d={0.05} h={0.36} top="#3f7f7a" left="#2f5f5b" right="#3a7570" />;
  return <Box x={sx} y={sy} z={SEAT_Z - 0.05} w={0.34} d={0.32} h={0.05} top="#3f7f7a" left="#2f5f5b" right="#3a7570" />;
}

function Walker({ y, run, mood, seed }: { y: number; run?: boolean; mood?: WorkerMood; seed: string }) {
  const [leg, setLeg] = useState(0);
  const pts = [
    { x: 1.5, y },
    { x: 6.5, y },
    { x: 6.5, y: y + 2 },
    { x: 1.5, y: y + 2 },
  ];
  const dur = (a: { x: number; y: number }, b: { x: number; y: number }) => (Math.hypot(b.x - a.x, b.y - a.y) / (run ? 3.2 : 1.5)) * 1000;
  useEffect(() => {
    const prev = pts[leg];
    const next = pts[(leg + 1) % pts.length];
    const timer = setTimeout(() => setLeg((l) => (l + 1) % pts.length), dur(prev, next) + (leg % 2 ? 1400 : 300));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leg]);
  const target = pts[(leg + 1) % pts.length];
  const from = pts[leg];
  return (
    <OfficeWorker
      x={target.x}
      y={target.y}
      transitionMs={dur(from, target)}
      transitionEasing="ease-in-out"
      role="engineer"
      seedKey={seed}
      mood={mood ?? (run ? "running" : "idle")}
      carriesLaptop={run}
      actor="lab-walker"
    />
  );
}

// sits down at a desk, types, gets up, walks to the window and back: every seat transition
function SitCycler({ deskX, deskY }: { deskX: number; deskY: number }) {
  const [phase, setPhase] = useState(0);
  const seat = { x: deskX + SEAT_OFFSET.x, y: deskY + SEAT_OFFSET.y };
  const steps = [
    { ...seat, z: 0, seated: false, ms: 1200, hold: 300 },
    { ...seat, z: SEAT_Z, seated: true, ms: 220, hold: 4200 },
    { ...seat, z: 0, seated: false, ms: 650, hold: 150 },
    { x: seat.x + 1.6, y: seat.y + 0.4, z: 0, seated: false, ms: 1300, hold: 1600 },
  ];
  const s = steps[phase];
  useEffect(() => {
    const timer = setTimeout(() => setPhase((p) => (p + 1) % steps.length), s.ms + s.hold);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  return (
    <OfficeWorker
      x={s.x}
      y={s.y}
      z={s.z}
      seated={s.seated}
      typing={s.seated}
      transitionMs={s.ms}
      heading={phase === 3 ? "se" : "ne"}
      role="engineer"
      seedKey="lab-sit-cycler"
      actor="lab-sit-cycler"
    />
  );
}

const TURNTABLE: Heading[] = ["se", "sw", "nw", "ne"];

export default function CharacterLab() {
  const [heading, setHeading] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const a = setInterval(() => setHeading((h) => (h + 1) % 4), 2200);
    const b = setInterval(() => setTick((t) => t + 1), 5000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, []);
  const deskX = 9;
  const deskY = 1;
  const params = new URLSearchParams(window.location.search);
  const zoom = Number(params.get("zoom") ?? 1);
  const vb = { x: -330 / zoom + (params.has("cx") ? Number(params.get("cx")) : 0), y: -40 / zoom + (params.has("cy") ? Number(params.get("cy")) : 120), w: 980 / zoom, h: 560 / zoom };
  return (
    <div style={{ width: "100vw", height: "100vh", background: "#2a2f3d" }}>
      <svg data-testid="character-lab" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: "100%", height: "100%" }}>
        <Floor />
        <Walker y={1.2} seed="lab-walker-a" />
        <Walker y={1.6} run seed="lab-runner" />
        <Desk x={deskX} y={deskY} />
        <Chair x={deskX} y={deskY} back={false} />
        <OfficeWorker x={deskX + SEAT_OFFSET.x} y={deskY + SEAT_OFFSET.y} z={SEAT_Z} seated typing heading="ne" role="engineer" seedKey="lab-typist" actor="lab-typist" />
        <Chair x={deskX} y={deskY} back />
        <Desk x={deskX + 2} y={deskY} />
        <Chair x={deskX + 2} y={deskY} back={false} />
        <OfficeWorker x={deskX + 2 + SEAT_OFFSET.x} y={deskY + SEAT_OFFSET.y} z={SEAT_Z} seated typing heading="ne" role="engineer" seedKey="lab-typist-2" mood="tired" />
        <Chair x={deskX + 2} y={deskY} back />
        {/* standing cast: idle gestures, moods and activities, facing the camera */}
        {(
          [
            { x: 8.2, y: 4.2, seed: "lab-idle-1", role: "casual", mood: "idle" },
            { x: 9.4, y: 4.2, seed: "lab-exec", role: "executive", mood: "happy" },
            { x: 10.6, y: 4.2, seed: "lab-panic", role: "engineer", mood: "panic" },
            { x: 11.8, y: 4.2, seed: "lab-talk", role: "manager", mood: "idle", activity: "talk" },
            { x: 13.0, y: 4.2, seed: "lab-visitor", role: "visitor", mood: "idle" },
            { x: 8.8, y: 6.2, seed: "lab-cheer", role: "engineer", mood: "happy", cheering: true },
            { x: 10.0, y: 6.2, seed: "lab-inspect", role: "engineer", mood: "idle", activity: "inspect", laptop: true },
            { x: 11.2, y: 6.2, seed: "lab-phone", role: "receptionist", mood: "idle", activity: "phone" },
            { x: 12.4, y: 6.2, seed: "lab-mug", role: "casual", mood: "recovering", mug: true },
          ] as const
        ).map((p) => (
          <OfficeWorker
            key={p.seed}
            x={p.x}
            y={p.y}
            heading="se"
            role={p.role}
            mood={p.mood}
            seedKey={p.seed}
            cheering={"cheering" in p ? p.cheering : false}
            activity={"activity" in p ? p.activity : undefined}
            carriesLaptop={"laptop" in p ? p.laptop : false}
            holdsMug={"mug" in p ? p.mug : false}
          />
        ))}
        <Desk x={deskX + 4} y={deskY} />
        <SitCycler deskX={deskX + 4} deskY={deskY} />
        <Chair x={deskX + 4} y={deskY} back />
        {/* every contextual activity, two rows, each looking at a point in front of them */}
        {ACTIVITIES.map((activity, i) => {
          const x = 2.6 + (i % 7) * 1.15;
          const y = 8.0 + Math.floor(i / 7) * 1.3;
          return (
            <OfficeWorker
              key={activity}
              x={x}
              y={y}
              heading="sw"
              role={i % 3 === 0 ? "manager" : "engineer"}
              seedKey={`lab-act-${activity}`}
              activity={activity}
              lookAt={{ x: x + 0.4, y: y + 0.9 }}
              carriesLaptop={activity === "inspect" || activity === "diagnose"}
              holdsMug={activity === "drink"}
              name={activity}
            />
          );
        })}
        {/* turntable: one person turning through the four headings */}
        <OfficeWorker x={4} y={6.4} heading={TURNTABLE[heading]} role="engineer" seedKey={`lab-turn-${tick % 6}`} mood="idle" />
        <OfficeWorker x={5.2} y={6.4} heading={TURNTABLE[(heading + 2) % 4]} role="casual" seedKey={`lab-turn-b-${tick % 6}`} mood="happy" />
      </svg>
    </div>
  );
}
