import { memo, useCallback, type CSSProperties, type ReactNode } from "react";
import type { LightLayer } from "./lighting";
import { getLayerOpacity, useLightLayer, useLightScope, useSceneAmbience } from "./lightingBus";

interface SkylineBackdropProps {
  onElement?: (el: HTMLDivElement | null) => void;
}

// THE CITY BEHIND THE OFFICE, in depth layers drawn with the same 2:1 isometric language as the scene:
//  - far: hazy tower silhouettes, one flat colour close to the sky
//  - an elevated expressway with distant traffic streaks (its own tiny layer, so moving lights never
//    repaint the city)
//  - mid: varied architecture -- glass curtain walls, brick walk-ups with water tanks, setback towers,
//    an art-deco crown, low slabs with rooftop plant -- each an isometric mass with a lit top, a mid
//    left face and a shaded right face
//  - haze bands between the layers and at the bottom, so the city dissolves into the same atmosphere
//    the exterior grounds fade into
// PERFORMANCE: the detailed mid layer (hundreds of facade paths and patterns) is STATIC, in its daylight
// colours. Dusk and night are two flat silhouette layers over it whose OPACITY alone follows the clock
// (compositor-only: a lighting change never re-rasterizes the city). Only cheap layers read lighting
// variables: the far silhouettes (--city-far), the lit windows (--city) and the haze bands (--haze). City windows are grouped into
// buckets that switch on at different --city levels (evening on, most off in the small hours) plus a
// few sets that flick on and off on slow independent timers. Contrast and saturation stay below the
// interior's on purpose: the backdrop must never compete with the people in the office.

const VB_W = 1600;
const VB_H = 900;
const FAR_GROUND = 520;
const ROAD_Y = 552;

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

interface Mass {
  cx: number;
  gy: number;
  a: number;
  b: number;
  h: number;
}

function massFaces({ cx, gy, a, b, h }: Mass) {
  const L = `${r1(cx - a)} ${r1(gy - a / 2)}`;
  const F = `${r1(cx)} ${r1(gy)}`;
  const R = `${r1(cx + b)} ${r1(gy - b / 2)}`;
  const Lt = `${r1(cx - a)} ${r1(gy - a / 2 - h)}`;
  const Ft = `${r1(cx)} ${r1(gy - h)}`;
  const Rt = `${r1(cx + b)} ${r1(gy - b / 2 - h)}`;
  const Bt = `${r1(cx - a + b)} ${r1(gy - a / 2 - b / 2 - h)}`;
  return {
    left: `M${L}L${F}L${Ft}L${Lt}Z`,
    right: `M${F}L${R}L${Rt}L${Ft}Z`,
    top: `M${Lt}L${Ft}L${Rt}L${Bt}Z`,
    outline: `M${L}L${F}L${R}L${Rt}L${Bt}L${Lt}Z`,
  };
}

// a mass stacked on top of another, inset on every side (setback)
function stack(base: Mass, inset: number, h: number): Mass {
  return { cx: base.cx, gy: base.gy - base.h - inset, a: base.a - 2 * inset, b: base.b - 2 * inset, h };
}

type Style = "glass" | "brick" | "office" | "setback" | "deco" | "slab";

interface Building {
  masses: Mass[];
  style: Style;
  tank: boolean;
  antenna: number;
  beacon: boolean;
  plant: boolean;
}

// window grid shared by the facade patterns and the lit-window cells (so a lit cell sits on a pane)
const WIN_SX = 8;
const WIN_SY = 11;
const WIN_W = 4;
const WIN_H = 5.5;

// window cells on one face of a mass: `slope` is +0.5 for the left face, -0.5 for the right face
function faceWindows(m: Mass, side: "left" | "right", rng: Rng, push: (cell: string, r: number) => void) {
  const x0 = side === "left" ? m.cx - m.a : m.cx;
  const x1 = side === "left" ? m.cx : m.cx + m.b;
  const slope = side === "left" ? 0.5 : -0.5;
  // screen y of the face's bottom edge at screen x
  const bottomAt = (x: number) => (side === "left" ? m.gy - (m.cx - x) * 0.5 : m.gy - (x - m.cx) * 0.5);
  for (let px = Math.ceil((x0 - 1) / WIN_SX) * WIN_SX; px + 2 + WIN_W <= x1 - 1; px += WIN_SX) {
    const wx = px + 2;
    const skew = slope * wx;
    const dy = slope * WIN_W;
    const bottom = Math.min(bottomAt(wx), bottomAt(wx + WIN_W)) - 4;
    const top = bottom - m.h + 8;
    for (let row = Math.ceil((top - skew - 3) / WIN_SY); row * WIN_SY + 3 + skew + WIN_H + Math.abs(dy) <= bottom; row++) {
      const y = row * WIN_SY + 3 + skew;
      push(`M${r1(wx)} ${r1(y)}l${WIN_W} ${dy}v${WIN_H}l${-WIN_W} ${-dy}z`, rng());
    }
  }
}

