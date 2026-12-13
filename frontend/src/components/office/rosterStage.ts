import { seedOf } from "./workerRig";
import { create } from "zustand";
import { WalkerBand, WalkerPlace, bandOf } from "./rosterPlan";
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

export interface WalkerView {
  id: string;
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
  place: WalkerPlace | "entering";
  destination?: WalkerPlace;
  mug: boolean;
}

export interface WalkerTarget {
  id: string;
  nodeId: string;
  place: WalkerPlace;
  mug: boolean;
  // a brand-new hire walks in through reception; anyone else already on the books just stands at the target
  fresh: boolean;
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

function restingHeading(nodeId: string, facing: "left" | "right"): Heading {
  if (nodeId.startsWith("rack-front-") || nodeId === NODE.loungeCoffee) return "ne";
  return frontHeading(facing);
}

interface StageSink {
  publish: (walkers: WalkerView[], serverRoomOccupied: boolean) => void;
  checkIn: () => void;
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

  dispose(): void {
    for (const rt of this.runtimes.values()) if (rt.timer) clearTimeout(rt.timer);
    this.runtimes.clear();
    this.sink.publish([], false);
  }

  private viewAt(target: WalkerTarget, node: GraphNode, place: WalkerView["place"]): WalkerView {
    const facing = node.face ?? "right";
    return {
      id: target.id,
      nodeId: node.id,
      x: node.x,
      y: node.y,
      z: node.z ?? 0,
      hopMs: 0,
      facing,
      heading: restingHeading(node.id, facing),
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
    const speed = (urgent ? RUN_SPEED_TILES_PER_S : WALK_SPEED_TILES_PER_S) * (0.94 + seedOf(target.id) % 13 / 100);
    // sitting down and getting up take a deliberate beat, however short the hop is
    const seatTransition = from.seated || Boolean(step.node.seat) || from.nodeId.startsWith("seat-");
    const hopMs = Math.max(hopDurationMs(from, step.node, speed), seatTransition ? SEAT_TRANSITION_MS : 0);
    const eta = Date.now() + hopMs;
    for (const other of this.runtimes.values()) {
      if (other === rt || other.view.nodeId !== step.node.id || other.clearAt <= eta) continue;
      rt.fromRest = true;
      rt.timer = setTimeout(() => this.hop(rt, target), other.clearAt - eta);
      return;
    }
    rt.queue.shift();
    const facing = facingForMove(from, step.node, from.facing);
    // the route stops after this hop when nothing follows or when it pauses here (a check-in)
    const stopsHere = rt.queue.length === 0 || step.pauseMs > 0;
    rt.view = {
      ...from,
      nodeId: step.node.id,
      x: step.node.x,
      y: step.node.y,
      z: 0,
      hopMs,
      facing,
      heading: headingForMove(from, step.node, facing, from.heading),
      easing: hopEasing(rt.fromRest, stopsHere),
      seated: false,
      band: bandOf(step.node.x, step.node.y),
    };
    rt.fromRest = stopsHere;
    rt.busyUntil = eta;
    rt.clearAt = eta + step.pauseMs + 370;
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

  // ARRIVED: SIT DOWN OR STAND, AND TURN TO FACE WHATEVER THE SPOT IS FOR
  private settle(rt: Runtime, target: WalkerTarget): void {
    const node = this.graph.nodes.get(rt.targetNodeId);
    const facing = node?.face ?? rt.view.facing;
    rt.fromRest = true;
    rt.view = {
      ...rt.view,
      seated: Boolean(node?.seat),
      facing,
      heading: restingHeading(rt.targetNodeId, facing),
      place: target.place,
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
