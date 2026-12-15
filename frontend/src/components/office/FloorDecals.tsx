import { memo } from "react";
import IsoBox from "./IsoBox";
import { project } from "./isoMath";

interface ZoneBounds {
  originX: number;
  originY: number;
  width: number;
  depth: number;
}

// flat quad on the floor as an svg path segment (the raised tiles are only 0.02 tall, so drawing
// just the top face loses nothing visible but turns hundreds of boxes into a couple of paths)
function quad(x: number, y: number, z: number, w: number, d: number): string {
  const a = project(x, y, z);
  const b = project(x + w, y, z);
  const c = project(x + w, y + d, z);
  const e = project(x, y + d, z);
  return `M${a.x},${a.y}L${b.x},${b.y}L${c.x},${c.y}L${e.x},${e.y}Z`;
}

export function quadPts(x: number, y: number, z: number, w: number, d: number): string {
  const a = project(x, y, z);
  const b = project(x + w, y, z);
  const c = project(x + w, y + d, z);
  const e = project(x, y + d, z);
  return `${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${e.x},${e.y}`;
}

// RAISED ACCESS FLOOR OF THE DATA CENTRE: patterned pedestal tiles (one rect), its plinth along the
// front edge, perforated cold-aisle tiles in front of the rack row, a hot-aisle band behind it, row-A
// position codes and a lifted tile showing the cable void. Static (background layer).
export const ServerRoomTiles = memo(function ServerRoomTiles(props: ZoneBounds) {
  const { originX, originY, width, depth } = props;
  const Z = 0.042;
  // the cold aisle runs in front of the rack row (racks stand at originY + 2.0 .. 2.55): vented tiles there
  let vents = "";
  for (let c = 0; c < Math.floor(width / 0.5); c++) {
    if (c % 2 === 1) continue;
    vents += quad(originX + c * 0.5 + 0.06, originY + 2.62, Z + 0.001, 0.38, 0.38);
  }
  const edgeL = project(originX, originY + depth, Z);
  const edgeR = project(originX + width, originY + depth, Z);
  const baseL = project(originX, originY + depth, 0);
  const baseR = project(originX + width, originY + depth, 0);
  const rowX0 = originX + 0.6;
  const rowX1 = originX + width - 0.25;
  // aisle edge lines: cold (blue) along the front of the rack row, hot (amber) along the hot-aisle band
  const cold = [project(rowX0, originY + 2.58, Z + 0.002), project(rowX1, originY + 2.58, Z + 0.002), project(rowX1, originY + 3.06, Z + 0.002), project(rowX0, originY + 3.06, Z + 0.002)];
  const hot = quad(rowX0, originY + 1.3, Z + 0.001, rowX1 - rowX0, 0.62);
  const hotEdge = [project(rowX0, originY + 1.3, Z + 0.002), project(rowX1, originY + 1.3, Z + 0.002), project(rowX1, originY + 1.92, Z + 0.002), project(rowX0, originY + 1.92, Z + 0.002)];
  // a lifted floor tile beside the kiosk: the dark void and the cable runs under the floor
  const voidQ = quad(originX + 0.15, originY + 3.05, Z - 0.03, 0.46, 0.46);
  const liftA = project(originX + 0.15, originY + 3.05, Z);
  const liftB = project(originX + 0.61, originY + 3.05, Z);
  const cableA = project(originX + 0.2, originY + 3.2, Z - 0.025);
  const cableB = project(originX + 0.57, originY + 3.36, Z - 0.025);
  return (
    <g pointerEvents="none" data-testid="floor-raised">
      {/* the plinth of the raised access floor, visible along its front edge */}
      <path d={`M${edgeL.x},${edgeL.y}L${edgeR.x},${edgeR.y}L${baseR.x},${baseR.y}L${baseL.x},${baseL.y}Z`} fill="#6f7983" />
      <GridFloor x={originX} y={originY} w={width} d={depth} z={Z} fill="url(#fl-raised)" />
      <path d={hot} fill="#e0893a" opacity={0.13} />
      <path d={`M${hotEdge.map((q) => `${q.x},${q.y}`).join("L")}Z`} fill="none" stroke="#d9822f" strokeWidth={0.9} strokeDasharray="5 3" opacity={0.7} />
      <path d={vents} fill="url(#mat-perf)" opacity={0.55} />
      <path d={`M${cold.map((q) => `${q.x},${q.y}`).join("L")}Z`} fill="#3f8fd6" fillOpacity={0.08} stroke="#3f8fd6" strokeWidth={0.9} strokeDasharray="5 3" opacity={0.75} />
      {/* rack position codes painted on the tile in front of each cabinet (row A) */}
      {[0, 1, 2, 3, 4].map((i) => {
        const p = project(originX + 0.86 + i * 1.3, originY + 2.6, Z + 0.003);
        return (
          <text key={i} x={0} y={0} fill="#3a404a" transform={`translate(${p.x} ${p.y}) rotate(26.565) skewX(-30)`}
            style={{ fontSize: "3.6px", fontFamily: "monospace", fontWeight: 700, opacity: 0.6 }}>
            {`A0${i + 1}`}
          </text>
        );
      })}
      <path d={voidQ} fill="#1d222a" />
      <path d={`M${cableA.x},${cableA.y}L${cableB.x},${cableB.y}M${cableA.x + 3},${cableA.y - 1}L${cableB.x + 2},${cableB.y - 2}`} stroke="#d4a23c" strokeWidth={1.1} />
      <path d={`M${liftA.x},${liftA.y}L${liftB.x},${liftB.y}L${liftB.x + 3},${liftB.y - 9}L${liftA.x + 3},${liftA.y - 9}Z`} fill="#c3c9cf" stroke="#7a8590" strokeWidth={0.5} />
    </g>
  );
});

