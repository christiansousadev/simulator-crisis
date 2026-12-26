import { ENTRANCE_X, ENTRANCE_ZEBRA, EXTERIOR, LANE, ROAD_Z, overFloor } from "./exteriorLayout";
import { MODEL_WEIGHTS, PAINTS, vehicleHeight, vehicleLength, vehicleSpeedRange, vehicleWidth, type VehicleModel } from "./vehicleModels";

// THE STREET'S LIFE, AS A SMALL DETERMINISTIC SIMULATION (no DOM, no React): cars, vans, a bus and
// motorcycles on the two near streets, a signal cycle at the intersection, and a few distant
// pedestrians on the far sidewalks -- one of whom now and then crosses at the entrance zebra, stopping
// the traffic. Car following uses the Intelligent Driver Model, so spacing, queues at a red light and
// pulling away all look natural with varied cruising speeds. Seeded, so every player sees the same
// street. StreetLife (streetLayer.tsx) steps it on the shared rAF and writes one transform per agent.

const E = EXTERIOR;

export type Axis = "x" | "y";

interface Stop {
  // along-axis coordinate the vehicle's NOSE must stay behind
  at: number;
  kind: "signal" | "zebra";
}

export interface LaneSpec {
  id: string;
  axis: Axis;
  dir: 1 | -1;
  // lateral start of the lane strip
  start: number;
  from: number;
  to: number;
  stops: Stop[];
}

export const LANES: LaneSpec[] = [
  {
    id: "south-east",
    axis: "x",
    dir: 1,
    start: E.southLaneB,
    from: -14,
    to: 64,
    stops: [
      { at: ENTRANCE_ZEBRA[0] - 0.35, kind: "zebra" },
      { at: E.eastCurb - 2.65, kind: "signal" },
    ],
  },
  {
    id: "south-west",
    axis: "x",
    dir: -1,
    start: E.southLaneA,
    from: 64,
    to: -14,
    stops: [
      { at: E.eastFarCurb + 2.65, kind: "signal" },
      { at: ENTRANCE_ZEBRA[1] + 0.35, kind: "zebra" },
    ],
  },
  { id: "east-south", axis: "y", dir: 1, start: E.eastLaneB, from: -14, to: 50, stops: [{ at: E.southCurb - 2.65, kind: "signal" }] },
  { id: "east-north", axis: "y", dir: -1, start: E.eastLaneA, from: 50, to: -14, stops: [{ at: E.southFarCurb + 2.65, kind: "signal" }] },
];

// lateral coordinate (v = 0 edge) of a vehicle of width W centred in its lane
export function laneLateral(lane: LaneSpec, model: VehicleModel): number {
  return lane.start + (LANE - vehicleWidth(model)) / 2;
}

// TALL VEHICLES ONLY WHERE THEY CAN NEVER RISE OVER THE OFFICE FLOOR ON SCREEN (the far lanes)
export function laneAllows(lane: LaneSpec, model: VehicleModel): boolean {
  const near = laneLateral(lane, model) + vehicleWidth(model);
  const top = ROAD_Z + vehicleHeight(model) + (model === "utility" ? 0.12 : 0);
  for (let s = Math.min(lane.from, lane.to); s <= Math.max(lane.from, lane.to); s += 0.5) {
    const hit = lane.axis === "x" ? overFloor(s, near, top) : overFloor(near, s, top);
    if (hit) return false;
  }
  return true;
}

// ---- signals ----------------------------------------------------------------------------------------

export const SIGNAL_CYCLE_S = 30;
export type SignalColor = "green" | "amber" | "red";

// the south street (axis x) and the east street (axis y) never have green or amber at the same time
export function signalAt(axis: Axis, t: number): SignalColor {
  const c = ((t % SIGNAL_CYCLE_S) + SIGNAL_CYCLE_S) % SIGNAL_CYCLE_S;
  if (axis === "x") return c < 12.5 ? "green" : c < 15 ? "amber" : "red";
  return c >= 16 && c < 27.5 ? "green" : c >= 27.5 && c < 29.5 ? "amber" : "red";
}

// ---- agents -----------------------------------------------------------------------------------------

export interface Vehicle {
  slot: number;
  active: boolean;
  // bumped on every respawn (the art re-renders only then)
  serial: number;
  lane: number;
  model: VehicleModel;
  color: string;
  accent: string;
  // along-axis coordinate of the nose, speed (tiles / s), cruising speed
  p: number;
  v: number;
  v0: number;
  braking: boolean;
}

