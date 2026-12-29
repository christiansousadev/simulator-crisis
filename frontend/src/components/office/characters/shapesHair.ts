// HAIR SILHOUETTES, shared by the in-office painter (renderFigure.ts) and the UI portrait
// (common/CharacterPortrait.tsx) so a person's hair is literally the same shape in both places.
// Head billboard space: origin = head centre, x right, y down; `phi` = face turn toward screen right
// (0 = facing the camera). Built on the scratch buffers of shapes.ts: no per-call allocation
// besides the returned string.

import type { CharacterAppearance } from "./appearance";
import { Poly, closedCurve, hairlineY, limbAdd, limbBegin, limbEnd, r2 } from "./shapes";

export type HairLook = Pick<CharacterAppearance, "hairStyle" | "hairPart">;

const HP = new Poly(40);
const HP2 = new Poly(40);

export function hairVolumePath(look: HairLook, rx: number, ry: number, phi: number): string {
  const st = look.hairStyle;
  let kx = 1.06;
  let ky = 1.06;
  let cy = -0.06;
  let bumps = 0;
  let amp = 0;
  switch (st) {
    case "afro":
      kx = 1.44;
      ky = 1.3;
      cy = -0.24;
      bumps = 14;
      amp = 0.05;
      break;
    case "curly":
      kx = 1.2;
      ky = 1.12;
      cy = -0.14;
      bumps = 12;
      amp = 0.09;
      break;
    case "coily":
      kx = 1.17;
      ky = 1.2;
      cy = -0.2;
      bumps = 14;
      amp = 0.05;
      break;
    case "bob":
      kx = 1.16;
      ky = 1.1;
      break;
    case "long":
    case "locs":
      kx = 1.1;
      ky = 1.08;
      break;
    case "wavy":
      kx = 1.14;
      ky = 1.1;
      bumps = 10;
      amp = 0.04;
      break;
    case "quiff":
      kx = 1.05;
      ky = 1.07;
      break;
    case "bun":
    case "topBun":
    case "ponytail":
    case "braids":
      kx = 1.04;
      ky = 1.04;
      cy = -0.05;
      break;
    default:
      break;
  }
  // ends follow the hairline at the two silhouette edges (temple in front, nape behind)
  const leftY = Math.min(0.95, hairlineY(st, phi + Math.PI / 2)) * ry;
  const rightY = Math.min(0.95, hairlineY(st, phi - Math.PI / 2)) * ry;
  HP.reset();
  const Rx = rx * kx;
  const Ry = ry * ky;
  const c = cy * ry;
  HP.push(-rx * 0.96, Math.max(leftY, c));
  const N = bumps > 0 ? bumps : 8;
  for (let i = 0; i <= N; i++) {
    const t = Math.PI + (i / N) * Math.PI;
    const k = bumps > 0 && i % 2 === 1 ? 1 + amp : 1;
    HP.push(Math.cos(t) * Rx * k, c + Math.sin(t) * Ry * k);
  }
  HP.push(rx * 0.96, Math.max(rightY, c));
  HP.push(0, Math.max(leftY, rightY, c));
  return closedCurve(HP, bumps > 0 ? 0.42 : 0.5);
}