interface HazardStripeProps {
  axis: "x" | "y";
  fixed: number;
  from: number;
  to: number;
}

// ONE YELLOW/BLACK HAZARD STRIPE RUN, DRAWN AS TWO FLAT PATHS
export function HazardStripe({ axis, fixed, from, to }: HazardStripeProps) {
  const stripeSize = 0.14;
  const count = Math.ceil((to - from) / stripeSize);
  let yellow = "";
  let black = "";
  for (let i = 0; i < count; i++) {
    const along = from + i * stripeSize;
    const q = axis === "x" ? quad(along, fixed, 0.026, stripeSize, 0.12) : quad(fixed, along, 0.026, 0.12, stripeSize);
    if (i % 2 === 0) yellow += q;
    else black += q;
  }
  return (
    <g>
      <path d={yellow} fill="#e0b13a" />
      <path d={black} fill="#2f3138" />
    </g>
  );
}

// FULL YELLOW/BLACK HAZARD BORDER RUNNING AROUND THE SERVER ROOM SECURITY PERIMETER
export const HazardBorder = memo(function HazardBorder({ originX, originY, width, depth }: ZoneBounds) {
  return (
    <g>
      <HazardStripe axis="x" fixed={originY} from={originX} to={originX + width} />
      <HazardStripe axis="x" fixed={originY + depth} from={originX} to={originX + width} />
      <HazardStripe axis="y" fixed={originX} from={originY} to={originY + depth} />
      <HazardStripe axis="y" fixed={originX + width} from={originY} to={originY + depth} />
    </g>
  );
});

// WOOL BOARDROOM RUG: warm ink field, a mustard border band and a thin linen inner line
export const BoardroomRug = memo(function BoardroomRug({ originX, originY, width, depth }: ZoneBounds) {
  const border = 0.14;
  return (
    <g pointerEvents="none">
      <polygon points={quadPts(originX, originY, 0.024, width, depth)} fill="#b8873a" stroke="rgba(29,27,38,0.35)" strokeWidth={0.6} />
      <polygon points={quadPts(originX + border, originY + border, 0.025, width - border * 2, depth - border * 2)} fill="#3a4658" />
      <polygon
        points={quadPts(originX + border + 0.08, originY + border + 0.08, 0.026, width - border * 2 - 0.16, depth - border * 2 - 0.16)}
        fill="none"
        stroke="#e9e2d6"
        strokeWidth={0.6}
        opacity={0.5}
      />
    </g>
  );
});

// CHECKERED TERRAZZO-STYLE TILE FLOOR FOR THE BREAKROOM LOUNGE
export const BreakroomTiles = memo(function BreakroomTiles({ originX, originY, width, depth }: ZoneBounds) {
  return <GridFloor x={originX} y={originY} w={width} d={depth} z={0.037} fill="url(#fl-terrazzo)" edge="#a8987f" />;
});

