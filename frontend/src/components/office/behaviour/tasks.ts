// THE TASK LIBRARY. A task = who may do it (roles, routines, crisis phases), how much they want to
// right now (a utility from visual traits and context), and a plan (steps + reservations, and for
// interactions the participants and their slots). To add a task: append a TaskDef to TASKS (or a
// trigger to DIRECTOR_TASKS for things the office as a whole decides), then add a case to the
// headless simulation test (behaviour/lifeSim.test.ts). See docs/art-direction/BEHAVIOUR_SYSTEM.md.
import type { GridPoint } from "../officeGeometry";
import { LIVE, NODE, OFFICE_GRAPH, seatFrontNodeId } from "../waypointGraph";
import { TECHNICIAN_INTERVAL_MS, VISITOR_INTERVAL_MS, technicianWelcome, visitorsWelcome, AMBIENT_CAP } from "./cast";
import type { CrisisPhase } from "./crisis";
import type { LifeSim } from "./lifeSim";
import type { Actor, InteractionKind, Run, Step } from "./model";
import { spotKey } from "./reservations";
import type { Spot, SpotUse } from "./spots";
import type { ActorRole, Pose, StagePlace } from "./types";

export interface TaskDef {
  id: string;
  roles: readonly ActorRole[];
  routines: readonly Actor["routine"][];
  phases: readonly CrisisPhase[];
  cooldownMs: [number, number];
  utility: (sim: LifeSim, a: Actor) => number;
  // start the task (claims included); false when it cannot happen right now
  plan: (sim: LifeSim, a: Actor) => boolean;
}

const CALM: CrisisPhase[] = ["calm", "relief"];
const DAYTIME: CrisisPhase[] = ["calm", "attentive", "relief"];
const VIDEO_WALL: GridPoint = { x: 26.5, y: 5.4 };

// a busy office takes shorter, rarer breaks; a relieved one drifts back to them
function phaseFactor(sim: LifeSim): number {
  return sim.phase === "attentive" ? 0.45 : sim.phase === "relief" ? 0.6 : 1;
}

const go = (nodeId: string, place: StagePlace): Step => ({ kind: "go", nodeId, place });
const act = (ms: number, pose: Pose): Step => ({ kind: "do", ms, pose });

function engineerPlace(a: Actor): "desk" | "reserve" | "lounge" {
  const p = a.eng?.baseline.place;
  return p === "reserve" ? "reserve" : p === "lounge" ? "lounge" : "desk";
}

function workPlace(a: Actor): "desk" | "lounge" | "ambient" {
  if (a.kind === "ambient") return "ambient";
  return a.routine === "resting" ? "lounge" : "desk";
}

function breakPlace(a: Actor): "lounge" | "ambient" {
  return a.kind === "ambient" ? "ambient" : "lounge";
}

function pickFree(sim: LifeSim, use: SpotUse, a: Actor): Spot | undefined {
  return a.rng.pick(sim.freeSpots(use, a.id));
}

// the standing spot in front of a seated engineer's chair, and the visitor spot beside it
export function deskSlots(seatNode: string): { stand: string; visit: string; screen: GridPoint } | null {
  const seat = OFFICE_GRAPH.nodes.get(seatNode);
  if (!seat) return null;
  let stand: string;
  let visit: string;
  if (seatNode.startsWith("seat-reserve-")) {
    const i = seatNode.slice("seat-reserve-".length);
    stand = `front-reserve-${i}`;
    visit = `approach-reserve-${i}`;
  } else if (seatNode.startsWith("seat-")) {
    const serviceId = seatNode.slice("seat-".length);
    stand = seatFrontNodeId(serviceId);
    visit = `approach-${serviceId}`;
  } else return null;
  if (!OFFICE_GRAPH.nodes.has(stand) || !OFFICE_GRAPH.nodes.has(visit)) return null;
  return { stand, visit, screen: { x: seat.x, y: seat.y - 0.62 } };
}

function freePartners(sim: LifeSim, a: Actor, filter: (o: Actor) => boolean): Actor[] {
  return sim
    .actors()
    .filter((o) => o !== a && filter(o) && sim.isFree(o))
    .sort((x, y) => y.traits.sociability - x.traits.sociability || x.id.localeCompare(y.id));
}

// ---- interactions -----------------------------------------------------------------------------

interface SlotPlan {
  actor: Actor;
  nodeId: string;
  place: "desk" | "reserve" | "lounge" | "ambient" | "server";
  lead?: boolean;
  before?: Step[];
  after?: Step[];
  screen?: GridPoint;
  carryMug?: boolean;
}

// START AN INTERACTION: every participant walks to their slot, waits for the others, then takes part
export function startInteraction(
  sim: LifeSim,
  kind: InteractionKind,
  task: string,
  slots: SlotPlan[],
  durationMs: number,
  opts: { crisis?: boolean; hurry?: boolean; gatherMs?: number } = {}
): boolean {
  if (slots.length < 2) return false;
  const ix = sim.makeInteraction(kind, slots.map((s) => ({ actor: s.actor, nodeId: s.nodeId, lead: s.lead, screen: s.screen })), durationMs, opts.gatherMs);
  const assignments: Array<[Actor, Run]> = slots.map((s) => {
    const steps: Step[] = [...(s.before ?? []), go(s.nodeId, s.place), { kind: "meet", interactionId: ix.id }, ...(s.after ?? [])];
    const run = sim.newRun(task, steps, {
      secondary: !opts.crisis,
      crisis: opts.crisis,
      hurry: opts.hurry,
      priority: opts.crisis ? 5 : 0,
      claims: [spotKey(s.nodeId)],
      carry: s.carryMug ? { mug: true } : {},
    });
    return [s.actor, run];
  });
  return sim.startRuns(assignments, ix);
}

