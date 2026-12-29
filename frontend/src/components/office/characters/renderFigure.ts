// PER-FRAME PAINTER FOR A CharacterFigure. Reads the animator's solved skeleton and face and writes
// SVG attributes on the cached elements: no layout reads, no React. The limb, hand, shoe, head and
// hair builders (shapes.ts) work on preallocated scratch buffers; the only per-frame allocations of
// the new art pass are the path strings themselves.

import type { CharacterAppearance } from "./appearance";
import type { CharacterAnimator } from "./animator";
import { EAR_COVERING } from "./CharacterFigure";
import {
  P2,
  V3,
  add,
  clamp,
  ellipseArc,
  facingCamera,
  facingScreenRight,
  madd,
  scale,
  sectionExtremes,
  smoothClosedPath,
  smoothOpenPath,
} from "./rig";
import { hairShinePath, hairTopPath, hairVolumePath, longHairPath } from "./shapesHair";
import {
  Pen,
  Poly,
  beardPath,
  closedCurve,
  hairCapPath,
  handPath,
  headOutline,
  jointCrease,
  limbAdd,
  limbAddPen,
  limbBegin,
  limbEnd,
  r2,
  shoePath,
  type HeadShape,
  type ShoeOut,
} from "./shapes";

const pt = (p: P2) => `${r2(p.x)} ${r2(p.y)}`;

type El = SVGElement | null;

interface ArmEls {
  root: El;
  sleeve: El;
  forearm: El;
  cuff: El;
  folds: El;
  watch: El;
  hand: El;
  mug: El;
  phone: El;
  paddle: El;
  laptop: El;
}

interface LegEls {
  root: El;
  pants: El;
  folds: El;
  shoe: El;
  sole: El;
}

export interface DrawOptions {
  mug: boolean;
  phone: boolean;
  paddle: boolean;
  laptop: boolean;
  glowColor: string | null;
  // on-screen character height in px, for level of detail
  screenPx: number;
  detailMinPx: number;
}

// on-screen person height from which the fine layer (sclera, lids, strands, folds) is drawn
export const FINE_DETAIL_PX = 88;

function q(root: Element, part: string): El {
  return root.querySelector(`[data-part="${part}"]`) as El;
}