export function hairTopPath(look: HairLook, rx: number, ry: number, phi: number, pitchY: number): string {
  const st = look.hairStyle;
  const front = Math.cos(phi);
  const sx = Math.sin(phi);
  const part = look.hairPart || 1;
  if (st === "quiff") {
    const cx = rx * 0.45 * sx;
    return `M${r2(cx - rx * 0.78)} ${r2(-ry * 0.58)}Q${r2(cx - rx * 0.45)} ${r2(-ry * 1.25)} ${r2(cx + rx * 0.12)} ${r2(-ry * 1.22)}Q${r2(cx + rx * 0.75)} ${r2(-ry * 1.18)} ${r2(cx + rx * 0.78)} ${r2(-ry * 0.82)}Q${r2(cx + rx * 0.3)} ${r2(-ry * 0.6)} ${r2(cx - rx * 0.78)} ${r2(-ry * 0.58)}Z`;
  }
  if (st === "sidePart") {
    // a swept lock from the part across the forehead
    if (front < -0.2) return "";
    const cx = rx * 0.45 * sx;
    const dir = part * (front >= 0 ? 1 : -1);
    const k = 1;
    return `M${r2(cx - rx * 0.55 * dir * k)} ${r2(-ry * 0.98)}Q${r2(cx + rx * 0.2 * dir)} ${r2(-ry * 1.06)} ${r2(cx + rx * 0.98 * dir * k)} ${r2(-ry * 0.42)}Q${r2(cx + rx * 0.45 * dir * k)} ${r2(-ry * 0.5)} ${r2(cx - rx * 0.1 * dir)} ${r2(-ry * 0.54)}Q${r2(cx - rx * 0.45 * dir * k)} ${r2(-ry * 0.7)} ${r2(cx - rx * 0.55 * dir * k)} ${r2(-ry * 0.98)}Z`;
  }
  if (st === "curly" || st === "afro" || st === "coily") {
    // a scalloped fringe of curls along the hairline: one outline, so it never reads as beads
    if (front < -0.35) return "";
    const k = st === "afro" ? 1.06 : 1;
    const bump = st === "coily" ? 0.55 : 0.85;
    HP.reset();
    const N = 9;
    for (let i = 0; i <= N; i++) {
      const d = -1.25 + (i / N) * 2.5;
      const a = d + phi;
      const x = -rx * 0.98 * Math.sin(d);
      const y = (hairlineY(st, a) - 0.04) * ry * k + pitchY * 0.5 + (i % 2 === 1 ? bump : -0.1);
      HP.push(x, y);
    }
    for (let i = N; i >= 0; i -= 3) {
      const d = -1.25 + (i / N) * 2.5;
      HP.push(-rx * 0.9 * Math.sin(d), (hairlineY(st, d + phi) - 0.3) * ry * k);
    }
    return closedCurve(HP, 0.5);
  }
  if (st === "topBun") {
    const bx = -rx * 0.12 * sx;
    const by = -ry * 1.12;
    const br = rx * 0.48;
    return `M${r2(bx - br)} ${r2(by)}a${r2(br)} ${r2(br * 0.85)} 0 1 0 ${r2(br * 2)} 0a${r2(br)} ${r2(br * 0.85)} 0 1 0 ${r2(-br * 2)} 0z`;
  }
  return "";
}

export function hairShinePath(look: HairLook, rx: number, ry: number, phi: number): string {
  const st = look.hairStyle;
  const sx = Math.sin(phi);
  if (st === "curly" || st === "afro" || st === "coily") {
    // little C-curls scattered over the lit upper-left of the volume
    const k = st === "afro" ? 1.25 : 1;
    let d = "";
    for (let i = 0; i < 5; i++) {
      const t = Math.PI * (1.12 + i * 0.13);
      const x = Math.cos(t) * rx * 0.72 * k;
      const y = -ry * 0.18 * k + Math.sin(t) * ry * 0.78 * k;
      d += `M${r2(x)} ${r2(y)}q${r2(0.5)} ${r2(-0.6)} ${r2(1.1)} ${r2(-0.1)}`;
    }
    return d;
  }
  if (st === "braids") {
    // cornrow parting lines from the hairline to the crown
    let d = "";
    for (let i = -2; i <= 2; i++) {
      const x0 = -rx * 0.86 * Math.sin(i * 0.45 - phi);
      if (Math.cos(i * 0.45 - phi) < 0) continue;
      d += `M${r2(x0 * 0.9)} ${r2(-ry * 0.42)}Q${r2(x0 * 0.7)} ${r2(-ry * 0.9)} ${r2(x0 * 0.35 - sx)} ${r2(-ry * 1.0)}`;
    }
    return d;
  }
  // sleek styles: two arcs of light following the curve of the crown, on the window side
  const cx = -rx * 0.1 * sx;
  return (
    `M${r2(cx - rx * 0.68)} ${r2(-ry * 0.5)}Q${r2(cx - rx * 0.58)} ${r2(-ry * 0.86)} ${r2(cx - rx * 0.24)} ${r2(-ry * 0.95)}` +
    `M${r2(cx - rx * 0.46)} ${r2(-ry * 0.46)}Q${r2(cx - rx * 0.38)} ${r2(-ry * 0.7)} ${r2(cx - rx * 0.12)} ${r2(-ry * 0.78)}`
  );
}

