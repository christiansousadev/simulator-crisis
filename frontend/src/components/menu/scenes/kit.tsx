import { memo, ReactNode, useLayoutEffect, useRef, useState } from "react";
import { LightGradients } from "../../office/FloorDecals";
import IsoBox, { IsoCylinder, Slab, facePoints, quadPoints } from "../../office/IsoBox";
import { project, shade } from "../../office/isoMath";
import { FABRIC, METAL } from "../../office/OfficeProps";
import { SceneScale } from "./sceneScale";
import "./scenes.css";

// THE SET WORKSHOP: rooms in cutaway, light, and the furniture the office does not have (desks seen from
// the front, wall screens, vans, cases). Same projection, same light direction (upper left) and same
// proportions as the office, so a menu scene reads as another corner of the same company.

export const H = 2.35;
const p = (x: number, y: number, z = 0) => { const q = project(x, y, z); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; };
export type Hour = "day" | "dusk" | "night" | "dawn";
export const SKY: Record<Hour, { top: string; low: string; city: string; lit: string; glass: string }> = {
  day: { top: "#a9d3e2", low: "#eef3df", city: "#a7bfc4", lit: "#c5d7d8", glass: "#cfe6ea" },
  dusk: { top: "#43587c", low: "#f2ad72", city: "#4d5270", lit: "#ffd98a", glass: "#7a7f98" },
  night: { top: "#0b1a2b", low: "#29485c", city: "#142a3c", lit: "#ffd98a", glass: "#1a3347" },
  dawn: { top: "#33486b", low: "#f0b287", city: "#4a5a76", lit: "#ffe3a8", glass: "#8b8ea6" },
};

