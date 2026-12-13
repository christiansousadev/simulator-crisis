// PER-FRAME PAINTER FOR A CharacterFigure. Reads the animator's solved skeleton and face and writes
// SVG attributes on the cached elements: no layout reads, no React, no allocation-heavy work.

import type { CharacterAppearance } from "./appearance";
import type { CharacterAnimator } from "./animator";
import {
  P2,
  V3,
  add,
  clamp,
  ellipseArc,
  facingCamera,
  facingScreenRight,
  limbPath,
  madd,
  scale,
  sectionExtremes,
  smoothClosedPath,
  smoothOpenPath,
  sub,
} from "./rig";

const r2 = (n: number) => Math.round(n * 100) / 100;
const pt = (p: P2) => `${r2(p.x)} ${r2(p.y)}`;

type El = SVGElement | null;

interface ArmEls {
  root: El;
  sleeve: El;
  forearm: El;
  cuff: El;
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

export class FigureRenderer {
  private arms: Record<"L" | "R", Record<"back" | "front", ArmEls>>;
  private legs: Record<"L" | "R", Record<"back" | "front", LegEls>>;
  private els: Record<string, El> = {};
  private lastLod = "";

  constructor(private readonly root: SVGGElement, private readonly look: CharacterAppearance) {
    const arm = (side: "L" | "R", slot: "back" | "front"): ArmEls => {
      const g = q(root, `arm${side}-${slot}`);
      const sub = (p: string) => (g ? q(g, p) : null);
      return { root: g, sleeve: sub("sleeve"), forearm: sub("forearm"), cuff: sub("cuff"), watch: sub("watch"), hand: sub("hand"), mug: sub("mug"), phone: sub("phone"), paddle: sub("paddle"), laptop: sub("laptop") };
    };
    const leg = (side: "L" | "R", slot: "back" | "front"): LegEls => {
      const g = q(root, `leg${side}-${slot}`);
      const sub = (p: string) => (g ? q(g, p) : null);
      return { root: g, pants: sub("pants"), shoe: sub("shoe"), sole: sub("sole") };
    };
    this.arms = { L: { back: arm("L", "back"), front: arm("L", "front") }, R: { back: arm("R", "back"), front: arm("R", "front") } };
    this.legs = { L: { back: leg("L", "back"), front: leg("L", "front") }, R: { back: leg("R", "back"), front: leg("R", "front") } };
    for (const name of [
      "shadow", "torso", "hood", "pants-top", "belt", "torso-front", "shirt-v", "tie", "lapels", "zip", "buttons", "pocket", "strings", "collar",
      "lanyard", "badge", "backpack-behind", "backpack-front", "hair-long-behind", "hair-long-over", "neck", "head", "glow", "hair-volume",
      "bun-back", "bun-front", "ear-l", "ear-r", "ear-l-front", "ear-r-front", "skull", "skull-outline", "clip-ellipse", "hair-cap", "face-window",
      "hairline", "beard", "cheek-l", "cheek-r", "face", "sclera-l", "sclera-r", "eye-l", "eye-r", "shine-l", "shine-r", "brows", "nose",
      "mustache", "mouth", "glasses", "hair-top", "headset", "headset-band", "headset-cup", "headset-mic", "sweat",
    ]) {
      this.els[name] = q(root, name);
    }
  }