// lit-window buckets: bucket b switches on once --city passes BUCKET_T[b]; low buckets stay lit late
const BUCKETS = 9;
const BUCKET_T = Array.from({ length: BUCKETS }, (_, b) => Math.round((0.05 + 0.9 * (b / (BUCKETS - 1)) ** 0.75) * 100) / 100);
const FLICKER_SETS = 3;
const TONES = ["#f4d3a1", "#d3dfe6", "#e9b679"] as const;

interface CityArt {
  // every mid building's silhouette (masses + roof plant), for the dusk / night layers
  silhouette: string;
  far: string;
  farAntennas: string;
  buildings: Building[];
  // [tone][bucket] -> path data
  lit: string[][];
  litFar: string[];
  flicker: string[];
  beacons: Array<[number, number]>;
}

function buildCity(): CityArt {
  const rng = mulberry32(20261212);
  const lit = TONES.map(() => Array.from({ length: BUCKETS }, () => ""));
  const litFar = Array.from({ length: BUCKETS }, () => "");
  const flicker = Array.from({ length: FLICKER_SETS }, () => "");
  const beacons: Array<[number, number]> = [];

  // far layer: one flat path of iso silhouettes, a downtown cluster left and right of centre
  let far = "";
  let farAntennas = "";
  for (let x = -30; x < VB_W + 40; ) {
    const a = 14 + rng() * 26;
    const b = 14 + rng() * 26;
    const cluster = Math.exp(-(((x - 360) / 260) ** 2)) + 0.9 * Math.exp(-(((x - 1240) / 240) ** 2));
    const h = 40 + rng() * 70 + cluster * (90 + rng() * 120);
    const gy = FAR_GROUND - rng() * 14;
    const m = { cx: x + a, gy, a, b, h };
    far += massFaces(m).outline;
    if (h > 170 && rng() < 0.5) {
      const tx = x + a + (b - a) / 2;
      const ty = gy - a / 2 - b / 2 - h + (a + b) / 4;
      farAntennas += `M${r1(tx)} ${r1(ty)}v${-r1(14 + rng() * 22)}h1.4v${r1(14)}z`;
    }
    // sparse lit windows on the far towers
    for (let i = 0; i < h / 9; i++) {
      const wx = x + a * 0.2 + rng() * (a + b) * 0.75;
      const wy = gy - 10 - rng() * (h - 16) - (wx < x + a ? (x + a - wx) * 0.5 : (wx - x - a) * 0.5);
      litFar[Math.floor(rng() * BUCKETS)] += `M${r1(wx)} ${r1(wy)}h2v2.4h-2z`;
    }
    x += a + b - 6 + rng() * 10;
  }

  // mid layer: individual buildings with an architecture style
  const buildings: Building[] = [];
  const styles: Style[] = ["glass", "brick", "office", "setback", "brick", "glass", "deco", "slab", "office"];
  for (let x = -40; x < VB_W + 60; ) {
    const style = styles[Math.floor(rng() * styles.length)];
    const a = style === "slab" ? 46 + rng() * 30 : 22 + rng() * 30;
    const b = style === "slab" ? 40 + rng() * 26 : 22 + rng() * 30;
    const cluster = Math.exp(-(((x - 330) / 230) ** 2)) + Math.exp(-(((x - 1270) / 230) ** 2));
    let h: number;
    if (style === "brick") h = 48 + rng() * 52;
    else if (style === "slab") h = 34 + rng() * 30;
    else h = 80 + rng() * 80 + cluster * (60 + rng() * 120);
    const gy = 592 + rng() * 46;
    const base: Mass = { cx: x + a, gy, a, b, h };
    const masses: Mass[] = [base];
    if (style === "setback" || (style === "glass" && h > 190)) {
      const m2 = stack(base, 5, h * (0.35 + rng() * 0.2));
      masses.push(m2);
      if (rng() < 0.6) masses.push(stack(m2, 4, m2.h * 0.5));
    }
    if (style === "deco") {
      const m2 = stack(base, 4, 22);
      const m3 = stack(m2, 4, 16);
      masses.push(m2, m3, stack(m3, 4, 12));
    }
    buildings.push({
      masses,
      style,
      tank: style === "brick" && rng() < 0.75,
      antenna: style === "deco" ? 34 : h > 150 && rng() < 0.55 ? 18 + rng() * 26 : 0,
      beacon: h > 180,
      plant: style === "slab" || (style === "office" && rng() < 0.5),
    });
    x += a + b - 4 + rng() * 22;
  }
  // nearer, larger blocks at the extreme left and right
  for (const [x, gy, a, b, h, style] of [
    [-60, 720, 70, 58, 210, "office"],
    [40, 770, 56, 64, 150, "brick"],
    [1480, 724, 60, 76, 230, "glass"],
    [1560, 784, 70, 50, 140, "brick"],
  ] as const) {
    buildings.push({ masses: [{ cx: x + a, gy, a, b, h }], style, tank: style === "brick", antenna: 0, beacon: false, plant: false });
  }
  // farther buildings first, so overlaps stack back to front
  buildings.sort((p, q) => p.masses[0].gy - q.masses[0].gy);

  for (const bld of buildings) {
    for (const m of bld.masses) {
      for (const side of ["left", "right"] as const) {
        faceWindows(m, side, rng, (cell, r) => {
          // a quarter of the panes are never lit (storage, stairwells, plant floors)
          if (r > 0.76) return;
          if (r < 0.045) {
            flicker[Math.floor((r / 0.045) * FLICKER_SETS) % FLICKER_SETS] += cell;
            return;
          }
          const tone = r < 0.55 ? 0 : r < 0.7 ? 1 : 2;
          lit[tone][Math.floor(rng() * BUCKETS)] += cell;
        });
      }
    }
    if (bld.beacon) {
      const top = bld.masses[bld.masses.length - 1];
      beacons.push([top.cx - top.a / 2 + top.b / 2, top.gy - top.a / 4 - top.b / 4 - top.h - bld.antenna]);
    }
  }
  let silhouette = "";
  for (const bld of buildings) {
    for (const m of bld.masses) silhouette += massFaces(m).outline;
    const top = bld.masses[bld.masses.length - 1];
    const cx = top.cx - top.a / 2 + top.b / 2;
    const cy = top.gy - top.h - top.a / 4 - top.b / 4;
    if (bld.tank) silhouette += `M${r1(cx - 7)} ${r1(cy)}v-17l7 -6l7 6v17z`;
    if (bld.plant) silhouette += `M${r1(cx - 10)} ${r1(cy + 2)}h9v-5h-9zM${r1(cx + 3)} ${r1(cy)}h7v-7h-7z`;
    if (bld.antenna > 0) silhouette += `M${r1(cx - 0.7)} ${r1(cy)}v${-r1(bld.antenna)}h1.4v${r1(bld.antenna)}z`;
  }
  return { silhouette, far, farAntennas, buildings, lit, litFar, flicker, beacons };
}

