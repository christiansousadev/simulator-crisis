import { expect, it } from "vitest";
import { median, medianSorted } from "./median.mjs";

it("averages the central pair for even frame and run counts", () => {
  expect(medianSorted([10, 12, 20, 40])).toBe(16);
  // The alternating Help Desk runs from the December 23 menu comparison.
  expect(median([35.8, 34.3])).toBeCloseTo(35.05);
  expect(median([35.8, 34.3, 29.3, 31.6])).toBeCloseTo(32.95);
  expect(median([32.6, 31.2, 34.7, 33.2])).toBeCloseTo(32.90);
});

it("retains zero, ignores missing metrics, and leaves source samples in run order", () => {
  const runs = [30, 0, 15, null, undefined, NaN, Infinity];
  expect(median(runs)).toBe(15);
  expect(runs.slice(0, 3)).toEqual([30, 0, 15]);
  expect(median([0])).toBe(0);
  expect(median([null, undefined])).toBeNull();
  expect(medianSorted([])).toBeNull();
});
