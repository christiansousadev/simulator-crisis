// single source of truth for the office scene's world-space geometry (grid units, same space as
// isoMath.project): zone origins and sizes, rack/desk slots, walk blockers, floor bounds. the scene,
// roster/pathfinding, camera, lighting and minimap all import from here.
import { project } from "./isoMath";
import type { IncidentSeverity, Service } from "../../types/game";

export interface GridPoint {
  x: number;
  y: number;
}

export const SERVER_ROOM_ORIGIN: GridPoint = { x: 0.5, y: 0.5 };
export const ENGINEERING_ORIGIN: GridPoint = { x: 9.9, y: 0.5 };
export const BOARDROOM_ORIGIN: GridPoint = { x: 0.5, y: 9.0 };
export const BREAKROOM_ORIGIN: GridPoint = { x: 8.2, y: 9.0 };
export const RECEPTION_ORIGIN: GridPoint = { x: 17.0, y: 11.2 };

// EAST WING (2026-12 visual rebuild): the executive suite, the network operations / crisis centre and
// the cafe terrace sit beyond a glass partition at x = EAST_WING_X. Their fit-out grows with the company.
export const EAST_WING_X = 23.0;
export const EXECUTIVE_ORIGIN: GridPoint = { x: 23.5, y: 0.5 };
export const EXECUTIVE_SIZE = { width: 5.5, depth: 4.2 };
export const NOC_ORIGIN: GridPoint = { x: 23.5, y: 5.3 };
export const NOC_SIZE = { width: 5.5, depth: 4.6 };
export const CAFE_ORIGIN: GridPoint = { x: 23.5, y: 10.5 };
export const CAFE_SIZE = { width: 5.5, depth: 3.6 };

export const SERVER_ROOM_SIZE = { width: 7.4, depth: 3.6 };
export const ENGINEERING_SIZE = { width: 12.0, depth: 7.5 };
export const BOARDROOM_SIZE = { width: 7.0, depth: 4.5 };
export const BREAKROOM_SIZE = { width: 7.5, depth: 4.5 };
export const RECEPTION_MAT_ORIGIN = { x: RECEPTION_ORIGIN.x - 0.3, y: RECEPTION_ORIGIN.y - 0.3 };
export const RECEPTION_MAT_SIZE = { width: 2.6, depth: 2.4 };

// single continuous floor bounds, covering every zone plus generous walkway space
export const FLOOR = { minX: -0.5, minY: -0.5, maxX: 29.5, maxY: 14.5 };
// ~3.7 m: an open-plan ceiling. The old 2.8 (5 m) dwarfed every person on the floor.
export const WALL_HEIGHT = 2.1;

// the world is drawn on a 30 x 15 grid in the minimap (grid origin at FLOOR.minX / minY + 0.5)
export const MAP_GRID = { width: 30, depth: 15 };

// fixed zoom/pan anchor, roughly the visual centre of the whole floor plan
export const CAMERA_ORIGIN = project(14.5, 7, 0);

// ---- WORLD SCALE CONTRACT -------------------------------------------------------------------
// One horizontal grid tile is ~1.3 m; one z unit (Z_SCALE = 56 user units) is ~1.78 m. Every piece
// of furniture and every character is authored against these numbers so people, desks and racks
// read at believable relative sizes. See docs/art-direction/ART_DIRECTION.md.
export const METERS_PER_TILE = 1.3;
export const METERS_PER_Z = 1.78;
// an average adult (1.72 m): the character rig is authored for this height in user units
export const PERSON_HEIGHT_UNITS = 54;
export const DESK_TOP_Z = 0.42;
export const RACK_HEIGHT_Z = 1.25;
export const DOOR_HEIGHT_Z = 1.2;
export const COUNTER_TOP_Z = 0.52;
export const TABLE_TOP_Z = 0.42;
export const SOFA_SEAT_Z = 0.2;

