import { create } from "zustand";

// CAMERA PREFERENCES. Presentation only: they never touch the simulation.
//  * autoFocusP1 — glide to a new P1 when the player has left the camera alone for a while
//  * cinematicAllowed — the player authorised the optional cinematic tour button/shortcut
const KEY_AUTO_FOCUS = "incidentzero.camera_auto_focus";

function loadBool(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    if (v === "true") return true;
    if (v === "false") return false;
  } catch {
    // storage unavailable
  }
  return fallback;
}

function saveBool(key: string, value: boolean) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // not persisted, still applied for this session
  }
}

interface CameraPrefsState {
  autoFocusP1: boolean;
  setAutoFocusP1: (value: boolean) => void;
}

export const useCameraPrefsStore = create<CameraPrefsState>((set) => ({
  autoFocusP1: loadBool(KEY_AUTO_FOCUS, true),
  setAutoFocusP1: (value) => {
    saveBool(KEY_AUTO_FOCUS, value);
    set({ autoFocusP1: value });
  },
}));