  draw(anim: CharacterAnimator, opt: DrawOptions) {
    const look = this.look;
    const d = anim.dims;
    const s = anim.skeleton;
    const proj = anim.proj;
    const E = this.els;
    const P = (v: V3) => proj.screen(v);

    const lod = opt.screenPx < opt.detailMinPx ? "low" : "high";
    if (lod !== this.lastLod) {
      this.root.setAttribute("data-lod", lod);
      this.lastLod = lod;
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

    // ---- legs ----
    const legs: Array<["L" | "R", V3, V3, V3, V3, V3]> = [
      ["L", s.hipL, s.kneeL, s.ankleL, s.heelL, s.toeL],
      ["R", s.hipR, s.kneeR, s.ankleR, s.heelR, s.toeR],
    ];
    for (const [side, hip, knee, ankle, heel, toe] of legs) {
      const front = proj.depth(knee) > pelvisDepth + 2.5;
      const slot = this.legs[side][front ? "front" : "back"];
      const other = this.legs[side][front ? "back" : "front"];
      show(other.root, false);
      show(slot.root, true);
      const hipP = P(hip);
      const kneeP = P(knee);
      const ankleP = P(ankle);
      setAttr(slot.pants, "d", limbPath([hipP, kneeP, ankleP], [d.thighW, d.kneeW, d.ankleW]));
      // shoe: a rounded wedge from heel to toe, a little wider at the ball of the foot
      const heelP = P(heel);
      const toeP = P(toe);
      const ballP = P(madd(heel, sub(toe, heel), 0.62));
      setAttr(slot.shoe, "d", limbPath([heelP, ballP, toeP], [d.footW * 0.95, d.footW * 1.05, d.footW * 0.85]));
      if (slot.sole) setAttr(slot.sole, "d", `M${pt({ x: heelP.x, y: heelP.y + d.footW * 0.38 })}L${pt({ x: toeP.x, y: toeP.y + d.footW * 0.36 })}`);
    }

    // ---- torso silhouette from cross-sections ----
    const secs = s.sections.map((sec) => sectionExtremes(proj, sec.c, sec.r, sec.f, sec.w, sec.d));
    const top = secs[3];
    const hem = secs[0];
    const outline: P2[] = [];
    // shoulder line runs left -> right over the far (upper) arc, lifted toward the neck (trapezius)
    const shoulderPts = ellipseArc(top.center, top.pr, top.pf, top.left, true, 6).map((p, i, arr) => {
      const k = 1 - Math.abs(i / (arr.length - 1) - 0.5) * 2;
      return { x: p.x, y: p.y - k * k * 2.1 };
    });
    const hemPts = ellipseArc(hem.center, hem.pr, hem.pf, hem.right, false, 5);
    outline.push({ x: top.left.x, y: top.left.y + 0.8 }, ...shoulderPts, { x: top.right.x, y: top.right.y + 0.8 }, secs[2].right, secs[1].right, hem.right, ...hemPts, hem.left, secs[1].left, secs[2].left);
    setAttr(E.torso, "d", smoothClosedPath(outline, 0.42));

    const chestF = s.chestFrame.f;
    const chestR = s.chestFrame.r;
    const chestU = s.chestFrame.u;
    const yawChest = Math.atan2(chestF[1], chestF[0]) + proj.yaw;
    const frontVis = facingCamera(yawChest);
    const frontOf = (i: number, k = 1): V3 => madd(s.sections[i].c, s.sections[i].f, s.sections[i].d * k);
    const neckFront = madd(s.neckBase, chestF, d.neckW * 0.45);

    // tucked garments: the pants waist band covers the lower torso
    if (E["pants-top"]) {
      const w = s.sections[1];
      const waistLow: V3 = madd(s.pelvis, s.pelvisFrame.u, 0.8);
      const band = sectionExtremes(proj, waistLow, w.r, w.f, (w.w + s.sections[0].w) / 2, (w.d + s.sections[0].d) / 2);
      const bandArcTop = ellipseArc(band.center, band.pr, band.pf, band.left, true, 4);
      const bandArcBottom = ellipseArc(hem.center, hem.pr, hem.pf, hem.right, false, 5);
      setAttr(E["pants-top"], "d", smoothClosedPath([band.left, ...bandArcTop, band.right, hem.right, ...bandArcBottom, hem.left], 0.35));
      const beltNear = ellipseArc(band.center, band.pr, band.pf, band.right, false, 5);
      setAttr(E.belt, "d", smoothOpenPath([band.right, ...beltNear, band.left], 0.4));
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
    const showFront = frontVis > -0.05;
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
          const tipL = P(madd(madd(neckFront, chestR, -1.3), chestU, -2.2));
          const tipR = P(madd(madd(neckFront, chestR, 1.3), chestU, -2.2));
          setAttr(E.collar, "d", `M${pt(neckL)}L${pt(tipL)}L${pt(n0)}L${pt(tipR)}L${pt(neckR)}Q${pt(n0)} ${pt(neckL)}Z`);
        } else {
          const dip = P(madd(neckFront, chestU, look.top === "blazer" || look.top === "cardigan" ? -5 : -1.1));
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
      if (E.buttons) setAttr(E.buttons, "d", `M${pt(P(madd(neckFront, chestU, -1.6)))}Q${pt(c75)} ${pt(c35)}L${pt(h0)}`);
      if (E.pocket) {
        const w = s.sections[1];
        const pa = P(madd(madd(w.c, w.f, w.d * 0.98), w.r, -w.w * 0.55));
        const pb = P(madd(madd(w.c, w.f, w.d * 0.98), w.r, w.w * 0.55));
        const h = s.sections[0];
        const pc = P(madd(madd(h.c, h.f, h.d * 0.98), h.r, h.w * 0.62));
        const pd = P(madd(madd(h.c, h.f, h.d * 0.98), h.r, -h.w * 0.62));
        setAttr(E.pocket, "d", `M${pt(pa)}L${pt(pb)}L${pt({ x: pc.x, y: pc.y - 1 })}L${pt({ x: pd.x, y: pd.y - 1 })}Z`);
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

    // ---- arms ----
    const sleeveLong = look.longSleeves;
    const arms: Array<["L" | "R", V3, V3, V3, V3]> = [
      ["L", s.shoulderL, s.elbowL, s.wristL, s.handL],
      ["R", s.shoulderR, s.elbowR, s.wristR, s.handR],
    ];
    for (const [side, sh, el, wr, hd] of arms) {
      const armDepth = (proj.depth(el) + proj.depth(hd)) / 2;
      const front = armDepth > chestDepth - 0.4;
      const slot = this.arms[side][front ? "front" : "back"];
      show(this.arms[side][front ? "back" : "front"].root, false);
      show(slot.root, true);
      const shP = P(madd(sh, s.chestFrame.u, 0.6));
      const elP = P(el);
      const wrP = P(wr);
      const hdP = P(hd);
      if (sleeveLong) {
        setAttr(slot.sleeve, "d", limbPath([shP, elP, wrP], [d.upperArmW + 0.6, d.elbowW, d.wristW + 0.2]));
        if (slot.cuff) {
          const cuffA = P(madd(wr, sub(el, wr), 0.12));
          setAttr(slot.cuff, "d", `M${pt(cuffA)}L${pt(wrP)}`);
        }
      } else {
        const mid = P(madd(sh, sub(el, sh), 0.55));
        setAttr(slot.sleeve, "d", limbPath([shP, mid], [d.upperArmW + 1, d.upperArmW + 0.7]));
        setAttr(slot.forearm, "d", limbPath([mid, elP, wrP], [d.upperArmW - 0.5, d.elbowW - 0.3, d.wristW - 0.2]));
      }
      if (slot.watch) {
        const wa = P(madd(wr, sub(el, wr), 0.1));
        setAttr(slot.watch, "d", `M${pt(wa)}L${pt(P(madd(wr, sub(el, wr), 0.02)))}`);
      }
      // mitten hand with a hint of a thumb
      const thumb = P(madd(madd(wr, sub(hd, wr), 0.5), s.chestFrame.f, 0.9));
      setAttr(slot.hand, "d", limbPath([wrP, hdP], [d.wristW + 0.3, d.wristW - 0.1]) + `M${pt(thumb)}m-.55 0a.55 .55 0 1 0 1.1 0a.55 .55 0 1 0 -1.1 0`);
      const holdAt = `translate(${r2(hdP.x)} ${r2(hdP.y)})`;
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
        if (opt.laptop) setAttr(slot.laptop, "transform", `translate(${r2(hdP.x + 1)} ${r2(hdP.y + 1)})`);
      }
    }

    // ---- neck ----
    const headP = P(s.head);
    const neckTop = P(madd(s.head, s.headFrame.u, -d.headRy * 0.62));
    setAttr(E.neck, "d", limbPath([P(madd(s.neckBase, chestU, -1.2)), neckTop], [d.neckW, d.neckW * 0.9]));

    // ---- head (billboard with a turning face) ----
    const hf = s.headFrame.f;
    const headYaw = Math.atan2(hf[1], hf[0]) + proj.yaw;
    const pitch = Math.asin(clamp(-hf[2], -1, 1));
    const roll = Math.atan2(s.headFrame.r[2], 1) * 57.3;
    const front = facingCamera(headYaw);
    const sr = facingScreenRight(headYaw);
    const phi = Math.atan2(sr, front);
    const view = front > -0.05 ? "front" : "back";
    this.root.setAttribute("data-view", view);
    setAttr(E.head, "data-testid", view === "front" ? "worker-face" : "worker-back-head");
    setAttr(E.head, "transform", `translate(${r2(headP.x)} ${r2(headP.y)}) rotate(${r2(roll)})`);
    const rx = d.headRx;
    const ry = d.headRy;
    const pitchY = Math.sin(pitch) * ry * 0.5;
    for (const el of [E.skull, E["skull-outline"], E["clip-ellipse"], E["hair-cap"]]) {
      setAttr(el, "rx", String(r2(rx)));
      setAttr(el, "ry", String(r2(ry)));
    }
    // the hair cap sits a little higher than the skull so the crown reads
    setAttr(E["hair-cap"], "cy", String(r2(-ry * 0.04)));

    const vis = clamp((Math.cos(phi) + 0.42) / 1.0, 0, 1);
    const longStyle = look.hairStyle === "long" || look.hairStyle === "bob" || look.hairStyle === "braids";
    const winW = rx * (0.5 + 0.34 * Math.max(0, Math.cos(phi))) * Math.sqrt(vis) * (longStyle ? 0.86 : 1);
    const winH = ry * 0.8 * Math.sqrt(vis);
    const hairlineDrop = look.hairStyle === "buzz" || look.hairStyle === "bald" ? -0.12 : look.hairStyle === "bob" ? 0.12 : 0;
    setAttr(E["face-window"], "cx", String(r2(rx * 0.56 * Math.sin(phi))));
    setAttr(E["face-window"], "cy", String(r2(ry * (0.24 + hairlineDrop) + pitchY * 0.6)));
    setAttr(E["face-window"], "rx", String(r2(Math.max(0.01, winW))));
    setAttr(E["face-window"], "ry", String(r2(Math.max(0.01, winH))));

    // azimuth a on the head (0 = nose, +PI/2 = the person's right ear) -> billboard x and visibility
    const ax = (a: number, k = 1) => -rx * k * Math.sin(a - phi);
    const av = (a: number) => Math.cos(a - phi);

    // ears
    for (const [name, a] of [["l", -Math.PI / 2], ["r", Math.PI / 2]] as const) {
      const v = av(a);
      const behindEl = E[`ear-${name}`];
      const frontEl = E[`ear-${name}-front`];
      const x = ax(a, 0.97);
      const y = ry * 0.12 + pitchY * 0.3;
      const visible = v > -0.35;
      // an ear turned toward the camera is drawn over the skull edge, otherwise behind it
      const over = v > 0.2;
      show(behindEl, visible && !over);
      show(frontEl, visible && over);
      const target = over ? frontEl : behindEl;
      setAttr(target, "cx", String(r2(x)));
      setAttr(target, "cy", String(r2(y)));
      setAttr(target, "rx", String(r2(0.9 + 0.5 * Math.max(0, v))));
      setAttr(target, "ry", String(r2(1.55)));
    }

    // hair volume behind the head
    if (E["hair-volume"]) setAttr(E["hair-volume"], "d", this.hairVolume(rx, ry, phi, anim.swingX));
    if (E["hair-top"]) setAttr(E["hair-top"], "d", this.hairTop(rx, ry, phi));
    // bun: behind the head when we see the face, over it when we see the back
    if (look.hairStyle === "bun") {
      const bx = -rx * 0.55 * Math.sin(phi) * -1;
      const bunPath = `M${r2(bx - rx * 0.45)} ${r2(-ry * 0.92)}a${r2(rx * 0.45)} ${r2(rx * 0.42)} 0 1 0 ${r2(rx * 0.9)} 0a${r2(rx * 0.45)} ${r2(rx * 0.42)} 0 1 0 ${r2(-rx * 0.9)} 0z`;
      const over = Math.cos(phi) < -0.1;
      show(E["bun-back"], !over);
      show(E["bun-front"], over);
      setAttr(over ? E["bun-front"] : E["bun-back"], "d", bunPath);
    }
    // long hair: hangs behind the body when facing us, over the back when facing away
    if (E["hair-long-behind"]) {
      const path = this.longHair(headP, rx, ry, phi, anim.swingX);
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
      const eyeY = ry * 0.1 + pitchY + face.lookY * 0.45;
      const eyes: Array<["l" | "r", number]> = [["l", -0.43], ["r", 0.43]];
      const glassesParts: string[] = [];
      let browPath = "";
      for (const [name, a] of eyes) {
        const v = av(a);
        const ok = v > 0.08;
        const ex = ax(a, 0.86) + face.lookX * 0.35;
        show(E[`eye-${name}`], ok);
        show(E[`shine-${name}`], ok && face.eyeOpen > 0.4);
        if (!ok) continue;
        const w = 0.85 * clamp(v * 1.25, 0.35, 1);
        const h = Math.max(0.12, 1.15 * Math.min(1.15, face.eyeOpen));
        setAttr(E[`eye-${name}`], "cx", String(r2(ex)));
        setAttr(E[`eye-${name}`], "cy", String(r2(eyeY)));
        setAttr(E[`eye-${name}`], "rx", String(r2(w)));
        setAttr(E[`eye-${name}`], "ry", String(r2(h)));
        setAttr(E[`shine-${name}`], "cx", String(r2(ex - 0.3)));
        setAttr(E[`shine-${name}`], "cy", String(r2(eyeY - h * 0.4)));
        const wide = face.eyeOpen > 1.05;
        show(E[`sclera-${name}`], wide);
        if (wide) {
          setAttr(E[`sclera-${name}`], "cx", String(r2(ex)));
          setAttr(E[`sclera-${name}`], "cy", String(r2(eyeY)));
          setAttr(E[`sclera-${name}`], "rx", String(r2(w * 1.6)));
          setAttr(E[`sclera-${name}`], "ry", String(r2(h * 1.15)));
        }
        // brows: raise lifts both ends, furrow pulls the inner end down, worry lifts it
        const inner = a < 0 ? 1 : -1; // inner end points toward the nose (screen direction)
        const by = eyeY - 2.1 - face.browRaise * 0.9;
        const innerY = by + face.browFurrow * 0.8 - face.browWorry * 0.9;
        const outerY = by - face.browFurrow * 0.25 + face.browWorry * 0.3;
        const bw = 1.25 * clamp(v * 1.3, 0.4, 1);
        const xi = ex + inner * bw * Math.cos(phi) * -1;
        const xo = ex - inner * bw * Math.cos(phi) * -1;
        browPath += `M${r2(xo)} ${r2(outerY)}Q${r2(ex)} ${r2((outerY + innerY) / 2 - 0.35)} ${r2(xi)} ${r2(innerY)}`;
        if (look.eyewear !== "none") {
          const gr = 1.55 * clamp(v * 1.2, 0.45, 1);
          if (look.eyewear === "round") glassesParts.push(`M${r2(ex - gr)} ${r2(eyeY)}a${r2(gr)} ${r2(1.5)} 0 1 0 ${r2(gr * 2)} 0a${r2(gr)} ${r2(1.5)} 0 1 0 ${r2(-gr * 2)} 0z`);
          else glassesParts.push(`M${r2(ex - gr)} ${r2(eyeY - 1.2)}h${r2(gr * 2)}v2.3h${r2(-gr * 2)}z`);
        }
      }
      setAttr(E.brows, "d", browPath);
      if (E.glasses) {
        const lx = ax(-0.43, 0.86);
        const rxE = ax(0.43, 0.86);
        const bridge = `M${r2(Math.min(lx, rxE) + 1.4)} ${r2(eyeY - 0.3)}L${r2(Math.max(lx, rxE) - 1.4)} ${r2(eyeY - 0.3)}`;
        // temple arm toward the visible ear in profile
        const earA = Math.sin(phi) > 0 ? -Math.PI / 2 : Math.PI / 2;
        const temple = Math.abs(Math.sin(phi)) > 0.35 ? `M${r2(ax(earA > 0 ? 0.43 : -0.43, 0.86))} ${r2(eyeY - 0.5)}L${r2(ax(earA, 0.9))} ${r2(eyeY - 0.2)}` : "";
        setAttr(E.glasses, "d", glassesParts.join("") + bridge + temple);
      }
      // nose
      const nx = ax(0, 1.0);
      const ny = ry * 0.36 + pitchY;
      const side = Math.sin(phi) >= 0 ? 1 : -1;
      setAttr(E.nose, "d", `M${r2(nx)} ${r2(ny - 1.3)}q${r2(side * 0.95 * (0.4 + Math.abs(Math.sin(phi))))} ${r2(0.95)} ${r2(side * 0.05)} ${r2(1.45)}`);
      // mouth: corners, a smile curve and an opening
      const mx = ax(0, 0.84);
      const my = ry * 0.6 + pitchY;
      const mw = 1.45 * clamp(Math.cos(phi) * 1.15, 0.38, 1);
      const curve = face.smile * 1.25;
      const open = face.mouthOpen * 2.1;
      setAttr(
        E.mouth,
        "d",
        `M${r2(mx - mw)} ${r2(my - curve * 0.35)}Q${r2(mx)} ${r2(my + curve * 0.6)} ${r2(mx + mw)} ${r2(my - curve * 0.35)}Q${r2(mx)} ${r2(my + curve * 0.6 + open)} ${r2(mx - mw)} ${r2(my - curve * 0.35)}Z`
      );
      if (E.mustache) {
        const mh = look.facialHair === "goatee" ? 0 : 1;
        setAttr(E.mustache, "d", mh ? `M${r2(mx - mw - 0.4)} ${r2(my - 0.6)}Q${r2(mx)} ${r2(my - 1.9)} ${r2(mx + mw + 0.4)} ${r2(my - 0.6)}Q${r2(mx)} ${r2(my - 1.1)} ${r2(mx - mw - 0.4)} ${r2(my - 0.6)}Z` : `M${r2(mx - 0.8)} ${r2(my + 1)}Q${r2(mx)} ${r2(my + 3)} ${r2(mx + 0.8)} ${r2(my + 1)}Z`);
      }
      for (const [name, a] of [["l", -0.75], ["r", 0.75]] as const) {
        const v = av(a);
        const el = E[`cheek-${name}`];
        show(el, v > 0.1);
        setAttr(el, "cx", String(r2(ax(a, 0.8))));
        setAttr(el, "cy", String(r2(ry * 0.42 + pitchY)));
        setAttr(el, "rx", String(r2(1.2 * clamp(v, 0.3, 1))));
        setAttr(el, "ry", String(0.7));
        setAttr(el, "opacity", String(r2(0.12 + face.blush * 0.3)));
      }
    }
    if (E.beard) {
      const cx = rx * 0.56 * Math.sin(phi);
      const bw = Math.max(0.01, winW * (look.facialHair === "goatee" ? 0.35 : 1.02));
      const top = ry * (look.facialHair === "goatee" ? 0.62 : 0.32) + pitchY;
      const bottom = ry * 1.02 + pitchY * 0.5;
      setAttr(E.beard, "d", vis > 0.05 ? `M${r2(cx - bw)} ${r2(top)}Q${r2(cx)} ${r2(top + 1.2)} ${r2(cx + bw)} ${r2(top)}Q${r2(cx + bw * 0.9)} ${r2(bottom)} ${r2(cx)} ${r2(bottom + 0.6)}Q${r2(cx - bw * 0.9)} ${r2(bottom)} ${r2(cx - bw)} ${r2(top)}Z` : "");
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

  private hairVolume(rx: number, ry: number, phi: number, swing: number): string {
    const st = this.look.hairStyle;
    const circle = (cx: number, cy: number, a: number, b: number) =>
      `M${r2(cx - a)} ${r2(cy)}a${r2(a)} ${r2(b)} 0 1 0 ${r2(a * 2)} 0a${r2(a)} ${r2(b)} 0 1 0 ${r2(-a * 2)} 0z`;
    switch (st) {
      case "afro":
        return circle(0, -ry * 0.22, rx * 1.42, ry * 1.25);
      case "curly":
        return circle(0, -ry * 0.18, rx * 1.16, ry * 1.06);
      case "short":
      case "sidePart":
      case "quiff":
        return circle(0, -ry * 0.08, rx * 1.05, ry * 1.04);
      case "bun":
      case "ponytail":
      case "long":
      case "bob":
      case "braids": {
        const base = circle(0, -ry * 0.06, rx * 1.07, ry * 1.06);
        if (st !== "ponytail") return base;
        // ponytail: a tapered tail from the back of the head that swings with the walk
        const bx = rx * 0.95 * Math.sin(phi) * -1;
        const tail = `M${r2(bx - 1.3)} ${r2(-ry * 0.35)}Q${r2(bx - 2.6 + swing)} ${r2(ry * 0.9)} ${r2(bx + swing * 1.4)} ${r2(ry * 1.75)}Q${r2(bx + 1.8 + swing)} ${r2(ry * 0.8)} ${r2(bx + 1.3)} ${r2(-ry * 0.35)}Z`;
        return base + tail;
      }
      default:
        return "";
    }
  }

  private hairTop(rx: number, ry: number, phi: number): string {
    const st = this.look.hairStyle;
    const front = Math.cos(phi);
    const sx = Math.sin(phi);
    if (st === "quiff") {
      const cx = rx * 0.45 * sx;
      return `M${r2(cx - rx * 0.75)} ${r2(-ry * 0.62)}Q${r2(cx - rx * 0.2)} ${r2(-ry * 1.38)} ${r2(cx + rx * 0.7)} ${r2(-ry * 0.95)}Q${r2(cx + rx * 0.3)} ${r2(-ry * 0.62)} ${r2(cx - rx * 0.75)} ${r2(-ry * 0.62)}Z`;
    }
    if (st === "sidePart") {
      const cx = rx * 0.3 * sx;
      const dir = front >= 0 ? 1 : -1;
      return `M${r2(cx - rx * 0.95 * dir)} ${r2(-ry * 0.42)}Q${r2(cx - rx * 0.35 * dir)} ${r2(-ry * 1.2)} ${r2(cx + rx * 0.9 * dir)} ${r2(-ry * 0.62)}Q${r2(cx + rx * 0.1 * dir)} ${r2(-ry * 0.72)} ${r2(cx - rx * 0.95 * dir)} ${r2(-ry * 0.42)}Z`;
    }
    if (st === "short") {
      const cx = rx * 0.35 * sx;
      return `M${r2(cx - rx * 0.8)} ${r2(-ry * 0.55)}Q${r2(cx)} ${r2(-ry * 1.18)} ${r2(cx + rx * 0.8)} ${r2(-ry * 0.55)}Q${r2(cx)} ${r2(-ry * 0.78)} ${r2(cx - rx * 0.8)} ${r2(-ry * 0.55)}Z`;
    }
    if (st === "curly" || st === "afro") {
      // a row of curls along the hairline
      const k = st === "afro" ? 1.15 : 1;
      let d = "";
      for (const a of [-1.0, -0.5, 0, 0.5, 1.0]) {
        if (Math.cos(a - phi) < -0.2) continue;
        const x = -rx * 0.82 * Math.sin(a - phi);
        const y = -ry * (0.72 + 0.12 * Math.cos(a)) * k;
        d += `M${r2(x - 1.25)} ${r2(y)}a1.25 1.15 0 1 0 2.5 0a1.25 1.15 0 1 0 -2.5 0z`;
      }
      return d;
    }
    if (st === "braids") {
      return `M${r2(-rx * 0.9)} ${r2(-ry * 0.5)}Q0 ${r2(-ry * 1.15)} ${r2(rx * 0.9)} ${r2(-ry * 0.5)}Q0 ${r2(-ry * 0.82)} ${r2(-rx * 0.9)} ${r2(-ry * 0.5)}Z`;
    }
    return "";
  }

  private longHair(_head: P2, rx: number, ry: number, phi: number, swing: number): string {
    const st = this.look.hairStyle;
    const len = st === "bob" ? 0.95 : st === "braids" ? 2.2 : st === "ponytail" ? 0 : 1.9;
    if (len === 0) return "";
    const w = rx * (st === "bob" ? 1.14 : 1.08);
    const bottom = ry * len;
    const sx = Math.sin(phi) * rx * 0.25;
    if (st === "braids") {
      const a = -rx * 0.75 + sx;
      const b = rx * 0.75 + sx;
      const braid = (x: number) => `M${r2(x - 0.9)} ${r2(0)}Q${r2(x - 1.2 + swing)} ${r2(bottom * 0.6)} ${r2(x + swing * 1.2)} ${r2(bottom)}Q${r2(x + 1.2 + swing)} ${r2(bottom * 0.6)} ${r2(x + 0.9)} 0Z`;
      return braid(a) + braid(b);
    }
    return `M${r2(-w + sx)} ${r2(-ry * 0.25)}Q${r2(-w - 0.6 + sx)} ${r2(bottom * 0.55)} ${r2(-w * 0.85 + swing + sx)} ${r2(bottom)}Q${r2(sx + swing)} ${r2(bottom + 1.1)} ${r2(w * 0.85 + swing + sx)} ${r2(bottom)}Q${r2(w + 0.6 + sx)} ${r2(bottom * 0.55)} ${r2(w + sx)} ${r2(-ry * 0.25)}Z`;
  }
}

// helper for tests/debug: a person's on-screen bounding height in user units
export function figureHeight(anim: CharacterAnimator): number {
  const s = anim.skeleton;
  const top = anim.proj.screen(add(s.head, scale(s.headFrame.u, anim.dims.headRy)));
  return Math.max(anim.proj.screen(s.heelL).y, anim.proj.screen(s.heelR).y) - top.y;
}
