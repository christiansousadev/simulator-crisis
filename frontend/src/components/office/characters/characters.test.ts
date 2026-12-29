import { describe, expect, it } from "vitest";
import { Z_SCALE } from "../isoMath";
import { OFFICE_RECT } from "../cameraController";
import { characterPxTargets, fitRectScale, scaleForCharacterPx, viewScale, zoomLevelScales } from "../cameraMath";
import { DESK_KEYBOARD_OFFSET, DESK_TOP_Z, PERSON_HEIGHT_UNITS, SEAT_OFFSET, SEAT_Z } from "../officeGeometry";
import { ACTIVITIES, CharacterAnimator, type Activity, type AnimInputs } from "./animator";
import { characterAppearance, hashKey } from "./appearance";
import { PI_, Projector, TILE_UNITS, len, limbPath, sub, twoBoneIK, type V3 } from "./rig";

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

// ---- organic motion: gait, turns, transitions, activities, rate independence -----------------------

// watches the feet for sliding (a planted foot that moves) and the legs for over-extension
function footWatch(anim: CharacterAnimator) {
  const last: Array<{ x: number; y: number; planted: boolean } | null> = [null, null];
  const out = { slides: 0, steps: 0, maxReach: 0, flight: 0 };
  const reach = anim.dims.thigh + anim.dims.shin;
  return {
    out,
    frame() {
      anim.feet.forEach((foot, i) => {
        const prev = last[i];
        if (prev && prev.planted && !foot.stepping && (prev.x !== foot.x || prev.y !== foot.y)) out.slides++;
        if (prev && prev.planted && foot.stepping) out.steps++;
        last[i] = { x: foot.x, y: foot.y, planted: !foot.stepping };
      });
      if (anim.feet[0].stepping && anim.feet[1].stepping) out.flight++;
      const s = anim.skeleton;
      out.maxReach = Math.max(out.maxReach, len(sub(s.ankleL, s.hipL)) / reach, len(sub(s.ankleR, s.hipR)) / reach);
    },
  };
}

function finiteSkeleton(anim: CharacterAnimator): boolean {
  const s = anim.skeleton as unknown as Record<string, unknown>;
  for (const v of Object.values(s)) {
    if (Array.isArray(v) && typeof v[0] === "number" && !(v as number[]).every(Number.isFinite)) return false;
  }
  return Array.from(anim.pose).every(Number.isFinite);
}

// pelvis height above the floor (world units)
const pelvisWorld = (anim: CharacterAnimator) => anim.skeleton.pelvis[2] + anim.zU;

