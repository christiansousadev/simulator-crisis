import { create } from "zustand";

// GRAPHICS QUALITY. A presentation-only preference: it never touches the simulation. "auto" measures
// the real frame time of the office scene (characters/animationClock.ts) and settles on a tier.
export type GraphicsQualityPref = "auto" | "low" | "medium" | "high" | "ultra";
export type GraphicsTier = Exclude<GraphicsQualityPref, "auto">;

export const GRAPHICS_QUALITY_OPTIONS: GraphicsQualityPref[] = ["auto", "low", "medium", "high", "ultra"];
const STORAGE_KEY = "incidentzero.graphics_quality";

export interface TierBudget {
  // character animation rate when the character is on screen and close / far / idle
  nearHz: number;
  farHz: number;
  // rate for people standing or sitting still (typing, talking, listening): their motion is small,
  // so they update less often than walkers, who always get nearHz / farHz
  idleHz: number;
  // most ambient (non-staff) people on the floor at once (visitors, café, executives, operators)
  ambientPeople: number;
  // most full character updates in one frame; the latest-due go first, the others slide their
  // root and catch up next frame (bounds JS, style and repaint work per frame under load)
  updatesPerFrame: number;
  // draw faces, hands and clothing details below this on-screen character height (px) only above it
  detailMinPx: number;
  // ambient extras: city traffic, weather particles, floor light pools
  ambientTraffic: boolean;
  weather: boolean;
  softShadows: boolean;
  maxParticles: number;
}

export const TIER_BUDGETS: Record<GraphicsTier, TierBudget> = {
  low: { nearHz: 30, farHz: 12, idleHz: 12, ambientPeople: 3, updatesPerFrame: 5, detailMinPx: 70, ambientTraffic: false, weather: false, softShadows: false, maxParticles: 12 },
  medium: { nearHz: 60, farHz: 24, idleHz: 20, ambientPeople: 5, updatesPerFrame: 8, detailMinPx: 48, ambientTraffic: true, weather: false, softShadows: true, maxParticles: 24 },
  high: { nearHz: 60, farHz: 30, idleHz: 24, ambientPeople: 8, updatesPerFrame: 12, detailMinPx: 34, ambientTraffic: true, weather: true, softShadows: true, maxParticles: 48 },
  ultra: { nearHz: 120, farHz: 60, idleHz: 60, ambientPeople: 8, updatesPerFrame: 64, detailMinPx: 0, ambientTraffic: true, weather: true, softShadows: true, maxParticles: 96 },
};

function loadPref(): GraphicsQualityPref {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && (GRAPHICS_QUALITY_OPTIONS as string[]).includes(stored)) return stored as GraphicsQualityPref;
  } catch {
    // storage unavailable: fall back to auto
  }
  return "auto";
}

interface GraphicsState {
  pref: GraphicsQualityPref;
  // the tier "auto" settled on (or the explicit pref)
  tier: GraphicsTier;
  setPref: (pref: GraphicsQualityPref) => void;
  // called by the frame-time governor while pref === "auto"
  setAutoTier: (tier: GraphicsTier) => void;
}

const initialPref = loadPref();

export const useGraphicsStore = create<GraphicsState>((set, get) => ({
  pref: initialPref,
  tier: initialPref === "auto" ? "high" : initialPref,
  setPref: (pref) => {
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // not persisted, still applied for this session
    }
    set({ pref, tier: pref === "auto" ? get().tier : pref });
  },
  setAutoTier: (tier) => {
    if (get().pref !== "auto" || get().tier === tier) return;
    set({ tier });
  },
}));

export function currentTierBudget(): TierBudget {
  return TIER_BUDGETS[useGraphicsStore.getState().tier];
}