const STYLE_TINT: Record<Style, { fill: string; opacity: number }> = {
  glass: { fill: "#8fb4c6", opacity: 0.22 },
  brick: { fill: "#a3624a", opacity: 0.3 },
  office: { fill: "#e9e2d6", opacity: 0.12 },
  setback: { fill: "#cfc6b8", opacity: 0.14 },
  deco: { fill: "#d9c39a", opacity: 0.16 },
  slab: { fill: "#b9b3a8", opacity: 0.12 },
};

const FACADE: Record<Style, string> = {
  glass: "mull",
  brick: "win",
  office: "band",
  setback: "band",
  deco: "win",
  slab: "band",
};

// the daylight colour of the mid layer (lighting.ts PALETTE.midDay); dusk / night are overlay layers
const MID = "#768692";
const MID_FILL: CSSProperties = { fill: MID };
const MID_STROKE: CSSProperties = { stroke: MID };

function MassArt({ m, style }: { m: Mass; style: Style }) {
  const f = massFaces(m);
  const tint = STYLE_TINT[style];
  const facade = FACADE[style];
  return (
    <g>
      <path d={f.left} style={MID_FILL} />
      <path d={f.right} style={MID_FILL} />
      <path d={`${f.left}${f.right}`} fill={tint.fill} opacity={tint.opacity} />
      <path d={f.left} fill={`url(#iz-${facade}-l)`} />
      <path d={f.right} fill={`url(#iz-${facade}-r)`} />
      {style === "glass" && <path d={`${f.left}${f.right}`} fill="url(#iz-glass-sheen)" />}
      {/* key light from the upper left: right faces in shade, tops catch the sky */}
      <path d={f.right} fill="#0b1020" opacity={0.26} />
      <path d={f.top} style={MID_FILL} />
      <path d={f.top} fill="#f4efe6" opacity={0.16} />
    </g>
  );
}

