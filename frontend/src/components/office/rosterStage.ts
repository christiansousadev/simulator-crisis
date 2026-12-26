import { seedOf } from "./workerRig";
import { create } from "zustand";
import { WalkerBand, WalkerPlace, bandOf } from "./rosterPlan";
import { Rect, walkBlockers } from "./officeGeometry";
import {
  GraphNode,
  Heading,
  NODE,
  OFFICE_GRAPH,
  WaypointGraph,
  WALK_SPEED_TILES_PER_S,
  facingForMove,
  findPath,
  frontHeading,
  headingForMove,
  hopDurationMs,
} from "./waypointGraph";

// the moving part of the roster: one WalkerView per hired engineer, advanced hop by hop along the
// waypoint graph by plain JS timers (so it keeps walking while the simulation is paused). React only
// renders the views; it never drives them.

// how the movement of one hop is eased: a route starts by accelerating and ends by braking,
// the hops in between keep a constant pace (which is what reads as walking)
export type WalkEasing = "linear" | "ease-in" | "ease-out" | "ease-in-out";

export function hopEasing(firstOfRoute: boolean, lastOfRoute: boolean): WalkEasing {
  if (firstOfRoute && lastOfRoute) return "ease-in-out";
  if (firstOfRoute) return "ease-in";
  if (lastOfRoute) return "ease-out";
  return "linear";
}

// hired engineers (the roster) and the ambient cast of the living office (executives, operators,
// visitors...). Ambient people are never staff: they only ever come from behaviour/cast.ts.
export type ActorKind = "engineer" | "ambient";
export type StagePlace = WalkerPlace | "ambient";

export interface WalkerView {
  id: string;
  // undefined = a hired engineer (older call sites build views without it)
  kind?: ActorKind;
  // the ambient role (executive, operator, ...); undefined for engineers
  role?: string;
  // the node this sprite is at, or walking towards
  nodeId: string;
  x: number;
  y: number;
  z: number;
  // duration of the movement into (x, y, z); 0 = appear there without sliding
  hopMs: number;
  facing: "left" | "right";
  // one of the four isometric directions; n* while walking away from the camera (back view)
  heading: Heading;
  easing: WalkEasing;
  seated: boolean;
  // which painter layer renders the sprite (see bandOf)
  band: WalkerBand;
  place: StagePlace | "entering";
  destination?: StagePlace;
  mug: boolean;
}

export interface WalkerTarget {
  id: string;
  nodeId: string;
  place: StagePlace;
  mug: boolean;
  // a brand-new hire walks in through reception; anyone else already on the books just stands at the target
  fresh: boolean;
  kind?: ActorKind;
  role?: string;
  // walking pace multiplier (personality, a busy office); 1 = normal
  speed?: number;
  // run (incident response, an emergency meeting)
  hurry?: boolean;
  // right of way at doorways and corridor points: responders > crisis movers > everyone else
  priority?: number;
}

// what the behaviour system needs to know about a walker
export interface WalkerStatus {
  nodeId: string;
  x: number;
  y: number;
  seated: boolean;
  // standing (or sitting) still at the node it was sent to
  settled: boolean;
}

interface Step {
  node: GraphNode;
  pauseMs: number;
  onReach?: () => void;
}

interface Runtime {
  view: WalkerView;
  targetNodeId: string;
  queue: Step[];
  timer: ReturnType<typeof setTimeout> | null;
  // wall-clock time the sprite's current hop finishes, so a re-plan never cuts a hop in half
  busyUntil: number;
  // Keep a short gap between people entering the same doorway or reception desk.
  clearAt: number;
  // true until the first hop after a standstill has started (that hop eases in)
  fromRest: boolean;
  priority: number;
  // the node the current hop started from (head-on passing check)
  fromNodeId: string;
  // when the walker started waiting for the current hop (never blocked forever)
  waitingSince: number;
}