// the vault's sliding glass door sits at this offset from the server room origin (ServerRoom.tsx)
export const SERVER_DOOR_OFFSET: GridPoint = { x: 3.4, y: 3.55 };
export const SERVER_ROOM_DOOR: GridPoint = {
  x: SERVER_ROOM_ORIGIN.x + SERVER_DOOR_OFFSET.x,
  y: SERVER_ROOM_ORIGIN.y + SERVER_DOOR_OFFSET.y,
};

// racks stand in one row; this mirrors ServerRoom's rackGridPosition (x = origin + 0.8 + i * spacing)
export const RACK_ORDER = ["srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"] as const;
export const RACK_SPACING = 1.3;
export const RACK_SIZE = 0.55;

export function rackOrigin(index: number): GridPoint {
  return { x: SERVER_ROOM_ORIGIN.x + 0.8 + index * RACK_SPACING, y: SERVER_ROOM_ORIGIN.y + 2.0 };
}

// engineering bay desks: two rows of assigned desks plus a third row of reserve desks. the slots are
// relative to ENGINEERING_ORIGIN, same numbers EngineeringFloor draws with
export const DESK_ORDER = ["srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"] as const;
// desks are grouped into benches (pods) instead of a uniform grid: a three-seat bench along the
// window, a two-seat pod beside the team huddle space and the three-seat reserve bench
export const DESK_SLOTS: GridPoint[] = [
  { x: 0.3, y: 0 },
  { x: 1.5, y: 0 },
  { x: 2.7, y: 0 },
  { x: 5.0, y: 2.6 },
  { x: 6.2, y: 2.6 },
];
export const RESERVE_SLOTS: GridPoint[] = [
  { x: 1.0, y: 5.1 },
  { x: 2.2, y: 5.1 },
  { x: 3.4, y: 5.1 },
];
// the open area of the engineering bay left free by the pods: team huddle (whiteboard, standing table)
export const HUDDLE_ORIGIN: GridPoint = { x: 10.1, y: 2.9 };
export const HUDDLE_SIZE = { width: 4.2, depth: 1.5 };

// the seated sprite's pelvis rests on the chair seat in front of the desk; the knees reach under the
// desk edge (y + 0.55) and the forearms rest on the keyboard at DESK_KEYBOARD_OFFSET
export const SEAT_OFFSET: GridPoint = { x: 0.5, y: 0.8 };
export const SEAT_Z = 0.25;
export const DESK_KEYBOARD_OFFSET: GridPoint = { x: 0.5, y: 0.45 };

export function deskOrigin(slot: GridPoint): GridPoint {
  return { x: ENGINEERING_ORIGIN.x + slot.x, y: ENGINEERING_ORIGIN.y + slot.y };
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  label: string;
}

function box(label: string, x: number, y: number, w: number, d: number): Rect {
  return { label, x0: x, y0: y, x1: x + w, y1: y + d };
}

