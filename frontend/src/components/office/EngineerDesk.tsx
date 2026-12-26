import type { MouseEvent } from "react";
import { memo, useEffect, useRef } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { Service } from "../../types/game";
import { sceneHour } from "../../utils/officeClock";
import { DeskLamp, FABRIC, GroundShadow, INK, METAL, PcTower, StickyNote, tint, useRichInterior } from "./OfficeProps";
import IsoBox, { IsoCylinder, Slab, facePoints, quadPoints } from "./IsoBox";
import { deskScreenColor, isLampHour, isNightHour } from "./officeLifeUtils";
import { officeStaff } from "./coverCast";
import { useDeskLife } from "./deskLife";
import PixelBurst from "./PixelBurst";
import WorldChip from "./WorldChip";
import { useRosterStage } from "./rosterStage";
import { replayClass } from "./workerRig";
import { seatNodeId } from "./waypointGraph";
import { project, shade } from "./isoMath";
import { DESK_KEYBOARD_OFFSET, DESK_TOP_Z, SEAT_OFFSET, SEAT_Z } from "./officeGeometry";
import "./officeLife.css";

interface EngineerDeskProps {
  service: Service;
  x: number;
  y: number;
  selected: boolean;
  onSelect: (serviceId: string) => void;
  onHover: (serviceId: string, evt: MouseEvent) => void;
  onLeave: () => void;
}

const ACK_ANIMATION_MS = 900;
const T = DESK_TOP_Z;
const DESK_W = 1.0;
const DESK_D = 0.55;
// monitor panels: bottom edge 18 cm above the desk, 30 cm tall, on arms clamped at the back edge
const SCREEN_Z = T + 0.1;
const SCREEN_H = 0.17;
const SCREEN_Y = 0.09;
const SCREEN_D = 0.025;
// chair: backrest band behind the sitter (camera side), top kept low enough that shoulders show
const BACK_TOP_Z = 0.62;

// STABLE 32-BIT HASH OF A STRING, SO EVERY DESK DRESSES THE SAME WAY EVERY SESSION
export function deskSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// lighter shade of the screen colour for the scrolling "text" bars
const BAR_COLOR: Record<string, string> = {
  "#ef4444": "#fee2e2",
  "#10b981": "#d1fae5",
  "#f59e0b": "#fef3c7",
  "#38bdf8": "#e0f2fe",
};

// lit monitor face: three bars that scale in and out at different speeds, skewed onto the +y face
function MonitorBars({ x, y, z, seed, color, width }: { x: number; y: number; z: number; seed: number; color: string; width: number }) {
  const base = project(x, y, z);
  const px = width * 32;
  const bars = [
    { top: -2.6, width: px * 0.55, dur: 1.7 },
    { top: -4.9, width: px * 0.4, dur: 2.3 },
    { top: -7.2, width: px * 0.62, dur: 1.4 },
  ];
  return (
    <g transform={`translate(${base.x} ${base.y}) matrix(1 0.5 0 1 0 0)`} opacity={0.9} pointerEvents="none">
      {bars.map((bar, i) => (
        <rect
          key={i}
          x={1.5}
          y={bar.top}
          width={bar.width}
          height={1.1}
          rx={0.4}
          fill={BAR_COLOR[color] ?? "#e0f2fe"}
          className="ol-bar"
          style={{ animationDuration: `${bar.dur}s`, animationDelay: `-${((seed * 0.37 + i * 0.61) % bar.dur).toFixed(2)}s` }}
        />
      ))}
    </g>
  );
}

// SCREENSAVER ON A DESK NOBODY IS ASSIGNED TO: two dim bars drifting slowly on the dark panel, a few
// seconds after the scene settles (the delay lives in .ol-screensaver). Static and dim under reduced motion.
function Screensaver({ x, y, z, seed }: { x: number; y: number; z: number; seed: number }) {
  const base = project(x, y, z);
  return (
    <g transform={`translate(${base.x} ${base.y}) matrix(1 0.5 0 1 0 0)`} data-testid="desk-screensaver" pointerEvents="none">
      {[
        { top: -3.4, width: 3 },
        { top: -6.4, width: 5 },
      ].map((bar, i) => (
        <rect
          key={i}
          x={1.5 + i * 2}
          y={bar.top}
          width={bar.width}
          height={0.9}
          fill="#38bdf8"
          className="ol-screensaver"
          style={{ animationDelay: `${(3 + ((seed + i * 1.7) % 3)).toFixed(2)}s` }}
        />
      ))}
    </g>
  );
}

// ONE FLAT PANEL MONITOR: graphite shell, a lit (or dark) screen inset on its camera-facing face
function Monitor({ x, y, w, screen }: { x: number; y: number; w: number; screen: string | null }) {
  const face = y + SCREEN_D;
  return (
    <>
      <Slab x={x} y={y} z={SCREEN_Z} w={w} d={SCREEN_D} h={SCREEN_H} color="#2b3038" chamfer />
      <polygon points={facePoints("x", face, x + 0.012, w - 0.024, SCREEN_Z + 0.012, SCREEN_H - 0.024)} fill={screen ?? "#161b22"} />
      <polygon points={facePoints("x", face, x + 0.012, w - 0.024, SCREEN_Z + 0.012, SCREEN_H - 0.024)} fill="url(#mat-screen)" />
    </>
  );
}