const dur = (a: Actor, min: number, max: number) => Math.round(a.rng.range(min, max));

// ---- default routines --------------------------------------------------------------------------

function restSpots(sim: LifeSim, a: Actor): Spot[] {
  // a confirmed coffee break (support games) goes to the machine first
  const pref = a.eng?.duty?.breakCoffee ? "coffee" : a.traits.breakPreference;
  const order: SpotUse[] =
    pref === "cafe" ? ["stool", "sofa", "rest-seat", "beanbag", "coffee", "chat", "window"]
      : pref === "coffee" ? ["coffee", "chat", "rest-seat", "stool", "sofa", "beanbag", "window"]
        : pref === "window" ? ["window", "rest-seat", "sofa", "stool", "coffee", "chat", "beanbag"]
          : ["rest-seat", "sofa", "beanbag", "coffee", "stool", "chat", "window"];
  const out: Spot[] = [];
  for (const use of order) out.push(...sim.freeSpots(use, a.id));
  return out;
}

function restPose(spot: Spot): Pose {
  if (spot.uses.includes("coffee")) return { task: "default-rest", heading: "ne", gestures: ["sip", "look"], lookAt: spot.lookAt };
  if (spot.uses.includes("window")) return { task: "default-rest", activity: "phone", lookAt: spot.lookAt };
  if (spot.seat) return { task: "default-rest", lounging: spot.lounging, gestures: ["look", "sip", "stretch"], lookAt: spot.lookAt };
  return { task: "default-rest", activity: "drink", lookAt: spot.lookAt };
}

// THE ROUTINE'S OWN TASK when nothing else is chosen: always has an end, so the selector looks again
export function defaultRun(sim: LifeSim, a: Actor): Run | null {
  const phase = sim.phase;
  if (a.kind === "engineer") {
    const eng = a.eng!;
    if (a.routine === "arriving") return null;
    if (a.routine === "responding") {
      const critical = phase === "critical";
      const n = Math.floor((sim.elapsed / 7000) % 2);
      // a field visit (support games) does what the server says this phase is: inspect, repair, test
      const visitActivity = eng.duty?.fieldKit ? eng.duty.activity : undefined;
      const pose: Pose = { task: "respond", activity: visitActivity ?? (n === 0 ? "inspect" : "diagnose"), heading: "ne" };
      return sim.newRun("respond", [go(eng.baseline.nodeId, "server"), act(7000, pose)], {
        secondary: false,
        crisis: true,
        hurry: critical || Boolean(eng.duty?.hurry),
        priority: 10,
        carry: critical || eng.duty?.fieldKit ? { laptop: true } : {},
      });
    }
    if (a.routine === "resting") {
      const current = sim.spot(a.nodeId);
      let spot = current && sim.spotUsable(current.id, a.id) && a.rng.chance(0.6) && restSpots(sim, a).includes(current) ? current : undefined;
      // a confirmed coffee break (support games) goes to the nearby lounge espresso when it is free
      if (!spot && eng.duty?.breakCoffee) {
        const own = sim.spot(eng.baseline.nodeId);
        if (own && sim.spotUsable(own.id, a.id)) spot = own;
      }
      spot ??= restSpots(sim, a)[0];
      if (!spot) return null;
      return sim.newRun("default-rest", [go(spot.id, "lounge"), act(dur(a, 30_000, 80_000), restPose(spot))], {
        carry: spot.uses.includes("coffee") || spot.uses.includes("stool") ? { mug: true } : {},
      });
    }
    // support games: the pose follows the confirmed work (call, listening, fix, relief, call-over)
    const duty = eng.duty;
    if (duty && !duty.breakCoffee) {
      const dutyPose: Pose = { task: "support-duty", activity: duty.activity, typing: duty.typing ?? true };
      const hold = duty.activity === "relieved" || duty.activity === "talk" ? dur(a, 2600, 3600) : 60_000;
      // coming back from a field visit: the toolkit stays in hand until the person sits down
      return sim.newRun("support-duty", [go(eng.baseline.nodeId, engineerPlace(a)), act(hold, dutyPose)], {
        secondary: false,
        priority: 8,
        hurry: Boolean(duty.hurry),
        carry: duty.fieldKit ? { laptop: true } : {},
      });
    }
    // working or pinned: at the desk. a busy office glances at the monitors more often
    const pose: Pose = phase === "calm" || phase === "relief" ? { task: "default-work" } : { task: "default-work", gestures: ["look", "watch"] };
    return sim.newRun("default-work", [go(eng.baseline.nodeId, engineerPlace(a)), act(dur(a, 20_000 + a.traits.focus * 15_000, 45_000 + a.traits.focus * 40_000), pose)]);
  }

  switch (a.role) {
    case "visitor":
    case "technician":
      return sim.newRun("leave", [go(NODE.entrance, "ambient"), { kind: "leave" }], { secondary: false });
    case "barista":
      return sim.newRun("default-post", [
        go(a.home!, "ambient"),
        act(3200, { task: "default-post", brewing: true, heading: "nw" }),
        act(dur(a, 5000, 9000), { task: "default-post", activity: "wait", lookAt: { x: 24.9, y: 11.4 } }),
      ]);
    case "patron": {
      const current = sim.spot(a.nodeId);
      const valid = (s: Spot | undefined) => s && (s.uses.includes("stool") || s.uses.includes("sofa") || s.uses.includes("beanbag")) && sim.spotUsable(s.id, a.id);
      const spot = valid(current) && a.rng.chance(0.7) ? current! : sim.spot(sim.pickPatronSpot(a.id) ?? "");
      if (!spot) return null;
      return sim.newRun("default-cafe", [go(spot.id, "ambient"), act(dur(a, 25_000, 50_000), { ...restPose(spot), task: "default-cafe" })], {
        carry: spot.uses.includes("stool") ? { mug: true } : {},
      });
    }
    case "operator": {
      const critical = phase === "critical" || phase === "attentive";
      return sim.newRun("default-post", [
        go(a.home!, "ambient"),
        act(dur(a, 15_000, 30_000), { task: "default-post", typing: true, gestures: critical ? ["look", "watch"] : ["look"] }),
      ]);
    }
    case "executive":
    default: {
      const home = a.home!;
      const seated = Boolean(sim.spot(home)?.seat);
      const pose: Pose = seated
        ? { task: "default-post", lounging: true, gestures: ["look", "crossArms"] }
        : { task: "default-post", activity: phase === "critical" || a.rng.chance(0.5) ? "phone" : "think", lookAt: sim.spot(home)?.lookAt };
      return sim.newRun("default-post", [go(home, "ambient"), act(dur(a, 15_000, 35_000), pose)]);
    }
  }
}