export interface WalkPath {
  axis: Axis;
  // fixed coordinate across the path, and the walking range along it
  at: number;
  from: number;
  to: number;
}

export const WALK_PATHS: WalkPath[] = [
  { axis: "x", at: E.southFarCurb + 1.45, from: -12, to: 60 },
  { axis: "y", at: E.eastFarCurb + 1.45, from: -12, to: 46 },
  { axis: "x", at: 33.75, from: -14, to: 60 },
];

// the entrance crossing: from the far sidewalk to the plaza (or back), across both south lanes
export const CROSSING = { x: ENTRANCE_X + 0.95, farY: E.southFarCurb + 0.9, curbY: E.southFarCurb + 0.15, nearCurbY: E.southCurb - 0.1, plazaY: E.southCurb - 0.9 } as const;

export interface Walker {
  slot: number;
  active: boolean;
  serial: number;
  // index into WALK_PATHS, or -1 for the zebra crossing
  path: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  // crossing walkers: waiting at the curb (s), then crossing
  state: "walk" | "wait" | "cross";
  waited: number;
  look: number;
}

export interface TrafficSim {
  t: number;
  rng: () => number;
  vehicles: Vehicle[];
  walkers: Walker[];
  laneTimers: number[];
  walkTimers: number[];
  crossTimer: number;
  // the zebra is held for a pedestrian (vehicles that can still stop wait before it)
  zebraHeld: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TrafficOptions {
  vehicles: number;
  walkers: number;
  seed?: number;
}

// how many agents a graphics tier affords (ambient extras share the particle budget)
export function trafficBudget(maxParticles: number): { vehicles: number; walkers: number } {
  return { vehicles: Math.max(3, Math.min(10, Math.round(maxParticles / 6))), walkers: Math.max(2, Math.min(6, Math.round(maxParticles / 12))) };
}

export function createTraffic({ vehicles, walkers, seed = 20261214 }: TrafficOptions): TrafficSim {
  const rng = mulberry32(seed);
  return {
    t: 0,
    rng,
    vehicles: Array.from({ length: vehicles }, (_, slot) => ({
      slot, active: false, serial: 0, lane: 0, model: "sedan", color: PAINTS[0], accent: PAINTS[1], p: 0, v: 0, v0: 3, braking: false,
    })),
    walkers: Array.from({ length: walkers }, (_, slot) => ({
      slot, active: false, serial: 0, path: 0, s: 0, dir: 1, speed: 0.9, phase: 0, state: "walk", waited: 0, look: 0,
    })),
    laneTimers: LANES.map((_, i) => 0.4 + i * 1.3),
    walkTimers: WALK_PATHS.map((_, i) => 0.5 + i * 2),
    crossTimer: 9,
    zebraHeld: false,
  };
}

const IDM = { A: 1.4, B: 2.2, T: 0.9, S0: 0.9 };

function idm(v: number, v0: number, gap: number, dv: number, s0 = IDM.S0): number {
  const sStar = s0 + Math.max(0, v * IDM.T + (v * dv) / (2 * Math.sqrt(IDM.A * IDM.B)));
  return IDM.A * (1 - (v / v0) ** 4 - (sStar / Math.max(gap, 0.05)) ** 2);
}

export function rearOf(veh: Vehicle): number {
  return veh.p - LANES[veh.lane].dir * vehicleLength(veh.model);
}

function pickModel(rng: () => number, lane: LaneSpec): VehicleModel {
  const allowed = MODEL_WEIGHTS.filter(([m]) => laneAllows(lane, m));
  const total = allowed.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [m, w] of allowed) {
    r -= w;
    if (r <= 0) return m;
  }
  return allowed[0][0];
}

