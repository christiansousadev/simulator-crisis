import { create } from "zustand";

// AUDIO MIX PREFERENCES. Six independent volumes (one per audio bus) plus a master mute, persisted in
// localStorage under one JSON key. The audio engine subscribes to this store and ramps its GainNode
// buses whenever a value changes; the settings dialog and the title-screen mute chip write to it.
//
// Older builds stored four loose keys (effects volume, mute, music volume, music mute). They are
// migrated once, on the first load that finds no mix yet, so a player never loses a saved preference.

export const AUDIO_BUSES = ["master", "music", "ambience", "ui", "alerts", "sfx"] as const;
export type AudioBusId = (typeof AUDIO_BUSES)[number];
export type AudioVolumes = Record<AudioBusId, number>;

export const AUDIO_MIX_STORAGE_KEY = "incidentzero.audio_mix";
export const LEGACY_AUDIO_KEYS = {
  effectsVolume: "incidentzero.audio_volume",
  muted: "incidentzero.audio_muted",
  musicVolume: "incidentzero.music_volume",
  musicMuted: "incidentzero.music_muted",
} as const;

export const DEFAULT_VOLUMES: AudioVolumes = {
  master: 1,
  music: 0.5,
  ambience: 0.6,
  ui: 0.8,
  alerts: 1,
  sfx: 0.9,
};

const MIX_VERSION = 1;

export interface AudioMix {
  volumes: AudioVolumes;
  muted: boolean;
}

export function clampVolume(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number.parseFloat(value) : Number.NaN;
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode / blocked storage: the mix still applies for this session
  }
}

function parseMix(raw: string | null): AudioMix | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { volumes?: Partial<Record<AudioBusId, unknown>>; muted?: unknown };
    if (!data || typeof data !== "object" || !data.volumes || typeof data.volumes !== "object") return null;
    const volumes = { ...DEFAULT_VOLUMES };
    for (const bus of AUDIO_BUSES) volumes[bus] = clampVolume(data.volumes[bus], DEFAULT_VOLUMES[bus]);
    return { volumes, muted: data.muted === true };
  } catch {
    return null;
  }
}

// THE PRE-MIX SETTINGS, IF ANY: the old "sound effects" slider drove every effect (interface, alarms
// and world sounds alike), so it seeds those three buses; a music-only mute becomes a silent music bus
export function migrateLegacyMix(): AudioMix | null {
  const effects = readKey(LEGACY_AUDIO_KEYS.effectsVolume);
  const muted = readKey(LEGACY_AUDIO_KEYS.muted);
  const music = readKey(LEGACY_AUDIO_KEYS.musicVolume);
  const musicMuted = readKey(LEGACY_AUDIO_KEYS.musicMuted);
  if (effects === null && muted === null && music === null && musicMuted === null) return null;
  const volumes = { ...DEFAULT_VOLUMES };
  if (effects !== null) {
    const v = clampVolume(effects, DEFAULT_VOLUMES.sfx);
    volumes.sfx = v;
    volumes.ui = v;
    volumes.alerts = v;
  }
  if (music !== null) volumes.music = clampVolume(music, DEFAULT_VOLUMES.music);
  if (musicMuted === "true") volumes.music = 0;
  return { volumes, muted: muted === "true" };
}

export function saveAudioMix(mix: AudioMix) {
  writeKey(AUDIO_MIX_STORAGE_KEY, JSON.stringify({ version: MIX_VERSION, volumes: mix.volumes, muted: mix.muted }));
  // the legacy mute flag is mirrored so anything still reading it (older tooling, e2e fixtures) agrees
  writeKey(LEGACY_AUDIO_KEYS.muted, String(mix.muted));
}

// THE SAVED MIX, MIGRATING THE LEGACY KEYS ON FIRST LOAD (AND PERSISTING THE RESULT), ELSE DEFAULTS
export function loadAudioMix(): AudioMix {
  const saved = parseMix(readKey(AUDIO_MIX_STORAGE_KEY));
  if (saved) return saved;
  const migrated = migrateLegacyMix();
  if (migrated) {
    saveAudioMix(migrated);
    return migrated;
  }
  return { volumes: { ...DEFAULT_VOLUMES }, muted: false };
}

interface AudioState extends AudioMix {
  setVolume: (bus: AudioBusId, value: number) => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
  resetVolumes: () => void;
}

const initial = loadAudioMix();

export const useAudioStore = create<AudioState>((set, get) => {
  const commit = (next: AudioMix) => {
    saveAudioMix(next);
    set(next);
  };
  return {
    volumes: initial.volumes,
    muted: initial.muted,
    setVolume: (bus, value) => {
      if (!(AUDIO_BUSES as readonly string[]).includes(bus)) return;
      const v = clampVolume(value, get().volumes[bus]);
      if (v === get().volumes[bus]) return;
      commit({ volumes: { ...get().volumes, [bus]: v }, muted: get().muted });
    },
    setMuted: (muted) => {
      if (muted === get().muted) return;
      commit({ volumes: get().volumes, muted });
    },
    toggleMuted: () => commit({ volumes: get().volumes, muted: !get().muted }),
    resetVolumes: () => commit({ volumes: { ...DEFAULT_VOLUMES }, muted: get().muted }),
  };
});
