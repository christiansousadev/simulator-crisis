import { vi } from "vitest";
import { __stepClockForTests } from "../components/office/characters/animationClock";

// fake timers for scenes with animated characters: the animator reads performance.now(), so it is
// faked together with the timers and rAF
export const FAKE_TIMERS_WITH_CLOCK = {
  toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"],
} as Parameters<typeof vi.useFakeTimers>[0];

// advance timers AND the shared character animation clock, frame by frame (call inside act)
export function advanceWorld(ms: number, frameMs = 16): void {
  for (let t = 0; t < ms; t += frameMs) {
    const step = Math.min(frameMs, ms - t);
    vi.advanceTimersByTime(step);
    __stepClockForTests(step);
  }
}
