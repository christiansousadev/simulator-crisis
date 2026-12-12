import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Quality = "auto" | "eco" | "full";
interface Display {
  quality: Quality;
  shake: boolean;
  effects: boolean;
  largeText: boolean;
}

export const useDisplay = create<Display>()(persist<Display>(
  () => ({ quality: "auto", shake: true, effects: true, largeText: false }),
  { name: "incidentzero.display" }
));

export function effectiveQuality(quality: Quality, cores: number): Exclude<Quality, "auto"> {
  return quality === "auto" ? (cores > 0 && cores <= 4 ? "eco" : "full") : quality;
}
