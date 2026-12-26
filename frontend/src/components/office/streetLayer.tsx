import { memo, useEffect, useMemo, useState } from "react";
import { TIER_BUDGETS, useGraphicsStore, type GraphicsTier } from "../../store/useGraphicsStore";
import { EXTERIOR, PLAZA_Z, ROAD_Z, fadeAlpha } from "./exteriorLayout";
import { project } from "./isoMath";
import { vehicleLightLevel } from "./lighting";
import { getLightState, useRaining } from "./lightingBus";
import {
  LANES,
  WALK_PATHS,
  createTraffic,
  laneLateral,
  prewarm,
  rearOf,
  signalAt,
  stepTraffic,
  trafficBudget,
  walkerPosition,
  type TrafficSim,
  type Vehicle,
  type Walker,
} from "./streetTraffic";
import { VehicleArt, VehicleLamps } from "./vehicles";
import { vehicleLength } from "./vehicleModels";

// THE STREET'S MOVING LIFE, RENDERED. One controller owns the traffic simulation (streetTraffic.ts) and
// ONE shared rAF loop, throttled per graphics tier, that writes a single `transform` (and a fade
// opacity) per vehicle / pedestrian -- React renders an agent only when it (re)spawns. The loop sleeps
// while the tab is hidden or the scene is off screen (.office-paused), and is never started under
// reduced motion or on a tier without ambient traffic. Vehicles and pedestrians live in the street
// layer (under the night shade, so they darken with the city); their head / tail lamps live in the
// glow layer above it, moved by the same loop.

const E = EXTERIOR;
const STEP_HZ: Record<GraphicsTier, number> = { low: 0, medium: 20, high: 30, ultra: 60 };
const r1 = (n: number) => Math.round(n * 10) / 10;

// along-axis translation of a vehicle drawn with its extent at [0, L]
function vehicleOffset(v: Vehicle): { x: number; y: number } {
  const lane = LANES[v.lane];
  const m = Math.min(v.p, rearOf(v));
  return lane.axis === "x" ? { x: m * 32, y: m * 16 } : { x: -m * 32, y: m * 16 };
}

function vehicleAlpha(v: Vehicle): number {
  const lane = LANES[v.lane];
  const L = vehicleLength(v.model);
  const inFrom = (v.p - lane.from) * lane.dir;
  const toEnd = (lane.to - rearOf(v)) * lane.dir;
  const ends = Math.min(1, Math.max(0, Math.min(inFrom - L, toEnd) / 3));
  const mid = (v.p + rearOf(v)) / 2;
  const across = laneLateral(lane, v.model);
  return ends * (lane.axis === "x" ? fadeAlpha(mid, across) : fadeAlpha(across, mid));
}

function walkerAlpha(w: Walker): number {
  const pos = walkerPosition(w);
  if (w.path < 0) {
    const fromEnd = Math.min(Math.abs(w.s - (w.dir < 0 ? E.southFarCurb + 0.9 : E.southCurb - 0.9)), Math.abs(w.s - (w.dir < 0 ? E.southCurb - 0.9 : E.southFarCurb + 0.9)));
    return Math.min(1, fromEnd / 0.5);
  }
  const wp = WALK_PATHS[w.path];
  const ends = Math.min(1, Math.max(0, Math.min(w.s - wp.from, wp.to - w.s) / 2));
  return ends * fadeAlpha(pos.x, pos.y);
}

function walkerZ(w: Walker): number {
  if (w.path >= 0) return PLAZA_Z;
  return w.s > E.southCurb && w.s < E.southFarCurb ? ROAD_Z : PLAZA_Z;
}

// screen direction of a walking path (unit), for the leg swing
function walkDir(w: Walker): { x: number; y: number } {
  const axis = w.path < 0 ? "y" : WALK_PATHS[w.path].axis;
  const s = w.dir;
  return axis === "x" ? { x: 0.894 * s, y: 0.447 * s } : { x: -0.894 * s, y: 0.447 * s };
}

function legPath(w: Walker): string {
  const d = walkDir(w);
  const swing = Math.sin(w.phase) * 4.2;
  return `M0 -22L${r1(d.x * swing)} ${r1(d.y * swing)}M0 -22L${r1(-d.x * swing)} ${r1(-d.y * swing)}`;
}

