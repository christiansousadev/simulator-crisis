import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endAllSources, FakeAudioContext, FakeParam, installFakeAudio, uninstallFakeAudio } from "../test/fakeAudio";

type Engine = typeof import("./audioEngine");
type Sound = typeof import("./sound");

interface FakeGainLike {
  gain: FakeParam;
  connections: unknown[];
}

// the engine keeps module-level state (one context, voices, settings): every test gets fresh copies
async function load(): Promise<{ engine: Engine; sound: Sound; ctx: FakeAudioContext }> {
  vi.resetModules();
  const sound = await import("./sound");
  const engine = await import("./audioEngine");
  engine.unlockAudio();
  return { engine, sound, ctx: FakeAudioContext.instances[0] };
}

function nodesOf(engine: Engine) {
  return engine.getGraphNodes() as unknown as {
    master: FakeGainLike;
    buses: Record<"music" | "ambience" | "ui" | "alerts" | "sfx", FakeGainLike>;
    ducks: Record<"music" | "ambience", FakeGainLike>;
    loops: Record<"siren" | "heartbeat", FakeGainLike>;
  };
}

// the voice's output gain is what connects to the bus
function voiceOut(v: { input: unknown }): FakeGainLike {
  const input = v.input as FakeGainLike & { pan?: FakeParam };
  return input.pan ? (input.connections[0] as FakeGainLike) : input;
}