// furniture footprints a walking sprite must never cross. used by the graph tests as a clearance
// check; chairs, sofas and armchairs are deliberately absent -- sprites sit on those
export function walkBlockers(): Rect[] {
  const rects: Rect[] = [];
  [...DESK_SLOTS, ...RESERVE_SLOTS].forEach((slot, i) => {
    const o = deskOrigin(slot);
    rects.push(box(`desk-${i}`, o.x, o.y, 1.0, 0.55));
    rects.push(box(`desk-return-${i}`, o.x + 0.82, o.y + 0.55, 0.32, 0.42));
  });
  RACK_ORDER.forEach((id, i) => {
    const o = rackOrigin(i);
    rects.push(box(`rack-${id}`, o.x, o.y, RACK_SIZE, RACK_SIZE));
  });
  const b = BREAKROOM_ORIGIN;
  rects.push(box("pingpong", b.x + 0.3, b.y + 0.3, 1.1, 0.6));
  rects.push(box("water-cooler", b.x + 1.7, b.y + 0.25, 0.24, 0.24));
  rects.push(box("kitchen-counter", b.x + 2.05, b.y + 0.2, 0.9, 0.3));
  rects.push(box("fridge", b.x + 2.75, b.y + 0.85, 0.42, 0.4));
  const r = RECEPTION_ORIGIN;
  rects.push(box("reception-desk", r.x, r.y, 1.5, 0.75));
  rects.push(box("logo-wall", r.x + 0.1, r.y - 0.38, 1.1, 0.07));
  rects.push(box("turnstile", r.x - 1.8, r.y + 0.35, 0.55, 0.28));
  rects.push(box("lobby-cooler", r.x + 1.9, r.y + 0.6, 0.24, 0.24));
  rects.push(box("lobby-armchair-a", r.x + 2.6, r.y + 0.4, 0.4, 0.4));
  rects.push(box("lobby-armchair-b", r.x + 2.6, r.y + 1.4, 0.4, 0.4));
  rects.push(box("lobby-table", r.x + 2.95, r.y + 0.85, 0.5, 0.4));
  rects.push(box("meeting-nook", 16.35, 9.4, 1.0, 0.6));
  // loose plants and bins scattered across the floor (IsometricOffice.tsx density props)
  for (const [px, py] of [
    [9.0, 5.0],
    [0.3, 4.4],
    [7.3, 9.4],
    [2.0, 6.5],
    [19.5, 6.5],
    [20.5, 3.5],
    [r.x - 0.6, r.y + 1.5],
    [r.x + 2.3, r.y + 1.9],
  ]) {
    rects.push(box("plant", px, py, 0.3, 0.3));
  }
  rects.push(box("bin", 5.6, 4.6, 0.2, 0.2));
  rects.push(box("bin", 17.0, 5.5, 0.2, 0.2));
  // glass divider between the server vault corridor and the engineering bay, minus its doorway
  rects.push({ label: "bay-glass-north", x0: 9.15, y0: 0.4, x1: 9.25, y1: 1.7 });
  rects.push({ label: "bay-glass-south", x0: 9.15, y0: 2.9, x1: 9.25, y1: 4.2 });
  // ---- 2026-12 furniture pass (environment art): data centre fit-out, huddle space, bay dressing ----
  const s = SERVER_ROOM_ORIGIN;
  rects.push(box("crac-west", s.x + 0.2, s.y + 0.1, 0.62, 0.5));
  rects.push(box("crac-east", s.x + 6.5, s.y + 0.1, 0.62, 0.5));
  rects.push(box("fire-suppression", s.x + 1.15, s.y + 0.25, 0.42, 0.3));
  [1, 3].forEach((slot) => rects.push(box(`in-row-cooler-${slot}`, rackOrigin(slot).x + 0.75, rackOrigin(slot).y, 0.35, 0.55)));
  rects.push(box("vault-monitor", s.x + 6.95, s.y + 2.7, 0.3, 0.2));
  const h = HUDDLE_ORIGIN;
  rects.push(box("huddle-whiteboard", h.x + 0.3, h.y, 1.1, 0.3));
  rects.push(box("huddle-table", h.x + 1.85, h.y + 0.5, 0.9, 0.5));
  rects.push(box("huddle-planning-wall", h.x + 3.05, h.y - 0.02, 1.05, 0.25));
  const e = ENGINEERING_ORIGIN;
  rects.push(box("bay-credenza", e.x + 0.9, e.y - 0.92, 4.95, 0.3));
  rects.push(box("pod-planter", e.x + 7.4, e.y + 2.65, 0.28, 0.55));
  rects.push(box("boardroom-table", BOARDROOM_ORIGIN.x + 0.55, BOARDROOM_ORIGIN.y + 0.62, 1.95, 0.62));
  rects.push(box("kitchen-run", b.x + 2.95, b.y + 0.16, 2.32, 0.38));
  rects.push(box("kitchen-fridge", b.x + 5.3, b.y + 0.15, 0.42, 0.4));
  rects.push(box("breakfast-bar", b.x + 2.92, b.y + 0.85, 1.31, 0.34));
  rects.push(box("lounge-bookshelf", b.x + 3.35, b.y + 1.55, 1.1, 0.26));
  rects.push(box("vending-machine", b.x + 4.7, b.y + 1.45, 0.4, 0.36));
  rects.push(box("lounge-low-table", b.x + 4.1, b.y + 2.55, 0.5, 0.4));
  rects.push(box("plant", b.x + 5.35, b.y + 3.4, 0.3, 0.3));
  rects.push(box("plant", r.x + 1.25, r.y - 0.45, 0.3, 0.3));
  // east wing: glass partition at EAST_WING_X minus its hallway doorway (y 7.85-8.95), the glass walls
  // between the three rooms minus their doors, and the furniture footprints of each room
  rects.push({ label: "east-partition-north", x0: EAST_WING_X - 0.05, y0: FLOOR.minY, x1: EAST_WING_X + 0.05, y1: 7.85 });
  rects.push({ label: "east-partition-south", x0: EAST_WING_X - 0.05, y0: 8.95, x1: EAST_WING_X + 0.05, y1: FLOOR.maxY });
  for (const wy of [NOC_ORIGIN.y - 0.3, CAFE_ORIGIN.y - 0.3]) {
    rects.push({ label: "east-glass", x0: EAST_WING_X, y0: wy - 0.03, x1: EAST_WING_X + 0.55, y1: wy + 0.07 });
    rects.push({ label: "east-glass", x0: EAST_WING_X + 1.45, y0: wy - 0.03, x1: FLOOR.maxX, y1: wy + 0.07 });
  }
  const ex = EXECUTIVE_ORIGIN;
  rects.push(box("exec-desk", ex.x + 2.1, ex.y + 0.75, 1.5, 0.68));
  rects.push(box("exec-credenza", ex.x + 1.8, FLOOR.minY + 0.08, 2.2, 0.3));
  rects.push(box("exec-library", EAST_WING_X + 0.06, ex.y + 0.1, 0.3, 3.0));
  rects.push(box("exec-low-table", ex.x + 3.65, ex.y + 3.25, 0.8, 0.42));
  rects.push(box("plant", EAST_WING_X + 0.1, ex.y + 3.3, 0.3, 0.3));
  rects.push(box("plant", ex.x + 5.0, ex.y + 1.2, 0.3, 0.3));
  const n = NOC_ORIGIN;
  rects.push(box("noc-video-wall", n.x + 1.0, n.y - 0.07, 4.0, 0.4));
  rects.push(box("noc-console", n.x + 1.9, n.y + 1.6, 2.4, 0.9));
  rects.push(box("noc-crisis-table", n.x + 4.3, n.y + 3.5, 0.95, 0.75));
  const c = CAFE_ORIGIN;
  rects.push(box("cafe-back-bar", c.x + 0.7, c.y - 0.22, 2.4, 0.22));
  rects.push(box("cafe-bar", c.x + 0.67, c.y + 0.17, 2.46, 0.48));
  rects.push(box("cafe-arcade", c.x + 3.75, c.y - 0.2, 0.42, 0.4));
  rects.push(box("cafe-game-table", c.x + 0.6, c.y + 2.2, 0.6, 0.6));
  rects.push(box("cafe-low-table", c.x + 3.45, c.y + 2.05, 0.5, 0.4));
  return rects;
}

