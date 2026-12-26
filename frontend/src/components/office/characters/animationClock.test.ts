import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useGraphicsStore } from "../../../store/useGraphicsStore";
import { __resetClockForTests, __resetGovernorForTests, getFrameStats, govern, setUpdateBudget, subscribeFrame, tickClock } from "./animationClock";

// REGRESSION (cadence): the clock used to compare `now - last >= interval` and then set `last = now`,
// discarding the residual. On a 60 Hz display a 45 Hz character therefore updated every other frame
// (30 Hz), and a 60 Hz character skipped every frame that arrived a hair early (vsync jitter).
// These tests drive the clock with simulated displays and measure the effective rate per character
// and the total simulated time it received (which is what keeps walking speed identical everywhere).

const DISPLAYS = [30, 60, 75, 90, 120, 144, 165];
const REQUESTED = [12, 20, 30, 45, 60, 120];

function simulate(displayHz: number, requestedHz: number, seconds = 4, jitterMs = 0) {
  let updates = 0;
  let simulated = 0;
  let maxDt = 0;
  const handle = subscribeFrame((dt) => {
    updates++;
    simulated += dt;
    maxDt = Math.max(maxDt, dt);
  }, requestedHz);
  const frame = 1000 / displayHz;
  const t0 = 1e6;
  // first tick aligns the client with the simulated display (its dt is clamped, not counted)
  tickClock(t0);
  updates = 0;
  simulated = 0;
  maxDt = 0;
  let rng = 7;
  for (let i = 1; i <= seconds * displayHz; i++) {
    rng = (rng * 16807) % 2147483647;
    const jitter = jitterMs ? ((rng / 2147483647) * 2 - 1) * jitterMs : 0;
    tickClock(t0 + i * frame + jitter);
  }
  handle.dispose();
  return { hz: updates / seconds, simulated, maxDt };
}

describe("animation clock cadence", () => {
  beforeEach(() => __resetClockForTests());
  afterEach(() => __resetClockForTests());

  it("averages the central pair of frame times for an even sample", () => {
    tickClock(1000); // first frame uses 16.7 ms
    tickClock(1020);
    expect(getFrameStats().medianFrameMs).toBeCloseTo(18.35);
    tickClock(1030);
    expect(getFrameStats().medianFrameMs).toBeCloseTo(16.7);
  });

  for (const display of DISPLAYS) {
    for (const requested of REQUESTED) {
      const expected = Math.min(display, requested);
      it(`${requested} Hz character on a ${display} Hz display updates at ~${expected} Hz`, () => {
        const r = simulate(display, requested);
        expect(r.hz).toBeGreaterThanOrEqual(expected * 0.95 - 0.5);
        expect(r.hz).toBeLessThanOrEqual(expected * 1.05 + 0.5);
        // every character receives the same amount of time, whatever the cadence (± one interval)
        expect(Math.abs(r.simulated - 4)).toBeLessThan(1 / Math.min(display, requested) + 0.02);
      });
    }
  }

  it("keeps the requested rate under vsync jitter (±1.5 ms) on a 60 Hz display", () => {
    expect(simulate(60, 60, 4, 1.5).hz).toBeGreaterThan(57);
    expect(simulate(60, 45, 4, 1.5).hz).toBeGreaterThan(42);
  });

  it("recovers from a stall without a burst or a giant step", () => {
    let calls = 0;
    let maxDt = 0;
    const h = subscribeFrame((dt) => {
      calls++;
      maxDt = Math.max(maxDt, dt);
    }, 30);
    tickClock(3e6);
    maxDt = 0;
    for (let i = 1; i <= 30; i++) tickClock(3e6 + i * 16.67);
    const before = calls;
    tickClock(3e6 + 30 * 16.67 + 1500); // 1.5 s freeze
    expect(calls - before).toBe(1);
    expect(maxDt).toBeLessThanOrEqual(0.1);
    for (let i = 1; i <= 60; i++) tickClock(3e6 + 30 * 16.67 + 1500 + i * 16.67);
    expect(calls - before - 1).toBeGreaterThanOrEqual(28);
    expect(calls - before - 1).toBeLessThanOrEqual(31);
    expect(getFrameStats().hitches).toBe(1);
    h.dispose();
  });

  it("interpolation callbacks fill the skipped frames only", () => {
    let full = 0;
    let interp = 0;
    const h = subscribeFrame(() => full++, 20, () => interp++);
    tickClock(1e6);
    full = 0;
    interp = 0;
    for (let i = 1; i <= 120; i++) tickClock(1e6 + i * (1000 / 60));
    expect(full + interp).toBe(120);
    expect(full).toBeGreaterThanOrEqual(38);
    expect(full).toBeLessThanOrEqual(41);
    h.dispose();
  });

  it("publishes the measured per-character rate", () => {
    const h = subscribeFrame(() => undefined, 45);
    for (let i = 1; i <= 150; i++) tickClock(2e6 + i * (1000 / 60));
    const stats = getFrameStats();
    expect(stats.characterHz).toBeGreaterThan(42);
    expect(stats.characterHz).toBeLessThan(48);
    expect(stats.p99FrameMs).toBeGreaterThan(16);
    h.dispose();
  });
});