// a closed-loop of small desk objects; each is a handful of nodes
function DeskPlant({ x, y, seed }: { x: number; y: number; seed: number }) {
  const top = project(x, y, T + 0.06);
  const pot = ["#c8674a", "#e9e2d6", "#3f7f7a"][seed % 3];
  return (
    <>
      <IsoCylinder x={x} y={y} z={T} r={0.035} h={0.055} color={pot} taper={0.8} gloss={false} />
      <ellipse cx={top.x - 2} cy={top.y - 2} rx={2.6} ry={1.8} fill="#3f7f4a" />
      <ellipse cx={top.x + 2} cy={top.y - 2.5} rx={2.4} ry={1.7} fill="#4f9a55" />
      <ellipse cx={top.x} cy={top.y - 4.2} rx={2.2} ry={1.6} fill="#6bb36a" />
    </>
  );
}

function Clutter({ kind, x, y, seed }: { kind: number; x: number; y: number; seed: number }) {
  const accent = [FABRIC.terracotta, FABRIC.teal, FABRIC.mustard, "#6d5bd0", "#d0587e"][seed % 5];
  switch (kind) {
    case 0:
      return <DeskPlant x={x + 0.05} y={y + 0.05} seed={seed} />;
    case 1: {
      // water bottle
      return (
        <>
          <IsoCylinder x={x + 0.04} y={y + 0.04} z={T} r={0.022} h={0.1} color={accent} gloss />
          <IsoCylinder x={x + 0.04} y={y + 0.04} z={T + 0.1} r={0.016} h={0.015} color="#e9e2d6" gloss={false} />
        </>
      );
    }
    case 2: {
      // a loose stack of printouts, slightly askew
      return (
        <>
          <polygon points={quadPoints(x, y, T + 0.004, 0.15, 0.11)} fill="#f6f3ec" stroke="rgba(29,27,38,0.3)" strokeWidth={0.4} />
          <polygon points={quadPoints(x + 0.02, y + 0.015, T + 0.008, 0.15, 0.11)} fill="#fbfaf6" stroke="rgba(29,27,38,0.3)" strokeWidth={0.4} />
          <line {...lineAt(x + 0.05, y + 0.05, x + 0.14, y + 0.05)} stroke="#8a8f99" strokeWidth={0.5} />
        </>
      );
    }
    case 3: {
      // notebook and pen
      const a = project(x + 0.03, y + 0.1, T + 0.02);
      return (
        <>
          <Slab x={x} y={y} z={T} w={0.12} d={0.09} h={0.012} color={accent} stroke="rgba(29,27,38,0.4)" />
          <line x1={a.x} y1={a.y} x2={a.x + 5} y2={a.y - 1} stroke="#1d1b26" strokeWidth={0.7} strokeLinecap="round" />
        </>
      );
    }
    case 4: {
      // headset lying on the desk: a band arc and two ear cups
      const c = project(x + 0.07, y + 0.06, T + 0.02);
      return (
        <>
          <path d={`M${c.x - 4},${c.y + 1} Q${c.x},${c.y - 5} ${c.x + 4},${c.y + 1}`} fill="none" stroke="#2b3038" strokeWidth={1.3} strokeLinecap="round" />
          <ellipse cx={c.x - 4} cy={c.y + 1.2} rx={1.8} ry={1.4} fill={accent} stroke={INK} strokeWidth={0.4} />
          <ellipse cx={c.x + 4} cy={c.y + 1.2} rx={1.8} ry={1.4} fill={accent} stroke={INK} strokeWidth={0.4} />
        </>
      );
    }
    case 5: {
      // framed photo, turned toward the chair
      return <Slab x={x} y={y} z={T} w={0.07} d={0.015} h={0.06} color="#3a2f28" right={shade(accent, 1.2)} />;
    }
    case 6: {
      // a tiny figurine: a rubber duck
      const c = project(x + 0.03, y + 0.03, T + 0.02);
      return (
        <>
          <ellipse cx={c.x} cy={c.y} rx={2.2} ry={1.6} fill="#f0c35a" stroke={INK} strokeWidth={0.3} />
          <circle cx={c.x + 1.2} cy={c.y - 2} r={1.2} fill="#f0c35a" stroke={INK} strokeWidth={0.3} />
          <rect x={c.x + 2.2} y={c.y - 2.2} width={1} height={0.6} fill="#e07a3a" />
        </>
      );
    }
    case 8: {
      // a tiny cactus in a striped pot
      const c = project(x + 0.03, y + 0.03, T + 0.05);
      return (
        <>
          <IsoCylinder x={x + 0.03} y={y + 0.03} z={T} r={0.025} h={0.04} color={accent} gloss={false} />
          <path d={`M${c.x - 1.2},${c.y + 0.5}v-4a1.2 1.2 0 0 1 2.4 0v4zM${c.x + 1.2},${c.y - 1.5}h1.2v-1.6`} fill="#5f9a5a" stroke="#3c6f43" strokeWidth={0.4} />
        </>
      );
    }
    case 9: {
      // a little desk robot figurine, the team mascot
      const c = project(x + 0.03, y + 0.03, T);
      return (
        <>
          <rect x={c.x - 2} y={c.y - 4.5} width={4} height={3.4} rx={0.8} fill={accent} stroke={INK} strokeWidth={0.3} />
          <rect x={c.x - 1.6} y={c.y - 7.4} width={3.2} height={2.6} rx={0.9} fill="#e9e2d6" stroke={INK} strokeWidth={0.3} />
          <path d={`M${c.x - 0.8},${c.y - 6.2}h0.4M${c.x + 0.4},${c.y - 6.2}h0.4M${c.x},${c.y - 7.4}v-1.2`} stroke="#1d1b26" strokeWidth={0.5} />
        </>
      );
    }
    case 10: {
      // a half-eaten bag of snacks
      const c = project(x + 0.05, y + 0.04, T);
      return <path d={`M${c.x - 3},${c.y}l0.6,-4.2l4.6,-0.6l1,4z`} fill={accent} stroke={INK} strokeWidth={0.35} />;
    }
    default: {
      // phone face down
      return <Slab x={x} y={y} z={T} w={0.05} d={0.09} h={0.008} color="#2b3038" />;
    }
  }
}

