import { describe, expect, it } from "vitest";
import { cameraCenteredOn, VIEW_CENTER, VIEWBOX } from "../components/office/cameraMath";
import { CAMERA_ORIGIN } from "../components/office/officeGeometry";
import { computeSpatial, distanceGain, gridToWorld, SPATIAL, zoomGain } from "./audioSpatial";

const LIMITS = { min: 0.75, max: 3.6 };
// a viewport exactly the size of the viewBox: one user unit = one pixel at scale 1
const VIEW = { width: VIEWBOX.w, height: VIEWBOX.h };
const HALF_W = VIEWBOX.w / 2;

function snap(scale: number, focus = VIEW_CENTER) {
  return { camera: cameraCenteredOn(focus, scale, CAMERA_ORIGIN), view: VIEW };
}

describe("spatial audio math", () => {
  it("plays a sound at the view centre dead ahead, at the zoom level's gain", () => {
    const s = computeSpatial(VIEW_CENTER, snap(1), CAMERA_ORIGIN, LIMITS);
    expect(s.pan).toBeCloseTo(0, 6);
    expect(s.distance).toBeCloseTo(0, 6);
    expect(s.gain).toBeCloseTo(zoomGain(1, LIMITS), 6);
  });

  it("pans left and right symmetrically, never fully into one ear", () => {
    const right = computeSpatial({ x: VIEW_CENTER.x + HALF_W / 2, y: VIEW_CENTER.y }, snap(1), CAMERA_ORIGIN, LIMITS);
    const left = computeSpatial({ x: VIEW_CENTER.x - HALF_W / 2, y: VIEW_CENTER.y }, snap(1), CAMERA_ORIGIN, LIMITS);
    expect(right.pan).toBeGreaterThan(0);
    expect(left.pan).toBeCloseTo(-right.pan, 6);
    expect(right.pan).toBeCloseTo(0.5 * SPATIAL.maxPan, 6);
    const edge = computeSpatial({ x: VIEW_CENTER.x + HALF_W * 3, y: VIEW_CENTER.y }, snap(1), CAMERA_ORIGIN, LIMITS);
    expect(edge.pan).toBeCloseTo(SPATIAL.maxPan, 6);
  });

  it("gets quieter with distance from the camera centre and is culled far off screen", () => {
    const at = (dx: number) => computeSpatial({ x: VIEW_CENTER.x + dx * HALF_W, y: VIEW_CENTER.y }, snap(1), CAMERA_ORIGIN, LIMITS).gain;
    const near = at(0.1);
    const mid = at(0.8);
    const edge = at(1.2);
    const far = at(2);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(edge);
    expect(edge).toBeGreaterThan(far);
    expect(at(3)).toBe(0);
    expect(distanceGain(SPATIAL.cullDistance)).toBe(0);
    // continuous towards the cull distance (no audible pop)
    expect(distanceGain(SPATIAL.cullDistance - 0.01)).toBeLessThan(0.01);
  });

  it("is louder zoomed in than zoomed out for a sound under the camera", () => {
    const world = gridToWorld(12, 5);
    const close = computeSpatial(world, snap(3.6, world), CAMERA_ORIGIN, LIMITS);
    const wide = computeSpatial(world, snap(0.75, world), CAMERA_ORIGIN, LIMITS);
    expect(close.distance).toBeCloseTo(0, 6);
    expect(wide.distance).toBeCloseTo(0, 6);
    expect(close.gain).toBeCloseTo(1, 6);
    expect(wide.gain).toBeCloseTo(SPATIAL.zoomFloor, 6);
  });

  it("zooming in pushes an off-centre sound further out (and quieter relative to the centre)", () => {
    const focus = gridToWorld(12, 5);
    const beside = { x: focus.x + 200, y: focus.y };
    const wide = computeSpatial(beside, snap(1, focus), CAMERA_ORIGIN, LIMITS);
    const close = computeSpatial(beside, snap(3, focus), CAMERA_ORIGIN, LIMITS);
    expect(close.distance).toBeGreaterThan(wide.distance);
    expect(close.pan).toBeGreaterThan(wide.pan);
  });

  it("falls back to a centred sound before the view is measured, and rejects bad input", () => {
    const unmeasured = computeSpatial(VIEW_CENTER, { camera: { scale: 1, x: 0, y: 0 }, view: { width: 0, height: 0 } }, CAMERA_ORIGIN, LIMITS);
    expect(unmeasured).toEqual({ pan: 0, gain: zoomGain(1, LIMITS), distance: 0 });
    expect(computeSpatial({ x: Number.NaN, y: 0 }, snap(1), CAMERA_ORIGIN, LIMITS).gain).toBe(0);
  });
});
