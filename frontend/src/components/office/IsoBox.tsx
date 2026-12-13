import { memo } from "react";
import type { ReactNode } from "react";
import { boxFaces, project, shade } from "./isoMath";

interface IsoBoxProps {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  color?: string;
  topFactor?: number;
  rightFactor?: number;
  leftFactor?: number;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  className?: string;
  fillLeft?: string;
  fillRight?: string;
  fillTop?: string;
  highlightTop?: boolean;
  chamfer?: boolean;
  pixelOutline?: boolean;
}

// RENDER AN ISOMETRIC BOX: three faces lit by the window key light (top lit, +y face mid, +x face
// shade), a thin warm-ink contour and an optional soft chamfer. Memoized: props are all primitives,
// so parent re-renders don't rebuild static geometry.
function IsoBoxImpl({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  color = "#64748b",
  topFactor = 1.12,
  rightFactor = 0.9,
  leftFactor = 0.72,
  stroke = "rgba(29,27,38,0.42)",
  strokeWidth = 0.6,
  opacity = 1,
  className,
  fillLeft,
  fillRight,
  fillTop,
  highlightTop,
  chamfer = false,
  pixelOutline = false,
}: IsoBoxProps) {
  const faces = boxFaces(x, y, z, w, d, h, chamfer);
  const actualStroke = pixelOutline ? "rgba(29,27,38,0.8)" : stroke;
  const actualWidth = pixelOutline ? 1 : strokeWidth;

  return (
    <g className={className} opacity={opacity} shapeRendering="geometricPrecision">
      <polygon points={faces.faceLeft} fill={fillLeft ?? shade(color, leftFactor)} stroke={actualStroke} strokeWidth={actualWidth} strokeLinejoin="round" />
      <polygon points={faces.faceRight} fill={fillRight ?? shade(color, rightFactor)} stroke={actualStroke} strokeWidth={actualWidth} strokeLinejoin="round" />
      <polygon points={faces.top} fill={fillTop ?? shade(color, topFactor)} stroke={actualStroke} strokeWidth={actualWidth} strokeLinejoin="round" />
      {highlightTop && <polygon points={faces.top} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={0.6} strokeLinejoin="round" />}
    </g>
  );
}

const IsoBox = memo(IsoBoxImpl);
export default IsoBox;

// ---- lightweight furniture kit ----------------------------------------------------------------
// The scene has thousands of nodes: these helpers emit the fewest elements that still read as a
// solid (a single path per face group, no wrapper <g>), so dense rooms stay cheap.

const pt = (x: number, y: number, z: number) => {
  const p = project(x, y, z);
  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
};

// a flat horizontal quad (rug, tabletop inlay, floor finish), as polygon points
export function quadPoints(x: number, y: number, z: number, w: number, d: number): string {
  return `${pt(x, y, z)} ${pt(x + w, y, z)} ${pt(x + w, y + d, z)} ${pt(x, y + d, z)}`;
}

// a vertical quad on a face. axis "x": the face runs along x at a fixed y (the +y, camera-right face);
// axis "y": it runs along y at a fixed x (the +x face). `a` is where it starts along that axis.
export function facePoints(axis: "x" | "y", fixed: number, a: number, len: number, z: number, h: number): string {
  if (axis === "x") return `${pt(a, fixed, z)} ${pt(a + len, fixed, z)} ${pt(a + len, fixed, z + h)} ${pt(a, fixed, z + h)}`;
  return `${pt(fixed, a, z)} ${pt(fixed, a + len, z)} ${pt(fixed, a + len, z + h)} ${pt(fixed, a, z + h)}`;
}

// ROUND SOLID (pot, stool, mug, bin, table pedestal): an iso ellipse lid over a straight side wall.
// x, y: centre on the floor plan; r: radius in tiles. `taper` < 1 narrows the base (a planter).
export const IsoCylinder = memo(function IsoCylinder({
  x,
  y,
  z = 0,
  r,
  h,
  color,
  top,
  side,
  stroke = "rgba(29,27,38,0.45)",
  strokeWidth = 0.6,
  taper = 1,
  opacity,
  gloss = true,
}: {
  x: number;
  y: number;
  z?: number;
  r: number;
  h: number;
  color: string;
  top?: string;
  side?: string;
  stroke?: string;
  strokeWidth?: number;
  taper?: number;
  opacity?: number;
  gloss?: boolean;
}) {
  const c0 = project(x, y, z);
  const c1 = project(x, y, z + h);
  // a floor circle of radius r projects to an ellipse 2r*cos45*32 wide and half as tall
  const rx = r * 45.25;
  const ry = r * 22.63;
  const bx = rx * taper;
  const by = ry * taper;
  const sidePath = `M${(c1.x - rx).toFixed(1)},${c1.y.toFixed(1)}L${(c0.x - bx).toFixed(1)},${c0.y.toFixed(1)}A${bx.toFixed(1)},${by.toFixed(1)} 0 0 0 ${(c0.x + bx).toFixed(1)},${c0.y.toFixed(1)}L${(c1.x + rx).toFixed(1)},${c1.y.toFixed(1)}Z`;
  return (
    <g opacity={opacity}>
      <path d={sidePath} fill={side ?? shade(color, 0.86)} stroke={stroke} strokeWidth={strokeWidth} />
      {gloss && <path d={sidePath} fill="url(#cyl-gloss)" />}
      <ellipse cx={c1.x} cy={c1.y} rx={rx} ry={ry} fill={top ?? shade(color, 1.12)} stroke={stroke} strokeWidth={strokeWidth} />
    </g>
  );
});

// THE THREE FACES OF A BOX AS ONE ELEMENT EACH, WITHOUT THE MEMO / WRAPPER COST OF IsoBox. used for
// the many tiny parts (legs, books, keys) where a wrapper <g> per part would double the node count.
export function Slab({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  color,
  top,
  right,
  left,
  stroke = "rgba(29,27,38,0.4)",
  strokeWidth = 0.5,
  chamfer = false,
}: {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  color: string;
  top?: string;
  right?: string;
  left?: string;
  stroke?: string;
  strokeWidth?: number;
  chamfer?: boolean;
}) {
  const f = boxFaces(x, y, z, w, d, h, chamfer);
  return (
    <>
      <polygon points={f.faceLeft} fill={left ?? shade(color, 0.72)} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <polygon points={f.faceRight} fill={right ?? shade(color, 0.9)} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <polygon points={f.top} fill={top ?? shade(color, 1.12)} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </>
  );
}

// a group that never takes pointer events: decorative dressing inside clickable furniture
export function Dressing({ children }: { children: ReactNode }) {
  return <g pointerEvents="none">{children}</g>;
}