function lineAt(x1: number, y1: number, x2: number, y2: number) {
  const a = project(x1, y1, T + 0.01);
  const b = project(x2, y2, T + 0.01);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

const MUG_Z = T;
const MUG_R = 0.03;
const MUG_H = 0.06;

// TEAM CERAMIC MUG: cream body with a teal band, a handle on the camera side and coffee inside the
// rim; while its owner is at the desk, a soft steam wisp. `lifted`: its engineer is taking a sip, so
// only the coaster ring is left on the desk.
function SreMug({ x, y, hot, lifted = false }: { x: number; y: number; hot: boolean; lifted?: boolean }) {
  const base = project(x, y, MUG_Z);
  const rim = project(x, y, MUG_Z + MUG_H);
  if (lifted) {
    return (
      <g data-testid="sre-mug-lifted" pointerEvents="none">
        <ellipse cx={base.x} cy={base.y} rx={1.8} ry={0.9} fill="none" stroke="#4a2c18" strokeWidth={0.5} opacity={0.5} />
      </g>
    );
  }
  const band = project(x, y, MUG_Z + 0.025);
  return (
    <g data-testid="sre-mug" pointerEvents="none">
      <path data-part="handle" d={`M${rim.x - 0.4},${rim.y + 1.2} q-3.2,0.6 -2.6,2.4 q0.4,1.4 2.6,1.2`} fill="none" stroke="#e9e2d6" strokeWidth={0.9} />
      <g data-part="body">
        <IsoCylinder x={x} y={y} z={MUG_Z} r={MUG_R} h={MUG_H} color="#f4efe6" />
      </g>
      <rect data-part="band" x={band.x - 1.35} y={band.y - 1} width={2.7} height={0.9} fill={FABRIC.teal} />
      <ellipse data-part="coffee" cx={rim.x} cy={rim.y} rx={1.05} ry={0.52} fill="#4a2c18" />
      {hot && (
        <g className="ol-pixel-steam">
          <path d={`M${rim.x},${rim.y - 1.5} q-1,-1.5 0,-3 q1,-1.5 0,-3`} fill="none" stroke="#e8e4dc" strokeWidth={0.6} opacity={0.75} />
        </g>
      )}
    </g>
  );
}

export type DeskFinish = "oak" | "laminate";
const FELT = [FABRIC.teal, FABRIC.sage, FABRIC.mustard, FABRIC.ink];

// THE DESK ITSELF (top, frame, privacy screen, tower, monitors, keyboard) shared by assigned and
// reserve desks. Everything here sits behind the seated person; the chair's back and the side
// pedestal are drawn later (DeskChairBack) so the person is genuinely in the chair.
export function DeskAssembly({
  x,
  y,
  seed,
  screen,
  screensaver,
  finish,
  clutter,
  lampOn,
  monitorSeed,
}: {
  x: number;
  y: number;
  seed: number;
  screen: string | null;
  screensaver: boolean;
  finish: DeskFinish;
  clutter: number;
  lampOn: boolean;
  monitorSeed: number;
}) {
  const setup = seed % 3; // 0 dual, 1 ultrawide, 2 monitor + laptop
  const felt = FELT[Math.abs(Math.round(y * 3)) % FELT.length];
  const frame = finish === "oak" ? METAL.graphite : "#e7e3dc";
  const lampLeft = (seed >> 3) % 2 === 0;
  const kb = { x: x + DESK_KEYBOARD_OFFSET.x - 0.16, y: y + DESK_KEYBOARD_OFFSET.y - 0.05 };
  // free spots for personal things: front-left, back-right, back-left
  const spots = [
    { x: x + 0.05, y: y + 0.36 },
    { x: x + (lampLeft || setup === 2 ? 0.8 : 0.07), y: y + 0.19 },
    { x: x + 0.58, y: y + 0.21 },
    { x: x + 0.18, y: y + 0.38 },
  ];
  // personal things, chosen per desk from the seed (eleven kinds, so neighbours rarely match)
  const kinds = [seed % 11, (seed >> 5) % 11, (seed >> 9) % 11, (seed >> 13) % 11];
  const rich = useRichInterior();
  const screens: Array<{ x: number; w: number }> =
    setup === 0 ? [{ x: x + 0.13, w: 0.36 }, { x: x + 0.51, w: 0.36 }] : setup === 1 ? [{ x: x + 0.17, w: 0.66 }] : [{ x: x + 0.38, w: 0.4 }];
  const glow = project(x + 0.5, y + 0.3, T);
  const grommet = project(x + 0.68, y + 0.07, T + 0.001);
  // cable spine: from the cable beam under the top down the back leg to the floor box
  const spineTop = project(x + DESK_W - 0.13, y + 0.07, T - 0.08);
  const spineBot = project(x + DESK_W - 0.13, y + 0.07, 0.01);
  const spine = `M${spineTop.x},${spineTop.y}L${spineBot.x},${spineBot.y}`;

  return (
    <g>
      {/* frame: two sled legs with a foot bar, and a cable beam along the back */}
      {[0.03, DESK_W - 0.065].map((dx) => (
        <g key={dx}>
          <Slab x={x + dx} y={y + 0.04} z={0} w={0.035} d={DESK_D - 0.08} h={0.025} color={frame} />
          <Slab x={x + dx} y={y + 0.06} z={0.025} w={0.035} d={0.035} h={T - 0.05} color={frame} />
          <Slab x={x + dx} y={y + DESK_D - 0.1} z={0.025} w={0.035} d={0.035} h={T - 0.05} color={frame} />
        </g>
      ))}
      <Slab x={x + 0.06} y={y + 0.05} z={T - 0.09} w={DESK_W - 0.12} d={0.03} h={0.04} color={frame} />
      <PcTower x={x + 0.08} y={y + 0.12} />
      {/* felt privacy screen along the back edge */}
      <IsoBox x={x + 0.01} y={y} z={T - 0.12} w={DESK_W - 0.02} d={0.03} h={0.36} color={felt} chamfer />
      {/* the top */}
      <IsoBox
        x={x}
        y={y}
        z={T - 0.025}
        w={DESK_W}
        d={DESK_D}
        h={0.025}
        fillTop={finish === "oak" ? "url(#mat-oak)" : "url(#mat-laminate)"}
        color={finish === "oak" ? "#b5845a" : "#d6cfc3"}
        chamfer
      />
      {/* edge banding on the two lit edges of the top, and the cable grommet by the monitor post */}
      <polyline points={`${pt(x + 0.03, y + DESK_D, T - 0.002)} ${pt(x + DESK_W, y + DESK_D, T - 0.002)} ${pt(x + DESK_W, y + 0.03, T - 0.002)}`} stroke={finish === "oak" ? "#f2d6aa" : "#ffffff"} strokeWidth={0.6} opacity={0.75} fill="none" />
      <ellipse cx={grommet.x} cy={grommet.y} rx={2.3} ry={1.15} fill="#2b3038" stroke={METAL.aluDark} strokeWidth={0.5} />
      {rich && <path d={spine} stroke="#3a404a" strokeWidth={2} strokeDasharray="1.6 0.7" fill="none" />}
      {/* monitor arms: one post clamped behind the screens */}
      <Slab x={x + 0.48} y={y + 0.04} z={T} w={0.035} d={0.035} h={0.2} color={METAL.aluDark} />
      {setup === 2 && <Laptop x={x + 0.06} y={y + 0.12} screen={screen} />}
      {screens.map((s, i) => (
        <Monitor key={i} x={s.x} y={y + SCREEN_Y} w={s.w} screen={screen} />
      ))}
      {screensaver &&
        [0, 1].map((i) => {
          const s = screens[Math.min(i, screens.length - 1)];
          const sx = screens.length === 1 ? s.x + (i === 0 ? 0 : s.w / 2) : s.x;
          return <Screensaver key={i} x={sx} y={y + SCREEN_Y + SCREEN_D} z={SCREEN_Z + 0.01} seed={monitorSeed + i * 2} />;
        })}
      {screen &&
        screens.map((s, i) => (
          <MonitorBars key={i} x={s.x} y={y + SCREEN_Y + SCREEN_D} z={SCREEN_Z + 0.01} seed={monitorSeed + i * 2} color={screen} width={Math.min(s.w, 0.4)} />
        ))}
      {/* sticky notes on the bezel of the first screen */}
      {clutter > 0 && <StickyNote x={screens[0].x + 0.02} y={y + SCREEN_Y + SCREEN_D} z={SCREEN_Z + SCREEN_H - 0.01} color={["#f7d65a", "#f2a6b5", "#9fd8c4"][seed % 3]} />}
      {clutter > 2 && rich && <StickyNote x={screens[screens.length - 1].x + screens[screens.length - 1].w - 0.1} y={y + SCREEN_Y + SCREEN_D} z={SCREEN_Z + 0.03} color={["#a7c7f2", "#f6b26b", "#f7d65a"][(seed >> 4) % 3]} />}
      {/* keyboard, mouse pad and mouse */}
      <polygon points={quadPoints(kb.x - 0.03, kb.y - 0.03, T + 0.002, 0.58, 0.16)} fill={shade(felt, 0.7)} opacity={0.85} />
      <Slab x={kb.x} y={kb.y} z={T} w={0.32} d={0.1} h={0.012} color="#2b3038" top="#3a404a" />
      <polygon points={quadPoints(kb.x + 0.02, kb.y + 0.015, T + 0.0125, 0.28, 0.07)} fill="url(#mat-perf)" opacity={0.6} />
      <IsoCylinder x={kb.x + 0.42} y={kb.y + 0.05} z={T} r={0.022} h={0.012} color="#e7e3dc" gloss={false} />
      {/* personal things: assigned desks fill up, vacant desks stay tidy */}
      {Array.from({ length: clutter }, (_, i) => (
        <Clutter key={i} kind={kinds[i]} x={spots[i].x} y={spots[i].y} seed={seed + i} />
      ))}
      <DeskLamp x={x + (lampLeft ? 0.03 : 0.86)} y={y + 0.05} z={T} lit={lampOn} color={lampLeft ? "#2f3a4a" : FABRIC.terracotta} />
      {screen && <ellipse cx={glow.x} cy={glow.y} rx={20} ry={8} fill={screen} pointerEvents="none" style={{ opacity: "calc(0.06 + 0.22 * var(--night, 0))" }} />}
    </g>
  );
}

// OPEN LAPTOP ON THE DESK: a thin base and a lid tilted back, its screen facing the sitter
function Laptop({ x, y, screen }: { x: number; y: number; screen: string | null }) {
  const lid = `${pt(x, y, T + 0.012)} ${pt(x + 0.26, y, T + 0.012)} ${pt(x + 0.26, y - 0.03, T + 0.15)} ${pt(x, y - 0.03, T + 0.15)}`;
  return (
    <>
      <Slab x={x} y={y} z={T} w={0.26} d={0.17} h={0.012} color={METAL.alu} />
      <polygon points={lid} fill={screen ?? "#1d232b"} stroke="#8a949e" strokeWidth={0.8} />
      <polygon points={lid} fill="url(#mat-screen)" />
    </>
  );
}

function pt(x: number, y: number, z: number) {
  const p = project(x, y, z);
  return `${p.x},${p.y}`;
}

// ---- the task chair, in two layers ----------------------------------------------------------------

const SEAT_W = 0.34;
const SEAT_D = 0.31;

// BASE, COLUMN, SEAT CUSHION AND THE FAR (-x) ARMREST: drawn before the person sitting on it
export function ChairSeat({ cx, cy, ergonomic, turned = false, tone, facing = "-y" }: { cx: number; cy: number; ergonomic: boolean; turned?: boolean; tone?: string; facing?: "-y" | "+y" }) {
  const hub = project(cx, cy, 0.05);
  const legs = [0, 72, 144, 216, 288].map((deg) => {
    const a = ((deg + 18) * Math.PI) / 180;
    return project(cx + Math.cos(a) * 0.2, cy + Math.sin(a) * 0.2, 0.025);
  });
  const cushion = tone ?? (ergonomic ? "#2f3a4a" : "#4a5565");
  return (
    <>
      <ellipse cx={hub.x + 2} cy={project(cx, cy, 0).y + 1} rx={13} ry={6} fill="rgba(29,27,38,0.22)" />
      <path d={legs.map((l) => `M${hub.x},${hub.y}L${l.x},${l.y}`).join("")} stroke="#2b3038" strokeWidth={1.8} strokeLinecap="round" />
      {legs.map((l, i) => (
        <circle key={i} cx={l.x} cy={l.y + 0.8} r={1} fill="#1d1b26" />
      ))}
      <Slab x={cx - 0.018} y={cy - 0.018} z={0.05} w={0.036} d={0.036} h={SEAT_Z - 0.1} color={METAL.alu} stroke="none" />
      {/* a chair facing the camera has its back on the far side: drawn with the seat, before the sitter */}
      {facing === "+y" && <ChairBackrest cx={cx} cy={cy} ergonomic={ergonomic} tone={tone} facing="+y" />}
      <IsoBox x={cx - SEAT_W / 2} y={cy - SEAT_D / 2} z={SEAT_Z - 0.06} w={SEAT_W} d={SEAT_D} h={0.06} color={cushion} chamfer />
      {ergonomic && !turned && <Armrest x={cx - SEAT_W / 2 - 0.035} cy={cy} />}
      {ergonomic && turned && <ArmrestAlongX cy={cy - SEAT_D / 2 - 0.035} cx={cx} />}
    </>
  );
}

function Armrest({ x, cy }: { x: number; cy: number }) {
  return (
    <>
      <Slab x={x + 0.005} y={cy - 0.02} z={SEAT_Z - 0.03} w={0.025} d={0.04} h={0.13} color="#2b3038" stroke="none" />
      <IsoBox x={x} y={cy - 0.12} z={SEAT_Z + 0.1} w={0.035} d={0.2} h={0.025} color="#2b3038" chamfer />
    </>
  );
}

function ArmrestAlongX({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <Slab x={cx - 0.02} y={cy + 0.005} z={SEAT_Z - 0.03} w={0.04} d={0.025} h={0.13} color="#2b3038" stroke="none" />
      <IsoBox x={cx - 0.12} y={cy} z={SEAT_Z + 0.1} w={0.2} d={0.035} h={0.025} color="#2b3038" chamfer />
    </>
  );
}

// BACKREST (and the near +x armrest): drawn after the person, on the camera side of the seat. The
// standard chair has an upholstered back; the ergonomic upgrade a taller mesh back with a lumbar pad.
export function ChairBackrest({ cx, cy, ergonomic, turned = false, tone, facing = "-y" }: { cx: number; cy: number; ergonomic: boolean; turned?: boolean; tone?: string; facing?: "-y" | "+y" }) {
  const top = ergonomic ? BACK_TOP_Z : BACK_TOP_Z - 0.05;
  const z0 = SEAT_Z + 0.06;
  const backColor = tone ?? (ergonomic ? "#2b3038" : "#4a5565");
  const mesh = ergonomic && !tone;
  if (facing === "+y") {
    // the sitter faces the camera: the back stands on the far (-y) side of the seat
    const by = cy - SEAT_D / 2 - 0.05;
    return (
      <>
        <IsoBox x={cx - 0.155} y={by} z={z0} w={0.31} d={0.05} h={top - z0} color={backColor} chamfer />
        <Slab x={cx - 0.02} y={by + 0.03} z={SEAT_Z - 0.02} w={0.04} d={0.03} h={0.1} color="#2b3038" stroke="none" />
      </>
    );
  }
  if (turned) {
    // swivelled a quarter turn: the back now runs along the seat's +x side
    const bx = cx + SEAT_W / 2 - 0.01;
    return (
      <>
        <Slab x={bx - 0.02} y={cy - 0.02} z={SEAT_Z - 0.02} w={0.03} d={0.04} h={0.12} color="#2b3038" stroke="none" />
        <IsoBox x={bx} y={cy - 0.15} z={z0} w={0.05} d={0.3} h={top - z0} color={backColor} fillLeft={mesh ? "url(#mat-mesh)" : undefined} chamfer />
        {ergonomic && <ArmrestAlongX cx={cx} cy={cy + SEAT_D / 2} />}
      </>
    );
  }
  const by = cy + SEAT_D / 2;
  return (
    <>
      {/* spine from the seat to the back */}
      <Slab x={cx - 0.02} y={by - 0.01} z={SEAT_Z - 0.02} w={0.04} d={0.03} h={0.12} color="#2b3038" stroke="none" />
      <IsoBox x={cx - 0.155} y={by} z={z0} w={0.31} d={0.05} h={top - z0} color={backColor} fillRight={mesh ? "url(#mat-mesh)" : undefined} chamfer />
      {!mesh && <polyline points={`${pt(cx - 0.13, by + 0.051, z0 + (top - z0) * 0.45)} ${pt(cx + 0.13, by + 0.051, z0 + (top - z0) * 0.45)}`} stroke="rgba(255,255,255,0.22)" strokeWidth={0.5} strokeDasharray="1 0.8" fill="none" />}
      {mesh && <Slab x={cx - 0.1} y={by + 0.05} z={z0 + 0.06} w={0.2} d={0.012} h={0.05} color={FABRIC.teal} stroke="none" />}
      {ergonomic && <Armrest x={cx + SEAT_W / 2} cy={cy} />}
    </>
  );
}

// MOBILE PEDESTAL beside the chair (the desk-return footprint): three drawers, something on top
export function DeskPedestal({ x, y, seed, finish }: { x: number; y: number; seed: number; finish: DeskFinish }) {
  const body = finish === "oak" ? "#5b6470" : "#7d8792";
  const front = finish === "oak" ? "#c99a6b" : "#e4ddd2";
  const top = (seed >> 7) % 4;
  const P = { x: x + 0.86, y: y + 0.6, w: 0.24, d: 0.32, h: 0.28 };
  const drawers = [0.1, 0.19].map((z) => {
    const a = project(P.x, P.y + P.d, z);
    const b = project(P.x + P.w, P.y + P.d, z);
    return <line key={z} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(29,27,38,0.4)" strokeWidth={0.6} />;
  });
  return (
    <g pointerEvents="none">
      <IsoBox x={P.x} y={P.y} z={0.015} w={P.w} d={P.d} h={P.h} color={body} fillRight={front} />
      {drawers}
      {top === 1 && <IsoBox x={P.x + 0.02} y={P.y + 0.03} z={P.h + 0.015} w={P.w - 0.04} d={P.d - 0.06} h={0.03} color={FELT[seed % FELT.length]} />}
      {top === 2 && <Backpack x={P.x + 0.04} y={P.y + 0.08} color={FELT[(seed >> 2) % FELT.length]} />}
      {top === 3 && <DeskPlantFloor x={P.x + 0.12} y={P.y + 0.16} />}
    </g>
  );
}

function Backpack({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <>
      <IsoBox x={x} y={y} z={0.295} w={0.16} d={0.1} h={0.14} color={color} chamfer />
      <Slab x={x + 0.03} y={y + 0.1} z={0.32} w={0.1} d={0.02} h={0.06} color={tint(color, 0.8)} stroke="none" />
    </>
  );
}

function DeskPlantFloor({ x, y }: { x: number; y: number }) {
  const top = project(x, y, 0.38);
  return (
    <>
      <IsoCylinder x={x} y={y} z={0.295} r={0.05} h={0.07} color="#e9e2d6" taper={0.8} gloss={false} />
      <ellipse cx={top.x - 2.5} cy={top.y} rx={3.4} ry={2.4} fill="#3f7f4a" />
      <ellipse cx={top.x + 2.5} cy={top.y - 0.5} rx={3.2} ry={2.2} fill="#4f9a55" />
      <ellipse cx={top.x} cy={top.y - 3} rx={2.8} ry={2} fill="#6bb36a" />
    </>
  );
}

// ISOMETRIC WORKSTATION FOR ONE MICROSERVICE. the desk is furniture only: the engineer who works here
// is a walking sprite (rosterStage) that sits down once they arrive, and a desk nobody is assigned to
// shows a quiet vacancy marker instead of a made-up occupant. Only the part of the chair *behind* the
// sitter is drawn here; DeskChairBack draws the rest after the roster band.
function EngineerDesk({ service, x, y, selected, onSelect, onHover, onLeave }: EngineerDeskProps) {
  const t = useTranslation();
  const dismissRunAnimation = useGameStore((s) => s.dismissRunAnimation);
  const ergonomic = useGameStore((s) => s.telemetry.purchased_upgrades.includes("ergonomic_chairs"));
  const assigned = useGameStore((s) => officeStaff(s).some((e) => e.assigned_service_id === service.id));
  const night = useGameStore((s) => isNightHour(sceneHour(s.telemetry)));
  const lampOn = useGameStore((s) => isLampHour(sceneHour(s.telemetry)));
  const ackAnim = useGameStore((s) => s.runAnimations.find((a) => a.serviceId === service.id && a.kind === "acknowledge"));
  const mitigating = useGameStore((s) => s.runAnimations.some((a) => a.serviceId === service.id && a.kind === "mitigate"));
  const investigating = useGameStore((s) =>
    s.telemetry.active_incidents.some((i) => i.id === s.triageIncidentId && i.service_id === service.id)
  );
  const seated = useRosterStage((s) => s.walkers.some((w) => w.seated && w.nodeId === seatNodeId(service.id)));
  const mugLifted = useDeskLife((s) => Boolean(s.sipping[service.id]));
  // the service just came back: pixel confetti over the desk, in step with the rack's RESTORED scan
  const restored = useGameStore((s) => s.runAnimations.some((a) => a.serviceId === service.id && a.kind === "recover"));
  const pressRef = useRef<SVGGElement>(null);

  // the acknowledge pulse is consumed by the engineer sprite; the desk (always mounted) retires it
  useEffect(() => {
    if (!ackAnim) return;
    const timer = setTimeout(() => dismissRunAnimation(ackAnim.id), ACK_ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [ackAnim, dismissRunAnimation]);

  const seed = deskSeed(service.id);
  const monitorColor = assigned
    ? deskScreenColor({ status: service.status, investigating, mitigating, engineerPresent: seated })
    : null;
  // the engineer is on the books but away from the desk (walking, at the vault, on a break): leaving
  // the desk rolls the chair back into the aisle and swivels it a quarter turn
  const chairOut = assigned && !seated;
  const cx = x + SEAT_OFFSET.x;
  const cy = y + SEAT_OFFSET.y;
  const chairBase = project(cx, cy, 0.02);
  const push = project(0.06, 0.16);
  const vacantLabel = project(cx, cy, 0.75);
  const burstAt = project(x + 0.5, y + 0.3, 0.8);
  const finish: DeskFinish = Math.round(y) % 2 === 0 ? "oak" : "laminate";
  const padPoints = quadPoints(x - 0.08, y - 0.08, 0.026, DESK_W + 0.24, 1.18);

  return (
    <g
      ref={pressRef}
      data-service-id={service.id}
      onClick={(e) => {
        e.stopPropagation();
        // squash & stretch: the desk presses into the floor and springs back
        replayClass(pressRef.current, "ol-press");
        onSelect(service.id);
      }}
      onMouseEnter={(e) => onHover(service.id, e)}
      onMouseMove={(e) => onHover(service.id, e)}
      onMouseLeave={onLeave}
      className="cursor-pointer"
    >
      <GroundShadow x={x + 0.55} y={y + 0.5} rx={26} ry={12} />
      {/* selection highlight pad on the floor around desk and chair */}
      <polygon points={padPoints} fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth={1.2} strokeDasharray="4 3" opacity={selected ? 1 : 0} />

      <DeskAssembly
        x={x}
        y={y}
        seed={seed}
        screen={monitorColor}
        screensaver={!assigned}
        finish={finish}
        clutter={assigned ? 4 : 1}
        lampOn={lampOn}
        monitorSeed={x * 3 + y}
      />
      <SreMug x={x + 0.9} y={y + 0.33} hot={seated && !mugLifted} lifted={mugLifted} />
      {monitorColor && night && <ellipse cx={project(x + 0.5, y + 0.15, T + 0.2).x} cy={project(x + 0.5, y + 0.15, T + 0.2).y} rx={18} ry={9} fill={monitorColor} opacity={0.12} pointerEvents="none" />}

      <g
        className="ol-chair"
        data-testid="desk-chair"
        data-state={chairOut ? "out" : "in"}
        data-model={ergonomic ? "ergonomic" : "standard"}
        style={{ transform: chairOut ? `translate(${push.x}px, ${push.y}px)` : undefined }}
      >
        <ChairSeat cx={cx} cy={cy} ergonomic={ergonomic} turned={chairOut} />
        {/* nobody is in it: the swivelled back can be drawn with the seat */}
        {chairOut && <ChairBackrest cx={cx} cy={cy} ergonomic={ergonomic} turned />}
      </g>

      {/* vacancy marker: a dashed ring on the empty chair and a muted tag */}
      {!assigned && (
        <g opacity={0.65} pointerEvents="none">
          <ellipse cx={chairBase.x} cy={chairBase.y} rx={11} ry={5.5} fill="none" stroke="#94a3b8" strokeWidth={0.8} strokeDasharray="2 2" />
          <text
            x={vacantLabel.x}
            y={vacantLabel.y}
            textAnchor="middle"
            fill="#64748b"
            style={{ fontSize: 5, fontWeight: 700, fontFamily: "monospace", letterSpacing: "0.12em" }}
          >
            {t.officeLife.vacantDesk}
          </text>
        </g>
      )}
      {restored && <PixelBurst x={burstAt.x} y={burstAt.y} count={10} testId="desk-burst" />}
      {/* the engineer on this service earns xp for the resolution (formulas.py): the chip says so where it happened */}
      {restored && assigned && <WorldChip x={burstAt.x} y={burstAt.y - 12} label="+XP" tone="good" testId="desk-chip-xp" delayMs={400} />}
    </g>
  );
}

export default memo(EngineerDesk);

// SECOND PAINTER PASS FOR A SERVICE DESK: the chair back and near armrest (on the camera side of the
// sitter) plus the pedestal beside the chair. EngineeringFloor renders it right after the roster band
// that holds this desk's seat, so a seated engineer sits *in* the chair. When the chair is rolled out
// (its engineer away), EngineerDesk already drew the whole chair and this draws only the pedestal.
export const DeskChairBack = memo(function DeskChairBack({ serviceId, x, y }: { serviceId: string; x: number; y: number }) {
  const ergonomic = useGameStore((s) => s.telemetry.purchased_upgrades.includes("ergonomic_chairs"));
  const assigned = useGameStore((s) => officeStaff(s).some((e) => e.assigned_service_id === serviceId));
  const seated = useRosterStage((s) => s.walkers.some((w) => w.seated && w.nodeId === seatNodeId(serviceId)));
  const seed = deskSeed(serviceId);
  const finish: DeskFinish = Math.round(y) % 2 === 0 ? "oak" : "laminate";
  const chairOut = assigned && !seated;
  return (
    <g pointerEvents="none" data-testid="desk-chair-back" data-state={chairOut ? "out" : "in"}>
      {!chairOut && <ChairBackrest cx={x + SEAT_OFFSET.x} cy={y + SEAT_OFFSET.y} ergonomic={ergonomic} />}
      <DeskPedestal x={x} y={y} seed={seed} finish={finish} />
    </g>
  );
});