describe("organic locomotion", () => {
  it("runs with its own cycle: planted feet never slide, a flight phase, legs within reach, then gets its breath back", () => {
    const anim = new CharacterAnimator(characterAppearance("sprinter", "engineer"), base({ x: 1, y: 2, mood: "running" }));
    anim.setInputs(base({ x: 8, y: 2, travelMs: 2200, mood: "running" }), 0);
    const w = footWatch(anim);
    let ran = false;
    run(anim, 3000, () => {
      w.frame();
      if (anim.gait === "run") ran = true;
    });
    expect(ran).toBe(true);
    expect(w.out.slides).toBe(0);
    expect(w.out.flight).toBeGreaterThan(3);
    expect(w.out.maxReach).toBeLessThanOrEqual(1.0001);
    expect(anim.x).toBeCloseTo(8, 5);
    // out of breath after the sprint, recovering while standing
    expect(anim.exertion).toBeGreaterThan(0.3);
    run(anim, 15000, undefined, 3000);
    expect(anim.exertion).toBeLessThan(0.1);
  });

  it("turns in place with real steps, head first, and ends in a natural stance", () => {
    const anim = new CharacterAnimator(characterAppearance("pivot", "casual"), base({ restYaw: -Math.PI / 2 }));
    run(anim, 300);
    anim.setInputs(base({ restYaw: Math.PI / 2 - 0.2 }), 300);
    const w = footWatch(anim);
    let headLead = 0;
    run(
      anim,
      2500,
      () => {
        w.frame();
        // early in the turn the head is turned further than the body
        headLead = Math.max(headLead, anim.pose[PI_.headYaw]);
      },
      300
    );
    expect(headLead).toBeGreaterThan(0.3);
    expect(w.out.slides).toBe(0);
    expect(w.out.steps).toBeGreaterThanOrEqual(2);
    expect(anim.yaw).toBeCloseTo(Math.PI / 2 - 0.2, 1);
    for (const foot of anim.feet) {
      expect(foot.stepping).toBe(false);
      expect(Math.hypot(foot.x - anim.x, foot.y - anim.y) * TILE_UNITS).toBeLessThan(5);
      expect(Math.abs(Math.atan2(Math.sin(foot.yaw - anim.yaw), Math.cos(foot.yaw - anim.yaw)))).toBeLessThan(0.5);
    }
  });

  it("decelerates into a stop: shorter last steps, feet adjusted under the body", () => {
    const anim = new CharacterAnimator(characterAppearance("stopper", "engineer"), base({ x: 1, y: 2 }));
    anim.setInputs(base({ x: 6, y: 2, travelMs: (5 / 1.5) * 1000, easing: "ease-in-out" }), 0);
    const w = footWatch(anim);
    const stepLens: Array<{ t: number; d: number }> = [];
    const wasStepping = [false, false];
    run(anim, 5000, (t) => {
      w.frame();
      anim.feet.forEach((f, i) => {
        if (f.stepping && !wasStepping[i]) stepLens.push({ t, d: Math.hypot(f.toX - f.fromX, f.toY - f.fromY) });
        wasStepping[i] = f.stepping;
      });
    });
    expect(w.out.slides).toBe(0);
    expect(w.out.maxReach).toBeLessThanOrEqual(1.0001);
    const cruise = Math.max(...stepLens.filter((s) => s.t > 1200 && s.t < 2200).map((s) => s.d));
    const last = stepLens.filter((s) => s.t > 2900 && s.t < 3600).map((s) => s.d);
    expect(last.length).toBeGreaterThan(0);
    expect(Math.min(...last)).toBeLessThan(cruise);
    expect(anim.gait).toBe("still");
    for (const foot of anim.feet) {
      expect(foot.stepping).toBe(false);
      expect(Math.hypot(foot.x - anim.x, foot.y - anim.y) * TILE_UNITS).toBeLessThan(5);
    }
  });

  it("rounds a corner between two legs instead of snapping the direction", () => {
    const anim = new CharacterAnimator(characterAppearance("cornering", "casual"), base({ x: 1, y: 1 }));
    anim.setInputs(base({ x: 3, y: 1, travelMs: 1333, easing: "ease-in" }), 0);
    let t = run(anim, 1333);
    anim.setInputs(base({ x: 3, y: 3, travelMs: 1333, easing: "ease-out" }), t);
    let maxTurnRate = 0;
    let prevYaw = anim.yaw;
    const w = footWatch(anim);
    t = run(
      anim,
      1700,
      () => {
        w.frame();
        maxTurnRate = Math.max(maxTurnRate, Math.abs(Math.atan2(Math.sin(anim.yaw - prevYaw), Math.cos(anim.yaw - prevYaw))) * 60);
        prevYaw = anim.yaw;
      },
      t
    );
    // a 90-degree corner takes several frames; never a flip
    expect(maxTurnRate).toBeLessThan(9);
    expect(w.out.slides).toBe(0);
    expect(anim.x).toBeCloseTo(3, 5);
    expect(anim.y).toBeCloseTo(3, 5);
  });
});