function RoofDetails({ bld }: { bld: Building }) {
  const top = bld.masses[bld.masses.length - 1];
  const topY = top.gy - top.h;
  const cx = top.cx - top.a / 2 + top.b / 2;
  const cy = topY - top.a / 4 - top.b / 4;
  const parts: ReactNode[] = [];
  if (bld.tank) {
    // timber water tank on steel legs
    parts.push(
      <g key="tank">
        <path d={`M${cx - 6} ${cy}v-7m12 7v-7m-10 -1h8`} stroke="#2a2f3a" strokeWidth={1} opacity={0.7} />
        <path d={`M${cx - 6} ${cy - 7}v-10h12v10z`} style={MID_FILL} />
        <path d={`M${cx - 6} ${cy - 7}v-10h12v10z`} fill="#8a5a3c" opacity={0.35} />
        <path d={`M${cx - 7} ${cy - 17}l7 -6l7 6z`} style={MID_FILL} />
        <path d={`M${cx - 7} ${cy - 17}l7 -6l7 6z`} fill="#0b1020" opacity={0.2} />
      </g>
    );
  }
  if (bld.plant) {
    parts.push(
      <g key="plant">
        <path d={`M${cx - 10} ${cy + 2}h9v-5h-9z M${cx + 3} ${cy}h7v-7h-7z`} style={MID_FILL} />
        <path d={`M${cx - 10} ${cy + 2}h9v-5h-9z M${cx + 3} ${cy}h7v-7h-7z`} fill="#f4efe6" opacity={0.12} />
      </g>
    );
  }
  if (bld.antenna > 0) {
    parts.push(
      <path
        key="antenna"
        d={`M${cx} ${cy}v${-bld.antenna}M${cx - 4} ${cy - bld.antenna * 0.55}h8`}
        style={MID_STROKE}
        strokeWidth={1.4}
      />
    );
  }
  // cornice on the brick walk-ups
  if (bld.style === "brick") {
    const f = massFaces({ ...top, h: 3, gy: topY + 3 });
    parts.push(<path key="cornice" d={`${f.left}${f.right}`} fill="#efe6d6" opacity={0.16} />);
  }
  return <>{parts}</>;
}

// static city art: generated once at module load, deterministic, memoised in a component with no props
const CITY = buildCity();

function CityDefs() {
  return (
    <defs>
      <linearGradient id="iz-haze-far" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: "var(--haze)" }} stopOpacity={0} />
        <stop offset="1" style={{ stopColor: "var(--haze)" }} stopOpacity={0.8} />
      </linearGradient>
      <linearGradient id="iz-haze-ground" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: "var(--haze)" }} stopOpacity={0} />
        <stop offset=".42" style={{ stopColor: "var(--haze)" }} stopOpacity={0.82} />
        <stop offset="1" style={{ stopColor: "var(--haze)" }} stopOpacity={1} />
      </linearGradient>
    </defs>
  );
}

const SVG_PROPS = { viewBox: `0 0 ${VB_W} ${VB_H}`, preserveAspectRatio: "xMidYMid slice", className: "iz-city-svg" } as const;

// far towers, the aerial-perspective haze over them and the elevated expressway: a dozen simple paths
// reading --city-far / --haze (cheap to re-rasterize)
const CityFarLayer = memo(function CityFarLayer() {
  return (
    <svg {...SVG_PROPS} data-layer="city-far">
      <CityDefs />
      <path d={CITY.far} style={{ fill: "var(--city-far)" }} />
      <path d={CITY.farAntennas} style={{ fill: "var(--city-far)" }} />
      <g className="iz-lit-far">
        {CITY.litFar.map((d, b) => (
          <path key={b} d={d} fill={TONES[0]} style={{ opacity: `clamp(0, (var(--city) - ${BUCKET_T[b]}) * 10, 1)` }} />
        ))}
      </g>
      <rect y={FAR_GROUND - 190} width={VB_W} height={210} fill="url(#iz-haze-far)" />
      <rect y={FAR_GROUND + 20} width={VB_W} height={VB_H} style={{ fill: "var(--haze)" }} opacity={0.75} />
      <path d={Array.from({ length: 20 }, (_, i) => `M${i * 88 + 10} ${ROAD_Y + 4}h7v${70}h-7z`).join("")} style={{ fill: "var(--city-far)" }} />
      <path d={`M-20 ${ROAD_Y - 2}H${VB_W + 20}v7H-20z`} style={{ fill: "var(--city-near)" }} />
      <path d={`M-20 ${ROAD_Y - 2}H${VB_W + 20}`} stroke="#f4efe6" strokeOpacity={0.22} strokeWidth={1} />
      <path d={`M-20 ${ROAD_Y - 5}H${VB_W + 20}`} stroke="#0b1020" strokeOpacity={0.25} strokeWidth={1} strokeDasharray="2 4" />
    </svg>
  );
});

