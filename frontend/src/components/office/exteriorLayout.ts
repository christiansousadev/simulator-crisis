import { project, TILE_HEIGHT, TILE_WIDTH } from "./isoMath";
import { FLOOR } from "./officeGeometry";

// LAYOUT OF THE CITY BLOCK AROUND THE BUILDING (grid units, world space). Pure data shared by the
// exterior art (ExteriorGrounds), the street layer and the traffic simulation (streetTraffic).

export const PLAZA_Z = -0.14;
export const ROAD_Z = -0.22;
export const NEAR_Y = FLOOR.maxY;
export const NEAR_X = FLOOR.maxX;
const RING = 2.5;
const PARKING_LANE = 1.7;
export const LANE = 2.0;
export const WALK = 1.8;

export const EXTERIOR = {
  // near (south) street, running along x in front of the +y edge
  southCurb: NEAR_Y + RING,
  southLaneA: NEAR_Y + RING + PARKING_LANE,
  southLaneB: NEAR_Y + RING + PARKING_LANE + LANE,
  southFarCurb: NEAR_Y + RING + PARKING_LANE + 2 * LANE,
  // near (east) street, running along y in front of the +x edge
  eastCurb: NEAR_X + RING,
  eastLaneA: NEAR_X + RING + PARKING_LANE,
  eastLaneB: NEAR_X + RING + PARKING_LANE + LANE,
  eastFarCurb: NEAR_X + RING + PARKING_LANE + 2 * LANE,
  // back plaza edges and the parking court behind the north wall
  westPlaza: FLOOR.minX - RING,
  northPlaza: FLOOR.minY - RING,
  lotNear: FLOOR.minY - RING - 1.5,
  lotFar: FLOOR.minY - RING - 7.5,
  // drawn extent
  minX: -16,
  minY: -16,
  maxX: 62,
  maxY: 48,
} as const;

export const ENTRANCE_X = 17.4;
// the entrance zebra across the south street (5 bars, 0.42 apart)
export const ENTRANCE_ZEBRA: [number, number] = [ENTRANCE_X, ENTRANCE_X + 4 * 0.42 + 0.24];

// the ground fades out with the distance BEHIND the building (beyond the back walls, and toward the far
// ends of the two streets): opaque up to FADE.start tiles past the back edges, transparent from FADE.end.
export const FADE = { start: 3.5, end: 11 } as const;

export function fadeAlpha(x: number, y: number): number {
  const m = Math.min(x - FLOOR.minX, y - FLOOR.minY);
  return Math.min(1, Math.max(0, (m + FADE.end) / (FADE.end - FADE.start)));
}

// SCREEN OVERLAP CHECK used by the tests: a point is over the office floor when its projection falls
// inside the floor plate's screen diamond
export function overFloor(x: number, y: number, z: number): boolean {
  const p = project(x, y, z);
  const gx = (p.x / (TILE_WIDTH / 2) + p.y / (TILE_HEIGHT / 2)) / 2;
  const gy = (p.y / (TILE_HEIGHT / 2) - p.x / (TILE_WIDTH / 2)) / 2;
  return gx > FLOOR.minX && gx < FLOOR.maxX && gy > FLOOR.minY && gy < FLOOR.maxY;
}