function walkerTransform(w: Walker): string {
  const pos = walkerPosition(w);
  const p = project(pos.x, pos.y, walkerZ(w));
  const bob = w.state === "wait" ? 0 : -Math.abs(Math.cos(w.phase)) * 1.3;
  return `translate(${r1(p.x)} ${r1(p.y + bob)})`;
}

interface Refs {
  body?: SVGGElement | null;
  lamps?: SVGGElement | null;
  brake?: SVGGElement | null;
  walker?: SVGGElement | null;
  legs?: SVGPathElement | null;
}

export class StreetController {
  readonly sim: TrafficSim;
  readonly refs = new Map<string, Refs>();
  probe: Element | null = null;
  onRespawn: (() => void) | null = null;
  private rendered = "";
  private signals: Element[] = [];
  private signalKey = "";

  constructor(vehicles: number, walkers: number) {
    this.sim = createTraffic({ vehicles, walkers });
    prewarm(this.sim, 75);
    this.rendered = this.signature();
  }

  signature(): string {
    return this.sim.vehicles.map((v) => (v.active ? v.serial : -1)).join(",") + "|" + this.sim.walkers.map((w) => (w.active ? w.serial : -1)).join(",");
  }

  ref(key: string): Refs {
    let r = this.refs.get(key);
    if (!r) this.refs.set(key, (r = {}));
    return r;
  }

  setProbe(el: Element | null) {
    this.probe = el;
    this.signals = el ? Array.from(el.querySelectorAll("[data-lamp]")) : [];
    this.signalKey = "";
    this.writeSignals();
  }

  private writeSignals() {
    const x = signalAt("x", this.sim.t);
    const y = signalAt("y", this.sim.t);
    const key = `${x}|${y}`;
    if (key === this.signalKey) return;
    this.signalKey = key;
    for (const el of this.signals) {
      const color = el.getAttribute("data-signal") === "x" ? x : y;
      el.setAttribute("opacity", el.getAttribute("data-lamp") === color ? "1" : "0");
    }
  }

  // write the agents' positions to the DOM
  write() {
    const lights = vehicleLightLevel(getLightState()) > 0.02;
    for (const v of this.sim.vehicles) {
      if (!v.active) continue;
      const r = this.refs.get(`v${v.slot}-${v.serial}`);
      if (!r) continue;
      const o = vehicleOffset(v);
      const t = `translate(${r1(o.x)} ${r1(o.y)})`;
      const a = Math.round(vehicleAlpha(v) * 100) / 100;
      if (r.body) {
        r.body.setAttribute("transform", t);
        r.body.setAttribute("opacity", String(a));
      }
      if (r.lamps && lights) {
        r.lamps.setAttribute("transform", t);
        r.lamps.setAttribute("opacity", String(a));
      }
      if (r.brake) r.brake.setAttribute("opacity", v.braking ? "1" : "0.6");
    }
    for (const w of this.sim.walkers) {
      if (!w.active) continue;
      const r = this.refs.get(`w${w.slot}-${w.serial}`);
      if (!r?.walker) continue;
      r.walker.setAttribute("transform", walkerTransform(w));
      r.walker.setAttribute("opacity", String(Math.round(walkerAlpha(w) * 100) / 100));
      r.legs?.setAttribute("d", legPath(w));
    }
    this.writeSignals();
  }

  step(dt: number) {
    stepTraffic(this.sim, dt);
    const sig = this.signature();
    if (sig !== this.rendered) {
      this.rendered = sig;
      const live = new Set([...this.sim.vehicles.filter((v) => v.active).map((v) => `v${v.slot}-${v.serial}`), ...this.sim.walkers.filter((w) => w.active).map((w) => `w${w.slot}-${w.serial}`)]);
      for (const key of this.refs.keys()) if (!live.has(key)) this.refs.delete(key);
      this.onRespawn?.();
    }
    this.write();
  }