// the detailed mid layer: STATIC, daylight colours, no lighting variable
const CityMidLayer = memo(function CityMidLayer() {
  return (
    <svg {...SVG_PROPS} data-layer="city-mid">
      <defs>
        <linearGradient id="iz-glass-sheen" x1="0" y1="0" x2=".6" y2="1">
          <stop stopColor="#e8f2f6" stopOpacity={0.26} />
          <stop offset=".5" stopColor="#e8f2f6" stopOpacity={0.04} />
          <stop offset="1" stopColor="#e8f2f6" stopOpacity={0.14} />
        </linearGradient>
        {(["l", "r"] as const).map((side) => {
          const skew = side === "l" ? "skewY(26.565)" : "skewY(-26.565)";
          return (
            <g key={side}>
              <pattern id={`iz-win-${side}`} width={WIN_SX} height={WIN_SY} patternUnits="userSpaceOnUse" patternTransform={skew}>
                <rect x={2} y={3} width={WIN_W} height={WIN_H} fill="#0c1220" opacity={0.3} />
              </pattern>
              <pattern id={`iz-band-${side}`} width={WIN_SX} height={WIN_SY} patternUnits="userSpaceOnUse" patternTransform={skew}>
                <rect x={0} y={3} width={WIN_SX} height={WIN_H} fill="#0c1220" opacity={0.26} />
                <rect x={0} y={3} width={0.8} height={WIN_H} fill="#e9e2d6" opacity={0.18} />
              </pattern>
              <pattern id={`iz-mull-${side}`} width={WIN_SX / 2} height={WIN_SY} patternUnits="userSpaceOnUse" patternTransform={skew}>
                <rect width={WIN_SX / 2} height={WIN_SY} fill="#0c1220" opacity={0.12} />
                <rect width={0.7} height={WIN_SY} fill="#dfeaf0" opacity={0.2} />
                <rect y={WIN_SY - 2} width={WIN_SX / 2} height={2} fill="#0c1220" opacity={0.18} />
              </pattern>
            </g>
          );
        })}
      </defs>
      {CITY.buildings.map((bld, i) => (
        <g key={i}>
          {bld.masses.map((m, j) => (
            <MassArt key={j} m={m} style={bld.style} />
          ))}
          <RoofDetails bld={bld} />
        </g>
      ))}
    </svg>
  );
});

// a flat silhouette of the mid layer in one colour; only its opacity follows the clock
function CityTintLayer({ layer, color, fillOpacity }: { layer: LightLayer; color: string; fillOpacity: number }) {
  const ref = useLightLayer(layer);
  return (
    <svg {...SVG_PROPS} ref={ref} data-layer={layer} className="iz-city-svg iz-light-layer" style={{ opacity: getLayerOpacity(layer) }}>
      <path d={CITY.silhouette} fill={color} fillOpacity={fillOpacity} />
    </svg>
  );
}

// lit windows by bucket and tone (a few sets flick on and off on their own slow timers), aviation lights
// on the tallest roofs: sparse, reads --city / --night
const CityWindowsLayer = memo(function CityWindowsLayer() {
  return (
    <svg {...SVG_PROPS} data-layer="city-windows">
      <g>
        {CITY.lit.map((buckets, tone) =>
          buckets.map((d, b) =>
            d ? <path key={`${tone}-${b}`} d={d} fill={TONES[tone]} style={{ opacity: `calc(clamp(0, (var(--city) - ${BUCKET_T[b]}) * 10, 1) * 0.82)` }} /> : null
          )
        )}
        {CITY.flicker.map((d, i) => (
          <g key={i} className={`iz-flicker iz-flicker-${i}`}>
            <path d={d} fill={TONES[i % TONES.length]} style={{ opacity: "calc(clamp(0, (var(--city) - .2) * 4, 1) * 0.82)" }} />
          </g>
        ))}
      </g>
      <g style={{ opacity: "calc(.2 + .8 * var(--night))" }}>
        {CITY.beacons.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={1.6} fill="#e8705a" className="iz-aviation" style={{ animationDelay: `${(i * 0.37) % 1.6}s` }} />
        ))}
      </g>
    </svg>
  );
});