// where the next placed infrastructure node lands: a shelf in front of the racks, four per row
// (mirrors the placement maths in IsometricOffice's handleServiceSelect)
export function infrastructureSlot(existingCount: number): GridPoint {
  return {
    x: SERVER_ROOM_ORIGIN.x + 0.5 + (existingCount % 4) * 1.0,
    y: SERVER_ROOM_ORIGIN.y + 3.3 + Math.floor(existingCount / 4) * 0.6,
  };
}

// engineering desk of a service (seat anchor), or null when the service has no slot
export function deskGridPosition(serviceId: string, serviceIds: string[]): { x: number; y: number } | null {
  const known: readonly string[] = DESK_ORDER;
  const ordered = [...DESK_ORDER.filter((id) => serviceIds.includes(id)), ...serviceIds.filter((id) => !known.includes(id))];
  const slot = DESK_SLOTS[ordered.indexOf(serviceId)];
  return slot ? { x: ENGINEERING_ORIGIN.x + slot.x + 0.4, y: ENGINEERING_ORIGIN.y + slot.y + 0.4 } : null;
}

const SEVERITY_RANK: Record<IncidentSeverity, number> = { P1_CRITICAL: 4, P2_HIGH: 3, P3_MEDIUM: 2, P4_LOW: 1 };

