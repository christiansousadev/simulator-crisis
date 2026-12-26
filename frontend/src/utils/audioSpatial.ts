// basic 2d spatialisation for world sounds: a stereo pan and a gain derived from where the sound sits
// on screen relative to the camera centre, and from how far the camera is zoomed in. Pure math plus
// one read of the live camera snapshot; nothing here touches Web Audio.
//
// World points are svg user space before the camera (what isoMath.project returns for a grid point).

import { getCameraSnapshot, type CameraSnapshot } from "../components/office/cameraBus";
import { getScaleLimits, worldToViewportPx } from "../components/office/cameraMath";
import { project, type Point } from "../components/office/isoMath";
import { CAMERA_ORIGIN } from "../components/office/officeGeometry";

export interface SpatialParams {
  // -1 (left) .. 1 (right)
  pan: number;
  // 0 .. 1 linear gain (distance x zoom)
  gain: number;
  // distance from the view centre in half-screens (1 = the screen edge along that axis)
  distance: number;
}

export const SPATIAL = {
  // never pan hard into one ear: the office is in front of the player, not beside them
  maxPan: 0.85,
  // inside this radius (half-screens) a sound plays at full level
  nearRadius: 0.3,
  rolloff: 1.4,
  // beyond fadeStart the level fades smoothly to nothing at cullDistance (well off screen)
  fadeStart: 1.7,
  cullDistance: 2.4,
  // vertical offsets count a little less than horizontal ones (wide screens, iso perspective)
  verticalWeight: 0.8,
  // level at the most zoomed-out framing; the closest framing plays at 1
  zoomFloor: 0.5,
  // below this the sound is not worth a voice
  minAudible: 0.02,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// 1 FOR THE CLOSEST ALLOWED FRAMING, SPATIAL.zoomFloor FOR THE WIDEST
export function zoomGain(scale: number, limits: { min: number; max: number }): number {
  const span = limits.max - limits.min;
  const t = span > 0 ? clamp((scale - limits.min) / span, 0, 1) : 1;
  return SPATIAL.zoomFloor + (1 - SPATIAL.zoomFloor) * t;
}

// distance attenuation for a distance in half-screens
export function distanceGain(distance: number): number {
  if (distance >= SPATIAL.cullDistance) return 0;
  const over = Math.max(0, distance - SPATIAL.nearRadius);
  const rolled = 1 / (1 + SPATIAL.rolloff * over * over);
  return rolled * (1 - smoothstep(SPATIAL.fadeStart, SPATIAL.cullDistance, distance));
}

// PAN + GAIN FOR A WORLD POINT UNDER A CAMERA SNAPSHOT. Before the view is measured (width 0) the
// sound plays centred at the zoom level's gain.
export function computeSpatial(
  world: Point,
  snapshot: CameraSnapshot,
  origin: Point = CAMERA_ORIGIN,
  limits: { min: number; max: number } = getScaleLimits(),
): SpatialParams {
  const { camera, view } = snapshot;
  const zoom = zoomGain(camera.scale, limits);
  if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return { pan: 0, gain: 0, distance: Infinity };
  if (view.width <= 0 || view.height <= 0) return { pan: 0, gain: zoom, distance: 0 };
  const px = worldToViewportPx(camera, world, view, origin);
  const nx = (px.x - view.width / 2) / (view.width / 2);
  const ny = (px.y - view.height / 2) / (view.height / 2);
  const distance = Math.hypot(nx, ny * SPATIAL.verticalWeight);
  return {
    pan: clamp(nx, -1, 1) * SPATIAL.maxPan,
    gain: distanceGain(distance) * zoom,
    distance,
  };
}

// THE SAME, AGAINST THE LIVE CAMERA
export function spatialFor(world: Point): SpatialParams {
  return computeSpatial(world, getCameraSnapshot());
}

// GRID (TILE) COORDINATES -> WORLD POINT, FOR CALLERS THAT THINK IN TILES
export function gridToWorld(gridX: number, gridY: number): Point {
  return project(gridX, gridY, 0);
}