// Incident responders hurry: same graph, roughly double the pace
export const RUN_SPEED_TILES_PER_S = 3.2;
let rosterUrgent = false;
export function setRosterUrgency(urgent: boolean): void {
  rosterUrgent = urgent;
}

// time to lower into / rise out of a chair (the animator blends the body over it)
export const SEAT_TRANSITION_MS = 650;
// a short beat at the reception desk, and the gap between a layer handoff and the next hop
export const CHECK_IN_PAUSE_MS = 1100;
export const HANDOFF_MS = 90;
// a freshly mounted sprite needs a painted frame at its start spot before its first hop can slide
const FIRST_HOP_DELAY_MS = 160;
// nobody waits for a free corridor point longer than this: they squeeze past instead
export const MAX_YIELD_MS = 2400;
// personal space: a walker passing a corridor point next to someone standing still sidesteps
export const PERSONAL_SPACE = 0.42;
const MAX_SIDESTEP = 0.3;
// the gap kept behind somebody entering a corridor point (door, counter)
const NODE_GAP_MS = 370;

interface StageState {
  walkers: WalkerView[];
  // the vault door opens while somebody is inside it
  serverRoomOccupied: boolean;
  // bumps every time a new hire reaches the reception desk
  checkIns: number;
}

export const useRosterStage = create<StageState>(() => ({ walkers: [], serverRoomOccupied: false, checkIns: 0 }));

const SERVER_NODES = new Set<string>([NODE.serverRoomDoor, NODE.serverRoomFront]);
const isServerNode = (id: string) => SERVER_NODES.has(id) || id.startsWith("rack-front-");

function restingHeading(nodeId: string, facing: "left" | "right", node?: GraphNode): Heading {
  if (node?.heading) return node.heading;
  if (nodeId.startsWith("rack-front-") || nodeId === NODE.loungeCoffee) return "ne";
  return frontHeading(facing);
}

interface StageSink {
  publish: (walkers: WalkerView[], serverRoomOccupied: boolean) => void;
  checkIn: () => void;
}