describe("seats: sit -> stand -> walk", () => {
  const seat = { x: 3 + SEAT_OFFSET.x, y: 3 + SEAT_OFFSET.y };

  it("places the feet, lowers onto the seat without dipping below it, and hands go to the keyboard", () => {
    const anim = new CharacterAnimator(characterAppearance("sitter-2", "engineer"), base({ ...seat, restYaw: -Math.PI / 2 }));
    run(anim, 200);
    anim.setInputs(base({ ...seat, z: SEAT_Z, seated: true, typing: true, travelMs: 220, restYaw: -Math.PI / 2 }), 200);
    const seatPelvis = SEAT_Z * Z_SCALE + 3.6 + anim.dims.pelvisAboveHip;
    let minPelvis = Infinity;
    let prevPelvis = Infinity;
    let rises = 0;
    const w = footWatch(anim);
    run(
      anim,
      1800,
      () => {
        w.frame();
        const p = pelvisWorld(anim);
        minPelvis = Math.min(minPelvis, p);
        if (p > prevPelvis + 0.25) rises++;
        prevPelvis = p;
      },
      200
    );
    expect(minPelvis).toBeGreaterThan(seatPelvis - 1.2);
    expect(rises).toBe(0);
    expect(w.out.slides).toBe(0);
    expect(anim.state).toBe("type");
    expect(finiteSkeleton(anim)).toBe(true);
  });

  it("gets up (lean, push, extend, balance) and walks off without a slide or a pop", () => {
    const anim = new CharacterAnimator(characterAppearance("riser", "engineer"), base({ ...seat, z: SEAT_Z, seated: true, typing: true, restYaw: -Math.PI / 2 }));
    run(anim, 300);
    anim.setInputs(base({ ...seat, z: 0, travelMs: 650, restYaw: -Math.PI / 2 }), 300);
    const w = footWatch(anim);
    let maxLean = 0;
    let prev: number | null = null;
    let maxJump = 0;
    let t = run(
      anim,
      700,
      () => {
        w.frame();
        maxLean = Math.max(maxLean, anim.pose[PI_.spinePitch]);
        const p = pelvisWorld(anim);
        if (prev !== null) maxJump = Math.max(maxJump, Math.abs(p - prev));
        prev = p;
      },
      300
    );
    expect(maxLean).toBeGreaterThan(0.45);
    anim.setInputs(base({ x: seat.x + 2, y: seat.y, travelMs: 1400, restYaw: 0 }), t);
    let walked = false;
    t = run(
      anim,
      2200,
      () => {
        w.frame();
        if (anim.gait === "walk") walked = true;
        const p = pelvisWorld(anim);
        if (prev !== null) maxJump = Math.max(maxJump, Math.abs(p - prev));
        prev = p;
      },
      t
    );
    expect(walked).toBe(true);
    expect(w.out.slides).toBe(0);
    // the pelvis never pops between frames
    expect(maxJump).toBeLessThan(1.2);
    expect(anim.x).toBeCloseTo(seat.x + 2, 5);
    expect(finiteSkeleton(anim)).toBe(true);
  });
});

