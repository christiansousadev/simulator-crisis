// PURE HELPERS FOR THE OfficeWorker RIG: gait timing, per-sprite variation and one-shot cue replay.
// No React or frame timers here. The same ground sample drives the root and both contacts.

import type { Gesture } from "./characters/animator";
import type { Heading } from "./waypointGraph";

export type Gait = "still" | "walk" | "run";
export type PanicVariant = "head" | "flail" | "shiver";
// the gesture vocabulary now lives with the character animator
export type IdleGesture = Gesture;

// above this pace the gait switches from walking to running (walk is 1.5 tiles/s, run 3.2)
export const RUN_THRESHOLD_TILES_PER_S = 2.4;
const WALK_STRIDE_TILES = 0.7;
const RUN_STRIDE_TILES = 0.92;
const MIN_STEP_S = 0.16;
const MAX_STEP_S = 0.85;

export interface GaitTiming {
  gait: Exclude<Gait, "still">;
  // nominal seconds per left-to-left stride, also exposed for effects
  stepS: number;
}

// Pick a gait once per leg of a path, not per frame during acceleration.
export function gaitFor(distanceTiles: number, durationMs: number): GaitTiming {
  const speed = durationMs > 0 ? distanceTiles / (durationMs / 1000) : 0;
  if (speed <= 0) return { gait: "walk", stepS: 0.33 };
  const running = speed > RUN_THRESHOLD_TILES_PER_S;
  const stride = running ? RUN_STRIDE_TILES : WALK_STRIDE_TILES;
  const stepS = Math.min(MAX_STEP_S, Math.max(MIN_STEP_S, stride / speed));
  return { gait: running ? "run" : "walk", stepS: Math.round(stepS * 1000) / 1000 };
}

export function strideLength(gait: "walk" | "run"): number {
  return gait === "run" ? RUN_STRIDE_TILES : WALK_STRIDE_TILES;
}

// Integrate a velocity ramp at each end of the path. Intermediate edges keep their pace.
// The short acceleration/braking portions do not make the middle of a long walk a sprint.
export function travelProgress(t: number, easing: "linear" | "ease-in" | "ease-out" | "ease-in-out"): number {
  if (t <= 0 || t >= 1 || easing === "linear") return Math.max(0, Math.min(t, 1));
  const rampIn = easing === "ease-out" ? 0 : 0.19;
  const rampOut = easing === "ease-in" ? 0 : 0.23;
  const area = 1 - (rampIn + rampOut) / 2;
  if (t < rampIn) return t * t / (2 * rampIn * area);
  if (1 - t < rampOut) return 1 - (1 - t) ** 2 / (2 * rampOut * area);
  return (t - 0.5 * rampIn) / area;
}

// A walk spends slightly more than half a cycle in stance (double support).
// A runner spends less, so there is a short flight between the two contacts.
// While in stance d(along)/d(distance) = -1, even on an accelerating diagonal.
export function footAt(phase: number, gait: "walk" | "run") {
  const u = phase - Math.floor(phase);
  const running = gait === "run";
  const support = running ? 0.36 : 0.55;
  const swing = Math.max(0, (u - support) / (1 - support));
  const recovery = swing * swing * (3 - 2 * swing);
  const lift = Math.sin(Math.PI * swing) ** 2;
  return {
    along: strideLength(gait) * (support * 0.5 - u + recovery),
    height: (running ? 4.2 : 2.35) * lift,
    toe: Math.sin(2 * Math.PI * swing) * (running ? 26 : 15),
    support: u <= support,
  };
}

// STABLE SMALL HASH OF A STRING (FNV-1a), FOR PER-SPRITE VARIATION THAT SURVIVES RE-RENDERS
export function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PANIC_VARIANTS: PanicVariant[] = ["head", "flail", "shiver"];

export function panicVariantFor(seed: number): PanicVariant {
  return PANIC_VARIANTS[seed % PANIC_VARIANTS.length];
}

// breathing phase offset so a room full of sprites never breathes in unison (negative = already running)
export function breathPhase(seed: number): string {
  return `-${((seed % 3000) / 1000).toFixed(2)}s`;
}

// breathing cycle length by mood: tired sprites breathe slowly, recovering ones a little slower too
export function breathCycle(mood: string): string {
  if (mood === "tired") return "4.5s";
  if (mood === "recovering") return "3.6s";
  return "3s";
}

// DELAY OF THE STARTLE REACTION: THE ALERT SWEEPS THE FLOOR FROM BACK TO FRONT IN A 0-300MS WAVE
export function startleWaveMs(x: number, y: number): number {
  const depth = x + y;
  return Math.max(0, Math.min(300, Math.round(((depth % 12) / 12) * 300)));
}

// HEADING OF A FREE (NON-ROSTER) SPRITE FROM ITS LAST MOVE, IN GRID UNITS
export function headingFromDelta(dx: number, dy: number, previous: Heading): Heading {
  const depth = dx + dy;
  const screenX = dx - dy;
  const ns = Math.abs(depth) < 1e-6 ? previous[0] : depth < 0 ? "n" : "s";
  const ew = Math.abs(screenX) < 1e-6 ? previous[1] : screenX < 0 ? "w" : "e";
  return `${ns}${ew}` as Heading;
}

// RESTART A ONE-SHOT CSS ANIMATION CLASS ON AN ELEMENT (remove, force a style flush, re-add), so a
// second trigger replays it instead of being swallowed by an unchanged class list. Any other cue
// class still running is dropped: one cue at a time per element.
export function replayClass(el: Element | null, cls: string, family: readonly string[] = []): void {
  if (!el) return;
  for (const other of family) el.classList.remove(other);
  el.classList.remove(cls);
  // reading layout flushes styles so re-adding the class starts a fresh animation
  void (el as HTMLElement).getBoundingClientRect?.();
  el.classList.add(cls);
}

export const CUE_CLASSES = ["ol-cue-start", "ol-cue-settle", "ol-cue-sit", "ol-cue-stand", "ol-cue-startle", "ol-press"] as const;