// WOVEN ENTRANCE MAT MARKING THE RECEPTION LOUNGE THRESHOLD: coir field with a charcoal rim
export const EntranceMat = memo(function EntranceMat({ originX, originY, width, depth }: ZoneBounds) {
  return (
    <g pointerEvents="none">
      <polygon points={quadPts(originX, originY, 0.022, width, depth)} fill="#4a4d55" stroke="rgba(29,27,38,0.4)" strokeWidth={0.6} />
      <polygon points={quadPts(originX + 0.1, originY + 0.1, 0.023, width - 0.2, depth - 0.2)} fill="#a88a62" />
      <polygon points={quadPts(originX + 0.22, originY + 0.22, 0.024, width - 0.44, depth - 0.44)} fill="none" stroke="#7a6346" strokeWidth={0.6} strokeDasharray="2 2" />
    </g>
  );
});

// SUBTLE DIRECTIONAL GUIDE LINE MARKING A WALKWAY BETWEEN TWO ZONES
export const WalkwayGuide = memo(function WalkwayGuide({ axis, fixed, from, to }: HazardStripeProps) {
  const footprint =
    axis === "x" ? { x: from, y: fixed, w: to - from, d: 0.05 } : { x: fixed, y: from, w: 0.05, d: to - from };
  return <IsoBox x={footprint.x} y={footprint.y} z={0.023} w={footprint.w} d={footprint.d} h={0.001} color="#94a3b8" stroke="none" opacity={0.35} />;
});

// 3D ARCHITECTURAL ISOMETRIC FLOOR SIGNAGE WITH TACTICAL ACCENTS
export const FloorSignage = memo(function FloorSignage({
  x,
  y,
  text,
  color = "#64748b",
  axis = "x",
}: {
  x: number;
  y: number;
  text: string;
  color?: string;
  axis?: "x" | "y";
}) {
  const p = project(x, y, 0.025);
  const transform =
    axis === "x"
      ? `translate(${p.x}, ${p.y}) rotate(26.565) skewX(-30)`
      : `translate(${p.x}, ${p.y}) rotate(-26.565) skewX(30)`;
  return (
    <g transform={transform} style={{ pointerEvents: "none", userSelect: "none" }}>
      {/* Tactical bracket pip */}
      <circle cx={-5} cy={-2.5} r={1.2} fill={color} opacity={0.8} />
      <text
        x={0}
        y={0}
        fill={color}
        style={{
          fontSize: "8.5px",
          fontFamily: "'Rajdhani', monospace, sans-serif",
          fontWeight: 800,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          opacity: 0.75,
        }}
      >
        {text}
      </text>
      {/* Accent underline */}
      <line x1={0} y1={2.5} x2={text.length * 5.5} y2={2.5} stroke={color} strokeWidth={0.6} opacity={0.4} strokeDasharray="3 2" />
    </g>
  );
});