// `swing` = the animator's lateral sway, `speedIn` = travel speed (tiles/s), both read-only inputs
export function longHairPath(look: HairLook, rx: number, ry: number, phi: number, swing: number, speedIn: number): string {
  const st = look.hairStyle;
  const sx = Math.sin(phi);
  // secondary motion: hair trails behind the direction of travel and lifts a little with speed
  const speed = speedIn < 0 ? 0 : speedIn > 3 ? 3 : speedIn;
  const trail = -sx * speed * 1.1;
  const lift = speed * 0.5;
  if (st === "ponytail") {
    const rootX = -rx * 0.92 * sx;
    const rootY = -ry * 0.42;
    const endX = rootX * 1.15 + swing * 1.4 + trail * 1.6;
    const endY = ry * 1.55 - lift * 1.4;
    limbBegin();
    limbAdd(rootX, rootY, 2.6);
    limbAdd(rootX * 1.18 + swing * 0.5 + trail * 0.5, ry * 0.25, 2.9);
    limbAdd((rootX * 1.15 + endX) / 2 + swing * 0.4, ry * 0.95 - lift, 2.3);
    limbAdd(endX, endY, 0.9);
    // the tie: a small band at the root
    return limbEnd(0.6) + `M${r2(rootX - 1.2)} ${r2(rootY + 0.9)}h${r2(2.4)}v${r2(0.7)}h${r2(-2.4)}z`;
  }
  if (st === "braids") {
    // two plaits: alternating widths give the woven silhouette
    let d = "";
    for (let k = -1; k <= 1; k += 2) {
      const x0 = rx * 0.72 * k + sx * rx * 0.25;
      limbBegin();
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        limbAdd(x0 + (swing + trail) * t * 1.2, ry * (0.1 + t * 2.1) - lift * t, i % 2 === 0 ? 1.9 - t * 0.6 : 1.3 - t * 0.4);
      }
      d += limbEnd(0.45);
    }
    return d;
  }
  if (st === "locs") {
    // several rope locs falling to the shoulders
    let d = "";
    for (let i = 0; i < 6; i++) {
      const k = i / 5 - 0.5;
      const x0 = k * rx * 2.1 + sx * rx * 0.2;
      const len = ry * (1.6 + 0.25 * Math.cos(i * 1.7));
      limbBegin();
      limbAdd(x0, -ry * 0.2, 1.9);
      limbAdd(x0 * 1.06 + (swing + trail) * 0.4, len * 0.55, 1.7);
      limbAdd(x0 * 1.1 + (swing + trail) * 1.1, len - lift, 1.3);
      d += limbEnd(0.5);
    }
    return d;
  }
  // curtains: long (to below the shoulders), wavy (to the shoulders, wavy edges), bob (to the jaw)
  const len = st === "bob" ? 0.98 : st === "wavy" ? 1.6 : 1.95;
  const w = rx * (st === "bob" ? 1.15 : st === "wavy" ? 1.16 : 1.1);
  const bottom = ry * len - lift;
  const ox = sx * rx * 0.22;
  const sw = swing + trail;
  HP2.reset();
  HP2.push(-w + ox, -ry * 0.3);
  const N = st === "wavy" ? 5 : 3;
  for (let i = 1; i <= N; i++) {
    const t = i / (N + 1);
    const wav = st === "wavy" ? (i % 2 === 0 ? 0.55 : -0.25) : 0.3;
    HP2.push(-w - wav + ox + sw * t * 0.6, -ry * 0.3 + (bottom + ry * 0.3) * t);
  }
  HP2.push(-w * 0.86 + ox + sw, bottom);
  // tips: a gently uneven lower edge (2 locks) for the long styles, a neat curve for the bob
  if (st === "bob") {
    HP2.push(ox + sw * 0.9, bottom + 1.0);
  } else {
    HP2.push(-w * 0.35 + ox + sw, bottom + 1.4);
    HP2.push(ox + sw, bottom + 0.4);
    HP2.push(w * 0.35 + ox + sw, bottom + 1.2);
  }
  HP2.push(w * 0.86 + ox + sw, bottom);
  for (let i = N; i >= 1; i--) {
    const t = i / (N + 1);
    const wav = st === "wavy" ? (i % 2 === 0 ? 0.55 : -0.25) : 0.3;
    HP2.push(w + wav + ox + sw * t * 0.6, -ry * 0.3 + (bottom + ry * 0.3) * t);
  }
  HP2.push(w + ox, -ry * 0.3);
  HP2.push(ox, -ry * 1.02);
  return closedCurve(HP2, 0.5);
}
