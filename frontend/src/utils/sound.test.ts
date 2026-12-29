import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endAllSources, FakeAudioContext, FakeParam, installFakeAudio, uninstallFakeAudio } from "../test/fakeAudio";

type SoundModule = typeof import("./sound");

// the engine keeps module-level state (one context, settings), so every test gets a fresh copy
async function loadSound(): Promise<SoundModule> {
  vi.resetModules();
  return import("./sound");
}

function allParams(ctx: FakeAudioContext): FakeParam[] {
  const params: FakeParam[] = [];
  for (const node of ctx.nodes) {
    for (const value of Object.values(node)) if (value instanceof FakeParam) params.push(value);
  }
  return params;
}

function targetCalls(ctx: FakeAudioContext) {
  return allParams(ctx).flatMap((p) => p.calls.filter((c) => c.type === "target"));
}

// the bus nodes of the (fresh) engine instance the sound module was loaded with
async function graphNodes() {
  const engine = await import("./audioEngine");
  const nodes = engine.getGraphNodes();
  if (!nodes) throw new Error("audio graph not built");
  return nodes as unknown as {
    master: { gain: FakeParam; connections: unknown[] };
    buses: Record<"music" | "ambience" | "ui" | "alerts" | "sfx", { gain: FakeParam; connections: unknown[] }>;
    ducks: Record<"music" | "ambience", { gain: FakeParam; connections: unknown[] }>;
    loops: Record<"siren" | "heartbeat", { gain: FakeParam; connections: unknown[] }>;
  };
}

