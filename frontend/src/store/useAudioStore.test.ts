import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type StoreModule = typeof import("./useAudioStore");

// the store reads localStorage once, at import: every test loads a fresh copy
async function loadStore(): Promise<StoreModule> {
  vi.resetModules();
  return import("./useAudioStore");
}

const saved = () => JSON.parse(localStorage.getItem("incidentzero.audio_mix") ?? "null");

describe("useAudioStore: six persisted volumes and a master mute", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("starts from the defaults when nothing was saved", async () => {
    const m = await loadStore();
    const s = m.useAudioStore.getState();
    expect(s.volumes).toEqual(m.DEFAULT_VOLUMES);
    expect(s.muted).toBe(false);
    expect(Object.keys(s.volumes).sort()).toEqual(["alerts", "ambience", "master", "music", "sfx", "ui"]);
  });

  it("persists every change and reads it back in the next session", async () => {
    let m = await loadStore();
    m.useAudioStore.getState().setVolume("ambience", 0.35);
    m.useAudioStore.getState().setVolume("alerts", 0.8);
    m.useAudioStore.getState().setMuted(true);
    expect(saved()).toMatchObject({ version: 1, muted: true, volumes: { ambience: 0.35, alerts: 0.8 } });
    m = await loadStore();
    expect(m.useAudioStore.getState().volumes).toMatchObject({ ambience: 0.35, alerts: 0.8 });
    expect(m.useAudioStore.getState().muted).toBe(true);
  });

  it("clamps volumes and ignores unknown buses", async () => {
    const m = await loadStore();
    const { setVolume } = m.useAudioStore.getState();
    setVolume("sfx", 4);
    expect(m.useAudioStore.getState().volumes.sfx).toBe(1);
    setVolume("sfx", -1);
    expect(m.useAudioStore.getState().volumes.sfx).toBe(0);
    setVolume("sfx", Number.NaN);
    expect(m.useAudioStore.getState().volumes.sfx).toBe(0);
    setVolume("kazoo" as never, 0.5);
    expect(Object.keys(m.useAudioStore.getState().volumes)).toHaveLength(6);
  });

  it("migrates the legacy keys once, without losing the player's preference", async () => {
    localStorage.setItem("incidentzero.audio_volume", "0.4");
    localStorage.setItem("incidentzero.audio_muted", "true");
    localStorage.setItem("incidentzero.music_volume", "0.7");
    const m = await loadStore();
    const s = m.useAudioStore.getState();
    // the old effects slider covered interface sounds, alarms and effects alike
    expect(s.volumes).toMatchObject({ sfx: 0.4, ui: 0.4, alerts: 0.4, music: 0.7, master: 1 });
    expect(s.muted).toBe(true);
    expect(saved()).toMatchObject({ muted: true, volumes: { sfx: 0.4, music: 0.7 } });
    // legacy keys stay where they were
    expect(localStorage.getItem("incidentzero.audio_volume")).toBe("0.4");
  });

  it("turns a legacy music-only mute into a silent music bus", async () => {
    localStorage.setItem("incidentzero.music_volume", "0.9");
    localStorage.setItem("incidentzero.music_muted", "true");
    const m = await loadStore();
    expect(m.useAudioStore.getState().volumes.music).toBe(0);
    expect(m.useAudioStore.getState().volumes.sfx).toBe(m.DEFAULT_VOLUMES.sfx);
  });

  it("prefers the saved mix over legacy keys, and recovers from a corrupt mix", async () => {
    localStorage.setItem("incidentzero.audio_volume", "0.2");
    localStorage.setItem("incidentzero.audio_mix", JSON.stringify({ version: 1, muted: false, volumes: { sfx: 0.6, music: 9 } }));
    let m = await loadStore();
    expect(m.useAudioStore.getState().volumes.sfx).toBe(0.6);
    expect(m.useAudioStore.getState().volumes.music).toBe(1);
    expect(m.useAudioStore.getState().volumes.ui).toBe(m.DEFAULT_VOLUMES.ui);

    localStorage.setItem("incidentzero.audio_mix", "{not json");
    m = await loadStore();
    // falls back to the legacy migration
    expect(m.useAudioStore.getState().volumes.sfx).toBe(0.2);
  });

  it("keeps working when storage throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const m = await loadStore();
    expect(m.useAudioStore.getState().volumes).toEqual(m.DEFAULT_VOLUMES);
    expect(() => m.useAudioStore.getState().setVolume("music", 0.1)).not.toThrow();
    expect(m.useAudioStore.getState().volumes.music).toBe(0.1);
  });

  it("resets the volumes without touching the mute", async () => {
    const m = await loadStore();
    m.useAudioStore.getState().setVolume("ui", 0.1);
    m.useAudioStore.getState().setMuted(true);
    m.useAudioStore.getState().resetVolumes();
    expect(m.useAudioStore.getState().volumes).toEqual(m.DEFAULT_VOLUMES);
    expect(m.useAudioStore.getState().muted).toBe(true);
  });
});