// WORST FAILING RACK: highest incident severity first, then a DOWN service over a degraded one.
// Returns null when nothing is failing, so the caller can fall back to the vault centre.
export function pickCrisisServiceId(
  services: ReadonlyArray<Pick<Service, "id" | "status">>,
  incidents: ReadonlyArray<{ service_id: string; severity: IncidentSeverity }>
): string | null {
  let best: { id: string; score: number } | null = null;
  for (const service of services) {
    let sev = -1;
    for (const incident of incidents) {
      if (incident.service_id === service.id) sev = Math.max(sev, SEVERITY_RANK[incident.severity] ?? 0);
    }
    const statusScore = service.status === "down" ? 2 : service.status === "degraded" ? 1 : 0;
    if (sev < 0 && statusScore === 0) continue;
    const score = (sev + 1) * 10 + statusScore;
    if (!best || score > best.score) best = { id: service.id, score };
  }
  return best?.id ?? null;
}

// ---- LIVING OFFICE (behaviour system, components/office/behaviour) -------------------------------
// Interaction points: where people stand, sit and meet, plus the corridor points that join the east
// wing to the waypoint graph. Pure data (absolute grid units); waypointGraph.ts turns them into
// nodes and edges, behaviour/spots.ts gives them meaning (zone, use, what they look at). Every point
// a person *stays* at is a leaf of the graph, off the corridors, so nobody walks through someone
// standing there (waypointGraph.test.ts checks clearance against walkBlockers and that rule).
export type IsoHeading = "ne" | "nw" | "se" | "sw";
export interface InteractionPoint {
  x: number;
  y: number;
  z?: number;
  seat?: boolean;
  heading?: IsoHeading;
}

// NOC operator chairs, mirroring NocRoom's arc (consoleCenter, rIn and the desk seat gap)
const NOC_CONSOLE_CENTER: GridPoint = { x: NOC_ORIGIN.x + 3.1, y: NOC_ORIGIN.y + 3.35 };
export const NOC_SEAT_ANGLES = [248, 270, 292] as const;
export const NOC_SEAT_RADIUS = 1.25 - (SEAT_OFFSET.y - 0.55);
function nocArcPoint(deg: number, r: number): GridPoint {
  const a = (deg * Math.PI) / 180;
  return { x: Math.round((NOC_CONSOLE_CENTER.x + Math.cos(a) * r) * 1000) / 1000, y: Math.round((NOC_CONSOLE_CENTER.y + Math.sin(a) * r) * 1000) / 1000 };
}
export const NOC_CONSOLE_GEOMETRY = { center: NOC_CONSOLE_CENTER, rIn: 1.25, rOut: 1.72, a0: 228, a1: 312 };

const BAR_STOOL_TOP_Z = COUNTER_TOP_Z - 0.12;
const CAFE_STOOL_Y = CAFE_ORIGIN.y + 0.2 + 0.42 + 0.28;