function setAttr(el: El, name: string, value: string) {
  if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function show(el: El, visible: boolean) {
  if (!el) return;
  const want = visible ? "inline" : "none";
  if (el.getAttribute("display") !== want) el.setAttribute("display", want);
}

// outline width in user units so the contour is ~0.75 px at the far zoom and ~1.1 px close up
export function outlineUnits(screenPx: number, heightUnits: number): number {
  const k = Math.max(0.05, screenPx / Math.max(1, heightUnits));
  const px = clamp(0.5 + 0.24 * k, 0.7, 1.3);
  return Math.round(clamp(px / k, 0.3, 1.3) * 20) / 20;
}

const HEAD_SHAPE: Record<CharacterAppearance["faceShape"], [number, number]> = {
  // jaw width, chin drop
  round: [1.0, 0],
  oval: [0.93, 0.5],
  square: [1.1, 0.25],
  long: [0.9, 1],
};

const HP = new Poly(40);

export class FigureRenderer {
  private arms: Record<"L" | "R", Record<"back" | "front", ArmEls>>;
  private legs: Record<"L" | "R", Record<"back" | "front", LegEls>>;
  private els: Record<string, El> = {};
  private lastLod = "";
  private lastOw = "";
  private pen = new Pen();
  private shoe: ShoeOut = { body: "", sole: "" };
  private headShape: HeadShape;
  private legTuples: Array<["L" | "R", 0 | 1]> = [["L", 0], ["R", 1]];

  constructor(private readonly root: SVGGElement, private readonly look: CharacterAppearance) {
    const arm = (side: "L" | "R", slot: "back" | "front"): ArmEls => {
      const g = q(root, `arm${side}-${slot}`);
      const sub = (p: string) => (g ? q(g, p) : null);
      return { root: g, sleeve: sub("sleeve"), forearm: sub("forearm"), cuff: sub("cuff"), folds: sub("folds"), watch: sub("watch"), hand: sub("hand"), mug: sub("mug"), phone: sub("phone"), paddle: sub("paddle"), laptop: sub("laptop") };
    };
    const leg = (side: "L" | "R", slot: "back" | "front"): LegEls => {
      const g = q(root, `leg${side}-${slot}`);
      const sub = (p: string) => (g ? q(g, p) : null);
      return { root: g, pants: sub("pants"), folds: sub("folds"), shoe: sub("shoe"), sole: sub("sole") };
    };
    this.arms = { L: { back: arm("L", "back"), front: arm("L", "front") }, R: { back: arm("R", "back"), front: arm("R", "front") } };
    this.legs = { L: { back: leg("L", "back"), front: leg("L", "front") }, R: { back: leg("R", "back"), front: leg("R", "front") } };
    for (const name of [
      "shadow", "torso", "hood", "hem", "torso-folds", "pants-top", "belt", "stripes", "torso-front", "shirt-v", "tie", "lapels", "zip", "buttons", "pocket",
      "square", "strings", "collar", "lanyard", "badge", "backpack-behind", "backpack-front", "apron", "hair-long-behind", "hair-long-over", "neck",
      "neck-shadow", "head", "glow", "hair-volume", "bun-back", "bun-front", "ear-l", "ear-r", "ear-l-front", "ear-r-front", "skull", "skull-outline",
      "clip-head", "clip-hair", "hair-cap", "beard", "cheek-l", "cheek-r", "face", "sclera-l", "sclera-r", "eye-l", "eye-r", "shine-l", "shine-r", "lids", "brows",
      "nose", "mustache", "mouth", "glasses", "hair-top", "hair-shine", "headset", "headset-band", "headset-cup", "headset-mic", "sweat",
    ]) {
      this.els[name] = q(root, name);
    }
    const [jaw, chin] = HEAD_SHAPE[look.faceShape];
    this.headShape = { jaw, chin, beard: look.facialHair === "beard" ? 1 : 0 };
  }

  draw(anim: CharacterAnimator, opt: DrawOptions) {
    const look = this.look;
    const d = anim.dims;
    const s = anim.skeleton;
    const proj = anim.proj;
    const E = this.els;
    const pen = this.pen;
    pen.setYaw(proj.yaw);
    const P = (v: V3) => proj.screen(v);

    const lod = opt.screenPx < opt.detailMinPx ? "low" : opt.screenPx >= FINE_DETAIL_PX ? "high" : "mid";
    if (lod !== this.lastLod) {
      this.root.setAttribute("data-lod", lod);
      this.lastLod = lod;
    }
    const fine = lod === "high";
    const ow = `${outlineUnits(opt.screenPx, d.height)}px`;
    if (ow !== this.lastOw) {
      this.root.style.setProperty("--cf-ow", ow);
      this.lastOw = ow;
    }

    // ---- shadow on the floor (the root may be raised on a seat) ----
    const lifted = Math.max(0, Math.min(anim.feet[0].lift, anim.feet[1].lift));
    const pelvisS = P(s.pelvis);
    setAttr(E.shadow, "cx", String(r2(pelvisS.x * 0.6)));
    setAttr(E.shadow, "cy", String(r2(anim.zU)));
    setAttr(E.shadow, "rx", String(r2(d.shoulderHalf * 1.25 - lifted * 0.3)));
    setAttr(E.shadow, "ry", String(r2(d.shoulderHalf * 0.6 - lifted * 0.15)));

    const chestDepth = proj.depth(s.chest);
    const pelvisDepth = proj.depth(s.pelvis);

    // ---- legs: trouser leg with thigh, knee and calf stations; shoe extruded from the footprint ----
    const shoeH = look.shoes === "boots" ? 3.8 : look.shoes === "oxford" ? 1.9 : 2.3;
    const toeH = look.shoes === "boots" ? 1.6 : look.shoes === "oxford" ? 1.05 : 1.35;
    for (const [side, i] of this.legTuples) {
      const hip = i === 0 ? s.hipL : s.hipR;
      const knee = i === 0 ? s.kneeL : s.kneeR;
      const ankle = i === 0 ? s.ankleL : s.ankleR;
      const front = proj.depth(knee) > pelvisDepth + 2.5;
      const slot = this.legs[side][front ? "front" : "back"];
      show(this.legs[side][front ? "back" : "front"].root, false);
      show(slot.root, true);
      pen.at(hip);
      const hx = pen.x;
      const hy = pen.y;
      pen.at(knee);
      const kx = pen.x;
      const ky = pen.y;
      pen.at(ankle);
      const ax = pen.x;
      const ay = pen.y;
      limbBegin();
      limbAdd(hx, hy, d.thighW * 1.04);
      limbAddPen(pen.lerp(hip, knee, 0.45), d.thighW * 0.93);
      limbAdd(kx, ky, d.kneeW * 1.08);
      limbAddPen(pen.lerp(knee, ankle, 0.32), d.kneeW * 1.04);
      limbAdd(ax, ay, d.ankleW * 1.16);
      setAttr(slot.pants, "d", limbEnd());
      if (fine) setAttr(slot.folds, "d", jointCrease(hx, hy, kx, ky, ax, ay, d.kneeW * 1.05, 0.3));
      shoePath(pen, i === 0 ? s.heelL : s.heelR, i === 0 ? s.toeL : s.toeR, d.footW * 0.6, shoeH, toeH, this.shoe);
      setAttr(slot.shoe, "d", this.shoe.body);
      setAttr(slot.sole, "d", this.shoe.sole);
    }

    // ---- torso silhouette from cross-sections ----
    const secs = s.sections.map((sec) => sectionExtremes(proj, sec.c, sec.r, sec.f, sec.w, sec.d));
    const top = secs[3];
    const hem = secs[0];
    const outline: P2[] = [];
    // shoulder line runs left -> right over the far (upper) arc, lifted toward the neck (trapezius)
    const shoulderPts = ellipseArc(top.center, top.pr, top.pf, top.left, true, 6).map((p, i, arr) => {
      const k = 1 - Math.abs(i / (arr.length - 1) - 0.5) * 2;
      return { x: p.x, y: p.y - k * k * 1.6 };
    });
    const w1 = s.sections[1];
    // a tucked garment ends at the belt line; an untucked one at the hem below the waist
    const low = E["pants-top"]
      ? sectionExtremes(proj, madd(s.pelvis, s.pelvisFrame.u, 0.9), w1.r, w1.f, (w1.w + s.sections[0].w) / 2, (w1.d + s.sections[0].d) / 2)
      : hem;
    const hemPts = ellipseArc(low.center, low.pr, low.pf, low.right, false, 5);
    outline.push({ x: top.left.x, y: top.left.y + 1.1 }, ...shoulderPts, { x: top.right.x, y: top.right.y + 1.1 }, secs[2].right, secs[1].right, low.right, ...hemPts, low.left, secs[1].left, secs[2].left);
    setAttr(E.torso, "d", smoothClosedPath(outline, 0.42));

    const chestF = s.chestFrame.f;
    const chestR = s.chestFrame.r;
    const chestU = s.chestFrame.u;
    const yawChest = Math.atan2(chestF[1], chestF[0]) + proj.yaw;
    const frontVis = facingCamera(yawChest);
    const frontOf = (i: number, k = 1): V3 => madd(s.sections[i].c, s.sections[i].f, s.sections[i].d * k);
    const neckFront = madd(s.neckBase, chestF, d.neckW * 0.45);

    // a ring around the body at a cross-section (hem band, vest stripes): its near (lower) arc
    const ring = (c: V3, sec: { r: V3; f: V3 }, w: number, dep: number) => {
      const band = sectionExtremes(proj, c, sec.r, sec.f, w, dep);
      return smoothOpenPath([band.right, ...ellipseArc(band.center, band.pr, band.pf, band.right, false, 5), band.left], 0.4);
    };

    // untucked tops: a hem band just above the bottom edge
    if (E.hem) {
      const h0 = s.sections[0];
      setAttr(E.hem, "d", ring(madd(h0.c, s.pelvisFrame.u, 0.75), h0, h0.w * 1.0, h0.d * 1.0));
    }
    if (E.stripes) {
      const c2 = s.sections[2];
      const c1 = s.sections[1];
      setAttr(E.stripes, "d", ring(madd(c2.c, chestU, -1.2), c2, c2.w * 1.01, c2.d * 1.02) + ring(c1.c, c1, c1.w * 1.02, c1.d * 1.02));
    }
    // drape: soft creases where the garment bunches over the waist, on both flanks
    if (fine && E["torso-folds"]) {
      const w = secs[1];
      const h = secs[0];
      const ins = 1.1;
      setAttr(
        E["torso-folds"],
        "d",
        `M${r2(w.right.x - ins)} ${r2(w.right.y + 0.6)}q${r2(-1.4)} ${r2(0.9)} ${r2(-2.6)} ${r2(0.7)}M${r2(h.right.x - ins)} ${r2((w.right.y + h.right.y) / 2 + 0.6)}q${r2(-1.2)} ${r2(0.5)} ${r2(-2)} ${r2(0.2)}` +
          `M${r2(w.left.x + ins)} ${r2(w.left.y + 0.8)}q${r2(1.1)} ${r2(0.7)} ${r2(2)} ${r2(0.5)}`
      );
    }

    // tucked garments: the trousers' seat runs from the belt down into the crotch between the thighs
    if (E["pants-top"]) {
      const pu = s.pelvisFrame.u;
      const pr = s.pelvisFrame.r;
      const pf = s.pelvisFrame.f;
      const crotch = P(madd(madd(s.pelvis, pu, -(d.pelvisAboveHip + 2.6)), pf, 0.6));
      const hipR = P(madd(madd(s.hipR, pr, d.thighW * 0.5), pu, -1.2));
      const hipL = P(madd(madd(s.hipL, pr, -d.thighW * 0.5), pu, -1.2));
      const R = hipR.x > hipL.x ? hipR : hipL;
      const L = hipR.x > hipL.x ? hipL : hipR;
      setAttr(E["pants-top"], "d", smoothClosedPath([low.right, ...hemPts, low.left, L, crotch, R], 0.3));
      setAttr(E.belt, "d", smoothOpenPath([low.right, ...hemPts, low.left], 0.4));
    }

    // hood: a soft roll behind the neck, big from behind
    if (E.hood) {
      const hoodC = madd(madd(s.neckBase, chestF, -d.chestDepth * 0.8), chestU, -0.6);
      const hc = P(hoodC);
      const wR = P(madd(hoodC, chestR, 4.2));
      const wL = P(madd(hoodC, chestR, -4.2));
      const low = P(madd(hoodC, chestU, -3.2 + Math.max(0, -frontVis) * -1.5));
      setAttr(E.hood, "d", smoothClosedPath([wL, { x: hc.x, y: hc.y - 2.4 }, wR, low], 0.5));
    }

    // ---- front details (only when the chest faces the camera) ----
    // front details are hidden by CSS at the low level of detail: skip computing them too
    const showFront = frontVis > -0.05 && lod !== "low";
    show(E["torso-front"], showFront);
    if (showFront) {
      const n0 = P(neckFront);
      const c75 = P(frontOf(2, 0.98));
      const c35 = P(frontOf(1, 1));
      const h0 = P(frontOf(0, 1));
      const neckL = P(madd(s.neckBase, chestR, -d.neckW * 0.7));
      const neckR = P(madd(s.neckBase, chestR, d.neckW * 0.7));
      if (E.collar) {
        if (look.top === "shirt" || look.top === "polo") {
          const tipL = P(madd(madd(neckFront, chestR, -1.4), chestU, -2.3));
          const tipR = P(madd(madd(neckFront, chestR, 1.4), chestU, -2.3));
          setAttr(E.collar, "d", `M${pt(neckL)}L${pt(tipL)}L${pt(n0)}L${pt(tipR)}L${pt(neckR)}Q${pt(n0)} ${pt(neckL)}Z`);
        } else {
          const dip = P(madd(neckFront, chestU, look.top === "blazer" || look.top === "cardigan" ? -5 : look.top === "vest" ? -2.6 : -1.1));
          setAttr(E.collar, "d", `M${pt(neckL)}Q${pt(dip)} ${pt(neckR)}`);
        }
      }
      if (E["shirt-v"]) {
        const sternum = P(frontOf(2, 1.02));
        const vL = P(madd(neckFront, chestR, -1.9));
        const vR = P(madd(neckFront, chestR, 1.9));
        const low = look.top === "cardigan" ? P(frontOf(1, 1.05)) : sternum;
        setAttr(E["shirt-v"], "d", `M${pt(vL)}L${pt(low)}L${pt(vR)}Z`);
        const shL = P(madd(madd(s.chest, chestR, -d.shoulderHalf * 0.55), chestF, d.chestDepth * 0.8));
        const shR = P(madd(madd(s.chest, chestR, d.shoulderHalf * 0.55), chestF, d.chestDepth * 0.8));
        setAttr(E.lapels, "d", `M${pt(vL)}L${pt(low)}M${pt(vR)}L${pt(low)}M${pt(vL)}L${pt(shL)}M${pt(vR)}L${pt(shR)}`);
      }
      if (E.tie) {
        const knot = P(madd(neckFront, chestU, -0.9));
        const tipC = P(frontOf(1, 1.05));
        const w = 0.9;
        const a = P(madd(madd(neckFront, chestU, -1.4), chestR, -w * 0.6));
        const b = P(madd(madd(neckFront, chestU, -1.4), chestR, w * 0.6));
        setAttr(E.tie, "d", `M${pt(knot)}L${pt(b)}L${pt({ x: tipC.x + 0.8, y: tipC.y })}L${pt({ x: tipC.x, y: tipC.y + 1.1 })}L${pt({ x: tipC.x - 0.8, y: tipC.y })}L${pt(a)}Z`);
      }
      if (E.zip) setAttr(E.zip, "d", `M${pt(n0)}Q${pt(c75)} ${pt(c35)}L${pt(h0)}`);
      if (E.buttons) setAttr(E.buttons, "d", `M${pt(P(madd(neckFront, chestU, -1.6)))}Q${pt(c75)} ${pt(c35)}` + (E["pants-top"] ? "" : `L${pt(h0)}`));
      if (E.pocket) setAttr(E.pocket, "d", this.pocketPath(anim));
      if (E.square) {
        // pocket square peeking out of the wearer's left breast pocket
        const c2 = s.sections[2];
        pen.at(c2.c, c2.f, c2.d * 1.02, c2.r, -c2.w * 0.5);
        const x0 = pen.x;
        const y0 = pen.y;
        setAttr(E.square, "d", `M${r2(x0 - 1)} ${r2(y0)}l${r2(0.55)} ${r2(-0.9)}l${r2(0.45)} ${r2(0.5)}l${r2(0.5)} ${r2(-0.7)}l${r2(0.5)} ${r2(1.1)}z`);
      }
      if (E.strings) {
        const a = P(madd(neckFront, chestR, -1));
        const b = P(madd(neckFront, chestR, 1));
        setAttr(E.strings, "d", `M${pt(a)}l${r2(anim.swingX * 0.2)} 4.2M${pt(b)}l${r2(anim.swingX * 0.2)} 3.6`);
      }
      if (E.badge) {
        const card = P(madd(madd(frontOf(2, 1.05), chestU, -1.5), chestR, 0.6));
        const swing = anim.swingX * 0.5;
        const cx = card.x + swing;
        setAttr(E.lanyard, "d", `M${pt(neckL)}Q${r2(cx - 1)} ${r2(card.y - 2)} ${r2(cx)} ${r2(card.y)}M${pt(neckR)}Q${r2(cx + 1)} ${r2(card.y - 2)} ${r2(cx)} ${r2(card.y)}`);
        setAttr(E.badge, "transform", `translate(${r2(cx)} ${r2(card.y)})`);
      }
    }

    // backpack on the upper back
    if (look.backpack) {
      const bc = madd(madd(s.sections[2].c, chestF, -d.chestDepth - 1.6), chestU, -2);
      const a = P(madd(madd(bc, chestR, -4), chestU, 4));
      const b = P(madd(madd(bc, chestR, 4), chestU, 4));
      const c = P(madd(madd(bc, chestR, 4.4), chestU, -6));
      const e = P(madd(madd(bc, chestR, -4.4), chestU, -6));
      const path = smoothClosedPath([a, b, c, e], 0.25);
      const behind = frontVis > 0;
      setAttr(behind ? E["backpack-behind"] : E["backpack-front"], "d", path);
      show(E["backpack-behind"], behind);
      show(E["backpack-front"], !behind);
    }

    // apron: a bib from the chest to mid-thigh, over the legs (front view only)
    if (E.apron) {
      const on = frontVis > 0.3;
      show(E.apron, on);
      if (on) setAttr(E.apron, "d", this.apronPath(anim));
    }

    // ---- arms ----
    const sleeveLong = look.longSleeves;
    pen.at(s.chest);
    const chestX = pen.x;
    const chestY = pen.y;
    for (const [side, i] of this.legTuples) {
      const sh = i === 0 ? s.shoulderL : s.shoulderR;
      const el = i === 0 ? s.elbowL : s.elbowR;
      const wr = i === 0 ? s.wristL : s.wristR;
      const hd = i === 0 ? s.handL : s.handR;
      const armDepth = (proj.depth(el) + proj.depth(hd)) / 2;
      const front = armDepth > chestDepth - 0.4;
      const slot = this.arms[side][front ? "front" : "back"];
      show(this.arms[side][front ? "back" : "front"].root, false);
      show(slot.root, true);
      pen.at(sh, chestU, 0.15);
      const sx = pen.x;
      const sy = pen.y;
      pen.at(el);
      const ex = pen.x;
      const ey = pen.y;
      pen.at(wr);
      const wx = pen.x;
      const wy = pen.y;
      pen.at(hd);
      const tx = pen.x;
      const ty = pen.y;
      const uw = d.upperArmW;
      if (sleeveLong) {
        // deltoid cap at the shoulder so the arm grows out of the torso instead of being pinned on
        limbBegin();
        limbAdd(sx, sy, (uw + 0.5) * 1.08);
        limbAddPen(pen.lerp(sh, el, 0.35), uw + 0.45);
        limbAdd(ex, ey, d.elbowW + 0.35);
        limbAddPen(pen.lerp(el, wr, 0.35), d.elbowW + 0.3);
        limbAdd(wx, wy, d.wristW + 0.35);
        setAttr(slot.sleeve, "d", limbEnd());
        if (slot.cuff) {
          pen.lerp(wr, el, 0.13);
          setAttr(slot.cuff, "d", `M${r2(pen.x)} ${r2(pen.y)}L${r2(wx)} ${r2(wy)}`);
        }
        if (fine) setAttr(slot.folds, "d", jointCrease(sx, sy, ex, ey, wx, wy, d.elbowW + 0.4, 0.35));
      } else {
        limbBegin();
        limbAdd(sx, sy, (uw + 0.6) * 1.06);
        limbAddPen(pen.lerp(sh, el, 0.3), uw + 0.8);
        limbAddPen(pen.lerp(sh, el, 0.56), uw + 0.95);
        setAttr(slot.sleeve, "d", limbEnd());
        limbBegin();
        limbAddPen(pen.lerp(sh, el, 0.45), uw - 0.35);
        limbAdd(ex, ey, d.elbowW - 0.25);
        limbAddPen(pen.lerp(el, wr, 0.3), d.elbowW - 0.1);
        limbAdd(wx, wy, d.wristW - 0.3);
        setAttr(slot.forearm, "d", limbEnd());
        if (fine) setAttr(slot.folds, "d", "");
      }
      if (slot.watch) {
        pen.lerp(wr, el, 0.1);
        const ax = pen.x;
        const ay = pen.y;
        pen.lerp(wr, el, 0.02);
        setAttr(slot.watch, "d", `M${r2(ax)} ${r2(ay)}L${r2(pen.x)} ${r2(pen.y)}`);
      }
      // thumb side: toward the body front, and toward the body centre
      pen.at(wr, chestF, 2);
      let fx = pen.x - wx;
      let fy = pen.y - wy;
      const il = Math.hypot(chestX - wx, chestY - wy) || 1;
      fx += ((chestX - wx) / il) * 0.8;
      fy += ((chestY - wy) / il) * 0.8;
      const nx = -(ty - wy);
      const ny = tx - wx;
      const thumb = nx * fx + ny * fy >= 0 ? 1 : -1;
      setAttr(slot.hand, "d", handPath(wx, wy, tx, ty, d.wristW * 0.98, thumb));
      const holdAt = `translate(${r2(tx)} ${r2(ty)})`;
      if (slot.mug) {
        show(slot.mug, opt.mug);
        if (opt.mug) setAttr(slot.mug, "transform", holdAt);
      }
      if (slot.phone) {
        show(slot.phone, opt.phone);
        if (opt.phone) setAttr(slot.phone, "transform", holdAt);
      }
      if (slot.paddle) {
        show(slot.paddle, opt.paddle);
        if (opt.paddle) setAttr(slot.paddle, "transform", holdAt);
      }
      if (slot.laptop) {
        show(slot.laptop, opt.laptop);
        if (opt.laptop) setAttr(slot.laptop, "transform", `translate(${r2(tx + 1)} ${r2(ty + 1)})`);
      }
    }

    // ---- head frame ----
    const headP = P(s.head);
    const hf = s.headFrame.f;
    const headYaw = Math.atan2(hf[1], hf[0]) + proj.yaw;
    const pitch = Math.asin(clamp(-hf[2], -1, 1));
    const roll = Math.atan2(s.headFrame.r[2], 1) * 57.3;
    const front = facingCamera(headYaw);
    const sr = facingScreenRight(headYaw);
    const phi = Math.atan2(sr, front);
    const view = front > -0.05 ? "front" : "back";
    const rx = d.headRx;
    const ry = d.headRy;
    const pitchY = Math.sin(pitch) * ry * 0.5;

    // ---- neck: a column from the trapezius up under the jaw, with the jaw's shadow on it ----
    {
      const headU = s.headFrame.u;
      pen.at(s.neckBase, chestU, -1.7);
      const bx = pen.x;
      const by = pen.y;
      pen.at(s.head, headU, -ry * 0.5);
      const tx = pen.x;
      const ty = pen.y;
      limbBegin();
      limbAdd(bx, by, d.neckW * 1.3);
      limbAdd(bx + (tx - bx) * 0.45, by + (ty - by) * 0.45, d.neckW * 0.9);
      limbAdd(tx, ty, d.neckW * 0.86);
      setAttr(E.neck, "d", limbEnd());
      limbBegin();
      limbAdd(tx, ty, d.neckW * 0.84);
      limbAdd(tx + (bx - tx) * 0.42, ty + (by - ty) * 0.42, d.neckW * 0.86);
      setAttr(E["neck-shadow"], "d", limbEnd());
    }

    // ---- head (billboard with a turning face) ----
    this.root.setAttribute("data-view", view);
    setAttr(E.head, "data-testid", view === "front" ? "worker-face" : "worker-back-head");
    setAttr(E.head, "transform", `translate(${r2(headP.x)} ${r2(headP.y)}) rotate(${r2(roll)})`);
    const head = headOutline(rx, ry, phi, this.headShape);
    setAttr(E.skull, "d", head);
    setAttr(E["skull-outline"], "d", head);
    setAttr(E["clip-head"], "d", head);
    // hair mass = the volume shape (or the skull for a buzz cut) clipped to the region above the hairline
    const volume = look.hairStyle === "bald" || look.hairStyle === "buzz" ? "" : hairVolumePath(look, rx, ry, phi);
    if (E["hair-cap"]) {
      setAttr(E["clip-hair"], "d", hairCapPath(look.hairStyle, rx, ry, phi, pitchY, look.hairPart));
      setAttr(E["hair-cap"], "d", volume || head);
    }
    if (E.beard) setAttr(E.beard, "d", beardPath(look.facialHair, rx, ry, phi, pitchY));

    const vis = clamp((Math.cos(phi) + 0.42) / 1.0, 0, 1);
    // azimuth a on the head (0 = nose, +PI/2 = the person's right ear) -> billboard x and visibility
    const ax = (a: number, k = 1) => -rx * k * Math.sin(a - phi);
    const av = (a: number) => Math.cos(a - phi);

    // ears (hidden under long hair)
    const earsCovered = EAR_COVERING.has(look.hairStyle);
    for (let e = 0; e < 2; e++) {
      const a = e === 0 ? -Math.PI / 2 : Math.PI / 2;
      const v = av(a);
      const behindEl = E[e === 0 ? "ear-l" : "ear-r"];
      const frontEl = E[e === 0 ? "ear-l-front" : "ear-r-front"];
      const visible = v > -0.35 && !earsCovered;
      // an ear turned toward the camera is drawn over the skull edge, otherwise behind it
      const over = v > 0.2;
      show(behindEl, visible && !over);
      show(frontEl, visible && over);
      if (!visible) continue;
      const target = over ? frontEl : behindEl;
      setAttr(target, "cx", String(r2(ax(a, 0.95 - 0.05 * Math.max(0, v)))));
      setAttr(target, "cy", String(r2(ry * 0.14 + pitchY * 0.3)));
      setAttr(target, "rx", String(r2(0.75 + 0.45 * Math.max(0, v))));
      setAttr(target, "ry", String(r2(1.4)));
    }

    // hair: volume behind the skull, top/fringe over the face, highlights, long hair and buns
    if (E["hair-volume"]) setAttr(E["hair-volume"], "d", volume);
    if (E["hair-top"]) setAttr(E["hair-top"], "d", hairTopPath(look, rx, ry, phi, pitchY));
    if (fine && E["hair-shine"]) setAttr(E["hair-shine"], "d", hairShinePath(look, rx, ry, phi));
    if (look.hairStyle === "bun") {
      const bx = rx * 0.6 * -Math.sin(phi);
      const by = -ry * 0.72;
      const br = rx * 0.46;
      const bunPath = `M${r2(bx - br)} ${r2(by)}a${r2(br)} ${r2(br * 0.92)} 0 1 0 ${r2(br * 2)} 0a${r2(br)} ${r2(br * 0.92)} 0 1 0 ${r2(-br * 2)} 0z`;
      const over = Math.cos(phi) < -0.1;
      show(E["bun-back"], !over);
      show(E["bun-front"], over);
      setAttr(over ? E["bun-front"] : E["bun-back"], "d", bunPath);
    }
    if (E["hair-long-behind"]) {
      const path = longHairPath(look, rx, ry, phi, anim.swingX, anim.speed);
      const over = Math.cos(phi) < -0.15;
      show(E["hair-long-behind"], !over);
      show(E["hair-long-over"], over);
      const el = over ? E["hair-long-over"] : E["hair-long-behind"];
      setAttr(el, "d", path);
      setAttr(el, "transform", `translate(${r2(headP.x)} ${r2(headP.y)}) rotate(${r2(roll)})`);
    }

    // ---- face features ----
    const face = anim.face;
    const showFace = vis > 0.05;
    show(E.face, showFace);
    if (showFace) {
      const eyeY = ry * 0.1 + pitchY + face.lookY * 0.4;
      let glasses = "";
      let browPath = "";
      let lids = "";
      for (let e = 0; e < 2; e++) {
        const name = e === 0 ? "l" : "r";
        const a = e === 0 ? -0.43 : 0.43;
        const v = av(a);
        const ok = v > 0.08;
        const eyeEl = E[`eye-${name}`];
        const scl = E[`sclera-${name}`];
        const shine = E[`shine-${name}`];
        const ex = ax(a, 0.86) + face.lookX * 0.3;
        show(eyeEl, ok);
        if (!ok) {
          show(scl, false);
          show(shine, false);
          continue;
        }
        const fore = clamp(v * 1.25, 0.35, 1);
        const open = Math.min(1.15, face.eyeOpen);
        const wide = face.eyeOpen > 1.05;
        const detailed = fine || wide;
        show(scl, detailed && open > 0.12);
        if (detailed) {
          // almond: white of the eye, the iris under the upper lid, a lid line
          const sw = 1.02 * fore;
          const sh = Math.max(0.08, 0.74 * open);
          setAttr(scl, "cx", String(r2(ex - face.lookX * 0.12)));
          setAttr(scl, "cy", String(r2(eyeY)));
          setAttr(scl, "rx", String(r2(sw)));
          setAttr(scl, "ry", String(r2(sh)));
          const ir = 0.6 * clamp(v * 1.4, 0.5, 1);
          show(eyeEl, open > 0.25);
          setAttr(eyeEl, "cx", String(r2(ex)));
          setAttr(eyeEl, "cy", String(r2(eyeY + 0.05)));
          setAttr(eyeEl, "rx", String(r2(ir)));
          setAttr(eyeEl, "ry", String(r2(Math.min(0.64, sh * 0.95))));
          show(shine, open > 0.4);
          setAttr(shine, "cx", String(r2(ex - 0.22)));
          setAttr(shine, "cy", String(r2(eyeY - 0.2)));
          const lx = ex - face.lookX * 0.12;
          lids += `M${r2(lx - sw * 1.12)} ${r2(eyeY + 0.12)}Q${r2(lx)} ${r2(eyeY - sh * 1.75)} ${r2(lx + sw * 1.08)} ${r2(eyeY - 0.05)}`;
        } else {
          // operational zoom: a neat dark oval reads better than a tiny white
          const w = 0.6 * fore;
          const h = Math.max(0.1, 0.85 * open);
          setAttr(eyeEl, "cx", String(r2(ex)));
          setAttr(eyeEl, "cy", String(r2(eyeY)));
          setAttr(eyeEl, "rx", String(r2(w)));
          setAttr(eyeEl, "ry", String(r2(h)));
          show(shine, open > 0.4);
          setAttr(shine, "cx", String(r2(ex - 0.22)));
          setAttr(shine, "cy", String(r2(eyeY - h * 0.4)));
        }
        // brows: raise lifts both ends, furrow pulls the inner end down, worry lifts it
        const inner = a < 0 ? 1 : -1;
        const by = eyeY - 1.95 - face.browRaise * 0.85;
        const innerY = by + face.browFurrow * 0.75 - face.browWorry * 0.85;
        const outerY = by + 0.15 - face.browFurrow * 0.25 + face.browWorry * 0.3;
        const bw = 1.2 * clamp(v * 1.3, 0.4, 1);
        const xi = ex + inner * bw * Math.cos(phi) * -1;
        const xo = ex - inner * bw * Math.cos(phi) * -1;
        browPath += `M${r2(xo)} ${r2(outerY)}Q${r2(ex)} ${r2((outerY + innerY) / 2 - 0.4)} ${r2(xi)} ${r2(innerY)}`;
        if (look.eyewear !== "none") {
          const gr = 1.45 * clamp(v * 1.2, 0.45, 1);
          if (look.eyewear === "round") glasses += `M${r2(ex - gr)} ${r2(eyeY)}a${r2(gr)} ${r2(1.4)} 0 1 0 ${r2(gr * 2)} 0a${r2(gr)} ${r2(1.4)} 0 1 0 ${r2(-gr * 2)} 0z`;
          else glasses += `M${r2(ex - gr)} ${r2(eyeY - 1.05)}h${r2(gr * 2)}v2.05q0 .25 -.3 .25h${r2(-gr * 2 + 0.6)}q-.3 0 -.3 -.25z`;
        }
      }
      setAttr(E.brows, "d", browPath);
      if (fine) setAttr(E.lids, "d", lids);
      if (E.glasses) {
        const lx = ax(-0.43, 0.86);
        const rxE = ax(0.43, 0.86);
        const bridge = `M${r2(Math.min(lx, rxE) + 1.35)} ${r2(eyeY - 0.3)}Q${r2((lx + rxE) / 2)} ${r2(eyeY - 0.8)} ${r2(Math.max(lx, rxE) - 1.35)} ${r2(eyeY - 0.3)}`;
        // temple arm toward the visible ear in profile
        const earA = Math.sin(phi) > 0 ? -Math.PI / 2 : Math.PI / 2;
        const temple = Math.abs(Math.sin(phi)) > 0.35 ? `M${r2(ax(earA > 0 ? 0.43 : -0.43, 0.86))} ${r2(eyeY - 0.5)}L${r2(ax(earA, 0.9))} ${r2(eyeY - 0.1)}` : "";
        setAttr(E.glasses, "d", glasses + bridge + temple);
      }
      // nose: a soft shadow on the side away from the light and the underside of the tip
      const nx = ax(0, 1.0);
      const ny = ry * 0.36 + pitchY;
      const sideN = Math.sin(phi) >= 0 ? 1 : -1;
      const prof = Math.abs(Math.sin(phi));
      setAttr(E.nose, "d", `M${r2(nx + sideN * 0.15)} ${r2(ny - 1.25)}q${r2(sideN * (0.55 + prof * 0.5))} ${r2(0.95)} ${r2(sideN * 0.05)} ${r2(1.3)}q${r2(-sideN * 0.45)} ${r2(0.18)} ${r2(-sideN * 0.9)} ${r2(-0.05)}`);
      // mouth: corners, a smile curve and an opening
      const mx = ax(0, 0.86);
      const my = ry * 0.62 + pitchY;
      const mw = 1.25 * clamp(Math.cos(phi) * 1.15, 0.38, 1);
      const curve = face.smile * 1.1;
      const openM = face.mouthOpen * 2;
      setAttr(
        E.mouth,
        "d",
        `M${r2(mx - mw)} ${r2(my - curve * 0.35)}Q${r2(mx)} ${r2(my + curve * 0.55)} ${r2(mx + mw)} ${r2(my - curve * 0.35)}Q${r2(mx)} ${r2(my + curve * 0.55 + openM)} ${r2(mx - mw)} ${r2(my - curve * 0.35)}Z`
      );
      if (E.mustache) {
        const mh = look.facialHair === "goatee" ? 0 : 1;
        setAttr(
          E.mustache,
          "d",
          mh
            ? `M${r2(mx - mw - 0.5)} ${r2(my - 0.25)}Q${r2(mx - mw * 0.5)} ${r2(my - 1.55)} ${r2(mx)} ${r2(my - 1.25)}Q${r2(mx + mw * 0.5)} ${r2(my - 1.55)} ${r2(mx + mw + 0.5)} ${r2(my - 0.25)}Q${r2(mx)} ${r2(my - 0.85)} ${r2(mx - mw - 0.5)} ${r2(my - 0.25)}Z`
            : `M${r2(mx - 0.8)} ${r2(my + 1)}Q${r2(mx)} ${r2(my + 3)} ${r2(mx + 0.8)} ${r2(my + 1)}Z`
        );
      }
      for (let e = 0; e < 2; e++) {
        const a = e === 0 ? -0.75 : 0.75;
        const v = av(a);
        const el = E[e === 0 ? "cheek-l" : "cheek-r"];
        show(el, v > 0.1);
        setAttr(el, "cx", String(r2(ax(a, 0.8))));
        setAttr(el, "cy", String(r2(ry * 0.44 + pitchY)));
        setAttr(el, "rx", String(r2(1.15 * clamp(v, 0.3, 1))));
        setAttr(el, "ry", "0.65");
        setAttr(el, "opacity", String(r2(0.12 + face.blush * 0.3)));
      }
    }

    // headset: band over the crown, a cup on the visible ear, the boom toward the mouth
    if (E.headset) {
      const earA = Math.sin(phi) >= 0 ? -Math.PI / 2 : Math.PI / 2;
      const cupX = ax(earA, 0.98);
      const otherX = ax(-earA, 0.98);
      setAttr(E["headset-band"], "d", `M${r2(otherX)} ${r2(-ry * 0.05)}Q${r2((cupX + otherX) / 2)} ${r2(-ry * 1.55)} ${r2(cupX)} ${r2(-ry * 0.05)}`);
      setAttr(E["headset-cup"], "cx", String(r2(cupX)));
      setAttr(E["headset-cup"], "cy", String(r2(ry * 0.15)));
      const mx = ax(0, 0.84);
      setAttr(E["headset-mic"], "d", vis > 0.05 ? `M${r2(cupX)} ${r2(ry * 0.4)}Q${r2((cupX + mx) / 2)} ${r2(ry * 0.85)} ${r2(mx + (cupX > mx ? 1.2 : -1.2))} ${r2(ry * 0.62)}` : "");
    }

    // sweat drop on the temple when panicking
    if (E.sweat) {
      const on = face.sweat > 0.5 && vis > 0.1;
      show(E.sweat, on);
      if (on) {
        const t = (performance.now() / 900) % 1;
        setAttr(E.sweat, "transform", `translate(${r2(ax(-0.9, 1.02))} ${r2(-ry * 0.2 + t * 3)})`);
        setAttr(E.sweat, "opacity", String(r2(1 - t)));
      }
    }

    // monitor / screen light on the face
    if (E.glow) {
      show(E.glow, Boolean(opt.glowColor));
      if (opt.glowColor) {
        setAttr(E.glow, "fill", opt.glowColor);
        setAttr(E.glow, "opacity", "0.16");
      }
    }
  }

  // ---- clothing builders -------------------------------------------------------------------------

  private pocketPath(anim: CharacterAnimator): string {
    const s = anim.skeleton;
    const pen = this.pen;
    const top = this.look.top;
    if (top === "hoodie") {
      // kangaroo pocket across the belly
      const w = s.sections[1];
      const h = s.sections[0];
      pen.at(w.c, w.f, w.d * 0.98, w.r, -w.w * 0.55);
      let d = `M${r2(pen.x)} ${r2(pen.y)}`;
      pen.at(w.c, w.f, w.d * 0.98, w.r, w.w * 0.55);
      d += `L${r2(pen.x)} ${r2(pen.y)}`;
      pen.at(h.c, h.f, h.d * 0.98, h.r, h.w * 0.62);
      d += `L${r2(pen.x)} ${r2(pen.y - 1)}`;
      pen.at(h.c, h.f, h.d * 0.98, h.r, -h.w * 0.62);
      return d + `L${r2(pen.x)} ${r2(pen.y - 1)}Z`;
    }
    if (top === "jacket" || top === "blazer") {
      // two hip pocket flaps
      const h = s.sections[0];
      let d = "";
      for (let k = -1; k <= 1; k += 2) {
        pen.at(h.c, h.f, h.d * 1.02, h.r, k * h.w * 0.32);
        const x0 = pen.x;
        const y0 = pen.y - 1.3;
        pen.at(h.c, h.f, h.d * 0.9, h.r, k * h.w * 0.85);
        d += `M${r2(x0)} ${r2(y0)}L${r2(pen.x)} ${r2(pen.y - 1.3)}`;
      }
      return d;
    }
    // breast pocket on the wearer's left
    const c = s.sections[2];
    pen.at(c.c, c.f, c.d * 1.02, c.r, -c.w * 0.32);
    const ax = pen.x;
    const ay = pen.y;
    pen.at(c.c, c.f, c.d * 1.0, c.r, -c.w * 0.66);
    const bx = pen.x;
    const by = pen.y;
    return `M${r2(ax)} ${r2(ay)}L${r2(ax)} ${r2(ay + 2.1)}Q${r2((ax + bx) / 2)} ${r2((ay + by) / 2 + 2.6)} ${r2(bx)} ${r2(by + 2.1)}L${r2(bx)} ${r2(by)}`;
  }

  private apronPath(anim: CharacterAnimator): string {
    const s = anim.skeleton;
    const d = anim.dims;
    const pen = this.pen;
    const c = s.sections[2];
    const w = s.sections[1];
    const pf = s.pelvisFrame.f;
    const pr = s.pelvisFrame.r;
    HP.reset();
    // bib across the chest, waist tie, then a skirt that flares slightly to just above the knees
    pen.at(c.c, c.f, c.d * 1.05, c.r, -c.w * 0.36);
    HP.pen(pen);
    pen.at(c.c, c.f, c.d * 1.05, c.r, c.w * 0.36);
    HP.pen(pen);
    pen.at(w.c, w.f, w.d * 1.08, w.r, w.w * 0.8);
    HP.pen(pen);
    pen.lerp(s.hipR, s.kneeR, 0.7, pf, d.thighW * 0.55);
    const rx = pen.x;
    const ry = pen.y;
    pen.lerp(s.hipL, s.kneeL, 0.7, pf, d.thighW * 0.55);
    const lx = pen.x;
    const ly = pen.y;
    // spread the hem a little beyond the thighs on screen
    pen.at(s.pelvis, pr, 1);
    const sx = pen.x;
    pen.at(s.pelvis);
    const dir = sx >= pen.x ? 1 : -1;
    HP.push(rx + dir * 0.9, ry);
    HP.push(lx - dir * 0.9, ly);
    pen.at(w.c, w.f, w.d * 1.08, w.r, -w.w * 0.8);
    HP.pen(pen);
    return closedCurve(HP, 0.12);
  }
}

// helper for tests/debug: a person's on-screen bounding height in user units
export function figureHeight(anim: CharacterAnimator): number {
  const s = anim.skeleton;
  const top = anim.proj.screen(add(s.head, scale(s.headFrame.u, anim.dims.headRy)));
  return Math.max(anim.proj.screen(s.heelL).y, anim.proj.screen(s.heelR).y) - top.y;
}