// ---- the library -------------------------------------------------------------------------------

const ENGINEER_FREE: Actor["routine"][] = ["working"];
const ENGINEER_ANY: Actor["routine"][] = ["working", "resting"];

export const TASKS: TaskDef[] = [
  {
    id: "coffee",
    roles: ["engineer"],
    routines: ENGINEER_FREE,
    phases: DAYTIME,
    cooldownMs: [120_000, 240_000],
    utility: (sim, a) => (0.3 + (1 - (a.eng?.stamina ?? 80) / 100) * 0.4 + (a.traits.breakPreference === "coffee" ? 0.3 : 0)) * phaseFactor(sim),
    plan: (sim, a) => {
      if (!sim.spotUsable(NODE.loungeCoffee, a.id)) return false;
      const run = sim.newRun("coffee", [
        go(NODE.loungeCoffee, "lounge"),
        act(1400, { task: "coffee", brewing: true, heading: "ne" }),
        act(dur(a, 5000, 9000), { task: "coffee", activity: "drink", heading: "sw" }),
      ], { carry: { mug: true }, carryFrom: 2 });
      return sim.startRuns([[a, run]]);
    },
  },
  {
    id: "coffee-chat",
    roles: ["engineer"],
    routines: ENGINEER_ANY,
    phases: CALM,
    cooldownMs: [150_000, 280_000],
    utility: (sim, a) => (0.2 + a.traits.sociability * 0.5) * phaseFactor(sim),
    plan: (sim, a) => {
      if (!sim.spotUsable(NODE.loungeCoffee, a.id) || !sim.spotUsable(LIVE.loungeChat, a.id)) return false;
      const partner = freePartners(sim, a, (o) => o.kind === "engineer" && (o.routine === "working" || o.routine === "resting"))[0];
      if (!partner) return false;
      return startInteraction(sim, "chat", "coffee-chat", [
        { actor: a, nodeId: NODE.loungeCoffee, place: "lounge", lead: true, carryMug: true },
        { actor: partner, nodeId: LIVE.loungeChat, place: "lounge" },
      ], dur(a, 10_000, 18_000));
    },
  },
  {
    id: "desk-help",
    roles: ["engineer", "executive"],
    routines: ["working", "ambient"],
    phases: DAYTIME,
    cooldownMs: [140_000, 260_000],
    utility: (sim, a) =>
      a.kind === "ambient" ? (sim.phase === "calm" ? 0.12 : 0) : (0.18 + a.traits.sociability * 0.35 + (sim.phase === "attentive" ? 0.3 : 0)) * (sim.phase === "relief" ? 0.6 : 1),
    plan: (sim, a) => {
      const hosts = freePartners(sim, a, (o) => o.kind === "engineer" && o.routine === "working" && sim.settledAt(o, o.eng!.baseline.nodeId));
      for (const host of hosts.slice(0, 3)) {
        const slots = deskSlots(host.eng!.baseline.nodeId);
        if (!slots || !sim.spotUsable(slots.stand, host.id) || !sim.spotUsable(slots.visit, a.id)) continue;
        const ok = startInteraction(sim, "desk-help", a.kind === "ambient" ? "manager-check-in" : "desk-help", [
          { actor: host, nodeId: slots.stand, place: engineerPlace(host), lead: true, screen: slots.screen },
          { actor: a, nodeId: slots.visit, place: workPlace(a) === "lounge" ? "desk" : workPlace(a) },
        ], dur(a, 12_000, 22_000));
        if (ok) return true;
      }
      return false;
    },
  },
  {
    id: "standup",
    roles: ["engineer"],
    routines: ENGINEER_FREE,
    phases: ["calm", "attentive"],
    cooldownMs: [240_000, 400_000],
    utility: (sim, a) => ((sim.clocks.get("standup") ?? 0) > sim.now ? 0 : 0.15 + a.traits.sociability * 0.3 + a.traits.organisation * 0.2),
    plan: (sim, a) => {
      const spots = [LIVE.huddleBoard, LIVE.huddleA, LIVE.huddleB, LIVE.huddleC].filter((id) => sim.spotUsable(id));
      if (spots.length < 3 || !spots.includes(LIVE.huddleBoard)) return false;
      const team = [a, ...freePartners(sim, a, (o) => o.kind === "engineer" && o.routine === "working")].slice(0, Math.min(4, spots.length));
      if (team.length < 2) return false;
      team.sort((x, y) => (y.eng?.level ?? 1) - (x.eng?.level ?? 1) || x.id.localeCompare(y.id));
      const audience = spots.filter((id) => id !== LIVE.huddleBoard);
      const ok = startInteraction(sim, "standup", "standup", team.map((m, i) => ({
        actor: m,
        nodeId: i === 0 ? LIVE.huddleBoard : audience[i - 1],
        place: "desk" as const,
        lead: i === 0,
      })), dur(a, 18_000, 30_000));
      if (ok) sim.clocks.set("standup", sim.now + 150_000);
      return ok;
    },
  },
  {
    id: "pingpong",
    roles: ["engineer"],
    routines: ENGINEER_ANY,
    phases: CALM,
    cooldownMs: [200_000, 360_000],
    utility: (sim, a) => (a.traits.energy * 0.45 + (a.traits.breakPreference === "pingpong" ? 0.35 : 0)) * phaseFactor(sim),
    plan: (sim, a) => {
      if (!sim.spotUsable(LIVE.pingpongWest, a.id) || !sim.spotUsable(LIVE.pingpongEast, a.id)) return false;
      const partner = freePartners(sim, a, (o) => o.kind === "engineer" && o.traits.energy > 0.35 && (o.routine === "working" || o.routine === "resting"))[0];
      if (!partner) return false;
      return startInteraction(sim, "pingpong", "pingpong", [
        { actor: a, nodeId: LIVE.pingpongWest, place: "lounge", lead: true },
        { actor: partner, nodeId: LIVE.pingpongEast, place: "lounge" },
      ], dur(a, 15_000, 28_000));
    },
  },
  {
    id: "window-call",
    roles: ["engineer"],
    routines: ENGINEER_FREE,
    phases: DAYTIME,
    cooldownMs: [180_000, 320_000],
    utility: (sim, a) => 0.12 + (a.traits.breakPreference === "window" ? 0.3 : 0),
    plan: (sim, a) => {
      if (!sim.spotUsable(LIVE.openWindow, a.id)) return false;
      const spot = sim.spot(LIVE.openWindow)!;
      return sim.startRuns([[a, sim.newRun("window-call", [go(spot.id, "desk"), act(dur(a, 9000, 16_000), { task: "window-call", activity: "phone", lookAt: spot.lookAt })])]]);
    },
  },
  {
    id: "cafe-visit",
    roles: ["engineer", "operator"],
    routines: ["working", "resting", "ambient"],
    phases: CALM,
    cooldownMs: [200_000, 360_000],
    utility: (sim, a) => (0.12 + (a.traits.breakPreference === "cafe" ? 0.35 : 0) + (a.role === "operator" ? 0.15 : 0)) * phaseFactor(sim),
    plan: (sim, a) => {
      const spot = pickFree(sim, "stool", a);
      if (!spot) return false;
      const barista = sim.actors().find((o) => o.role === "barista" && sim.isFree(o, 4000));
      if (barista && a.traits.sociability > 0.3) {
        return startInteraction(sim, "barista-chat", "cafe-visit", [
          { actor: a, nodeId: spot.id, place: breakPlace(a), carryMug: true },
          { actor: barista, nodeId: barista.home!, place: "ambient", lead: true },
        ], dur(a, 9000, 15_000));
      }
      return sim.startRuns([[a, sim.newRun("cafe-visit", [go(spot.id, breakPlace(a)), act(dur(a, 12_000, 20_000), { task: "cafe-visit", gestures: ["sip", "look"], lookAt: spot.lookAt })], { carry: { mug: true } })]]);
    },
  },
  {
    id: "noc-visit",
    roles: ["engineer", "executive"],
    routines: ["working", "ambient"],
    phases: ["calm", "attentive"],
    cooldownMs: [200_000, 360_000],
    utility: (sim, a) => (a.kind === "ambient" ? 0.22 : 0.08 + a.traits.sociability * 0.1) * (sim.phase === "attentive" ? 1.5 : 1),
    plan: (sim, a) => {
      const spot = pickFree(sim, "watch", a);
      if (!spot) return false;
      return sim.startRuns([[a, sim.newRun("noc-visit", [go(spot.id, workPlace(a)), act(dur(a, 8000, 15_000), { task: "noc-visit", activity: "think", lookAt: spot.lookAt })])]]);
    },
  },
  {
    id: "lounge-chat",
    roles: ["engineer", "patron"],
    routines: ["resting", "ambient"],
    phases: DAYTIME,
    cooldownMs: [90_000, 200_000],
    utility: (_sim, a) => 0.1 + a.traits.sociability * 0.55,
    plan: (sim, a) => {
      const pairs: Array<[string, string]> = [
        [NODE.loungeSofaA, NODE.loungeSofaB],
        [LIVE.eastSofaA, LIVE.eastSofaB],
        [LIVE.cafeSofaA, LIVE.cafeSofaB],
        [LIVE.cafeBeanbagA, LIVE.cafeBeanbagB],
        [NODE.loungeCoffee, LIVE.loungeChat],
      ];
      const partner = freePartners(sim, a, (o) => (o.kind === "engineer" && o.routine === "resting") || o.role === "patron")[0];
      if (!partner) return false;
      const usable = pairs.filter(([p, q]) => {
        if (a.role === "patron" && sim.spot(p)?.zone !== "cafe") return false;
        return sim.spotUsable(p, a.id) && sim.spotUsable(q, partner.id) && sim.spotUsable(p, partner.id) && sim.spotUsable(q, a.id);
      });
      const pair = a.rng.pick(usable);
      if (!pair) return false;
      return startInteraction(sim, "lounge-chat", "lounge-chat", [
        { actor: a, nodeId: pair[0], place: breakPlace(a), lead: true },
        { actor: partner, nodeId: pair[1], place: breakPlace(partner) },
      ], dur(a, 14_000, 28_000));
    },
  },
  {
    id: "board-game",
    roles: ["patron", "engineer"],
    routines: ["ambient", "resting"],
    phases: CALM,
    cooldownMs: [160_000, 300_000],
    utility: (_sim, a) => 0.15 + a.traits.organisation * 0.3,
    plan: (sim, a) => {
      if (!sim.spotUsable(LIVE.cafeGameWest, a.id) || !sim.spotUsable(LIVE.cafeGameSouth, a.id)) return false;
      const partner = freePartners(sim, a, (o) => o.role === "patron" || (o.kind === "engineer" && o.routine === "resting"))[0];
      if (!partner) return false;
      return startInteraction(sim, "board-game", "board-game", [
        { actor: a, nodeId: LIVE.cafeGameWest, place: breakPlace(a), lead: true },
        { actor: partner, nodeId: LIVE.cafeGameSouth, place: breakPlace(partner) },
      ], dur(a, 20_000, 35_000));
    },
  },
  {
    id: "exec-metrics",
    roles: ["executive"],
    routines: ["ambient"],
    phases: ["calm", "attentive", "relief"],
    cooldownMs: [120_000, 220_000],
    utility: () => 0.4,
    plan: (sim, a) => {
      const other = freePartners(sim, a, (o) => o.role === "executive")[0];
      if (!other || !sim.spotUsable(LIVE.execTalkA, a.id) || !sim.spotUsable(LIVE.execTalkB, other.id)) return false;
      return startInteraction(sim, "exec-metrics", "exec-metrics", [
        { actor: a, nodeId: LIVE.execTalkA, place: "ambient", lead: true },
        { actor: other, nodeId: LIVE.execTalkB, place: "ambient" },
      ], dur(a, 15_000, 25_000));
    },
  },
  {
    id: "operator-wall",
    roles: ["operator"],
    routines: ["ambient"],
    phases: ["calm", "attentive"],
    cooldownMs: [90_000, 180_000],
    utility: (sim) => (sim.phase === "attentive" ? 0.5 : 0.25),
    plan: (sim, a) => {
      const spot = pickFree(sim, "watch", a);
      if (!spot) return false;
      return sim.startRuns([[a, sim.newRun("operator-wall", [go(spot.id, "ambient"), act(dur(a, 7000, 12_000), { task: "operator-wall", activity: "point-screen", lookAt: VIDEO_WALL })])]]);
    },
  },
  {
    // critical: executives come and watch the video wall (or take calls in their office)
    id: "exec-watch",
    roles: ["executive"],
    routines: ["ambient"],
    phases: ["critical"],
    cooldownMs: [20_000, 30_000],
    utility: () => 1,
    plan: (sim, a) => {
      const spot = pickFree(sim, "watch", a);
      if (!spot) return false;
      return sim.startRuns([[a, sim.newRun("exec-watch", [go(spot.id, "ambient"), act(dur(a, 18_000, 30_000), { task: "exec-watch", activity: a.rng.chance(0.5) ? "phone" : "think", lookAt: VIDEO_WALL })], { secondary: false, crisis: true, priority: 5 })]]);
    },
  },
];