function spawnVehicle(sim: TrafficSim, laneIndex: number): boolean {
  const lane = LANES[laneIndex];
  const free = sim.vehicles.find((v) => !v.active);
  if (!free) return false;
  // entry must be clear: the last vehicle's rear has moved on
  for (const o of sim.vehicles) {
    if (!o.active || o.lane !== laneIndex) continue;
    if ((rearOf(o) - lane.from) * lane.dir < 2) return false;
  }
  const model = pickModel(sim.rng, lane);
  const [lo, hi] = vehicleSpeedRange(model);
  free.active = true;
  free.serial++;
  free.lane = laneIndex;
  free.model = model;
  free.color = model === "bus" ? "#3f7f7a" : model === "utility" ? (sim.rng() < 0.5 ? "#f1eee8" : "#e9e2d6") : PAINTS[Math.floor(sim.rng() * PAINTS.length)];
  free.accent = model === "bus" ? "#f1eee8" : model === "utility" ? (sim.rng() < 0.5 ? "#d9772e" : "#3f7f7a") : PAINTS[Math.floor(sim.rng() * PAINTS.length)];
  free.v0 = lo + sim.rng() * (hi - lo);
  free.v = free.v0 * 0.9;
  free.p = lane.from;
  free.braking = false;
  return true;
}

function spawnWalker(sim: TrafficSim, path: number): boolean {
  const free = sim.walkers.find((w) => !w.active);
  if (!free) return false;
  const wp = WALK_PATHS[path];
  const dir = sim.rng() < 0.5 ? 1 : -1;
  Object.assign(free, {
    active: true,
    serial: free.serial + 1,
    path,
    dir,
    s: dir > 0 ? wp.from : wp.to,
    speed: 0.7 + sim.rng() * 0.35,
    phase: sim.rng() * Math.PI * 2,
    state: "walk",
    waited: 0,
    look: Math.floor(sim.rng() * 1e6),
  } satisfies Partial<Walker>);
  return true;
}

function spawnCrosser(sim: TrafficSim): boolean {
  const free = sim.walkers.find((w) => !w.active);
  if (!free) return false;
  // toward the building (-y) or away from it (+y)
  const dir = sim.rng() < 0.6 ? -1 : 1;
  Object.assign(free, {
    active: true,
    serial: free.serial + 1,
    path: -1,
    dir,
    s: dir < 0 ? CROSSING.farY : CROSSING.plazaY,
    speed: 0.85 + sim.rng() * 0.2,
    phase: sim.rng() * Math.PI * 2,
    state: "walk",
    waited: 0,
    look: Math.floor(sim.rng() * 1e6),
  } satisfies Partial<Walker>);
  return true;
}

function zebraOccupied(sim: TrafficSim): boolean {
  const [a, b] = ENTRANCE_ZEBRA;
  return sim.vehicles.some((v) => {
    if (!v.active || LANES[v.lane].axis !== "x") return false;
    const lo = Math.min(v.p, rearOf(v));
    const hi = Math.max(v.p, rearOf(v));
    return hi > a - 0.25 && lo < b + 0.25;
  });
}

// can the traffic let a pedestrian go: nothing on the zebra, and nobody close and still fast
function zebraClear(sim: TrafficSim): boolean {
  if (zebraOccupied(sim)) return false;
  return sim.vehicles.every((v) => {
    if (!v.active || LANES[v.lane].axis !== "x") return true;
    const stop = LANES[v.lane].stops.find((s) => s.kind === "zebra");
    if (!stop) return true;
    const gap = (stop.at - v.p) * LANES[v.lane].dir;
    return gap < 0 || gap > 4 || v.v < 0.35;
  });
}

// the junction box, along each street's own axis
const BOX: Record<Axis, [number, number]> = { x: [E.eastCurb, E.eastFarCurb], y: [E.southCurb, E.southFarCurb] };

function boxOccupied(sim: TrafficSim, axis: Axis): boolean {
  const [lo, hi] = BOX[axis];
  return sim.vehicles.some((v) => {
    if (!v.active || LANES[v.lane].axis !== axis) return false;
    const a = Math.min(v.p, rearOf(v));
    const b = Math.max(v.p, rearOf(v));
    return b > lo - 0.3 && a < hi + 0.3;
  });
}

