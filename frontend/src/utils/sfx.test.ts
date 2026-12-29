import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext, FakeNode, FakeParam, installFakeAudio, uninstallFakeAudio } from "../test/fakeAudio";

type Sfx = typeof import("./sfx");
type Engine = typeof import("./audioEngine");

let now = 1000;

async function load(): Promise<{ sfx: Sfx; engine: Engine; ctx: FakeAudioContext; camera: typeof import("../components/office/cameraBus") }> {
  vi.resetModules();
  const sfx = await import("./sfx");
  const engine = await import("./audioEngine");
  const camera = await import("../components/office/cameraBus");
  const math = await import("../components/office/cameraMath");
  const geo = await import("../components/office/officeGeometry");
  // a measured 1720 x 1080 view centred on the middle of the viewBox at scale 1
  camera.publishCamera({ camera: math.cameraCenteredOn(math.VIEW_CENTER, 1, geo.CAMERA_ORIGIN), view: { width: 1720, height: 1080 } });
  engine.unlockAudio();
  return { sfx, engine, ctx: FakeAudioContext.instances[0], camera };
}

// first-scheduled filter frequency of every filter created by `fn`
function filterFreqs(ctx: FakeAudioContext, fn: () => void): number[] {
  const before = ctx.nodes.length;
  fn();
  return ctx.nodes
    .slice(before)
    .filter((n): n is FakeNode & { frequency: FakeParam; Q: FakeParam } => "Q" in n)
    .map((f) => f.frequency.calls.find((c) => c.type === "set")?.args[0] ?? f.frequency.value);
}

describe("sfx.emit: spatial one-shots for the living office", () => {
  beforeEach(() => {
    localStorage.clear();
    installFakeAudio();
    now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => {
    uninstallFakeAudio();
    vi.restoreAllMocks();
  });

  it("lets twenty walkers in the same frame produce one footstep, then one per window", async () => {
    const { sfx, engine } = await load();
    const heard = Array.from({ length: 20 }, (_, i) => sfx.sfx.emit("footstep", { x: 200 + i * 5, y: 300 })).filter(Boolean);
    expect(heard).toHaveLength(1);
    now += 50;
    expect(sfx.sfx.emit("footstep", { x: 240, y: 310 })).toBe(false);
    now += 50;
    expect(sfx.sfx.emit("footstep", { x: 240, y: 310 })).toBe(true);
    expect(engine.getActiveVoices().filter((v) => v.kind === "footstep")).toHaveLength(2);
  });

  it("never stacks more than the kind's voice cap, however long a crowd keeps walking", async () => {
    const { sfx, engine } = await load();
    let peak = 0;
    for (let frame = 0; frame < 120; frame++) {
      now += 16;
      for (let w = 0; w < 20; w++) sfx.sfx.emit("footstep", { x: 100 + w * 10, y: 300 });
      peak = Math.max(peak, engine.getActiveVoices().filter((v) => v.kind === "footstep").length);
    }
    expect(peak).toBe(3);
  });

  it("culls inaudible sounds without spending the rate budget", async () => {
    const { sfx } = await load();
    // far off to the right of the screen
    expect(sfx.sfx.emit("door", { x: 240 + 860 * 4, y: 310 })).toBe(false);
    expect(sfx.sfx.emit("door", { x: 240, y: 310 })).toBe(true);
  });

  it("pans by screen position and accepts tile coordinates", async () => {
    const { sfx, ctx } = await load();
    sfx.sfx.emit("chair", { x: 240 + 400, y: 310 });
    expect(ctx.panners[0].pan.value).toBeGreaterThan(0.2);
    sfx.sfx.emit("door", { x: 240 - 400, y: 310 });
    expect(ctx.panners[1].pan.value).toBeLessThan(-0.2);
    expect(sfx.sfx.emit("coffee", { x: 9, y: 9.5, space: "grid" })).toBe(true);
    expect(ctx.panners).toHaveLength(3);
  });

  it("plays an unpositioned emit centred, without a panner", async () => {
    const { sfx, ctx } = await load();
    expect(sfx.sfx.emit("equipmentBeep")).toBe(true);
    expect(ctx.panners).toHaveLength(0);
  });

  it("varies successive plays of the same sound", async () => {
    const { sfx, ctx } = await load();
    const a = filterFreqs(ctx, () => sfx.playAt("footstep", 240, 310));
    const b = filterFreqs(ctx, () => sfx.playAt("footstep", 240, 310));
    expect(a.length).toBeGreaterThan(0);
    expect(a).not.toEqual(b);
    const d1 = filterFreqs(ctx, () => sfx.playAt("typing", 240, 310));
    now += 1000;
    const d2 = filterFreqs(ctx, () => sfx.playAt("typing", 240, 310));
    expect(d1).not.toEqual(d2);
  });

  it("ignores unknown kinds and garbage positions", async () => {
    const { sfx } = await load();
    expect(sfx.sfx.emit("kazoo" as never)).toBe(false);
    expect(sfx.sfx.emit("footstep", { x: Number.NaN, y: 0 })).toBe(false);
    expect(sfx.playAt("kazoo" as never, 0, 0)).toBe(false);
  });

  it("stays silent before the first user gesture", async () => {
    vi.resetModules();
    const sfx = await import("./sfx");
    expect(sfx.sfx.emit("footstep")).toBe(false);
    expect(FakeAudioContext.instances).toHaveLength(0);
  });
});