// ---- director triggers: what the office as a whole decides -------------------------------------

type DirectorTask = (sim: LifeSim) => void;

const crisisFree = (sim: LifeSim, o: Actor) =>
  o.present && o.kind === "engineer" && o.routine === "working" && o.reactAt === null && o.arrived && (!o.run || o.run.task.startsWith("default"));

// CRITICAL: an emergency meeting in the war room (the huddle space): the most senior free engineer
// leads, one to three others join. Responders stay at their racks; pinned engineers at their desks.
const warRoom: DirectorTask = (sim) => {
  if (sim.phase !== "critical" || (sim.clocks.get("war-room") ?? 0) > sim.now) return;
  if ([...sim.interactions.values()].some((ix) => ix.kind === "war-room" && ix.phase !== "ended")) return;
  const spots = [LIVE.huddleBoard, LIVE.huddleA, LIVE.huddleB, LIVE.huddleC].filter((id) => sim.spotUsable(id));
  if (!spots.includes(LIVE.huddleBoard) || spots.length < 2) return;
  const team = sim.actors().filter((o) => crisisFree(sim, o)).sort((x, y) => (y.eng?.level ?? 1) - (x.eng?.level ?? 1) || x.id.localeCompare(y.id)).slice(0, Math.min(4, spots.length));
  sim.clocks.set("war-room", sim.now + 8000);
  if (team.length < 2) return;
  const audience = spots.filter((id) => id !== LIVE.huddleBoard);
  const ok = startInteraction(sim, "war-room", "war-room", team.map((m, i) => ({
    actor: m,
    nodeId: i === 0 ? LIVE.huddleBoard : audience[i - 1],
    place: "desk" as const,
    lead: i === 0,
    screen: i === 0 ? { x: 10.95, y: 3.0 } : undefined,
  })), Math.round(sim.random().range(25_000, 40_000)), { crisis: true, hurry: true, gatherMs: 30_000 });
  // people get back to their desks for a while before the war room convenes again
  if (ok) sim.clocks.set("war-room", sim.now + [...sim.interactions.values()].filter((ix) => ix.kind === "war-room").reduce((m, ix) => Math.max(m, ix.durationMs), 0) + 45_000);
};