describe("audio engine", () => {
  beforeEach(() => {
    localStorage.clear();
    installFakeAudio();
  });

  afterEach(() => {
    uninstallFakeAudio();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("never throws when AudioContext is undefined", async () => {
    uninstallFakeAudio();
    const sound = await loadSound();
    const fns = Object.entries(sound).filter(([, v]) => typeof v === "function") as [string, (...a: unknown[]) => unknown][];
    expect(fns.length).toBeGreaterThan(30);
    sound.unlockAudio();
    for (const [name, fn] of fns) {
      if (name === "getAudioDebug") continue;
      expect(() => (name === "playIncidentChirp" ? fn(true) : fn.length === 0 ? fn() : fn(0.5))).not.toThrow();
    }
    expect(sound.getAudioDebug().contextCreated).toBe(false);
    expect(sound.isMusicPlaying()).toBe(false);
  });

  it("creates no context before a user gesture, then exactly one on it", async () => {
    const sound = await loadSound();
    sound.playClickSound();
    expect(FakeAudioContext.instances).toHaveLength(0);
    window.dispatchEvent(new Event("pointerdown"));
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0].state).toBe("running");
  });

  it("reuses a single context for every effect and the music, and never closes it", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.playClickSound();
    sound.playCashSound();
    sound.playVictoryFanfare();
    sound.playKeyboardClatter();
    sound.playRedAlertSiren();
    sound.playStampSound();
    sound.startAmbientMusic();
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(sound.getAudioDebug().contextsCreated).toBe(1);
    expect(FakeAudioContext.instances[0].closed).toBe(false);
  });

  it("disconnects every one-shot node when its source ends", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.playStampSound();
    sound.playWhooshSound();
    const ctx = FakeAudioContext.instances[0];
    expect(sound.getAudioDebug().activeNodes).toBeGreaterThan(0);
    const started = ctx.nodes.filter((n) => n.started);
    endAllSources(ctx);
    expect(sound.getAudioDebug().activeNodes).toBe(0);
    for (const n of started) expect(n.disconnected).toBe(true);
  });

  it("master mute silences effects and ramps the master gain (and so the music) to zero", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.startAmbientMusic();
    const ctx = FakeAudioContext.instances[0];
    const nodes = await graphNodes();
    const master = nodes.master.gain;
    // music -> its duck stage -> master
    expect(nodes.buses.music.connections).toContain(nodes.ducks.music);
    expect(nodes.ducks.music.connections).toContain(nodes.master);

    sound.setMuted(true);
    expect(master.lastTarget()).toBe(0);
    expect(sound.getAudioDebug().busGains.master).toBe(0);
    expect(sound.isAudioMuted()).toBe(true);

    const oscillatorsBefore = ctx.oscillators.length;
    sound.playClickSound();
    sound.playRedAlertSiren();
    expect(ctx.oscillators.length).toBe(oscillatorsBefore);

    sound.setMuted(false);
    expect(master.lastTarget()).toBe(1);
    sound.playClickSound();
    expect(ctx.oscillators.length).toBeGreaterThan(oscillatorsBefore);
  });

  it("the legacy music mute silences only the music bus and unmuting restores the level", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.startAmbientMusic();
    const nodes = await graphNodes();
    sound.setMusicVolume(0.8);
    sound.setMusicMuted(true);
    expect(nodes.buses.music.gain.lastTarget()).toBe(0);
    expect(nodes.master.gain.lastTarget()).toBe(1);
    expect(sound.getAudioDebug().busGains.music).toBe(0);
    expect(sound.getAudioDebug().busGains.sfx).toBeGreaterThan(0);
    expect(sound.getMusicSettings()).toEqual({ volume: 0, muted: true });
    sound.setMusicMuted(false);
    expect(sound.getMusicSettings()).toEqual({ volume: 0.8, muted: false });
  });

  it("migrates the legacy storage keys into the audio mix and keeps the mute flag mirrored", async () => {
    localStorage.setItem("incidentzero.audio_volume", "0.3");
    localStorage.setItem("incidentzero.music_muted", "true");
    const sound = await loadSound();
    expect(sound.getAudioSettings()).toEqual({ volume: 0.3, muted: false });
    expect(sound.getMusicSettings()).toEqual({ volume: 0, muted: true });
    sound.setMuted(true);
    sound.setMusicVolume(0.8);
    expect(localStorage.getItem("incidentzero.audio_muted")).toBe("true");
    const saved = JSON.parse(localStorage.getItem("incidentzero.audio_mix") ?? "{}");
    expect(saved.volumes).toMatchObject({ sfx: 0.3, ui: 0.3, alerts: 0.3, music: 0.8 });
    expect(saved.muted).toBe(true);
  });

  it("rate-limits hover ticks to one per 60 ms", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    const ctx = FakeAudioContext.instances[0];
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);

    for (let i = 0; i < 6; i++) {
      now += 10;
      sound.playUiHoverSound();
    }
    // 6 hovers over 60 ms: the first plays, the rest are inside its window
    expect(ctx.oscillators).toHaveLength(1);
    now += 61;
    sound.playUiHoverSound();
    expect(ctx.oscillators).toHaveLength(2);
  });

  it("caps concurrent one-shot voices instead of piling them up", async () => {
    const sound = await loadSound();
    const engine = await import("./audioEngine");
    sound.unlockAudio();
    for (let i = 0; i < 200; i++) sound.playKeyboardClatter();
    for (let i = 0; i < 200; i++) sound.playStampSound();
    const debug = sound.getAudioDebug();
    expect(debug.voices.sfx).toBeLessThanOrEqual(engine.VOICE_CAPS.sfx);
    expect(debug.oneShotSources).toBeLessThanOrEqual(engine.MAX_ONE_SHOT_SOURCES + 16);
  });

  it("starts in the menu mode and cross-fades layers with smooth ramps on mode changes", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.startAmbientMusic();
    const ctx = FakeAudioContext.instances[0];
    expect(sound.isMusicPlaying()).toBe(true);
    let layers = sound.getAudioDebug().music.layers;
    expect(layers).toMatchObject({ menu: 1, game: 0, tension: 0, level: 1 });

    const callsBefore = new Set(targetCalls(ctx));
    sound.setMusicMode("game");
    layers = sound.getAudioDebug().music.layers;
    expect(layers).toMatchObject({ menu: 0, game: 1, tension: 1, level: 1, cutoffHz: 18000 });
    const crossfade = targetCalls(ctx).filter((c) => !callsBefore.has(c));
    // ~1.5 s: three time constants of 0.5 s
    expect(crossfade.length).toBeGreaterThanOrEqual(5);
    expect(crossfade.every((c) => c.args[2] === 0.5)).toBe(true);
    expect(crossfade.some((c) => c.args[0] === 1)).toBe(true);
    expect(crossfade.some((c) => c.args[0] === 0)).toBe(true);

    sound.setMusicMode("paused");
    layers = sound.getAudioDebug().music.layers;
    expect(layers).toMatchObject({ menu: 0, game: 1, tension: 0.5, level: 0.5, cutoffHz: 700 });
    expect(targetCalls(ctx).some((c) => c.args[0] === 700)).toBe(true);
    expect(sound.getAudioDebug().music.mode).toBe("paused");
  });

  it("scales the tension layers by tension and DEFCON", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.startAmbientMusic();
    expect(sound.getAudioDebug().music.intensity).toBe(0);
    sound.setMusicTension("tense");
    expect(sound.getAudioDebug().music.intensity).toBe(0.5);
    sound.setMusicDefcon(1);
    expect(sound.getAudioDebug().music.intensity).toBe(1);
    sound.setMusicTension("calm");
    sound.setMusicDefcon(3);
    expect(sound.getAudioDebug().music.intensity).toBe(0.45);
  });

  it("ducks the music by 6 dB under stingers and releases it afterwards", async () => {
    vi.useFakeTimers();
    const sound = await loadSound();
    sound.unlockAudio();
    sound.startAmbientMusic();
    expect(sound.getAudioDebug().music.layers.duck).toBe(1);
    sound.playVictoryFanfare();
    expect(sound.getAudioDebug().music.layers.duck).toBe(0.5);
    vi.advanceTimersByTime(3000);
    expect(sound.getAudioDebug().music.layers.duck).toBe(1);
    sound.duckMusic(500);
    expect(sound.getAudioDebug().music.layers.duck).toBe(0.5);
  });

  it("tears down every music source and node on stop", async () => {
    vi.useFakeTimers();
    const sound = await loadSound();
    sound.unlockAudio();
    sound.startAmbientMusic();
    const ctx = FakeAudioContext.instances[0];
    sound.stopAmbientMusic();
    expect(sound.isMusicPlaying()).toBe(false);
    vi.advanceTimersByTime(1000);
    const sources = ctx.nodes.filter((n) => n.started);
    expect(sources.length).toBeGreaterThan(5);
    expect(sources.every((n) => n.stopped)).toBe(true);
    expect(ctx.closed).toBe(false);
  });

  it("silences a looping alarm instantly and revives it on the next cycle", async () => {
    const sound = await loadSound();
    sound.unlockAudio();
    sound.playRedAlertSiren();
    const siren = (await graphNodes()).loops.siren.gain;
    sound.stopRedAlertSiren();
    expect(siren.lastTarget()).toBe(0);
    sound.playRedAlertSiren();
    expect(siren.lastTarget()).toBe(1);
  });
});