  // the shared loop; returns the stop function
  start(): () => void {
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let last = 0;
    let acc = 0;
    const paused = () => (typeof document !== "undefined" && document.hidden) || Boolean(this.probe?.closest(".office-paused"));
    const frame = (now: number) => {
      raf = 0;
      if (paused()) {
        last = 0;
        timer = setTimeout(() => {
          timer = null;
          raf = requestAnimationFrame(frame);
        }, 500);
        return;
      }
      const hz = STEP_HZ[useGraphicsStore.getState().tier] || 20;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      acc += dt;
      if (acc >= 1 / hz - 0.004) {
        this.step(Math.min(0.12, acc));
        acc = 0;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }
}

// ONE CONTROLLER PER MOUNT: `enabled` is the tier's ambient traffic and not reduced motion
export function useStreetLife(enabled: boolean): { ctl: StreetController | null; version: number } {
  const tier = useGraphicsStore((s) => s.tier);
  const budget = trafficBudget(TIER_BUDGETS[tier].maxParticles);
  const ctl = useMemo(() => (enabled ? new StreetController(budget.vehicles, budget.walkers) : null), [enabled, budget.vehicles, budget.walkers]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!ctl) return;
    ctl.onRespawn = () => setVersion((n) => n + 1);
    ctl.write();
    const stop = ctl.start();
    return () => {
      stop();
      ctl.onRespawn = null;
    };
  }, [ctl]);
  return { ctl, version };
}

// draw order: the near lane of each street behind the far one, newer vehicles behind older ones when
// they drive toward the camera
const LANE_ORDER = [1, 0, 3, 2];

function sortedVehicles(sim: TrafficSim): Vehicle[] {
  return sim.vehicles
    .filter((v) => v.active)
    .sort((a, b) => {
      const la = LANE_ORDER.indexOf(a.lane);
      const lb = LANE_ORDER.indexOf(b.lane);
      if (la !== lb) return la - lb;
      const dir = LANES[a.lane].dir;
      return (a.p - b.p) * dir;
    });
}

function placementOf(v: Vehicle) {
  const lane = LANES[v.lane];
  return { axis: lane.axis, dir: lane.dir, lateral: laneLateral(lane, v.model), z: ROAD_Z };
}

const VehicleBody = memo(function VehicleBody({ v, ctl }: { v: Vehicle; ctl: StreetController }) {
  const o = vehicleOffset(v);
  const key = `v${v.slot}-${v.serial}`;
  return (
    <g
      ref={(el) => {
        ctl.ref(key).body = el;
      }}
      transform={`translate(${r1(o.x)} ${r1(o.y)})`}
      opacity={Math.round(vehicleAlpha(v) * 100) / 100}
      data-testid="exterior-vehicle"
      data-model={v.model}
    >
      <VehicleArt model={v.model} color={v.color} accent={v.accent} place={placementOf(v)} />
    </g>
  );
});

// the vehicles and the pedestrians crossing the near street, for the street layer
export function StreetVehicles({ ctl }: { ctl: StreetController; version: number }) {
  return (
    <g data-testid="street-traffic">
      {sortedVehicles(ctl.sim).map((v) => (
        <VehicleBody key={`${v.slot}-${v.serial}`} v={v} ctl={ctl} />
      ))}
    </g>
  );
}

const SKIN = ["#f1c7a5", "#d9a27a", "#b97c55", "#8a5a3c", "#5e3d2a"];
const SHIRT = ["#3f7f7a", "#c8674a", "#d4a23c", "#5b7f9a", "#e9e2d6", "#8a5a6a", "#2f3a4a", "#7d8b4c"];
const PANTS = ["#2f3a4a", "#3a404a", "#55606c", "#6b5a48", "#1f2530"];
const UMBRELLA = ["#2f3a4a", "#c8674a", "#3f7f7a", "#d4a23c"];