// CRITICAL with a full NOC: an operator briefs an executive at the crisis table
const nocBriefing: DirectorTask = (sim) => {
  if (sim.phase !== "critical" || sim.world.nocStage !== "full" || (sim.clocks.get("noc-briefing") ?? 0) > sim.now) return;
  sim.clocks.set("noc-briefing", sim.now + 10_000);
  const op = sim.actors().find((o) => o.role === "operator" && sim.isFree(o, 0));
  const execs = sim.actors().filter((o) => o.role === "executive" && o.present && o.reactAt === null && (!o.run || o.run.task.startsWith("default") || o.run.task === "exec-watch"));
  const spots = [LIVE.nocTableA, LIVE.nocTableB, LIVE.nocTableC].filter((id) => sim.spotUsable(id));
  if (!op || !execs.length || spots.length < 1 + Math.min(2, execs.length)) return;
  const ok = startInteraction(sim, "noc-briefing", "noc-briefing", [
    { actor: op, nodeId: spots[0], place: "ambient", lead: true, screen: VIDEO_WALL },
    ...execs.slice(0, 2).map((e, i) => ({ actor: e, nodeId: spots[i + 1], place: "ambient" as const })),
  ], Math.round(sim.random().range(20_000, 30_000)), { crisis: true, hurry: true, gatherMs: 35_000 });
  if (ok) sim.clocks.set("noc-briefing", sim.now + 60_000);
};

