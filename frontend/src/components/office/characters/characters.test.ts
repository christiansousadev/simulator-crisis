import { describe, expect, it } from "vitest";
import { Z_SCALE } from "../isoMath";
import { OFFICE_RECT } from "../cameraController";
import { characterPxTargets, fitRectScale, scaleForCharacterPx, viewScale, zoomLevelScales } from "../cameraMath";
import { DESK_KEYBOARD_OFFSET, DESK_TOP_Z, PERSON_HEIGHT_UNITS, SEAT_OFFSET, SEAT_Z } from "../officeGeometry";
import { CharacterAnimator, type AnimInputs } from "./animator";
import { characterAppearance, hashKey } from "./appearance";
import { Projector, TILE_UNITS, len, limbPath, sub, twoBoneIK, type V3 } from "./rig";

const base = (over: Partial<AnimInputs> = {}): AnimInputs => ({
  x: 2,
  y: 2,
  z: 0,
  travelMs: 0,
  easing: "ease-in-out",
  restYaw: 0,
  seated: false,
  lounging: false,
  typing: false,
  leaning: false,
  holdsMug: false,
  carriesLaptop: false,
  alarmed: false,
  cheering: false,
  brewing: false,
  action: null,
  activity: null,
  wary: false,
  mood: "idle",
  gestures: [],
  lookAt: null,
  panicStyle: "head",
  reduced: false,
  ...over,
});

function run(anim: CharacterAnimator, ms: number, onFrame?: (t: number) => void, start = 0, frameMs = 1000 / 60) {
  let t = start;
  for (; t < start + ms; t += frameMs) {
    anim.update(frameMs / 1000, t);
    onFrame?.(t);
  }
  return t;
}

describe("two-bone IK", () => {
  it("keeps both bone lengths and lands on a reachable target", () => {
    const a: V3 = [0, 0, 20];
    const target: V3 = [6, 2, 4];
    const [joint, end] = twoBoneIK(a, target, 10, 9, [1, 0, 0]);
    expect(len(sub(joint, a))).toBeCloseTo(10, 5);
    expect(len(sub(end, joint))).toBeCloseTo(9, 5);
    expect(len(sub(end, target))).toBeLessThan(1e-6);
    // the knee bends toward the pole
    expect(joint[0]).toBeGreaterThan(Math.min(a[0], target[0]));
  });

  it("stretches straight toward an unreachable target instead of breaking", () => {
    const [joint, end] = twoBoneIK([0, 0, 0], [100, 0, 0], 10, 9, [0, 0, 1]);
    expect(len(sub(joint, [0, 0, 0]))).toBeCloseTo(10, 5);
    expect(len(sub(end, joint))).toBeCloseTo(9, 5);
  });
});

describe("limb outlines", () => {
  it("builds one closed, finite tapered path through the joints", () => {
    const d = limbPath([{ x: 0, y: 0 }, { x: 2, y: 10 }, { x: 0, y: 20 }], [6, 4.5, 3.4]);
    expect(d.startsWith("M")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d).not.toMatch(/NaN|Infinity/);
  });
});