describe("activities", () => {
  const standing = (activity: Activity) =>
    base({ x: 3, y: 3, restYaw: Math.PI / 2, activity, lookAt: { x: 3.5, y: 4.2 }, carriesLaptop: activity === "inspect" || activity === "diagnose", holdsMug: activity === "drink" });

  it.each(ACTIVITIES.map((a) => [a]))("%s stays within joint limits, hands reach their IK targets, no NaN", (activity) => {
    const anim = new CharacterAnimator(characterAppearance(`act-${activity}`, "engineer"), standing(activity));
    const arm = anim.dims.upperArm + anim.dims.forearm;
    let worstReach = 0;
    let worstMiss = 0;
    let bad = 0;
    const w = footWatch(anim);
    run(anim, 9000, () => {
      w.frame();
      const s = anim.skeleton;
      if (!finiteSkeleton(anim)) bad++;
      for (const [sh, wr, tg] of [
        [s.shoulderL, s.wristL, s.targetL],
        [s.shoulderR, s.wristR, s.targetR],
      ] as const) {
        worstReach = Math.max(worstReach, len(sub(tg!, sh)) / arm);
        worstMiss = Math.max(worstMiss, len(sub(tg!, wr)));
      }
      const p = anim.pose;
      if (Math.abs(p[PI_.headYaw]) > 1.5 || p[PI_.spinePitch] < -0.45 || p[PI_.spinePitch] > 1.05 || Math.abs(p[PI_.headPitch]) > 0.9 || Math.abs(p[PI_.headRoll]) > 0.4) bad++;
    });
    expect(bad).toBe(0);
    // the arm is never asked for more than it can reach, so the hand lands on its target
    expect(worstReach).toBeLessThan(1.0);
    expect(worstMiss).toBeLessThan(0.75);
    expect(w.out.slides).toBe(0);
    expect(w.out.maxReach).toBeLessThanOrEqual(1.0001);
    expect(anim.state).toBe(activity === "present" ? "talk" : activity);
  });

  it("talking and listening look different: the talker gestures, the listener nods and stands on one leg", () => {
    const talker = new CharacterAnimator(characterAppearance("pair-a", "manager"), base({ activity: "talk", lookAt: { x: 3, y: 2 } }));
    const listener = new CharacterAnimator(characterAppearance("pair-b", "engineer"), base({ x: 3, y: 2, activity: "listen", lookAt: { x: 2, y: 2 } }));
    const stat = () => ({ n: 0, sum: 0, sq: 0 });
    const hands = [stat(), stat()];
    const head = [stat(), stat()];
    const add = (s: { n: number; sum: number; sq: number }, v: number) => {
      s.n++;
      s.sum += v;
      s.sq += v * v;
    };
    const sd = (s: { n: number; sum: number; sq: number }) => Math.sqrt(Math.max(0, s.sq / s.n - (s.sum / s.n) ** 2));
    let pelvisListen = 0;
    let t = 0;
    for (; t < 12000; t += 1000 / 60) {
      talker.update(1 / 60, t);
      listener.update(1 / 60, t);
      add(hands[0], talker.pose[PI_.handRU] + talker.pose[PI_.handLU] + talker.pose[PI_.handRF]);
      add(hands[1], listener.pose[PI_.handRU] + listener.pose[PI_.handLU] + listener.pose[PI_.handRF]);
      add(head[0], talker.pose[PI_.headPitch]);
      add(head[1], listener.pose[PI_.headPitch]);
      pelvisListen = Math.max(pelvisListen, Math.abs(listener.pose[PI_.pelvisR]));
    }
    expect(sd(hands[0])).toBeGreaterThan(sd(hands[1]) * 3);
    expect(sd(head[1])).toBeGreaterThan(0.015);
    expect(pelvisListen).toBeGreaterThan(1.2);
    expect(talker.state).toBe("talk");
    expect(listener.state).toBe("listen");
    // the face talks
    let mouth = 0;
    for (; t < 16000; t += 1000 / 60) {
      talker.update(1 / 60, t);
      mouth = Math.max(mouth, talker.face.mouthOpen);
    }
    expect(mouth).toBeGreaterThan(0.2);
  });

  it("two different people doing the same thing are not in phase", () => {
    for (const activity of [null, "talk", "wait"] as const) {
      const a = new CharacterAnimator(characterAppearance("twin-a", "engineer"), base({ activity, gestures: null }));
      const b = new CharacterAnimator(characterAppearance("twin-b", "engineer"), base({ activity, gestures: null }));
      const sa: number[] = [];
      const sb: number[] = [];
      for (let t = 0; t < 15000; t += 1000 / 60) {
        a.update(1 / 60, t);
        b.update(1 / 60, t);
        sa.push(a.pose[PI_.headYaw] + a.pose[PI_.pelvisR] * 0.3 + a.pose[PI_.handRU] * 0.1);
        sb.push(b.pose[PI_.headYaw] + b.pose[PI_.pelvisR] * 0.3 + b.pose[PI_.handRU] * 0.1);
      }
      const mean = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length;
      const ma = mean(sa);
      const mb = mean(sb);
      let cov = 0;
      let va = 0;
      let vb = 0;
      for (let i = 0; i < sa.length; i++) {
        cov += (sa[i] - ma) * (sb[i] - mb);
        va += (sa[i] - ma) ** 2;
        vb += (sb[i] - mb) ** 2;
      }
      const corr = cov / Math.sqrt(va * vb || 1);
      expect(corr).toBeLessThan(0.8);
    }
  });

  it("reduced motion: every activity snaps to one still pose (no cycles, no gestures)", () => {
    for (const activity of ACTIVITIES) {
      const anim = new CharacterAnimator(characterAppearance(`rm-${activity}`, "engineer"), base({ activity, reduced: true, gestures: null, lookAt: { x: 3, y: 3 } }));
      run(anim, 100);
      const first = Float64Array.from(anim.pose);
      run(anim, 6000, undefined, 100);
      expect(Array.from(anim.pose).every((v, i) => Math.abs(v - first[i]) < 1e-9)).toBe(true);
      expect(anim.gesture).toBeNull();
      expect(finiteSkeleton(anim)).toBe(true);
    }
  });
});