let blockerCache: Rect[] | null = null;
function insideFurniture(x: number, y: number): boolean {
  blockerCache ??= walkBlockers();
  return blockerCache.some((r) => x > r.x0 - 0.05 && x < r.x1 + 0.05 && y > r.y0 - 0.05 && y < r.y1 + 0.05);
}
function segmentClear(ax: number, ay: number, bx: number, by: number): boolean {
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    if (insideFurniture(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

const defaultSink: StageSink = {
  publish: (walkers, serverRoomOccupied) => useRosterStage.setState({ walkers, serverRoomOccupied }),
  checkIn: () => useRosterStage.setState((s) => ({ checkIns: s.checkIns + 1 })),
};

export class RosterChoreographer {
  private runtimes = new Map<string, Runtime>();

  constructor(
    private readonly graph: WaypointGraph = OFFICE_GRAPH,
    private readonly sink: StageSink = defaultSink
  ) {}

  // BRING THE STAGE IN LINE WITH THE PLANNED TARGETS. `instant` (reduced motion) teleports instead of walking
  sync(targets: readonly WalkerTarget[], opts: { instant: boolean }): void {
    const wanted = new Set(targets.map((t) => t.id));
    for (const [id, rt] of this.runtimes) {
      if (wanted.has(id)) continue;
      if (rt.timer) clearTimeout(rt.timer);
      this.runtimes.delete(id);
    }

    let arrivals = 0;
    for (const target of targets) {
      const node = this.graph.nodes.get(target.nodeId);
      if (!node) continue;
      const existing = this.runtimes.get(target.id);

      if (!existing) {
        const entering = target.fresh && !opts.instant && this.graph.nodes.has(NODE.entrance);
        const startNode = entering ? this.graph.nodes.get(NODE.entrance)! : node;
        const rt: Runtime = {
          view: this.viewAt(target, startNode, entering ? "entering" : target.place),
          targetNodeId: target.nodeId,
          queue: [],
          timer: null,
          busyUntil: 0,
          clearAt: 0,
          fromRest: true,
          priority: target.priority ?? 0,
          fromNodeId: startNode.id,
          waitingSince: 0,
        };
        this.runtimes.set(target.id, rt);
        if (entering) this.planRoute(rt, target, { viaReception: true, startDelayMs: FIRST_HOP_DELAY_MS + arrivals++ * (CHECK_IN_PAUSE_MS + 380) });
        continue;
      }

      // A motion preference can change halfway through a route with an unchanged target.
      if (opts.instant) {
        if (existing.timer) clearTimeout(existing.timer);
        existing.timer = null;
        existing.queue = [];
        existing.targetNodeId = target.nodeId;
        existing.busyUntil = existing.clearAt = 0;
        existing.fromRest = true;
        existing.view = this.viewAt(target, node, target.place);
        continue;
      }
      existing.priority = target.priority ?? 0;
      if (existing.targetNodeId === target.nodeId) {
        if (!existing.timer && (existing.view.mug !== target.mug || existing.view.place !== target.place)) {
          existing.view = this.viewAt(target, node, target.place);
        }
        continue;
      }
      existing.targetNodeId = target.nodeId;
      this.planRoute(existing, target, { viaReception: false, startDelayMs: 0 });
    }
    this.publishAll();
  }

  // WHERE A WALKER IS AND WHETHER IT HAS ARRIVED (the behaviour system polls this)
  status(id: string): WalkerStatus | undefined {
    const rt = this.runtimes.get(id);
    if (!rt) return undefined;
    return {
      nodeId: rt.view.nodeId,
      x: rt.view.x,
      y: rt.view.y,
      seated: rt.view.seated,
      settled: rt.timer === null && rt.queue.length === 0 && rt.view.nodeId === rt.targetNodeId,
    };
  }

  dispose(): void {
    for (const rt of this.runtimes.values()) if (rt.timer) clearTimeout(rt.timer);
    this.runtimes.clear();
    this.sink.publish([], false);
  }

  private viewAt(target: WalkerTarget, node: GraphNode, place: WalkerView["place"]): WalkerView {
    const facing = node.face ?? "right";
    return {
      id: target.id,
      kind: target.kind ?? "engineer",
      role: target.role,
      nodeId: node.id,
      x: node.x,
      y: node.y,
      z: node.z ?? 0,
      hopMs: 0,
      facing,
      heading: restingHeading(node.id, facing, node),
      easing: "linear",
      seated: Boolean(node.seat) && place !== "entering",
      band: bandOf(node.x, node.y),
      place,
      destination: target.place,
      mug: target.mug && place === "lounge",
    };
  }

  // BUILD THE STEP QUEUE FROM THE SPRITE'S CURRENT NODE TO ITS TARGET (OPTIONALLY CHECKING IN FIRST)
  private planRoute(rt: Runtime, target: WalkerTarget, opts: { viaReception: boolean; startDelayMs: number }): void {
    if (rt.timer) clearTimeout(rt.timer);
    rt.timer = null;
    rt.waitingSince = 0;

    const legs: GraphNode[][] = [];
    const checkInAt = opts.viaReception ? this.graph.nodes.get(NODE.receptionFront) : undefined;
    let from = rt.view.nodeId;
    if (checkInAt) {
      legs.push(findPath(this.graph, from, checkInAt.id));
      from = checkInAt.id;
    }
    legs.push(findPath(this.graph, from, target.nodeId));

    // a broken graph must never strand a sprite: teleport to the target instead of walking nowhere
    if (legs.some((leg) => leg.length === 0)) {
      const node = this.graph.nodes.get(target.nodeId)!;
      rt.queue = [];
      rt.view = this.viewAt(target, node, target.place);
      return;
    }

    const steps: Step[] = [];
    legs.forEach((leg, legIndex) => {
      // the first node of every leg is where the sprite already stands
      leg.slice(1).forEach((node, i, rest) => {
        const isCheckIn = checkInAt !== undefined && legIndex === 0 && i === rest.length - 1;
        steps.push({
          node,
          pauseMs: isCheckIn ? CHECK_IN_PAUSE_MS : 0,
          onReach: isCheckIn ? () => this.sink.checkIn() : undefined,
        });
      });
    });

    rt.queue = steps;
    // a re-plan that lands while the sprite is mid-hop keeps walking; one from a standstill eases in
    rt.fromRest = rt.busyUntil <= Date.now();
    rt.view = { ...rt.view, destination: target.place, mug: false };
    const delay = Math.max(opts.startDelayMs, rt.busyUntil - Date.now());
    rt.timer = setTimeout(() => this.advance(rt, target), delay);
  }

  // BEFORE EACH HOP: IF IT CROSSES INTO ANOTHER PAINTER LAYER, SWAP LAYERS FIRST WHILE THE SPRITE STANDS STILL
  private advance(rt: Runtime, target: WalkerTarget): void {
    rt.timer = null;
    const next = rt.queue[0];
    if (!next) {
      this.settle(rt, target);
      this.publishAll();
      return;
    }
    const band = bandOf(next.node.x, next.node.y);
    if (band !== rt.view.band) {
      rt.view = { ...rt.view, band, hopMs: 0 };
      this.publishAll();
      rt.timer = setTimeout(() => this.hop(rt, target), HANDOFF_MS);
      return;
    }
    this.hop(rt, target);
  }

  private hop(rt: Runtime, target: WalkerTarget): void {
    rt.timer = null;
    const step = rt.queue[0];
    if (!step) {
      this.settle(rt, target);
      this.publishAll();
      return;
    }
    const from = rt.view;
    const urgent = rosterUrgent && target.place === "server" && from.place !== "entering";
    const pace = urgent || target.hurry ? RUN_SPEED_TILES_PER_S : WALK_SPEED_TILES_PER_S;
    const speed = pace * (0.94 + seedOf(target.id) % 13 / 100) * (target.speed ?? 1);
    // sitting down and getting up take a deliberate beat, however short the hop is
    const seatTransition = from.seated || Boolean(step.node.seat) || from.nodeId.startsWith("seat-");
    const now = Date.now();
    // the last hop (the destination itself) and seats are exact; corridor points may sidestep
    const intermediate = rt.queue.length > 1 && !step.node.seat && step.pauseMs === 0;
    const point = intermediate ? this.sidestep(rt, from, step.node, rt.queue[1]?.node) : step.node;
    const hopMs = Math.max(hopDurationMs(from, point, speed), seatTransition ? SEAT_TRANSITION_MS : 0);
    const eta = now + hopMs;
    // TIME-SLOT RESERVATION OF CORRIDOR POINTS: wait for whoever entered the point just before, or
    // for a walker with right of way heading into it, but never longer than MAX_YIELD_MS in total
    if (rt.waitingSince === 0) rt.waitingSince = now;
    if (now - rt.waitingSince < MAX_YIELD_MS) {
      for (const other of this.runtimes.values()) {
        if (other === rt || other.priority < rt.priority) continue;
        let clearAt = 0;
        if (other.view.nodeId === step.node.id && other.clearAt > eta) clearAt = other.clearAt;
        else if (other.priority > rt.priority && other.timer && other.queue[0]?.node.id === step.node.id) {
          clearAt = Math.max(other.busyUntil, now) + NODE_GAP_MS;
        }
        if (clearAt <= eta) continue;
        rt.fromRest = true;
        rt.timer = setTimeout(() => this.hop(rt, target), Math.min(clearAt - eta, MAX_YIELD_MS));
        return;
      }
    }
    rt.waitingSince = 0;
    rt.queue.shift();
    const facing = facingForMove(from, point, from.facing);
    // the route stops after this hop when nothing follows or when it pauses here (a check-in)
    const stopsHere = rt.queue.length === 0 || step.pauseMs > 0;
    rt.fromNodeId = from.nodeId;
    rt.view = {
      ...from,
      nodeId: step.node.id,
      x: point.x,
      y: point.y,
      z: 0,
      hopMs,
      facing,
      heading: headingForMove(from, point, facing, from.heading),
      easing: hopEasing(rt.fromRest, stopsHere),
      seated: false,
      band: bandOf(step.node.x, step.node.y),
    };
    rt.fromRest = stopsHere;
    rt.busyUntil = eta;
    rt.clearAt = eta + step.pauseMs + NODE_GAP_MS;
    this.publishAll();

    rt.timer = setTimeout(() => {
      rt.timer = null;
      step.onReach?.();
      if (rt.queue.length === 0) {
        this.settle(rt, target);
        this.publishAll();
        return;
      }
      if (step.pauseMs > 0) {
        // a beat at the counter: turn to face the camera while waiting
        rt.view = { ...rt.view, hopMs: 0, heading: frontHeading(rt.view.facing) };
        this.publishAll();
        rt.timer = setTimeout(() => this.advance(rt, target), step.pauseMs);
        return;
      }
      this.advance(rt, target);
    }, hopMs);
  }

  // PERSONAL SPACE: passing a corridor point next to somebody standing still, or meeting somebody
  // head-on along the same edge, shifts this walker's point sideways (away from them, keeping right)
  // by up to MAX_SIDESTEP, unless that would clip furniture. The node itself stays the same.
  private sidestep(rt: Runtime, from: WalkerView, node: GraphNode, next: GraphNode | undefined): { x: number; y: number } {
    const dx = node.x - from.x;
    const dy = node.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return node;
    // right-hand normal of the travel direction
    const nx = -dy / len;
    const ny = dx / len;
    let shift = 0;
    const now = Date.now();
    for (const other of this.runtimes.values()) {
      if (other === rt) continue;
      const still = other.timer === null || other.busyUntil <= now;
      const ox = other.view.x - node.x;
      const oy = other.view.y - node.y;
      const dist = Math.hypot(ox, oy);
      if (still && dist < PERSONAL_SPACE) {
        const side = ox * nx + oy * ny >= 0 ? -1 : 1;
        shift += side * (PERSONAL_SPACE - dist);
      } else if (!still && other.view.nodeId === from.nodeId && other.fromNodeId === node.id) {
        // head-on along the same edge: both keep right
        shift += 0.14;
      }
    }
    shift = Math.max(-MAX_SIDESTEP, Math.min(MAX_SIDESTEP, shift));
    if (Math.abs(shift) < 0.02) return node;
    const p = { x: node.x + nx * shift, y: node.y + ny * shift };
    if (insideFurniture(p.x, p.y) || !segmentClear(from.x, from.y, p.x, p.y)) return node;
    if (next && !segmentClear(p.x, p.y, next.x, next.y)) return node;
    return p;
  }

  // ARRIVED: SIT DOWN OR STAND, AND TURN TO FACE WHATEVER THE SPOT IS FOR
  private settle(rt: Runtime, target: WalkerTarget): void {
    const node = this.graph.nodes.get(rt.targetNodeId);
    const facing = node?.face ?? rt.view.facing;
    rt.fromRest = true;
    rt.view = {
      ...rt.view,
      seated: Boolean(node?.seat),
      facing,
      heading: restingHeading(rt.targetNodeId, facing, node),
      place: target.place,
      x: node?.x ?? rt.view.x,
      y: node?.y ?? rt.view.y,
      mug: target.mug,
      z: node?.z ?? 0,
      hopMs: 0,
    };
  }

  private publishAll(): void {
    const views = [...this.runtimes.values()].map((rt) => rt.view);
    this.sink.publish(views, views.some((v) => isServerNode(v.nodeId)));
  }
}

// the app-wide stage, driven by RosterDirector
export const rosterChoreographer = new RosterChoreographer();