// ---- 2026-12 phase 11 interior finishing: material library ---------------------------------------
// Floor patterns ("fl-*") are authored in GRID units: they are meant for a rect drawn inside a
// GRID_MATRIX group (see GridFloor), so the pattern lies on the iso plane and a whole room floor costs
// two nodes instead of a path per tile. "mat-*" patterns are in screen px, for faces and small quads.
// One shared definition each (mounted once with LightGradients); ids are document-global, so the
// static background svg can reference them too.
function InteriorMaterials() {
  return (
    <>
      {/* raised access floor: 60 cm tiles (0.5 grid), two tones, grout, a lit bevel and pedestal screws */}
      <pattern id="fl-raised" width="1" height="1" patternUnits="userSpaceOnUse">
        <rect width="1" height="1" fill="#b7bdc4" />
        <path d="M0 0h.5v.5H0zM.5 .5h.5v.5H.5z" fill="#adb3bb" />
        <path d="M.03 .47V.03h.44M.53 .47V.03h.44M.03 .97V.53h.44M.53 .97V.53h.44" fill="none" stroke="#dfe3e7" strokeWidth=".016" />
        <path d="M0 .5h1M.5 0v1M0 0h1M0 0v1" stroke="#7a8590" strokeWidth=".024" />
        <path d="M.05 .05h.03v.03h-.03zM.42 .05h.03v.03h-.03zM.05 .42h.03v.03h-.03zM.42 .42h.03v.03h-.03zM.55 .55h.03v.03h-.03zM.92 .55h.03v.03h-.03zM.55 .92h.03v.03h-.03zM.92 .92h.03v.03h-.03z" fill="#8a949e" />
      </pattern>
      {/* executive suite: wide walnut planks along x, staggered joints, tone variation and grain */}
      <pattern id="fl-walnut" width="2.4" height=".8" patternUnits="userSpaceOnUse">
        <rect width="2.4" height=".8" fill="#80533a" />
        <path d="M0 0h.9v.2H0zM1.6 .4h.8v.2h-.8zM.6 .6h.7v.2H.6z" fill="#8e5f41" />
        <path d="M.9 0h.7v.2h-.7zM0 .4h.3v.2H0zM1.3 .2h.7v.2h-.7z" fill="#734a33" />
        <path d="M1.6 0h.8v.2h-.8zM.5 .2h.8v.2H.5zM1.3 .6h1.1v.2H1.3z" fill="#88583c" />
        <path d="M.1 .06h.55M1 .14h.45M1.7 .07h.5M.15 .3h.3M.7 .27h.5M1.4 .32h.5M.4 .46h.8M1.7 .53h.6M.1 .67h.4M.8 .73h.4M1.45 .66h.8" stroke="#a87650" strokeWidth=".012" opacity=".55" />
        <path d="M0 0h2.4M0 .2h2.4M0 .4h2.4M0 .6h2.4M.9 0v.2M1.6 0v.2M.5 .2v.2M1.3 .2v.2M2 .2v.2M.3 .4v.2M1.6 .4v.2M.6 .6v.2M1.3 .6v.2" stroke="#3f2617" strokeWidth=".014" opacity=".65" />
      </pattern>
      {/* NOC: dark quarter-turn carpet tiles, the pile direction alternating tile to tile */}
      <pattern id="fl-noc" width="1" height="1" patternUnits="userSpaceOnUse">
        <rect width="1" height="1" fill="#3e4550" />
        <path d="M0 .05h.5M0 .15h.5M0 .25h.5M0 .35h.5M0 .45h.5M.5 .55h.5M.5 .65h.5M.5 .75h.5M.5 .85h.5M.5 .95h.5" stroke="#47505c" strokeWidth=".035" />
        <path d="M.55 0v.5M.65 0v.5M.75 0v.5M.85 0v.5M.95 0v.5M.05 .5v.5M.15 .5v.5M.25 .5v.5M.35 .5v.5M.45 .5v.5" stroke="#434b57" strokeWidth=".035" />
        <path d="M0 .5h1M.5 0v1M0 0h1M0 0v1" stroke="#2c323b" strokeWidth=".016" />
      </pattern>
      {/* cafe: warm encaustic cement tiles with terracotta corner cabochons and a sage centre ring */}
      <pattern id="fl-cafe" width=".9" height=".9" patternUnits="userSpaceOnUse">
        <rect width=".9" height=".9" fill="#e4d8c4" />
        <path d="M0 0h.45v.45H0zM.45 .45h.45v.45H.45z" fill="#ddd0ba" />
        <path d="M.225 .12A.105 .105 0 1 1 .2249 .12zM.675 .57A.105 .105 0 1 1 .6749 .57zM.675 .12A.105 .105 0 1 1 .6749 .12zM.225 .57A.105 .105 0 1 1 .2249 .57z" fill="none" stroke="#8aa27c" strokeWidth=".016" opacity=".38" />
        <path d="M0 -.06L.06 0 0 .06-.06 0zM.45 -.06L.51 0 .45 .06.39 0zM.9 -.06L.96 0 .9 .06.84 0zM0 .39L.06 .45 0 .51-.06 .45zM.45 .39L.51 .45 .45 .51.39 .45zM.9 .39L.96 .45 .9 .51.84 .45zM0 .84L.06 .9 0 .96-.06 .9zM.45 .84L.51 .9 .45 .96.39 .9zM.9 .84L.96 .9 .9 .96.84 .9z" fill="#c8674a" opacity=".6" />
        <path d="M0 0h.9M0 .45h.9M0 0v.9M.45 0v.9" stroke="#b9a88f" strokeWidth=".014" />
      </pattern>
      {/* breakroom: terrazzo tiles, two tones with a sprinkle of marble chips */}
      <pattern id="fl-terrazzo" width="1.1" height="1.1" patternUnits="userSpaceOnUse">
        <rect width="1.1" height="1.1" fill="#d9d0c1" />
        <path d="M0 0h.55v.55H0zM.55 .55h.55v.55H.55z" fill="#cfc4b2" />
        <path d="M.1 .12h.03v.02h-.03zM.32 .28h.02v.03h-.02zM.44 .07h.03v.02h-.03zM.7 .2h.02v.02h-.02zM.92 .38h.03v.02h-.03zM.2 .7h.02v.03h-.02zM.48 .9h.03v.02h-.03zM.8 .76h.02v.02h-.02zM1 .95h.03v.02h-.03zM.62 .46h.02v.02h-.02z" fill="#a88a6a" />
        <path d="M.22 .4h.02v.02h-.02zM.6 .1h.02v.02h-.02zM.85 .6h.02v.03h-.02zM.12 .95h.03v.02h-.03zM.4 .62h.02v.02h-.02zM.98 .15h.02v.02h-.02z" fill="#7b8f86" />
        <path d="M.26 .18h.02v.02h-.02zM.76 .42h.02v.02h-.02zM.3 .84h.02v.02h-.02zM.9 .9h.02v.02h-.02z" fill="#f6f1e7" />
        <path d="M0 0h1.1M0 .55h1.1M0 0v1.1M.55 0v1.1" stroke="#b3a48d" strokeWidth=".016" />
      </pattern>
      {/* engineering carpet / lobby oak overlays (transparent): grain streaks and a few knots */}
      <pattern id="fl-oak-grain" width="6.6" height="2" patternUnits="userSpaceOnUse">
        <path d="M.2 .12h1.4M2.1 .2h.9M3.6 .09h1.6M.5 .34h.8M1.8 .38h1.9M4.4 .31h1.3M.1 .62h2M2.8 .7h.7M4 .58h2.2M1.2 .86h1.1M3.1 .9h1.6M5.3 .82h.9M.3 1.1h.9M1.9 1.16h2.4M4.9 1.12h1.2M.8 1.36h1.4M2.9 1.4h.6M4.1 1.33h1.9M.1 1.62h1.6M2.3 1.7h2M5 1.6h1.3M1.4 1.88h1.5M3.8 1.86h1.2" stroke="#7a4e32" strokeWidth=".014" opacity=".22" />
        <path d="M2.6 .25a.06 .03 0 1 0 .001 0zM5.1 1.2a.05 .025 0 1 0 .001 0zM1.3 1.7a.05 .025 0 1 0 .001 0z" fill="none" stroke="#6b4329" strokeWidth=".014" opacity=".35" />
        <path d="M1.5 0h1.3v.5H1.5zM4.7 .5h1.1V1H4.7zM.4 1h1.6v.5H.4zM3.3 1.5h1.5V2H3.3z" fill="#6b4329" opacity=".06" />
      </pattern>
      {/* ---- screen-px materials ---- */}
      {/* a soft diagonal sheen for glass panes, laid over the tint as its own streak polygons */}
      <linearGradient id="glass-sheen" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity={0} />
        <stop offset=".45" stopColor="#fff" stopOpacity={0.42} />
        <stop offset=".6" stopColor="#fff" stopOpacity={0.12} />
        <stop offset="1" stopColor="#fff" stopOpacity={0} />
      </linearGradient>
      {/* frosted privacy band: etched glass with a fine dot manifestation */}
      <pattern id="mat-frost" width="3" height="3" patternUnits="userSpaceOnUse">
        <rect width="3" height="3" fill="#f4f7f8" fillOpacity={0.5} />
        <circle cx="1.5" cy="1.5" r=".55" fill="#fff" fillOpacity={0.7} />
      </pattern>
      {/* wall plaster lit from the ceiling: lighter at the top, warmer bounce at the skirting */}
      <linearGradient id="wall-plaster" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f2ede4" />
        <stop offset=".7" stopColor="#e6dfd2" />
        <stop offset="1" stopColor="#ddd2c1" />
      </linearGradient>
      <linearGradient id="wall-plaster-shade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#d9d1c4" />
        <stop offset="1" stopColor="#c5b9a7" />
      </linearGradient>
      <linearGradient id="wall-feature" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3a4757" />
        <stop offset="1" stopColor="#2f3a48" />
      </linearGradient>
      {/* button-tufted leather (executive sofa back, director chair) */}
      <pattern id="mat-tufted" width="5" height="4" patternUnits="userSpaceOnUse">
        <rect width="5" height="4" fill="#7c4226" />
        <path d="M0 2L2.5 0 5 2 2.5 4z" fill="#86492a" />
        <circle cx="2.5" cy="0" r=".45" fill="#4a2414" />
        <circle cx="0" cy="2" r=".45" fill="#4a2414" />
        <circle cx="5" cy="2" r=".45" fill="#4a2414" />
        <circle cx="2.5" cy="4" r=".45" fill="#4a2414" />
      </pattern>
      {/* a second, tidier book run: varied heights, a leaning volume and a bookend */}
      <pattern id="mat-books-b" width="8" height="7" patternUnits="userSpaceOnUse">
        <rect width="8" height="7" fill="#5a3826" />
        <rect x=".2" y="1.4" width="1" height="5.6" fill="#2f3a4a" />
        <rect x="1.3" y="1.9" width="1" height="5.1" fill="#2f3a4a" />
        <rect x="2.4" y=".6" width="1.2" height="6.4" fill="#e9e2d6" />
        <rect x="3.7" y="1.2" width=".9" height="5.8" fill="#8aa27c" />
        <path d="M4.8 7L6.2 2.2 7.1 2.5 5.8 7z" fill="#c8674a" />
        <rect x="7.2" y="4.6" width=".7" height="2.4" fill="#b8873a" />
      </pattern>
      {/* executive rug: a navy field with a gold lozenge lattice (2:1, so it reads as iso) */}
      <pattern id="mat-rug-exec" width="12" height="6" patternUnits="userSpaceOnUse">
        <rect width="12" height="6" fill="#2f3a4a" />
        <path d="M6 .6L11.2 3 6 5.4.8 3z" fill="none" stroke="#b8873a" strokeWidth=".5" opacity=".55" />
        <path d="M6 2.2L7.6 3 6 3.8 4.4 3z" fill="#8a4b2a" opacity=".8" />
      </pattern>
    </>
  );
}