export const LIVING_POINTS = {
  // ---- corridors ----
  hallMid: { x: 18.6, y: 8.4 },
  eastHall: { x: 22.4, y: 8.4 },
  eastDoor: { x: EAST_WING_X, y: 8.4 },
  nocWest: { x: 23.7, y: 8.4 },
  wingNorth: { x: 24.0, y: 6.0 },
  execDoor: { x: 24.0, y: NOC_ORIGIN.y - 0.3 },
  execHub: { x: 24.3, y: 4.2 },
  wingSouth: { x: 24.0, y: 9.4 },
  cafeDoor: { x: 24.0, y: CAFE_ORIGIN.y - 0.3 },
  cafeHub: { x: 24.0, y: 11.75 },
  openMid: { x: 18.9, y: 5.0 },
  huddleWest: { x: 9.75, y: 3.5 },
  huddleGate: { x: 10.9, y: 4.9 },
  loungeGap: { x: 9.75, y: 9.55 },
  pingpongWestFront: { x: 8.3, y: 10.05 },
  // the breakroom sofa faces south: it is sat on from in front, reached around its east arm
  loungeEast: { x: 10.45, y: 10.3 },
  loungeSofaFront: { x: 9.8, y: 11.35 },
  loungeSofaFrontEast: { x: 10.45, y: 11.35 },
  lobbyMid: { x: 18.75, y: 13.45 },
  // ---- engineering bay: team huddle (whiteboard + standing table), the "war room" in a crisis ----
  huddleBoard: { x: 10.25, y: 3.45, heading: "sw" },
  huddleA: { x: 10.95, y: 3.95, heading: "nw" },
  huddleB: { x: 11.45, y: 4.3, heading: "nw" },
  huddleC: { x: 10.55, y: 4.45, heading: "ne" },
  // ---- open area east of the bay: a sofa and a window to take a call at ----
  eastSofaFront: { x: 19.22, y: 2.95 },
  eastSofaA: { x: 18.95, y: 2.28, z: SOFA_SEAT_Z, seat: true, heading: "sw" },
  eastSofaB: { x: 19.5, y: 2.28, z: SOFA_SEAT_Z, seat: true, heading: "sw" },
  openWindow: { x: 21.2, y: 1.2, heading: "ne" },
  // ---- breakroom ----
  loungeChat: { x: 10.75, y: 10.6, heading: "ne" },
  pingpongWest: { x: 8.3, y: 9.6, heading: "se" },
  pingpongEast: { x: 9.78, y: 9.62, heading: "nw" },
  // ---- vault: the monitoring panel a technician checks ----
  vaultPanel: { x: 7.15, y: 3.55, heading: "se" },
  // ---- reception lobby ----
  lobbyWait: { x: 19.0, y: 12.75, heading: "sw" },
  lobbyHost: { x: 18.4, y: 12.75, heading: "se" },
  // ---- executive suite ----
  execFloor: { x: 24.3, y: 3.3 },
  execNorth: { x: 24.2, y: 1.0 },
  execSouth: { x: 25.85, y: 4.35 },
  execWindow: { x: 25.3, y: 0.35, heading: "ne" },
  execTalkA: { x: 24.8, y: 1.9, heading: "sw" },
  execTalkB: { x: 25.2, y: 2.6, heading: "ne" },
  execHost: { x: 25.5, y: 3.7, heading: "se" },
  execGuest: { x: 26.2, y: 3.7, heading: "nw" },
  execSofaFront: { x: 27.0, y: 3.62 },
  execSofa: { x: 27.2, y: 3.18, z: SOFA_SEAT_Z, seat: true, heading: "sw" },
  // ---- network operations centre ----
  nocMid: { x: 25.0, y: 8.8 },
  nocAisle: { x: 26.6, y: 8.8 },
  nocEast: { x: 29.05, y: 8.4 },
  nocSouth: { x: 27.0, y: 9.95 },
  nocFront0: { ...nocArcPoint(NOC_SEAT_ANGLES[0], 0.7) },
  nocFront1: { ...nocArcPoint(NOC_SEAT_ANGLES[1], 0.7) },
  nocFront2: { ...nocArcPoint(NOC_SEAT_ANGLES[2], 0.7) },
  nocSeat0: { ...nocArcPoint(NOC_SEAT_ANGLES[0], NOC_SEAT_RADIUS), z: SEAT_Z, seat: true, heading: "ne" },
  nocSeat1: { ...nocArcPoint(NOC_SEAT_ANGLES[1], NOC_SEAT_RADIUS), z: SEAT_Z, seat: true, heading: "ne" },
  nocSeat2: { ...nocArcPoint(NOC_SEAT_ANGLES[2], NOC_SEAT_RADIUS), z: SEAT_Z, seat: true, heading: "ne" },
  nocWatchA: { x: 25.3, y: 8.3, heading: "ne" },
  nocWatchB: { x: 28.3, y: 7.9, heading: "ne" },
  nocTableA: { x: 27.95, y: 9.95, heading: "ne" },
  nocTableB: { x: 28.95, y: 9.3, heading: "nw" },
  nocTableC: { x: 27.35, y: 9.4, heading: "se" },
  // ---- cafe ----
  cafeStoolFront0: { x: CAFE_ORIGIN.x + 0.7 + 0.45, y: CAFE_STOOL_Y + 0.45 },
  cafeStoolFront1: { x: CAFE_ORIGIN.x + 0.7 + 0.95, y: CAFE_STOOL_Y + 0.45 },
  cafeStoolFront2: { x: CAFE_ORIGIN.x + 0.7 + 1.45, y: CAFE_STOOL_Y + 0.45 },
  cafeStoolFront3: { x: CAFE_ORIGIN.x + 0.7 + 1.95, y: CAFE_STOOL_Y + 0.45 },
  cafeStool0: { x: CAFE_ORIGIN.x + 0.7 + 0.45, y: CAFE_STOOL_Y, z: BAR_STOOL_TOP_Z, seat: true, heading: "ne" },
  cafeStool1: { x: CAFE_ORIGIN.x + 0.7 + 0.95, y: CAFE_STOOL_Y, z: BAR_STOOL_TOP_Z, seat: true, heading: "ne" },
  cafeStool2: { x: CAFE_ORIGIN.x + 0.7 + 1.45, y: CAFE_STOOL_Y, z: BAR_STOOL_TOP_Z, seat: true, heading: "ne" },
  cafeStool3: { x: CAFE_ORIGIN.x + 0.7 + 1.95, y: CAFE_STOOL_Y, z: BAR_STOOL_TOP_Z, seat: true, heading: "ne" },
  // the barista's station at the end of the bar (a static post: nobody walks there)
  cafeBarista: { x: CAFE_ORIGIN.x + 3.4, y: CAFE_ORIGIN.y + 0.05, heading: "nw" },
  cafeFloor: { x: 25.3, y: 12.42 },
  cafeSofaFrontA: { x: 26.7, y: 12.42 },
  cafeSofaFrontB: { x: 27.65, y: 12.42 },
  cafeSofaA: { x: CAFE_ORIGIN.x + 2.8 + 0.55, y: CAFE_ORIGIN.y + 1.2 + 0.28, z: SOFA_SEAT_Z, seat: true, heading: "sw" },
  cafeSofaB: { x: CAFE_ORIGIN.x + 2.8 + 1.15, y: CAFE_ORIGIN.y + 1.2 + 0.28, z: SOFA_SEAT_Z, seat: true, heading: "sw" },
  cafeSouth: { x: 25.8, y: 13.9 },
  cafeSouthEast: { x: 27.0, y: 14.05 },
  cafeBeanbagA: { x: CAFE_ORIGIN.x + 2.8 + 0.25, y: CAFE_ORIGIN.y + 1.2 + 1.65, z: 0.15, seat: true, heading: "se" },
  cafeBeanbagB: { x: CAFE_ORIGIN.x + 2.8 + 0.95, y: CAFE_ORIGIN.y + 1.2 + 1.85, z: 0.15, seat: true, heading: "nw" },
  cafeGameWestFront: { x: 23.65, y: 12.6 },
  cafeGameSouthFront: { x: 24.4, y: 13.95 },
  cafeGameWest: { x: CAFE_ORIGIN.x + 0.6 - 0.15, y: CAFE_ORIGIN.y + 2.2 + 0.3, z: 0.25, seat: true, heading: "se" },
  cafeGameSouth: { x: CAFE_ORIGIN.x + 0.6 + 0.3, y: CAFE_ORIGIN.y + 2.2 + 0.6 + 0.2, z: 0.25, seat: true, heading: "ne" },
} satisfies Record<string, InteractionPoint>;

export type LivingPointId = keyof typeof LIVING_POINTS;