// ADVANCE THE STREET BY dt SECONDS
export function stepTraffic(sim: TrafficSim, dt: number): void {
  sim.t += dt;
  const { rng } = sim;

  // pedestrians first: the zebra hold decides how the cars behave this step
  let held = false;
  for (const w of sim.walkers) {
    if (!w.active) continue;
    w.phase += dt * w.speed * 7.5;
    if (w.path >= 0) {
      const wp = WALK_PATHS[w.path];
      w.s += w.dir * w.speed * dt;
      if ((w.dir > 0 && w.s > wp.to) || (w.dir < 0 && w.s < wp.from)) w.active = false;
      continue;
    }
    // the crosser: walk to the curb, wait for the traffic, cross, walk on and fade
    const curb = w.dir < 0 ? CROSSING.curbY : CROSSING.nearCurbY;
    const end = w.dir < 0 ? CROSSING.plazaY : CROSSING.farY;
    if (w.state === "walk") {
      const before = (curb - w.s) * w.dir > 0;
      w.s += w.dir * w.speed * dt;
      if (before && (curb - w.s) * w.dir <= 0) {
        w.s = curb;
        w.state = "wait";
      }
      if ((end - w.s) * w.dir <= 0) w.active = false;
    } else if (w.state === "wait") {
      held = true;
      w.waited += dt;
      w.phase -= dt * w.speed * 7.5;
      if (w.waited > 1.2 && zebraClear(sim)) w.state = "cross";
    } else {
      held = true;
      w.s += w.dir * w.speed * dt;
      const far = w.dir < 0 ? CROSSING.nearCurbY : CROSSING.curbY;
      if ((far - w.s) * w.dir <= 0) w.state = "walk";
    }
  }
  sim.zebraHeld = held;

  // vehicles, lane by lane, leader first. At the signal a vehicle also waits while the crossing street
  // still has someone in the junction, and never enters it when a slow queue would leave it blocking.
  const occupied = { x: boxOccupied(sim, "x"), y: boxOccupied(sim, "y") };
  LANES.forEach((lane, li) => {
    const inLane = sim.vehicles.filter((v) => v.active && v.lane === li).sort((a, b) => (b.p - a.p) * lane.dir);
    const signal = signalAt(lane.axis, sim.t);
    const [lo, hi] = BOX[lane.axis];
    const exit = lane.dir > 0 ? hi : lo;
    inLane.forEach((veh, i) => {
      const leader = i > 0 ? inLane[i - 1] : null;
      let a = leader ? idm(veh.v, veh.v0, (rearOf(leader) - veh.p) * lane.dir, veh.v - leader.v) : idm(veh.v, veh.v0, 1e6, 0);
      for (const stop of lane.stops) {
        const gap = (stop.at - veh.p) * lane.dir;
        if (gap < -0.05) continue;
        const canStop = gap > (veh.v * veh.v) / (2 * 3.2) - 0.1;
        let obey: boolean;
        if (stop.kind === "signal") {
          const blocked = leader !== null && leader.v < 0.6 && (rearOf(leader) - exit) * lane.dir < 0.6;
          obey = signal === "red" || (signal === "amber" && canStop) || occupied[lane.axis === "x" ? "y" : "x"] || (blocked && canStop);
        } else obey = held && canStop;
        if (obey) a = Math.min(a, idm(veh.v, veh.v0, gap + 0.05, veh.v, 0.15));
      }
      a = Math.max(-7, a);
      veh.braking = a < -0.5 || (veh.v < 0.05 && a <= 0);
      veh.v = Math.max(0, veh.v + a * dt);
      veh.p += lane.dir * veh.v * dt;
      if ((rearOf(veh) - lane.to) * lane.dir > 0) veh.active = false;
    });
  });

  // spawning
  sim.laneTimers.forEach((_, li) => {
    sim.laneTimers[li] -= dt;
    if (sim.laneTimers[li] <= 0) {
      sim.laneTimers[li] = spawnVehicle(sim, li) ? 3 + rng() * 7 : 0.8;
    }
  });
  sim.walkTimers.forEach((_, pi) => {
    sim.walkTimers[pi] -= dt;
    if (sim.walkTimers[pi] <= 0) sim.walkTimers[pi] = spawnWalker(sim, pi) ? 9 + rng() * 16 : 3;
  });
  sim.crossTimer -= dt;
  if (sim.crossTimer <= 0) sim.crossTimer = spawnCrosser(sim) ? 22 + rng() * 26 : 4;
}

// RUN THE STREET FOR `seconds` SO IT IS ALREADY BUSY ON THE FIRST FRAME
export function prewarm(sim: TrafficSim, seconds: number, dt = 0.1): void {
  for (let t = 0; t < seconds; t += dt) stepTraffic(sim, dt);
}

// the world position of a walker's feet
export function walkerPosition(w: Walker): { x: number; y: number } {
  if (w.path < 0) return { x: CROSSING.x, y: w.s };
  const wp = WALK_PATHS[w.path];
  return wp.axis === "x" ? { x: w.s, y: wp.at } : { x: wp.at, y: w.s };
}