// grid space -> screen: the same affine as isoMath.project, so a rect in tile units lands on the floor
const gridMatrix = (z: number) => `matrix(32 16 -32 16 0 ${(-z * 56).toFixed(2)})`;

// A FLOOR FINISH AS ONE PATTERNED RECT IN GRID SPACE: two nodes for a whole room, any size
export function GridFloor({ x, y, w, d, fill, z = 0.02, edge, overlay }: { x: number; y: number; w: number; d: number; fill: string; z?: number; edge?: string; overlay?: string }) {
  return (
    <g transform={gridMatrix(z)} pointerEvents="none">
      <rect x={x} y={y} width={w} height={d} fill={fill} stroke={edge} strokeWidth={edge ? 0.02 : undefined} />
      {overlay && <rect x={x} y={y} width={w} height={d} fill={overlay} />}
    </g>
  );
}

// STATIC FLOOR DETAIL FOR THE OPEN PLAN (background layer, renders once): oak grain and knots over the
// parquet, so the long planks stop reading as one flat repeat. Mount right after ParquetFloor.
export const InteriorFloorDetail = memo(function InteriorFloorDetail() {
  return (
    <g data-testid="interior-floor-detail" pointerEvents="none">
      <g transform={gridMatrix(0.018)}>
        {/* the oak outside the engineering felt (evenodd hole); zone floors painted later cover the rest */}
        <path d="M-.5 -.5H23V14.5H-.5ZM9.75 .2V7.95H21.85V.2Z" fillRule="evenodd" fill="url(#fl-oak-grain)" />
      </g>
    </g>
  );
});