describe("audio engine: buses, voices, priorities", () => {
  beforeEach(() => {
    localStorage.clear();
    installFakeAudio();
  });
  afterEach(() => {
    uninstallFakeAudio();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("builds one gain bus per category, all feeding the master", async () => {
    const { engine } = await load();
    const n = nodesOf(engine);
    for (const bus of ["ui", "alerts", "sfx"] as const) expect(n.buses[bus].connections).toContain(n.master);
    expect(n.buses.music.connections).toContain(n.ducks.music);
    expect(n.buses.ambience.connections).toContain(n.ducks.ambience);
    expect(n.ducks.music.connections).toContain(n.master);
    expect(n.ducks.ambience.connections).toContain(n.master);
    expect(n.loops.siren.connections).toContain(n.buses.alerts);
    expect(n.loops.heartbeat.connections).toContain(n.buses.alerts);
  });

  it("routes each voice category to its own bus", async () => {
    const { engine } = await load();
    const n = nodesOf(engine);
    for (const bus of ["ui", "alerts", "sfx", "ambience"] as const) {
      const v = engine.beginVoice({ bus })!;
      expect(v.category).toBe(bus);
      expect(voiceOut(v).connections).toContain(n.buses[bus]);
    }
    const siren = engine.beginVoice({ bus: "siren", priority: engine.PRIORITY.critical })!;
    expect(siren.category).toBe("alerts");
    expect(voiceOut(siren).connections).toContain(n.loops.siren);
  });

  it("puts the game's sounds on the right buses", async () => {
    const { engine, sound } = await load();
    const categories = () => engine.getActiveVoices().map((v) => v.category);
    sound.playUiConfirmSound();
    sound.playClickSound();
    expect(categories()).toEqual(["ui", "ui"]);
    sound.playIncidentAlert("P2_HIGH");
    sound.playRedAlertSiren();
    sound.playCriticalHeartbeat();
    expect(categories().slice(2)).toEqual(["alerts", "alerts", "alerts"]);
    sound.playCashSound();
    sound.playUnlockSound();
    sound.playUpgradeInstalled();
    sound.playVictoryFanfare();
    expect(categories().slice(5)).toEqual(["sfx", "sfx", "sfx", "sfx"]);
    sound.sfx.emit("chatter");
    expect(categories().slice(9)).toEqual(["ambience"]);
  });

  it("drives every bus gain from the audio store and the master mute", async () => {
    const { engine, sound } = await load();
    const n = nodesOf(engine);
    sound.setBusVolume("alerts", 0.4);
    expect(n.buses.alerts.gain.lastTarget()).toBe(0.4);
    sound.setBusVolume("ambience", 0.25);
    expect(n.buses.ambience.gain.lastTarget()).toBe(0.25);
    sound.setBusVolume("music", 1);
    expect(n.buses.music.gain.lastTarget()).toBe(engine.MUSIC_BUS_SCALE);
    sound.setBusVolume("master", 0.7);
    expect(n.master.gain.lastTarget()).toBe(0.7);
    sound.setMuted(true);
    expect(n.master.gain.lastTarget()).toBe(0);
  });

  it("opens no voice on a silent bus", async () => {
    const { engine, sound } = await load();
    sound.setBusVolume("ui", 0);
    expect(engine.beginVoice({ bus: "ui" })).toBeNull();
    expect(engine.beginVoice({ bus: "sfx" })).not.toBeNull();
    sound.setBusVolume("master", 0);
    expect(engine.beginVoice({ bus: "sfx" })).toBeNull();
  });

  it("caps voices per category and steals the oldest of the lowest priority", async () => {
    const { engine, ctx } = await load();
    const cap = engine.VOICE_CAPS.ui;
    const opened = [] as ReturnType<Engine["beginVoice"]>[];
    for (let i = 0; i < cap; i++) {
      const v = engine.beginVoice({ bus: "ui", priority: i === 2 ? engine.PRIORITY.low : engine.PRIORITY.normal });
      engine.playTone({ voice: v, freq: 440, duration: 0.2 });
      opened.push(v);
    }
    expect(engine.getActiveVoices()).toHaveLength(cap);
    const victimSource = ctx.oscillators[2];

    // the low-priority voice goes first even though it is not the oldest
    engine.beginVoice({ bus: "ui", priority: engine.PRIORITY.normal });
    let ids = engine.getActiveVoices().map((v) => v.id);
    expect(ids).not.toContain(opened[2]!.id);
    expect(ids).toContain(opened[0]!.id);
    expect(engine.getEngineDebug().stolenVoices).toBe(1);
    // the stolen voice is faded out and its sources stopped
    expect(voiceOut(opened[2]!).gain.lastTarget()).toBe(0);
    expect(victimSource.stopped).toBe(true);

    // then the oldest of equal priority
    engine.beginVoice({ bus: "ui", priority: engine.PRIORITY.normal });
    ids = engine.getActiveVoices().map((v) => v.id);
    expect(ids).not.toContain(opened[0]!.id);
    expect(engine.getActiveVoices().filter((v) => v.category === "ui")).toHaveLength(cap);
  });

  it("drops a newcomer that is outranked by everything playing", async () => {
    const { engine } = await load();
    for (let i = 0; i < engine.VOICE_CAPS.alerts; i++) engine.beginVoice({ bus: "alerts", priority: engine.PRIORITY.high });
    expect(engine.beginVoice({ bus: "alerts", priority: engine.PRIORITY.low })).toBeNull();
    expect(engine.getEngineDebug().droppedVoices).toBe(1);
    expect(engine.getEngineDebug().stolenVoices).toBe(0);
  });

  it("always gives a critical alert a voice, even against other critical alerts", async () => {
    const { engine } = await load();
    for (let i = 0; i < engine.VOICE_CAPS.alerts; i++) engine.beginVoice({ bus: "alerts", priority: engine.PRIORITY.critical });
    const first = engine.getActiveVoices()[0].id;
    const v = engine.beginVoice({ bus: "alerts", priority: engine.PRIORITY.critical });
    expect(v).not.toBeNull();
    expect(engine.getActiveVoices().map((x) => x.id)).not.toContain(first);
  });

  it("lets a critical alert past the global source cap", async () => {
    const { engine } = await load();
    // saturate the global budget with sfx voices of high priority, each holding several sources
    for (let i = 0; i < 40; i++) {
      const v = engine.beginVoice({ bus: "sfx", priority: engine.PRIORITY.high });
      for (let k = 0; k < 6; k++) engine.playTone({ voice: v, freq: 300, duration: 1 });
    }
    expect(engine.getEngineDebug().oneShotSources).toBeGreaterThanOrEqual(engine.MAX_ONE_SHOT_SOURCES - 6);
    expect(engine.beginVoice({ bus: "alerts", priority: engine.PRIORITY.critical })).not.toBeNull();
  });

  it("ducks music and ambience briefly under a critical alert, then releases them", async () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const { engine, sound } = await load();
    const n = nodesOf(engine);
    expect(engine.areBedsDucked()).toBe(false);
    sound.playIncidentAlert("P3_MEDIUM");
    expect(engine.areBedsDucked()).toBe(false);
    sound.playIncidentAlert("P1_CRITICAL");
    expect(engine.areBedsDucked()).toBe(true);
    for (const duck of [n.ducks.music, n.ducks.ambience]) {
      const targets = duck.gain.calls.filter((c) => c.type === "target").map((c) => c.args[0]);
      expect(targets).toContain(engine.BED_DUCK_LEVEL);
      // the release back to unity is scheduled straight away
      expect(duck.gain.lastTarget()).toBe(1);
    }
    now += engine.CRITICAL_DUCK_MS + 10;
    expect(engine.areBedsDucked()).toBe(false);
  });

  it("limits voices of one kind and frees them when their sources end", async () => {
    const { engine, ctx } = await load();
    const open = () => engine.beginVoice({ bus: "sfx", kind: "footstep", maxPerKind: 2 });
    for (let i = 0; i < 2; i++) engine.playNoise({ voice: open(), duration: 0.1 });
    expect(open()).toBeNull();
    endAllSources(ctx);
    expect(engine.getActiveVoices()).toHaveLength(0);
    expect(open()).not.toBeNull();
  });

  it("releases a voice that scheduled nothing", async () => {
    const { engine } = await load();
    engine.beginVoice({ bus: "sfx" });
    expect(engine.getActiveVoices()).toHaveLength(1);
    await Promise.resolve();
    expect(engine.getActiveVoices()).toHaveLength(0);
  });

  it("inserts a stereo panner only for positioned voices", async () => {
    const { engine, ctx } = await load();
    const plain = engine.beginVoice({ bus: "sfx" })!;
    expect(ctx.panners).toHaveLength(0);
    const placed = engine.beginVoice({ bus: "sfx", pan: -0.5, gain: 0.3 })!;
    expect(ctx.panners).toHaveLength(1);
    expect(ctx.panners[0].pan.value).toBe(-0.5);
    expect(placed.input).toBe(ctx.panners[0]);
    expect(voiceOut(placed).gain.value).toBe(0.3);
    expect(plain.input).not.toBe(ctx.panners[0]);
  });

  it("picks victims by priority then age", async () => {
    const { engine } = await load();
    const list = [
      { id: 1, priority: 3 },
      { id: 2, priority: 1 },
      { id: 3, priority: 1 },
      { id: 4, priority: 4 },
    ];
    expect(engine.pickVictim(list, 2)?.id).toBe(2);
    expect(engine.pickVictim(list, 0)).toBeNull();
    expect(engine.pickVictim([list[0], list[3]], 4)?.id).toBe(1);
  });
});