// A DISTANT PEDESTRIAN: low level of detail (silhouette, no rig), a walking bob and swinging legs; an
// umbrella fades in with the rain
const WalkerBody = memo(function WalkerBody({ w, ctl, umbrellaUp }: { w: Walker; ctl: StreetController; umbrellaUp: boolean }) {
  const key = `w${w.slot}-${w.serial}`;
  const k = w.look;
  const skin = SKIN[k % SKIN.length];
  const shirt = SHIRT[(k >> 3) % SHIRT.length];
  const pants = PANTS[(k >> 6) % PANTS.length];
  const hair = ["#2a211c", "#4a3426", "#7a5a3a", "#c9b18a", "#1d1b26"][(k >> 9) % 5];
  const umbrella = UMBRELLA[(k >> 12) % UMBRELLA.length];
  const bag = (k >> 14) % 3 === 0;
  return (
    <g
      ref={(el) => {
        ctl.ref(key).walker = el;
      }}
      transform={walkerTransform(w)}
      opacity={Math.round(walkerAlpha(w) * 100) / 100}
      data-testid="street-walker"
    >
      <ellipse cx={1.5} cy={0.5} rx={6} ry={2.2} fill="#141820" opacity={0.25} />
      <path
        ref={(el) => {
          ctl.ref(key).legs = el;
        }}
        d={legPath(w)}
        stroke={pants}
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />
      <path d="M-4.6 -21.5Q-5.4 -33 -4 -38.5Q0 -41 4 -38.5Q5.4 -33 4.6 -21.5Q0 -19.5 -4.6 -21.5Z" fill={shirt} />
      <path d="M-4.3 -37L-5.6 -25M4.3 -37L5.6 -25" stroke={shirt} strokeWidth={2.6} strokeLinecap="round" />
      <circle cx={-5.6} cy={-24.4} r={1.3} fill={skin} />
      <circle cx={5.6} cy={-24.4} r={1.3} fill={skin} />
      {bag && <rect x={4.6} y={-31} width={4.4} height={5.6} rx={1.2} fill="#6b4a36" />}
      <rect x={-1.4} y={-41.5} width={2.8} height={3} fill={skin} />
      <circle cx={0} cy={-45.5} r={4.6} fill={skin} />
      <path d="M-4.7 -45.6a4.7 4.9 0 0 1 9.4 0q-.4 -2.6 -4.7 -2.9q-4.3 .3 -4.7 2.9z" fill={hair} />
      {umbrellaUp && (
        <g data-testid="umbrella">
          <path d="M5.4 -26L1 -56" stroke="#3a404a" strokeWidth={0.9} />
          <path d="M-14 -55Q1 -68 16 -55Q8.5 -57.5 1 -55Q-6.5 -57.5 -14 -55Z" fill={umbrella} />
        </g>
      )}
    </g>
  );
});

// pedestrians on one set of paths (sidewalks + the crossing, or the park path drawn over the park)
export function StreetWalkers({ ctl, park }: { ctl: StreetController; version: number; park: boolean }) {
  const list = ctl.sim.walkers.filter((w) => w.active && (park ? w.path === 2 : w.path !== 2));
  const raining = useRaining();
  return (
    <g data-testid={park ? "park-walkers" : "street-walkers"}>
      {list.map((w) => (
        <WalkerBody key={`${w.slot}-${w.serial}`} w={w} ctl={ctl} umbrellaUp={raining} />
      ))}
    </g>
  );
}

const VehicleLampsSlot = memo(function VehicleLampsSlot({ v, ctl }: { v: Vehicle; ctl: StreetController }) {
  const o = vehicleOffset(v);
  const key = `v${v.slot}-${v.serial}`;
  return (
    <g
      ref={(el) => {
        ctl.ref(key).lamps = el;
      }}
      transform={`translate(${r1(o.x)} ${r1(o.y)})`}
      opacity={Math.round(vehicleAlpha(v) * 100) / 100}
    >
      <VehicleLamps
        model={v.model}
        place={placementOf(v)}
        brakeRef={(el) => {
          ctl.ref(key).brake = el;
        }}
      />
    </g>
  );
});

// head / tail lamps of the passing traffic, for the glow layer (on after dusk and in the rain)
export function StreetLamps({ ctl }: { ctl: StreetController; version: number }) {
  return (
    <g data-testid="vehicle-lamps" style={{ opacity: "var(--veh-lights, 0)" }}>
      {sortedVehicles(ctl.sim).map((v) => (
        <VehicleLampsSlot key={`${v.slot}-${v.serial}`} v={v} ctl={ctl} />
      ))}
    </g>
  );
}