describe("update-rate independence", () => {
  it("the same 3 s walk lands at the same place and gait phase at 30, 60 and 144 Hz", () => {
    const results = [30, 60, 144].map((hz) => {
      const anim = new CharacterAnimator(characterAppearance("metronome", "engineer"), base({ x: 1, y: 2 }));
      anim.setInputs(base({ x: 5, y: 3, travelMs: 2800 }), 0);
      const step = 1000 / hz;
      let midX = 0;
      let midPhase = 0;
      let t = 0;
      for (let i = 1; t < 3000 - 1e-9; i++) {
        t = Math.min(3000, i * step);
        anim.update(step / 1000, t);
        if (midPhase === 0 && t >= 1500) {
          midX = anim.x - (anim.rootAt(t).x - anim.rootAt(1500).x);
          midPhase = anim.gaitPhase;
        }
      }
      return { x: anim.x, y: anim.y, phase: anim.gaitPhase, midX, midPhase };
    });
    const [a, b, c] = results;
    for (const r of [a, c]) {
      expect(r.x).toBeCloseTo(b.x, 6);
      expect(r.y).toBeCloseTo(b.y, 6);
      expect(r.midX).toBeCloseTo(b.midX, 6);
      expect(Math.abs(r.phase - b.phase)).toBeLessThan(0.04);
      expect(Math.abs(r.midPhase - b.midPhase)).toBeLessThan(0.08);
    }
    expect(b.phase).toBeGreaterThan(2);
  });
});

describe("animator cost", () => {
  it("logs microseconds per update for 20 characters (generous bound, not a perf gate)", () => {
    const mk = (i: number) =>
      new CharacterAnimator(
        characterAppearance(`bench-${i}`, "engineer"),
        base({
          x: i,
          y: 2,
          z: i % 4 === 1 ? SEAT_Z : 0,
          seated: i % 4 === 1,
          typing: i % 4 === 1,
          activity: i % 4 === 2 ? ACTIVITIES[i % ACTIVITIES.length] : null,
          gestures: null,
        })
      );
    const cast = Array.from({ length: 20 }, (_, i) => mk(i));
    const step = 1000 / 60;
    let t = 0;
    for (let f = 0; f < 300; f++) {
      t += step;
      for (const a of cast) a.update(step / 1000, t);
    }
    for (let i = 0; i < 20; i += 4) cast[i].setInputs(base({ x: i + 30, y: 8, travelMs: 20000 }), t);
    const frames = 1200;
    const t0 = performance.now();
    for (let f = 0; f < frames; f++) {
      t += step;
      for (const a of cast) a.update(step / 1000, t);
    }
    const us = ((performance.now() - t0) * 1000) / (frames * 20);
    console.info(`[animator bench] ${us.toFixed(2)} us/update (20 characters)`);
    expect(us).toBeLessThan(250);
  });
});
