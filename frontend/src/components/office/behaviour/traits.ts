// VISUAL-ONLY PERSONALITY. Derived from the person's id (stable for life) and nudged by live telemetry
// (stamina, stress, level). These numbers only choose what a person is *seen* doing; they are never
// sent anywhere, never read by the store, the economy or the simulation, and carry no hidden bonus.
import { hashString } from "./random";

export type BreakPreference = "coffee" | "cafe" | "sofa" | "window" | "pingpong";

export interface Traits {
  // likes company: chats, standups, helping (0..1)
  sociability: number;
  // keeps to a rhythm: longer focused stints, fewer detours (0..1)
  organisation: number;
  // waits longer for a colleague before giving up on a meeting (0..1)
  patience: number;
  // pace and appetite for ping-pong (0..1)
  energy: number;
  // stays at the desk (0..1)
  focus: number;
  // how fast they react to an alarm (1 = instantly) (0..1)
  stressReaction: number;
  breakPreference: BreakPreference;
  // walking pace multiplier (0.9..1.1)
  walkSpeed: number;
}

export interface TraitTelemetry {
  stamina?: number;
  stress?: number;
  level?: number;
}

const PREFS: readonly BreakPreference[] = ["coffee", "cafe", "sofa", "window", "pingpong"];

const unit = (seed: number, shift: number) => ((seed >>> shift) & 0xff) / 255;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function deriveTraits(id: string, telemetry: TraitTelemetry = {}): Traits {
  const a = hashString(id);
  const b = hashString(`${id}#traits`);
  const stamina = telemetry.stamina ?? 80;
  const stress = telemetry.stress ?? 20;
  const level = telemetry.level ?? 1;
  return {
    sociability: unit(a, 0),
    organisation: unit(a, 8),
    patience: unit(a, 16),
    // a drained person moves and plays less
    energy: clamp01(unit(a, 24) * 0.6 + (stamina / 100) * 0.4),
    // seniority reads as focus
    focus: clamp01(unit(b, 0) * 0.75 + Math.min(level, 10) * 0.025),
    // a stressed person jumps sooner
    stressReaction: clamp01(unit(b, 8) * 0.7 + (stress / 100) * 0.3),
    breakPreference: PREFS[(b >>> 16) % PREFS.length],
    walkSpeed: 0.9 + unit(b, 24) * 0.2,
  };
}