// THE FRAME: covers its box like a photograph; `focus` moves the crop toward the action
export function SceneCanvas({ children, view = [-190, -122, 380, 318], label, className = "", shift = 0 }: {
  children: ReactNode; view?: readonly [number, number, number, number]; label?: string; className?: string;
  /** scene units the action moves to the left, to clear the paperwork hanging on the right (wide screens) */
  shift?: number;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const scale = useRef(2);
  const [vx, vy, vw, vh] = view;
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.innerWidth <= 820);
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => {
      setNarrow(window.innerWidth <= 820);
      const r = el.getBoundingClientRect();
      if (r.width) scale.current = Math.max(r.width / vw, r.height / vh);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [vw, vh]);
  return (
    <SceneScale.Provider value={scale}>
      <svg ref={svg} viewBox={`${vx + (narrow ? 0 : shift)} ${vy} ${vw} ${vh}`} preserveAspectRatio="xMidYMid slice" className={`ms-canvas ${className}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <SceneDefs />
        {children}
      </svg>
    </SceneScale.Provider>
  );
}

const SceneDefs = memo(function SceneDefs() {
  return (
    <defs>
      <LightGradients />
      <radialGradient id="groundShadowGradient" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(15,23,42,0.32)" />
        <stop offset="100%" stopColor="rgba(15,23,42,0)" />
      </radialGradient>
      {(Object.keys(SKY) as Hour[]).map((h) => (
        <linearGradient key={h} id={`ms-sky-${h}`} x2="0" y2="1"><stop stopColor={SKY[h].top} /><stop offset="1" stopColor={SKY[h].low} /></linearGradient>
      ))}
      <radialGradient id="ms-contact"><stop stopColor="#15211f" stopOpacity=".42" /><stop offset=".55" stopColor="#15211f" stopOpacity=".24" /><stop offset="1" stopColor="#15211f" stopOpacity="0" /></radialGradient>
      {[["warm", "#ffdf9a"], ["cool", "#9fe6ff"], ["red", "#ff5a3c"], ["mint", "#8df5c4"], ["white", "#fffbe8"]].map(([id, c]) => (
        <radialGradient key={id} id={`ms-light-${id}`}><stop stopColor={c} stopOpacity=".85" /><stop offset=".45" stopColor={c} stopOpacity=".32" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
      ))}
      <linearGradient id="ms-cone" x2="0" y2="1"><stop stopColor="#ffe6ad" stopOpacity=".55" /><stop offset="1" stopColor="#ffe6ad" stopOpacity="0" /></linearGradient>
      <pattern id="ms-boards" width="96" height="16" patternUnits="userSpaceOnUse">
        <rect width="96" height="16" fill="#cf9d70" /><path d="M0 0h40v8H0zM64 8h32v8H64z" fill="#d9ab7f" /><path d="M0 8h96M0 0h96M40 0v8M64 8v8" stroke="#7a5236" strokeOpacity=".38" /><path d="M6 4h22M48 5h34M8 12h40M70 13h18" stroke="#f1cd9d" strokeOpacity=".5" strokeWidth=".7" />
      </pattern>
      <pattern id="ms-carpet" width="48" height="48" patternUnits="userSpaceOnUse">
        <rect width="48" height="48" fill="#6b8584" /><path d="M0 0h24v24H0zM24 24h24v24H24z" fill="#748f8c" /><path d="M0 24h48M24 0v48" stroke="#57706e" strokeOpacity=".5" />
      </pattern>
      <pattern id="ms-tiles" width="32" height="32" patternUnits="userSpaceOnUse">
        <rect width="32" height="32" fill="#c9cdc6" /><path d="M0 0h32v32H0z" fill="none" stroke="#8f9a94" strokeOpacity=".6" /><path d="M2 2h28" stroke="#fff" strokeOpacity=".4" />
      </pattern>
      <pattern id="ms-raised" width="32" height="32" patternUnits="userSpaceOnUse">
        <rect width="32" height="32" fill="#8495a0" /><path d="M0 0h32v32H0z" fill="none" stroke="#55656f" strokeOpacity=".7" /><path d="M7 9h18M7 14h18M7 19h18M7 24h18" stroke="#647681" strokeOpacity=".55" />
      </pattern>
      <pattern id="ms-asphalt" width="64" height="64" patternUnits="userSpaceOnUse"><rect width="64" height="64" fill="#575f63" /><path d="M5 9h2M30 22h3M50 8h2M14 44h3M42 52h2" stroke="#6e777b" /></pattern>
    </defs>
  );
});

function Skyline({ hour, x0, x1, base }: { hour: Hour; x0: number; x1: number; base: number }) {
  const s = SKY[hour];
  const blocks: ReactNode[] = [];
  const night = hour !== "day";
  let x = x0;
  for (let i = 0; x < x1; i++) {
    const w = 18 + ((i * 37) % 23);
    const h = 22 + ((i * 53) % 71);
    blocks.push(<path key={i} d={`M${x} ${base + 260}v${-h - 260}h${w}v${h + 260}z`} fill={i % 3 ? s.city : shade(s.city.startsWith("#") ? s.city : "#334155", 0.88)} />);
    for (let k = 0; k < (night ? 5 : 3); k++) {
      const wx = x + 3 + ((i * 5 + k * 7) % Math.max(4, w - 7));
      const wy = base - h + 5 + ((i * 11 + k * 13) % Math.max(6, h - 12));
      blocks.push(<path key={`${i}-${k}`} d={`M${wx} ${wy}h3v4h-3z`} fill={s.lit} opacity={night ? 0.85 : 0.6} />);
    }
    x += w + 3;
  }
  return <>{blocks}</>;
}

interface Opening { from: number; to: number; low?: number; high?: number }
const FLOORS = { boards: "url(#ms-boards)", carpet: "url(#ms-carpet)", tiles: "url(#ms-tiles)", raised: "url(#ms-raised)", asphalt: "url(#ms-asphalt)" };

// A ROOM IN CUTAWAY. Right wall runs along x at y = 0, left wall along y at x = 0; the floor bleeds off
// the frame. Windows show the same city, at the hour of the scene.
export const Room = memo(function Room({ hour = "day", floor = "boards", wall = "#e6e2d3", band, right = [], left = [], size = 15, height = H, open = false, beyond, beyondLeft }: {
  hour?: Hour; floor?: keyof typeof FLOORS; wall?: string; band?: string; right?: Opening[]; left?: Opening[]; size?: number; height?: number; open?: boolean;
  /** what stands outside, seen through the right / left windows */
  beyond?: ReactNode; beyondLeft?: ReactNode;
}) {
  const L = size;
  const lit = shade(wall, 1);
  const dim = shade(wall, 0.86);
  const cap = shade(wall, 1.12);
  return (
    <g>
      <rect x="-700" y="-420" width="1400" height="1100" fill={`url(#ms-sky-${hour})`} />
      <Skyline hour={hour} x0={-420} x1={420} base={open ? 30 : -30} />
      <g transform="matrix(1 .5 -1 .5 0 0)"><rect x="0" y="0" width={L * 32} height={L * 32} fill={FLOORS[floor]} /></g>
      {!open && <>
        <polygon points={`${p(0, 0)} ${p(L, 0)} ${p(L, 0, height)} ${p(0, 0, height)}`} fill={lit} />
        <polygon points={`${p(0, 0)} ${p(0, L)} ${p(0, L, height)} ${p(0, 0, height)}`} fill={dim} />
        {band && <>
          <polygon points={facePoints("x", 0, 0, L, 0, 0.78)} fill={band} />
          <polygon points={`${p(0, 0)} ${p(0, L)} ${p(0, L, 0.78)} ${p(0, 0, 0.78)}`} fill={shade(band, 0.86)} />
          <polyline points={`${p(0, L, 0.79)} ${p(0, 0, 0.79)} ${p(L, 0, 0.79)}`} fill="none" stroke={shade(band, 1.35)} strokeWidth="1.6" />
        </>}
        {right.map((o, i) => <WindowPane key={`r${i}`} axis="x" hour={hour} beyond={beyond} {...o} />)}
        {left.map((o, i) => <WindowPane key={`l${i}`} axis="y" hour={hour} beyond={beyondLeft} {...o} />)}
        {/* soft occlusion where the planes meet, skirting, and the lit cut of the walls */}
        <polygon points={`${p(0, 0)} ${p(L, 0)} ${p(L, 0.5)} ${p(0.5, 0.5)} ${p(0.5, L)} ${p(0, L)}`} fill="#1d1b26" opacity=".1" />
        <path d={`M${p(0, 0)}L${p(0, 0, height)}`} stroke="#1d1b26" strokeOpacity=".18" strokeWidth="1.4" />
        <polyline points={`${p(0, L, 0.05)} ${p(0, 0, 0.05)} ${p(L, 0, 0.05)}`} fill="none" stroke={shade(band ?? wall, 0.62)} strokeWidth="4" />
        <polygon points={`${p(-0.14, -0.14, height)} ${p(L, -0.14, height)} ${p(L, 0, height)} ${p(0, 0, height)} ${p(0, L, height)} ${p(-0.14, L, height)}`} fill={cap} stroke="#1d1b26" strokeOpacity=".3" strokeWidth=".6" />
      </>}
    </g>
  );
});

function WindowPane({ axis, from, to, low = 0.62, high = 1.92, hour, beyond }: Opening & { axis: "x" | "y"; hour: Hour; beyond?: ReactNode }) {
  const len = to - from;
  const clip = `ms-w-${axis}-${hour}-${Math.round(from * 100)}-${Math.round(to * 100)}-${Math.round(low * 100)}`;
  const pts = facePoints(axis, 0, from, len, low, high - low);
  const mid = project(axis === "x" ? (from + to) / 2 : 0, axis === "x" ? 0 : (from + to) / 2, low);
  const bars = Math.max(1, Math.round(len / 1.1));
  return (
    <g>
      <clipPath id={clip}><polygon points={pts} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <polygon points={pts} fill={`url(#ms-sky-${hour})`} />
        <Skyline hour={hour} x0={mid.x - len * 24} x1={mid.x + len * 24} base={mid.y + 14} />
        {beyond}
        <polygon points={pts} fill="url(#mat-glass)" opacity={hour === "night" ? 0.35 : 0.8} />
      </g>
      <polygon points={pts} fill="none" stroke="#51615f" strokeWidth="3" strokeLinejoin="miter" />
      <polygon points={pts} fill="none" stroke="#dfe5dc" strokeWidth="1.1" />
      {Array.from({ length: bars - 1 }, (_, i) => {
        const a = from + (len * (i + 1)) / bars;
        return <path key={i} d={`M${axis === "x" ? p(a, 0, low) : p(0, a, low)}L${axis === "x" ? p(a, 0, high) : p(0, a, high)}`} stroke="#51615f" strokeWidth="2.2" />;
      })}
      <polygon points={axis === "x" ? quadPoints(from - 0.05, 0, low, len + 0.1, 0.09) : quadPoints(0, from - 0.05, low, 0.09, len + 0.1)} fill="#f3f1e6" stroke="#51615f" strokeWidth=".6" />
    </g>
  );
}

// ---- light -----------------------------------------------------------------------------------------
export const Contact = ({ x, y, rx = 22, ry = 10 }: { x: number; y: number; rx?: number; ry?: number }) => {
  const c = project(x, y);
  return <ellipse cx={c.x + 3} cy={c.y + 2} rx={rx * 1.12} ry={ry * 1.12} fill="url(#ms-contact)" />;
};
export function Pool({ x, y, z = 0.01, rx = 90, ry = 45, tone = "warm", strength = 0.6, className }: { x: number; y: number; z?: number; rx?: number; ry?: number; tone?: "warm" | "cool" | "red" | "mint" | "white"; strength?: number; className?: string }) {
  const c = project(x, y, z);
  return <ellipse cx={c.x} cy={c.y} rx={rx} ry={ry} fill={`url(#ms-light-${tone})`} opacity={strength} className={className} />;
}
export const Dim = ({ color = "#0b1d33", amount = 0.5 }: { color?: string; amount?: number }) => <rect x="-700" y="-420" width="1400" height="1100" fill={color} opacity={amount} pointerEvents="none" />;
// sunlight falling through the right-hand windows onto the floor
export const Sun = ({ from, to, reach = 2.6, strength = 0.2 }: { from: number; to: number; reach?: number; strength?: number }) => (
  <polygon points={`${p(from, 0.1)} ${p(to, 0.1)} ${p(to + reach * 0.55, reach)} ${p(from + reach * 0.55, reach)}`} fill="#fff1bd" opacity={strength} />
);
export function Pendant({ x, y, z = 1.55, tone = "#2f3a4a", on = true, drop = 0.95 }: { x: number; y: number; z?: number; tone?: string; on?: boolean; drop?: number }) {
  const c = project(x, y, z);
  return (
    <g>
      <path d={`M${c.x} ${c.y - 8}V${c.y - drop * 56}`} stroke="#29302f" strokeWidth="1" />
      {on && <path d={`M${c.x - 11} ${c.y + 2}L${c.x - 46} ${c.y + z * 50}H${c.x + 46}L${c.x + 11} ${c.y + 2}Z`} fill="url(#ms-cone)" opacity=".5" />}
      <path d={`M${c.x - 12} ${c.y + 2}Q${c.x - 11} ${c.y - 9} ${c.x} ${c.y - 9}Q${c.x + 11} ${c.y - 9} ${c.x + 12} ${c.y + 2}Z`} fill={tone} stroke="#1d1b26" strokeOpacity=".5" strokeWidth=".7" />
      <ellipse cx={c.x} cy={c.y + 2} rx="12" ry="3.6" fill={on ? "#fff3c9" : "#7c8582"} />
    </g>
  );
}

// ---- furniture -------------------------------------------------------------------------------------
type Dir = "sw" | "se";
// maps a desk drawn "along / toward the viewer" onto either axis
function place(x: number, y: number, dir: Dir, a: number, b: number, la: number, lb: number) {
  return dir === "sw" ? { x: x + a, y: y + b, w: la, d: lb } : { x: x + b, y: y + a, w: lb, d: la };
}
const T = 0.42;

/** a desk seen from the front: the person sits behind it and faces the viewer. `x, y` is its back-left corner */
export function FrontDesk({ x, y, dir = "sw", len = 1.25, deep = 0.55, front = FABRIC.teal, top = "url(#mat-oak)", screens = [0.86], laptop, children }: {
  x: number; y: number; dir?: Dir; len?: number; deep?: number; front?: string; top?: string; screens?: number[]; laptop?: number; children?: ReactNode;
}) {
  const at = (a: number, b: number, la: number, lb: number) => place(x, y, dir, a, b, la, lb);
  return (
    <g>
      <Slab {...at(0.04, 0.06, 0.05, deep - 0.12)} z={0} h={T - 0.03} color={METAL.graphite} />
      <Slab {...at(len - 0.09, 0.06, 0.05, deep - 0.12)} z={0} h={T - 0.03} color={METAL.graphite} />
      <Slab {...at(0.04, deep - 0.09, len - 0.08, 0.03)} z={0.1} h={T - 0.15} color={front} />
      <Slab {...at(0, 0, len, deep)} z={T - 0.03} h={0.03} color="#b5845a" top={top} />
      {screens.map((a) => <BackMonitor key={a} {...{ x, y, dir, a, deep }} />)}
      {laptop !== undefined && <>
        <Slab {...at(laptop, deep - 0.34, 0.27, 0.17)} z={T} h={0.012} color={METAL.alu} />
        <Slab {...at(laptop, deep - 0.18, 0.27, 0.014)} z={T + 0.012} h={0.15} color={METAL.alu} />
      </>}
      {children}
    </g>
  );
}
function BackMonitor({ x, y, dir, a, deep }: { x: number; y: number; dir: Dir; a: number; deep: number }) {
  const at = (aa: number, b: number, la: number, lb: number) => place(x, y, dir, aa, b, la, lb);
  return <>
    <Slab {...at(a + 0.08, deep - 0.24, 0.18, 0.1)} z={T} h={0.012} color={METAL.aluDark} />
    <Slab {...at(a + 0.15, deep - 0.2, 0.04, 0.03)} z={T + 0.01} h={0.12} color={METAL.aluDark} />
    <Slab {...at(a - 0.02, deep - 0.17, 0.38, 0.03)} z={T + 0.09} h={0.2} color="#39434b" chamfer />
  </>;
}

/** a big framed screen on a wall; children are painted flat on its glass in local px (32 px per tile) */
export function WallScreen({ a, z, len, high, axis = "x", children, glass = "#0f2a35", frame = "#242c33" }: { a: number; z: number; len: number; high: number; axis?: "x" | "y"; children?: ReactNode; glass?: string; frame?: string }) {
  const o = axis === "x" ? project(a, 0.05, z + high) : project(0.05, a + len, z + high);
  const w = len * 32;
  const h = high * 56;
  return (
    <g>
      {axis === "x" ? <IsoBox x={a - 0.05} y={0} z={z - 0.04} w={len + 0.1} d={0.05} h={high + 0.08} color={frame} /> : <IsoBox x={0} y={a - 0.05} z={z - 0.04} w={0.05} d={len + 0.1} h={high + 0.08} color={frame} />}
      <g transform={`translate(${o.x} ${o.y}) matrix(1 ${axis === "x" ? 0.5 : -0.5} 0 1 0 0)`}>
        <rect width={w} height={h} fill={glass} />
        {children}
        <rect width={w} height={h} fill="url(#mat-screen)" opacity=".5" />
      </g>
    </g>
  );
}
/** the same flat plane without a screen: posters, boards, sheets on a wall */
export function OnWall({ a, z, axis = "x", len = 1, off = 0.02, children }: { a: number; z: number; axis?: "x" | "y"; len?: number; off?: number; children: ReactNode }) {
  const o = axis === "x" ? project(a, off, z) : project(off, a + len, z);
  return <g transform={`translate(${o.x} ${o.y}) matrix(1 ${axis === "x" ? 0.5 : -0.5} 0 1 0 0)`}>{children}</g>;
}
export function Clock({ a, z = 1.9, axis = "x", r = 9, h = 8, m = 0, className }: { a: number; z?: number; axis?: "x" | "y"; r?: number; h?: number; m?: number; className?: string }) {
  return (
    <OnWall a={a} z={z} axis={axis} len={0}>
      <circle cx="1.5" cy="2" r={r} fill="#1d1b26" opacity=".25" />
      <circle r={r} fill="#fbfaf1" stroke="#2b3634" strokeWidth={r * 0.17} />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 ${-r * 0.82}V${-r * (i % 3 ? 0.72 : 0.62)}`} transform={`rotate(${i * 30})`} stroke="#2b3634" strokeWidth={r * 0.07} />)}
      <path d={`M0 ${r * 0.1}V${-r * 0.45}`} transform={`rotate(${h * 30 + m / 2})`} stroke="#2b3634" strokeWidth={r * 0.13} strokeLinecap="round" />
      <path d={`M0 ${r * 0.12}V${-r * 0.68}`} transform={`rotate(${m * 6})`} stroke="#2b3634" strokeWidth={r * 0.09} strokeLinecap="round" />
      <g className={className}><path d={`M0 ${r * 0.2}V${-r * 0.72}`} stroke="#d9482e" strokeWidth={r * 0.05} /></g>
    </OnWall>
  );
}
export function Table({ x, y, w, d, z = T, color = "#b5845a", top = "url(#mat-oak)", leg = METAL.graphite }: { x: number; y: number; w: number; d: number; z?: number; color?: string; top?: string; leg?: string }) {
  return <g>
    <Contact x={x + w / 2} y={y + d / 2} rx={(w + d) * 18} ry={(w + d) * 9} />
    {[[0.06, 0.06], [w - 0.11, 0.06], [0.06, d - 0.11], [w - 0.11, d - 0.11]].map(([a, b], i) => <Slab key={i} x={x + a} y={y + b} w={0.05} d={0.05} h={z - 0.03} color={leg} />)}
    <IsoBox x={x} y={y} z={z - 0.035} w={w} d={d} h={0.035} color={color} fillTop={top} chamfer />
  </g>;
}
export function Paper({ x, y, z = T, w = 0.2, d = 0.15, color = "#fbfaf1", lines = true }: { x: number; y: number; z?: number; w?: number; d?: number; color?: string; lines?: boolean }) {
  return <g><polygon points={quadPoints(x, y, z + 0.004, w, d)} fill={color} stroke="#1d1b26" strokeOpacity=".25" strokeWidth=".4" />
    {lines && <path d={`M${p(x + 0.03, y + 0.04, z + 0.005)}L${p(x + w - 0.04, y + 0.04, z + 0.005)}M${p(x + 0.03, y + 0.08, z + 0.005)}L${p(x + w - 0.07, y + 0.08, z + 0.005)}`} stroke="#7b8a86" strokeWidth=".7" />}
  </g>;
}
export function PaperPile({ x, y, z = T, n = 4 }: { x: number; y: number; z?: number; n?: number }) {
  return <g><Slab x={x} y={y} z={z} w={0.22} d={0.17} h={n * 0.018} color="#e9e8dc" top="#fbfaf1" /><path d={`M${p(x + 0.03, y + 0.05, z + n * 0.018)}L${p(x + 0.18, y + 0.05, z + n * 0.018)}`} stroke="#7b8a86" strokeWidth=".7" /></g>;
}
export const Mug = ({ x, y, z = T, color = "#f4f1ea" }: { x: number; y: number; z?: number; color?: string }) => <IsoCylinder x={x} y={y} z={z} r={0.035} h={0.055} color={color} top="#4a2f22" />;
export function DeskPhone({ x, y, z = T }: { x: number; y: number; z?: number }) {
  return <g><Slab x={x} y={y} z={z} w={0.17} d={0.15} h={0.03} color="#2b3038" /><Slab x={x + 0.01} y={y + 0.02} z={z + 0.03} w={0.05} d={0.12} h={0.025} color="#3a404a" /></g>;
}
/** equipment cabinet with live LEDs, front on the +y face */
export function Cabinet({ x, y, w = 0.62, d = 0.62, h = 1.45, tone = "#2a3138", alarm = false, rows = 9 }: { x: number; y: number; w?: number; d?: number; h?: number; tone?: string; alarm?: boolean; rows?: number }) {
  const o = project(x + 0.05, y + d, h - 0.07);
  const pw = (w - 0.1) * 32;
  const ph = (h - 0.16) * 56;
  const rh = ph / rows;
  return <g>
    <Contact x={x + w / 2} y={y + d / 2} rx={34} ry={17} />
    <IsoBox x={x} y={y} w={w} d={d} h={h} color={tone} />
    <g transform={`translate(${o.x} ${o.y}) matrix(1 .5 0 1 0 0)`}>
      <rect width={pw} height={ph} fill="#11181d" />
      {Array.from({ length: rows }, (_, i) => <g key={i}>
        <rect x="1" y={i * rh + 1} width={pw - 2} height={rh - 1.8} fill={i % 3 === 1 ? "#33404a" : "#26313a"} />
        <path d={`M3 ${i * rh + rh * 0.5}h${pw * 0.45}`} stroke="#4d5d68" strokeWidth="1" strokeDasharray="1.6 1" />
        <circle className={`ms-led ms-led-${(i * 3 + 1) % 4}`} cx={pw - 3.2} cy={i * rh + rh * 0.5} r=".95" fill={alarm && i % 4 === 1 ? "#ff6a4c" : "#6df0b2"} />
      </g>)}
    </g>
  </g>;
}
export function Beacon({ x, y, z }: { x: number; y: number; z: number }) {
  const c = project(x, y, z);
  return <g><IsoCylinder x={x} y={y} z={z} r={0.07} h={0.03} color="#2b3038" gloss={false} /><path d={`M${c.x - 4} ${c.y - 2}v-6q4-4 8 0v6z`} fill="#ff5a3c" stroke="#7d1f10" strokeWidth=".6" /><ellipse className="ms-alarm" cx={c.x} cy={c.y - 6} rx="34" ry="26" fill="url(#ms-light-red)" /></g>;
}
/** task chair seen with its person facing the viewer: seat and back are behind the sitter */
export function Chair({ x, y, dir = "sw", color = "#2f3a4a" }: { x: number; y: number; dir?: Dir; color?: string }) {
  const c = project(x, y);
  const back = dir === "sw" ? { x: x - 0.17, y: y - 0.2, w: 0.34, d: 0.06 } : { x: x - 0.2, y: y - 0.17, w: 0.06, d: 0.34 };
  return <g>
    <ellipse cx={c.x + 2} cy={c.y + 1} rx="14" ry="7" fill="#15211f" opacity=".24" />
    {[0, 72, 144, 216, 288].map((deg) => { const q = project(x + Math.cos((deg * Math.PI) / 180) * 0.2, y + Math.sin((deg * Math.PI) / 180) * 0.2, 0.03); return <path key={deg} d={`M${c.x} ${c.y - 3}L${q.x} ${q.y}`} stroke="#1f262c" strokeWidth="2.4" strokeLinecap="round" />; })}
    <path d={`M${c.x} ${c.y - 2}v-9`} stroke="#8a949e" strokeWidth="2.4" />
    <Slab {...back} z={0.27} h={0.34} color={color} chamfer />
    <IsoBox x={x - 0.17} y={y - 0.16} z={0.18} w={0.34} d={0.32} h={0.06} color={color} chamfer />
  </g>;
}
/** technician's hard case */
export function Case({ x, y, z = 0, color = "#d9772e", open = false }: { x: number; y: number; z?: number; color?: string; open?: boolean }) {
  return <g>
    {!z && <Contact x={x + 0.18} y={y + 0.12} rx={18} ry={9} />}
    {open && <Slab x={x} y={y - 0.03} z={z + 0.1} w={0.42} d={0.03} h={0.24} color={shade2(color, 0.9)} />}
    <Slab x={x} y={y} z={z} w={0.42} d={0.26} h={0.13} color={color} top={open ? "#2b3038" : undefined} />
    {open && <path d={`M${p(x + 0.06, y + 0.08, z + 0.135)}L${p(x + 0.24, y + 0.08, z + 0.135)}M${p(x + 0.08, y + 0.16, z + 0.135)}L${p(x + 0.34, y + 0.16, z + 0.135)}`} stroke="#ffc845" strokeWidth="1.6" strokeLinecap="round" />}
    {!open && <path d={`M${p(x + 0.14, y + 0.13, z + 0.13)}v-4h7v7`} fill="none" stroke="#2b3038" strokeWidth="1.6" />}
  </g>;
}
const shade2 = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.min(255, Math.round(v * f)).toString(16).padStart(2, "0");
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
};
export { p as pt };