// RELIEF: a small celebration at the huddle space, led by somebody who fixed it
const celebrate: DirectorTask = (sim) => {
  const due = sim.clocks.get("celebrate-due");
  if (sim.phase !== "relief" || due === undefined || due > sim.now) return;
  if (sim.now - due > 30_000) {
    sim.clocks.delete("celebrate-due");
    return;
  }
  const free = sim.actors().filter((o) => crisisFree(sim, o) && sim.isFree(o, 0));
  const hero = free.find((o) => sim.lastResponders.has(o.id));
  const others = free.filter((o) => o !== hero).sort((x, y) => y.traits.sociability - x.traits.sociability);
  const team = (hero ? [hero, ...others] : others).slice(0, 4);
  const spots = [LIVE.huddleBoard, LIVE.huddleA, LIVE.huddleB, LIVE.huddleC].filter((id) => sim.spotUsable(id));
  if (team.length < 2 || spots.length < team.length) {
    sim.clocks.set("celebrate-due", sim.now + 2000);
    return;
  }
  const ok = startInteraction(sim, "celebrate", "celebrate", team.map((m, i) => ({ actor: m, nodeId: spots[i], place: "desk" as const, lead: i === 0 })), Math.round(sim.random().range(7000, 10_000)), { gatherMs: 30_000 });
  sim.clocks.delete("celebrate-due");
  if (!ok) sim.clocks.set("celebrate-due", sim.now + 2000);
};