export type PoolTone ="cyan" | "red" | "amber" | "warm" | "blue";

const POOL_COLORS: Record<PoolTone, string> = {
  cyan: "#06b6d4",
  red: "#ef4444",
  amber: "#f59e0b",
  warm: "#fef3c7",
  blue: "#60a5fa",
};

// Reusable radial and linear shader gradients, shared by every light pool, rack face, glass sheen, and holographic HUD
export const LightGradients = memo(function LightGradients() {
  return (
    <>
      {(Object.keys(POOL_COLORS) as PoolTone[]).map((tone) => (
        <radialGradient key={tone} id={`lightPool-${tone}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={POOL_COLORS[tone]} stopOpacity={0.95} />
          <stop offset="55%" stopColor={POOL_COLORS[tone]} stopOpacity={0.45} />
          <stop offset="100%" stopColor={POOL_COLORS[tone]} stopOpacity={0} />
        </radialGradient>
      ))}

      {/* High-tech brushed metallic chassis gradients */}
      <linearGradient id="metallicRackFace" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#2a374a" />
        <stop offset="50%" stopColor="#182334" />
        <stop offset="100%" stopColor="#0c1322" />
      </linearGradient>

      <linearGradient id="metallicRackTop" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#3d4f66" />
        <stop offset="50%" stopColor="#293749" />
        <stop offset="100%" stopColor="#1e293b" />
      </linearGradient>

      {/* Tinted tempered glass specular diagonal sheen */}
      <linearGradient id="rackGlassSheen" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
        <stop offset="25%" stopColor="rgba(56,189,248,0.12)" />
        <stop offset="50%" stopColor="rgba(255,255,255,0)" />
        <stop offset="75%" stopColor="rgba(56,189,248,0.1)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0.05)" />
      </linearGradient>

      {/* Individual blade server unit tray face */}
      <linearGradient id="bladeTrayFace" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#283548" />
        <stop offset="35%" stopColor="#16202e" />
        <stop offset="100%" stopColor="#0c121d" />
      </linearGradient>

      {/* Chrome blade ejection handles */}
      <linearGradient id="bladeHandle" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#94a3b8" />
        <stop offset="50%" stopColor="#cbd5e1" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>

      {/* Holographic HUD rings */}
      <radialGradient id="hologramHudCyan" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#00f0ff" stopOpacity={0.8} />
        <stop offset="70%" stopColor="#0284c7" stopOpacity={0.3} />
        <stop offset="100%" stopColor="#0369a1" stopOpacity={0} />
      </radialGradient>

      <radialGradient id="hologramHudRed" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ef4444" stopOpacity={0.9} />
        <stop offset="65%" stopColor="#b91c1c" stopOpacity={0.35} />
        <stop offset="100%" stopColor="#7f1d1d" stopOpacity={0} />
      </radialGradient>

      {/* Emerald laser scanline gradient */}
      <linearGradient id="laserScanGradient" x1="0%" y1="100%" x2="0%" y2="0%">
        <stop offset="0%" stopColor="rgba(16,185,129,0)" />
        <stop offset="50%" stopColor="rgba(52,211,153,0.3)" />
        <stop offset="90%" stopColor="rgba(110,231,183,0.9)" />
        <stop offset="100%" stopColor="#ffffff" />
      </linearGradient>

      {/* Fiber optic patch lead glow */}
      <linearGradient id="fiberGlowCyan" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="50%" stopColor="#00f0ff" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>

      {/* Chrome reflection gradient for espresso machines and chair cylinders */}
      <linearGradient id="chromeMetal" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f1f5f9" />
        <stop offset="25%" stopColor="#94a3b8" />
        <stop offset="50%" stopColor="#f8fafc" />
        <stop offset="75%" stopColor="#64748b" />
        <stop offset="100%" stopColor="#cbd5e1" />
      </linearGradient>

      {/* Modern dark carbon / slate workstation surface */}
      <linearGradient id="carbonDeskFace" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="50%" stopColor="#151e2e" />
        <stop offset="100%" stopColor="#0f172a" />
      </linearGradient>

      <linearGradient id="carbonDeskTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="60%" stopColor="#243142" />
        <stop offset="100%" stopColor="#1e293b" />
      </linearGradient>

      {/* Boardroom tempered executive glass */}
      <linearGradient id="boardroomGlassTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="rgba(56,189,248,0.35)" />
        <stop offset="40%" stopColor="rgba(15,23,42,0.85)" />
        <stop offset="70%" stopColor="rgba(14,165,233,0.25)" />
        <stop offset="100%" stopColor="rgba(15,23,42,0.92)" />
      </linearGradient>

      {/* Botanical lush foliage gradients */}
      <linearGradient id="foliageDark" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#15803d" />
        <stop offset="100%" stopColor="#052e16" />
      </linearGradient>

      <linearGradient id="foliageLight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4ade80" />
        <stop offset="60%" stopColor="#22c55e" />
        <stop offset="100%" stopColor="#16a34a" />
      </linearGradient>

      {/* 24K Polished Gold shader for Golden Coffee Machine */}
      <linearGradient id="goldMetal" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="30%" stopColor="#f59e0b" />
        <stop offset="70%" stopColor="#d97706" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
      <linearGradient id="goldMetalHighlight" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#fef9c3" />
        <stop offset="50%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>

      {/* Carrara polished marble shader for Marble Reception Desk */}
      <linearGradient id="marbleStone" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f8fafc" />
        <stop offset="25%" stopColor="#e2e8f0" />
        <stop offset="55%" stopColor="#cbd5e1" />
        <stop offset="85%" stopColor="#f1f5f9" />
        <stop offset="100%" stopColor="#94a3b8" />
      </linearGradient>

      {/* ---- 2026-12 warm material library (ART_DIRECTION.md section 3) ---- */}
      {/* soft cylinder shading laid over any round solid's flat side colour */}
      <linearGradient id="cyl-gloss" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity={0.22} />
        <stop offset="0.38" stopColor="#fff" stopOpacity={0} />
        <stop offset="1" stopColor="#1d1b26" stopOpacity={0.3} />
      </linearGradient>
      <linearGradient id="mat-oak" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#e6c296" />
        <stop offset="0.55" stopColor="#d4a575" />
        <stop offset="1" stopColor="#c4925f" />
      </linearGradient>
      <linearGradient id="mat-walnut" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#9a6a48" />
        <stop offset="1" stopColor="#6e4630" />
      </linearGradient>
      <linearGradient id="mat-laminate" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fbf8f3" />
        <stop offset="1" stopColor="#e4ddd2" />
      </linearGradient>
      <linearGradient id="mat-plaster" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#efe9df" />
        <stop offset="1" stopColor="#d9d0c2" />
      </linearGradient>
      <linearGradient id="mat-screen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity={0.28} />
        <stop offset="0.45" stopColor="#fff" stopOpacity={0.04} />
        <stop offset="1" stopColor="#000" stopOpacity={0.18} />
      </linearGradient>
      <linearGradient id="mat-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#e8f7fb" stopOpacity={0.5} />
        <stop offset="0.4" stopColor="#bee1eb" stopOpacity={0.22} />
        <stop offset="0.62" stopColor="#ffffff" stopOpacity={0.38} />
        <stop offset="0.7" stopColor="#bee1eb" stopOpacity={0.2} />
        <stop offset="1" stopColor="#9cc9d6" stopOpacity={0.3} />
      </linearGradient>
      {/* perforated rack door and ventilated tiles: a dot lattice in screen px */}
      <pattern id="mat-perf" width="2.4" height="2.4" patternUnits="userSpaceOnUse">
        <rect width="2.4" height="2.4" fill="#2f3540" />
        <circle cx="1.2" cy="1.2" r="0.62" fill="#11151c" />
      </pattern>
      <pattern id="mat-mesh" width="2" height="2" patternUnits="userSpaceOnUse">
        <rect width="2" height="2" fill="#2b313b" />
        <path d="M0 0L2 2M2 0L0 2" stroke="#4b5563" strokeWidth="0.5" />
      </pattern>
      <pattern id="mat-books" width="6" height="7" patternUnits="userSpaceOnUse">
        <rect width="6" height="7" fill="#7c4a2c" />
        <rect x="0.2" y="0.8" width="1.1" height="6.2" fill="#c8674a" />
        <rect x="1.4" y="0.2" width="0.9" height="6.8" fill="#3f7f7a" />
        <rect x="2.4" y="1.2" width="1.2" height="5.8" fill="#d4a23c" />
        <rect x="3.7" y="0.5" width="0.8" height="6.5" fill="#2f3a4a" />
        <rect x="4.6" y="1.6" width="1.2" height="5.4" fill="#e9e2d6" />
      </pattern>
      {/* Handcrafted Executive Cognac Leather for Executive Sofa */}
      <linearGradient id="executiveLeather" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#78350f" />
        <stop offset="50%" stopColor="#451a03" />
        <stop offset="100%" stopColor="#291102" />
      </linearGradient>
      <InteriorMaterials />
    </>
  );
});

// DYNAMIC FLOOR LIGHT POOL CAST BY SERVERS OR DESK LAMPS. `opacity` is any css opacity value, so
// callers can pass a calc() over the lighting variables and the pool follows day/night and DEFCON
// with no React render (the nearest light scope supplies --night, --alert-dark and friends).
export const FloorLightPool = memo(function FloorLightPool({
  x,
  y,
  z = 0.023,
  tone = "cyan",
  radiusX = 45,
  radiusY = 22,
  opacity = 0.2,
  pulse = false,
}: {
  x: number;
  y: number;
  z?: number;
  tone?: PoolTone;
  radiusX?: number;
  radiusY?: number;
  opacity?: number | string;
  pulse?: boolean;
}) {
  const p = project(x, y, z);
  return (
    <g style={{ opacity, pointerEvents: "none" }}>
      <ellipse
        cx={p.x}
        cy={p.y}
        rx={radiusX}
        ry={radiusY}
        fill={`url(#lightPool-${tone})`}
        className={pulse ? "animate-glow-pulse" : undefined}
      />
    </g>
  );
});