describe("auto quality governor", () => {
  beforeEach(() => {
    __resetGovernorForTests();
    useGraphicsStore.setState({ pref: "auto", tier: "high" });
  });
  const run = (frameMs: number, seconds: number, t0: number) => {
    let t = t0;
    for (let i = 0; i < (seconds * 1000) / frameMs; i++) govern(frameMs, (t += frameMs));
    return t;
  };

  it("steps down after sustained slow frames, and only one step at a time", () => {
    run(33, 3, 0);
    expect(useGraphicsStore.getState().tier).toBe("medium");
    // still slow, but inside the dwell window: no second drop yet
    run(33, 4, 3000);
    expect(useGraphicsStore.getState().tier).toBe("medium");
    run(33, 6, 7000);
    expect(useGraphicsStore.getState().tier).toBe("low");
  });

  it("does not flip-flop back into a tier it just had to leave", () => {
    let t = run(33, 3, 0);
    expect(useGraphicsStore.getState().tier).toBe("medium");
    t = run(8, 30, t);
    expect(useGraphicsStore.getState().tier).toBe("medium");
    // after the block window, sustained fast frames may climb back
    run(8, 100, t);
    expect(useGraphicsStore.getState().tier).toBe("high");
  });

  it("never climbs into ultra on its own and ignores explicit prefs", () => {
    run(8, 200, 0);
    expect(useGraphicsStore.getState().tier).toBe("high");
    useGraphicsStore.setState({ pref: "low", tier: "low" });
    run(40, 10, 1e6);
    expect(useGraphicsStore.getState().tier).toBe("low");
  });
});

describe("per-frame update budget", () => {
  beforeEach(() => __resetClockForTests());
  afterEach(() => {
    setUpdateBudget(null);
    __resetClockForTests();
  });

  it("never runs more than the budget per frame and stays fair between characters", () => {
    setUpdateBudget(4);
    const counts = new Array(20).fill(0);
    let maxPerFrame = 0;
    let thisFrame = 0;
    const handles = counts.map((_, i) => subscribeFrame(() => {
      counts[i]++;
      thisFrame++;
    }, 60));
    for (let f = 1; f <= 600; f++) {
      thisFrame = 0;
      tickClock(4e6 + f * (1000 / 60));
      maxPerFrame = Math.max(maxPerFrame, thisFrame);
    }
    expect(maxPerFrame).toBeLessThanOrEqual(4);
    // 600 frames × 4 = 2400 updates shared by 20 people: about 120 each, nobody starved
    expect(Math.min(...counts)).toBeGreaterThan(100);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(3);
    expect(getFrameStats().deferredFrames).toBeGreaterThan(500);
    handles.forEach((h) => h.dispose());
  });

  it("deferred characters still receive the real elapsed time (speed is preserved)", () => {
    setUpdateBudget(1);
    const sims = [0, 0, 0];
    const hs = sims.map((_, i) => subscribeFrame((dt) => (sims[i] += dt), 60));
    tickClock(5e6);
    for (let f = 1; f <= 300; f++) tickClock(5e6 + f * (1000 / 60));
    for (const total of sims) expect(total).toBeGreaterThan(4.6);
    hs.forEach((h) => h.dispose());
  });

  it("moving people win the budget over people standing still, without starving them", () => {
    setUpdateBudget(4);
    const moving = [0, 0, 0];
    const still = new Array(12).fill(0);
    const hs = [
      ...moving.map((_, i) => { const h = subscribeFrame(() => moving[i]++, 60); h.setPriority(1); return h; }),
      ...still.map((_, i) => subscribeFrame(() => still[i]++, 60)),
    ];
    for (let f = 1; f <= 600; f++) tickClock(6e6 + f * (1000 / 60));
    expect(Math.min(...moving)).toBeGreaterThan(Math.max(...still) * 1.8);
    expect(Math.min(...still)).toBeGreaterThan(60);
    hs.forEach((h) => h.dispose());
  });
});