// CAREER PROMOTION (M11): colleagues gather at the huddle space for a short round of applause.
// Requested from outside through the "promotion-due" clock; never during a critical period.
const promotion: DirectorTask = (sim) => {
  const due = sim.clocks.get("promotion-due");
  if (due === undefined || due > sim.now) return;
  if (sim.phase === "critical" || sim.now - due > 20_000) {
    sim.clocks.delete("promotion-due");
    return;
  }
  const free = sim.actors().filter((o) => crisisFree(sim, o) && sim.isFree(o, 0));
  const team = free.sort((x, y) => y.traits.sociability - x.traits.sociability).slice(0, 4);
  const spots = [LIVE.huddleBoard, LIVE.huddleA, LIVE.huddleB, LIVE.huddleC].filter((id) => sim.spotUsable(id));
  if (team.length < 2 || spots.length < team.length) {
    sim.clocks.set("promotion-due", sim.now + 1500);
    return;
  }
  const ok = startInteraction(sim, "celebrate", "celebrate", team.map((m, i) => ({ actor: m, nodeId: spots[i], place: "desk" as const, lead: i === 0 })), Math.round(sim.random().range(6000, 8000)), { gatherMs: 20_000 });
  sim.clocks.delete("promotion-due");
  if (!ok) sim.clocks.set("promotion-due", sim.now + 1500);
};

// M08 CRISIS LEAD: a newly assigned lead turns to the team, walks to the huddle board, one or two
// free colleagues join for a short talk and everybody goes back to the desks. Requested from outside
// through a "brief:<id>" clock; colleagues start walking at their own pace (gather window).
const crisisBrief: DirectorTask = (sim) => {
  for (const [key, since] of sim.clocks) {
    if (!key.startsWith("brief:")) continue;
    const lead = sim.actor(key.slice("brief:".length));
    if (!lead || sim.now - since > 40_000) {
      sim.clocks.delete(key);
      continue;
    }
    // a lead at the desk (default run) can stand up at once; one busy elsewhere goes when free
    if (!crisisFree(sim, lead)) continue;
    const spots = [LIVE.huddleA, LIVE.huddleB].filter((id) => sim.spotUsable(id));
    const others = sim.actors().filter((o) => o !== lead && crisisFree(sim, o) && sim.isFree(o, 0)).slice(0, Math.min(2, spots.length));
    if (!sim.spotUsable(LIVE.huddleBoard, lead.id) || others.length === 0) continue;
    const ok = startInteraction(sim, "standup", "crisis-brief", [
      { actor: lead, nodeId: LIVE.huddleBoard, place: "desk", lead: true, screen: { x: 10.95, y: 3.0 } },
      ...others.map((m, i) => ({ actor: m, nodeId: spots[i], place: "desk" as const })),
    ], Math.round(sim.random().range(6000, 9000)), { gatherMs: 20_000 });
    if (ok) sim.clocks.delete(key);
  }
};

// A NEW HIRE IS WELCOMED: a colleague comes over, the newcomer stands up, they greet and chat
const welcome: DirectorTask = (sim) => {
  if (sim.phase === "critical") return;
  for (const [key, since] of sim.clocks) {
    if (!key.startsWith("welcome:")) continue;
    const newcomer = sim.actor(key.slice("welcome:".length));
    if (!newcomer || sim.now - since > 40_000) {
      sim.clocks.delete(key);
      continue;
    }
    if (!sim.isFree(newcomer, 3000)) continue;
    if (newcomer.routine === "resting") {
      // no desk yet: a colleague comes to say hello in the lounge
      const friend = freePartners(sim, newcomer, (o) => o.kind === "engineer" && (o.routine === "working" || o.routine === "resting"))[0];
      const pair = ([[NODE.loungeCoffee, LIVE.loungeChat], [NODE.loungeSofaA, NODE.loungeSofaB], [LIVE.eastSofaA, LIVE.eastSofaB]] as const).find(
        ([p, q]) => sim.spotUsable(p, friend?.id) && sim.spotUsable(q, newcomer.id) && sim.spotUsable(p, newcomer.id)
      );
      if (!friend || !pair) continue;
      const okLounge = startInteraction(sim, "welcome", "welcome", [
        { actor: newcomer, nodeId: pair[1], place: "lounge", lead: true },
        { actor: friend, nodeId: pair[0], place: "lounge" },
      ], Math.round(sim.random().range(8000, 12_000)));
      if (okLounge) sim.clocks.delete(key);
      continue;
    }
    if (newcomer.routine !== "working") continue;
    const slots = deskSlots(newcomer.eng!.baseline.nodeId);
    const colleague = freePartners(sim, newcomer, (o) => o.kind === "engineer" && o.routine === "working")[0];
    if (!slots || !colleague) continue;
    const ok = startInteraction(sim, "welcome", "welcome", [
      { actor: newcomer, nodeId: slots.stand, place: engineerPlace(newcomer), lead: true, screen: slots.screen },
      { actor: colleague, nodeId: slots.visit, place: "desk" },
    ], Math.round(sim.random().range(8000, 12_000)));
    if (ok) sim.clocks.delete(key);
  }
};

function ambientCount(sim: LifeSim): number {
  return sim.actors().filter((a) => a.kind === "ambient").length;
}

function castInput(sim: LifeSim) {
  return { headcount: sim.world.headcount, upgrades: sim.world.upgrades, nocStage: sim.world.nocStage };
}