// the city dissolves into the ground haze the exterior grounds fade into; aerial perspective keeps the
// backdrop lower in contrast than the interior; overcast and rain thicken it (shorter visibility)
const CityHazeLayer = memo(function CityHazeLayer() {
  return (
    <svg {...SVG_PROPS} data-layer="city-haze">
      <defs>
        <linearGradient id="iz-haze-ground2" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--haze)" }} stopOpacity={0} />
          <stop offset=".42" style={{ stopColor: "var(--haze)" }} stopOpacity={0.82} />
          <stop offset="1" style={{ stopColor: "var(--haze)" }} stopOpacity={1} />
        </linearGradient>
      </defs>
      <rect y={560} width={VB_W} height={VB_H - 560} fill="url(#iz-haze-ground2)" />
      <rect width={VB_W} height={VB_H} style={{ fill: "var(--haze)" }} opacity={0.16} />
      <rect width={VB_W} height={VB_H} style={{ fill: "var(--haze)", opacity: "calc(var(--overcast) * 0.34 + var(--rain, 0) * 0.16)" }} />
    </svg>
  );
});

const CityArtLayer = memo(function CityArtLayer() {
  return (
    <>
      <CityFarLayer />
      <CityMidLayer />
      <CityTintLayer layer="cityDusk" color="#745c68" fillOpacity={1} />
      <CityTintLayer layer="cityNight" color="#182030" fillOpacity={0.93} />
      <CityWindowsLayer />
      <CityHazeLayer />
    </>
  );
});

// distant expressway traffic: headlights one way, tail lights the other. Each stream is a strip of
// dots twice the view wide that slides by exactly one view width, so the loop is seamless. By day the
// same dots read as dark car specks; at night they glow.
function streamDots(seed: number, count: number): number[] {
  const rng = mulberry32(seed);
  const xs: number[] = [];
  for (let i = 0; i < count; i++) xs.push(Math.round(rng() * VB_W));
  return xs.sort((p, q) => p - q);
}
const WEST = streamDots(7, 26);
const EAST = streamDots(11, 22);

const TrafficLayer = memo(function TrafficLayer() {
  const lane = (xs: number[], y: number, light: string) => {
    const d = [...xs, ...xs.map((x) => x + VB_W)].map((x) => `M${x} ${y}h5`).join("");
    return (
      <>
        <path d={d} stroke="#2b3340" strokeWidth={2.4} strokeLinecap="round" style={{ opacity: "calc(var(--day) * 0.45)" }} />
        <path d={d} stroke={light} strokeWidth={2} strokeLinecap="round" style={{ opacity: "calc(var(--night) * 0.9)" }} />
      </>
    );
  };
  return (
    <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid slice" className="iz-city-svg">
      <g className="iz-stream iz-stream-west">{lane(WEST, ROAD_Y - 3.5, "#fff0cc")}</g>
      <g className="iz-stream iz-stream-east">{lane(EAST, ROAD_Y - 0.5, "#ff7a62")}</g>
    </svg>
  );
});

function SkylineBackdrop({ onElement }: SkylineBackdropProps) {
  const scope = useLightScope();
  const { traffic, rainDay } = useSceneAmbience();
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      scope(el);
      onElement?.(el);
    },
    [scope, onElement]
  );

  // the camera controller shifts this element (translate only, at most 26 px) for a subtle parallax,
  // hence the negative inset
  return (
    <div ref={setRef} className="iz-skyline absolute pointer-events-none overflow-hidden" style={{ zIndex: 0, inset: "-28px" }} aria-hidden="true">
      <CityArtLayer />
      {traffic && <TrafficLayer />}
      {rainDay && (
        <div className="iz-rain-wrap" data-testid="skyline-rain">
          <div className="iz-rain" />
          <div className="iz-rain iz-rain-far" />
        </div>
      )}
    </div>
  );
}

export default memo(SkylineBackdrop);
