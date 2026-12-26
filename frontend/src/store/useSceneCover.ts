import { useEffect } from "react";
import { create } from "zustand";

// HOW MANY OPAQUE FULL-SCREEN MENUS ARE HIDING THE OFFICE. While at least one is up the office stops
// painting, its CSS loops pause and its people leave the shared animation clock, so the only live
// scene is the one the player can see.
interface SceneCoverState {
  covers: number;
  add: () => void;
  remove: () => void;
}

export const useSceneCover = create<SceneCoverState>((set) => ({
  covers: 0,
  add: () => set((s) => ({ covers: s.covers + 1 })),
  remove: () => set((s) => ({ covers: Math.max(0, s.covers - 1) })),
}));

export function useCoversOffice(active: boolean, delayMs = 0): void {
  useEffect(() => {
    if (!active) return;
    let covered = false;
    const cover = () => { covered = true; useSceneCover.getState().add(); };
    // the office stays alive under the opening transition, then rests
    const timer = delayMs > 0 ? setTimeout(cover, delayMs) : null;
    if (!timer) cover();
    return () => {
      if (timer) clearTimeout(timer);
      if (covered) useSceneCover.getState().remove();
    };
  }, [active, delayMs]);
}