// A VISITOR: walks in, checks in at reception and waits in the lobby
const visitor: DirectorTask = (sim) => {
  if (sim.phase === "critical" || !visitorsWelcome(castInput(sim))) return;
  const next = sim.clocks.get("visitor") ?? sim.now + 20_000;
  sim.clocks.set("visitor", next);
  if (next > sim.now || ambientCount(sim) >= (sim.world.ambientCap ?? AMBIENT_CAP)) return;
  if (sim.actors().some((a) => a.role === "visitor")) return;
  sim.clocks.set("visitor", sim.now + sim.random().range(...VISITOR_INTERVAL_MS));
  if (!sim.spotUsable(LIVE.lobbyWait)) return;
  const id = `ambient-visitor-${Math.floor(sim.elapsed / 1000)}`;
  const v = sim.spawnAmbient({ id, role: "visitor", home: null, transient: true, rank: 9 }, true, LIVE.lobbyWait);
  if (!v) return;
  const run = sim.newRun("visit-wait", [go(LIVE.lobbyWait, "ambient"), act(Math.round(v.rng.range(40_000, 60_000)), { task: "visit-wait", activity: "wait", heading: "sw" })], { secondary: true });
  sim.startRuns([[v, run]]);
};

// AN EXECUTIVE GREETS THE WAITING VISITOR, THEN THEY MEET IN THE EXECUTIVE SUITE
const hostVisitor: DirectorTask = (sim) => {
  if (sim.phase === "critical") return;
  const v = sim.actors().find((a) => a.role === "visitor" && a.run?.task === "visit-wait" && sim.settledAt(a, LIVE.lobbyWait));
  if (!v) return;
  const exec = sim.actors().filter((a) => a.role === "executive" && sim.isFree(a, 2000)).sort((x, y) => x.id.localeCompare(y.id))[0];
  if (!exec || !sim.spotUsable(LIVE.lobbyHost) || !sim.spotUsable(LIVE.execHost) || !sim.spotUsable(LIVE.execGuest)) return;
  const meeting = sim.makeInteraction("visitor-meeting", [
    { actor: exec, nodeId: LIVE.execHost, lead: true },
    { actor: v, nodeId: LIVE.execGuest },
  ], Math.round(sim.random().range(25_000, 40_000)), 180_000);
  const greet = sim.makeInteraction("greet", [
    { actor: exec, nodeId: LIVE.lobbyHost, lead: true },
    { actor: v, nodeId: LIVE.lobbyWait },
  ], Math.round(sim.random().range(6000, 9000)), 90_000);
  const execRun = sim.newRun("host-visitor", [
    go(LIVE.lobbyHost, "ambient"),
    { kind: "meet", interactionId: greet.id },
    go(LIVE.execHost, "ambient"),
    { kind: "meet", interactionId: meeting.id },
  ], { claims: [spotKey(LIVE.lobbyHost), spotKey(LIVE.execHost)] });
  const visitorRun = sim.newRun("visit", [
    { kind: "meet", interactionId: greet.id },
    go(LIVE.execGuest, "ambient"),
    { kind: "meet", interactionId: meeting.id },
    go(NODE.entrance, "ambient"),
    { kind: "leave" },
  ], { claims: [spotKey(LIVE.lobbyWait), spotKey(LIVE.execGuest)] });
  if (sim.startRuns([[exec, execRun], [v, visitorRun]], greet)) {
    sim.interactions.set(meeting.id, meeting);
  }
};

// A FIELD TECHNICIAN: checks a healthy rack and the vault panel, then leaves
const technician: DirectorTask = (sim) => {
  if (sim.phase === "critical" || !technicianWelcome(castInput(sim))) return;
  const next = sim.clocks.get("technician") ?? sim.now + 45_000;
  sim.clocks.set("technician", next);
  if (next > sim.now || ambientCount(sim) >= (sim.world.ambientCap ?? AMBIENT_CAP)) return;
  if (sim.actors().some((a) => a.role === "technician")) return;
  sim.clocks.set("technician", sim.now + sim.random().range(...TECHNICIAN_INTERVAL_MS));
  const rack = sim.random().pick(sim.freeSpots("rack"));
  if (!rack || !sim.spotUsable(LIVE.vaultPanel)) return;
  const id = `ambient-technician-${Math.floor(sim.elapsed / 1000)}`;
  const t = sim.spawnAmbient({ id, role: "technician", home: null, transient: true, rank: 9 }, true, rack.id);
  if (!t) return;
  const run = sim.newRun("maintenance", [
    go(rack.id, "ambient"),
    act(Math.round(t.rng.range(12_000, 18_000)), { task: "maintenance", activity: "diagnose", heading: "ne", lookAt: rack.lookAt }),
    go(LIVE.vaultPanel, "ambient"),
    act(7000, { task: "maintenance", activity: "inspect", lookAt: { x: 7.6, y: 3.3 } }),
    go(NODE.entrance, "ambient"),
    { kind: "leave" },
  ], { secondary: true, carry: { laptop: true } });
  sim.startRuns([[t, run]]);
};

export const DIRECTOR_TASKS: DirectorTask[] = [warRoom, nocBriefing, celebrate, promotion, crisisBrief, welcome, visitor, hostVisitor, technician];

export type { Pose };