describe("appearance", () => {
  it("is deterministic per id and varied across a cast", () => {
    expect(characterAppearance("eng-42", "engineer")).toEqual(characterAppearance("eng-42", "engineer"));
    const cast = Array.from({ length: 60 }, (_, i) => characterAppearance(`person-${i}`, i % 3 === 0 ? "executive" : "engineer"));
    expect(new Set(cast.map((c) => c.hairStyle)).size).toBeGreaterThanOrEqual(8);
    expect(new Set(cast.map((c) => c.skin)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(cast.map((c) => c.top)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(cast.map((c) => c.build)).size).toBe(4);
    const heights = cast.map((c) => c.height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.12);
    // executives dress the part
    expect(cast.filter((c) => c.role === "executive").every((c) => c.top === "blazer" || c.top === "shirt")).toBe(true);
    expect(hashKey("a")).not.toBe(hashKey("b"));
  });
});

describe("locomotion: planted feet never slide", () => {
  it("keeps a planted foot fixed in world space for the whole stance and never over-stretches a leg", () => {
    const anim = new CharacterAnimator(characterAppearance("walker", "engineer"), base());
    anim.setInputs(base({ x: 6, y: 2, travelMs: (4 / 1.5) * 1000 }), 0);
    const last: Array<{ x: number; y: number; planted: boolean } | null> = [null, null];
    let slides = 0;
    let steps = 0;
    let maxReach = 0;
    const reach = anim.dims.thigh + anim.dims.shin;
    run(anim, 4000, () => {
      anim.feet.forEach((foot, i) => {
        const prev = last[i];
        if (prev && prev.planted && !foot.stepping && (prev.x !== foot.x || prev.y !== foot.y)) slides++;
        if (prev && prev.planted && foot.stepping) steps++;
        last[i] = { x: foot.x, y: foot.y, planted: !foot.stepping };
      });
      const s = anim.skeleton;
      maxReach = Math.max(maxReach, len(sub(s.ankleL, s.hipL)) / reach, len(sub(s.ankleR, s.hipR)) / reach);
    });
    expect(slides).toBe(0);
    // roughly one step per foot per stride over 4 tiles
    expect(steps).toBeGreaterThanOrEqual(4);
    expect(maxReach).toBeLessThanOrEqual(1.0001);
    // arrived and settled with both feet down near the body
    expect(anim.x).toBeCloseTo(6, 5);
    expect(anim.gait).toBe("still");
    for (const foot of anim.feet) {
      expect(foot.stepping).toBe(false);
      expect(Math.hypot(foot.x - anim.x, foot.y - anim.y) * TILE_UNITS).toBeLessThan(6);
    }
  });

  it("turns with a spring instead of snapping", () => {
    const anim = new CharacterAnimator(characterAppearance("turner", "casual"), base({ restYaw: 0 }));
    anim.setInputs(base({ restYaw: Math.PI / 2 }), 0);
    anim.update(1 / 60, 16);
    expect(anim.yaw).toBeGreaterThan(0);
    expect(anim.yaw).toBeLessThan(Math.PI / 4);
    run(anim, 1500, undefined, 32);
    expect(anim.yaw).toBeCloseTo(Math.PI / 2, 1);
  });
});

describe("contextual poses", () => {
  it("sits on the seat with both feet on the floor", () => {
    const anim = new CharacterAnimator(characterAppearance("sitter", "engineer"), base({ x: 3, y: 3, z: SEAT_Z, seated: true, restYaw: -Math.PI / 2 }));
    run(anim, 1200);
    const s = anim.skeleton;
    const floorU = -anim.zU;
    // ankles one ankle-height above the floor, pelvis just above the seat
    expect(s.ankleL[2] - floorU).toBeCloseTo(anim.dims.ankleH, 0);
    expect(s.ankleR[2] - floorU).toBeCloseTo(anim.dims.ankleH, 0);
    expect(s.pelvis[2]).toBeGreaterThan(0);
    expect(s.pelvis[2]).toBeLessThan(8);
    expect(anim.state).toBe("sit");
  });

  it("puts both hands on the keyboard while typing", () => {
    const anim = new CharacterAnimator(characterAppearance("typist", "engineer"), base({ x: 3, y: 3, z: SEAT_Z, seated: true, typing: true, restYaw: -Math.PI / 2, gestures: [] }));
    run(anim, 1500);
    const keyF = (SEAT_OFFSET.y - DESK_KEYBOARD_OFFSET.y) * TILE_UNITS;
    const keyU = (DESK_TOP_Z - SEAT_Z) * Z_SCALE;
    const s = anim.skeleton;
    for (const wrist of [s.wristL, s.wristR]) {
      // forward on the desk, at desk height (within a small typing bounce / mouse reach)
      expect(wrist[0]).toBeGreaterThan(keyF - 6);
      expect(Math.abs(wrist[2] - keyU)).toBeLessThan(3);
    }
    expect(anim.state).toBe("type");
  });

  it("projects with the office's isometric projection", () => {
    const proj = new Projector();
    proj.setYaw(0);
    // one tile forward along grid +x lands where isoMath.project puts grid (1, 0): (32, 16)
    const p = proj.screen([TILE_UNITS, 0, 0]);
    expect(p.x).toBeCloseTo(32, 5);
    expect(p.y).toBeCloseTo(16, 5);
    expect(proj.screen([0, 0, 10]).y).toBeCloseTo(-10, 5);
  });
});

describe("camera framing by character size", () => {
  it("shows people at ~64 px in the operational view and ~110 px in the detailed view on a 1600x1000 window", () => {
    const view = { width: 1600, height: 770 };
    const levels = zoomLevelScales(view, OFFICE_RECT, PERSON_HEIGHT_UNITS);
    const k = viewScale(view);
    const px = (scale: number) => PERSON_HEIGHT_UNITS * k * scale;
    expect(px(levels.operational)).toBeGreaterThanOrEqual(56);
    expect(px(levels.operational)).toBeLessThanOrEqual(72);
    expect(px(levels.detailed)).toBeGreaterThanOrEqual(90);
    expect(px(levels.detailed)).toBeLessThanOrEqual(120);
    // the strategic view fits the whole floor plan
    expect(OFFICE_RECT.w * k * levels.strategic).toBeLessThanOrEqual(view.width);
    expect(OFFICE_RECT.h * k * levels.strategic).toBeLessThanOrEqual(view.height);
    expect(levels.strategic).toBeLessThan(levels.operational);
    expect(levels.operational).toBeLessThan(levels.detailed);
    expect(levels.max).toBeGreaterThan(levels.detailed);
  });

  it("keeps people legible on small windows and reasonable on large ones", () => {
    expect(characterPxTargets(480).operational).toBe(52);
    expect(characterPxTargets(1300).operational).toBe(88);
    const view = { width: 1280, height: 480 };
    expect(scaleForCharacterPx(52, PERSON_HEIGHT_UNITS, view) * viewScale(view) * PERSON_HEIGHT_UNITS).toBeCloseTo(52, 5);
    expect(fitRectScale(OFFICE_RECT, view)).toBeGreaterThan(0);
  });
});
