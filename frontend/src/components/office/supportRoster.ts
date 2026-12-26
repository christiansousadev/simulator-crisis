// SUPPORT GAMES IN THE LIVING OFFICE (B03). Projects the server's support agents onto the same
// behaviour system and sprites the classic roster uses: one actor per agent id, seated at the
// engineering desks, walking to the coffee corner on a confirmed break, and posing according to the
// confirmed state of their work (call at the ear, listening, typing the fix, relief, calling a
// colleague over). The animation never decides anything: it only reflects telemetry.support.

import type { Engineer } from "../../types/game";
import type { SupportAgent, SupportState } from "../../types/support";
import type { CrisisSignal } from "./behaviour/crisis";
import type { EngineerInput, PoseActivity } from "./behaviour/types";
import { DESK_ORDER } from "./officeGeometry";
import { LIVE, NODE, reserveSeatNodeId, seatNodeId } from "./waypointGraph";

export interface SupportDuty {
  // changes whenever the confirmed work changes (a new pose must start)
  key: string;
  activity?: PoseActivity;
  typing?: boolean;
  breakCoffee?: boolean;
  // M03: carrying the toolkit on a field visit (and hurrying at 5x so the walk keeps up)
  fieldKit?: boolean;
  hurry?: boolean;
}

const VISIT_ACTIVITY: Record<string, PoseActivity | undefined> = { inspect: "inspect", repair: "diagnose", test: "point-screen" };

const TIER_LEVEL = { N1: 1, N2: 2, N3: 3 } as const;

export function supportSeatService(agent: Pick<SupportAgent, "seat">): string | null {
  return agent.seat < DESK_ORDER.length ? DESK_ORDER[agent.seat] : null;
}

export function supportSeatNode(agent: Pick<SupportAgent, "seat">): string {
  const service = supportSeatService(agent);
  return service ? seatNodeId(service) : reserveSeatNodeId(agent.seat - DESK_ORDER.length);
}

// WHAT THE PERSON VISIBLY DOES, from the server state only (most recent first)
export function supportDuty(support: SupportState, agent: SupportAgent, fast = false): SupportDuty | undefined {
  const visit = agent.visit;
  if (visit && visit.phase !== "done") {
    if (visit.phase === "return") return { key: `visit:${visit.visit_id}:return`, fieldKit: true, typing: true, hurry: fast };
    return { key: `visit:${visit.visit_id}:${visit.phase}`, fieldKit: true, activity: VISIT_ACTIVITY[visit.phase], hurry: fast };
  }
  const recent = [...support.events].reverse().find(
    (e) => e.agent_id === agent.agent_id && e.tick >= support.tick - 1 && (e.kind === "confirmation_accepted" || e.kind === "escalated")
  );
  if (agent.task?.kind === "break") return { key: `break:${agent.task.task_id}`, breakCoffee: true };
  if (recent && !agent.task) {
    return recent.kind === "confirmation_accepted"
      ? { key: `relief:${recent.seq}`, activity: "relieved", typing: false }
      : { key: `callover:${recent.seq}`, activity: "talk", typing: false };
  }
  if (agent.task?.kind === "solution") return { key: `fix:${agent.task.task_id}`, typing: true };
  // M05: listening at the whiteboard during a training; M06: reading the network or running the failover
  if (agent.task?.kind === "training") return { key: `training:${agent.task.task_id}`, activity: "listen", typing: false };
  if (agent.task && (agent.task.kind === "inspect_segment" || agent.task.kind === "failover")) {
    return { key: `${agent.task.kind}:${agent.task.task_id}`, typing: true };
  }
  // M02: reading a source, reviewing a hypothesis or running a procedure is screen work at the desk
  if (agent.task && ["collect", "hypothesis_review", "runbook", "backup_power", "batch_watch", "onboarding"].includes(agent.task.kind)) {
    return { key: `${agent.task.kind}:${agent.task.task_id}`, typing: agent.task.kind !== "hypothesis_review", activity: agent.task.kind === "hypothesis_review" ? "talk" : undefined };
  }
  if (agent.ticket_id) {
    const ticket = support.tickets.find((t) => t.ticket_id === agent.ticket_id);
    if (ticket?.status === "assigned") return { key: `call:${ticket.ticket_id}`, activity: "phone", typing: false };
    if (ticket) return { key: `listen:${ticket.ticket_id}:${ticket.status}`, activity: "listen", typing: false };
  }
  return undefined;
}

function heldTicket(support: SupportState, agent: SupportAgent) {
  return agent.ticket_id ? support.tickets.find((t) => t.ticket_id === agent.ticket_id) : undefined;
}

export function supportStress(support: SupportState, agent: SupportAgent): number {
  const ticket = heldTicket(support, agent);
  if (!ticket) return support.metrics.backlog.overdue > 2 ? 45 : 15;
  if (ticket.response_violated || ticket.resolution_violated) return 85;
  return ticket.impact === "P1" ? 75 : ticket.impact === "P2" ? 55 : 30;
}

// a visit on its way, inspecting, repairing or testing stands at the real destination node
function onSite(agent: SupportAgent): string | null {
  const v = agent.visit;
  return v && v.phase !== "return" && v.phase !== "done" ? v.destination : null;
}

// M04: the morning team arrives at 05:30 and reads the hand-off at the free desks
export const MORNING_ARRIVAL_TICK = 90;

interface MorningMember {
  owner_id: string;
  name: string;
  tier: SupportAgent["tier"];
}

export function morningTeam(support: SupportState): MorningMember[] {
  if (support.mode_id !== "night_shift" || support.tick < MORNING_ARRIVAL_TICK) return [];
  const handoff = (support.mode_state as { handoff?: { next_shift?: MorningMember[] } }).handoff;
  return handoff?.next_shift ?? [];
}

function morningInputs(support: SupportState): EngineerInput[] {
  const seated = support.agents.filter((a) => !a.remote).length;
  return morningTeam(support).map((m, i): EngineerInput => {
    const seat = { seat: seated + i };
    return {
      id: m.owner_id,
      baseline: { nodeId: supportSeatNode(seat), place: supportSeatService(seat) ? "desk" : "reserve", serviceId: supportSeatService(seat) },
      onCall: "on_duty",
      stamina: 100,
      stress: 10,
      level: TIER_LEVEL[m.tier],
      alarm: true,
      // the first ticks after arriving: a colleague comes over to greet them (B03 welcome)
      fresh: support.tick < MORNING_ARRIVAL_TICK + 2,
      duty: { key: "handoff-read", activity: "listen", typing: false },
    };
  });
}

// M10: who is in the building. Off-duty teams are not drawn, except the team that just handed over,
// which walks out through the entrance during the summary and the first ticks of the next shift.
function survivalPresent(support: SupportState, agent: SupportAgent): boolean {
  if (support.mode_id !== "survival" || !agent.off) return true;
  const state = support.mode_state as { phase?: string; local_tick?: number; summaries?: { kind: string }[] };
  const last = state.summaries?.[state.summaries.length - 1];
  const leaving = state.phase === "summary" || (state.local_tick ?? 99) < 2;
  return Boolean(last && leaving && agent.team === last.kind);
}

function survivalFresh(support: SupportState, agent: SupportAgent): boolean {
  if (support.mode_id !== "survival" || agent.off) return false;
  const state = support.mode_state as { phase?: string; local_tick?: number };
  return state.phase === "summary" || (state.local_tick ?? 99) < 2;
}

export function supportEngineerInputs(support: SupportState, fast = false): EngineerInput[] {
  // the on-call N3 works from home: no walk to the office, the work shows on the panel only
  return support.agents.filter((agent) => !agent.remote && survivalPresent(support, agent)).map((agent): EngineerInput => {
    const onBreak = agent.task?.kind === "break";
    // B04 sick leave: the technician leaves through the entrance until the server says they are back
    const away = (agent.shift_state ?? "on_shift") !== "on_shift";
    const arriving = survivalFresh(support, agent);
    const duty = away ? undefined : supportDuty(support, agent, fast);
    const site = onSite(agent);
    return {
      id: agent.agent_id,
      baseline: away
        ? { nodeId: NODE.entrance, place: "reserve", serviceId: null }
        : onBreak
        ? { nodeId: NODE.loungeCoffee, place: "lounge", serviceId: null }
        // M05: a training session happens at the huddle space's whiteboard
        : agent.task?.kind === "training"
        ? { nodeId: LIVE.huddleA, place: "desk", serviceId: null }
        : site
          ? { nodeId: site, place: "server", serviceId: null }
          : { nodeId: supportSeatNode(agent), place: supportSeatService(agent) ? "desk" : "reserve", serviceId: supportSeatService(agent) },
      onCall: onBreak || away ? "resting" : "on_duty",
      stamina: agent.energy,
      stress: supportStress(support, agent),
      level: TIER_LEVEL[agent.tier],
      // someone with confirmed work never wanders off
      alarm: !away && Boolean(agent.ticket_id || agent.task),
      // M10: the incoming team arrives and reads the hand-off at the desk while the summary is open
      fresh: arriving,
      duty: arriving && !duty && (support.mode_state as { phase?: string }).phase === "summary"
        ? { key: "handoff-read", activity: "listen", typing: false }
        : duty,
    };
  }).concat(morningInputs(support));
}

// the crowd's sense of urgency follows the open tickets the player can already see
// ordinary P2-P4 work keeps the floor calm; only a breached deadline (or a P1) raises the pace
export function supportCrisis(support: SupportState): CrisisSignal {
  // M08: the office alert follows the outages, easing as each one is fixed and then restored
  if (support.mode_id === "crisis_room" || support.mode_id === "survival") {
    const invs = (support.mode_state as { investigations?: { status: string }[] }).investigations ?? [];
    const down = invs.filter((i) => i.status === "open").length;
    const watching = invs.filter((i) => i.status === "stabilizing").length;
    return { p1: down, p2: watching, p3: 0, redAlert: down > 0 };
  }
  const open = support.tickets.filter((t) => t.status !== "closed" && t.impact);
  const late = open.filter((t) => t.response_violated || t.resolution_violated);
  const count = (list: typeof open, p: string) => list.filter((t) => t.impact === p).length;
  return { p1: count(open, "P1"), p2: count(late, "P2"), p3: count(late, "P3") + count(late, "P4"), redAlert: count(open, "P1") > 0 };
}

// the rack people glance at during a company-wide stop (the room itself never changes)
export function supportCrisisService(support: SupportState): string | null {
  if (support.mode_id === "crisis_room" || support.mode_id === "survival") {
    const invs = (support.mode_state as { investigations?: { status: string; service?: string }[] }).investigations ?? [];
    return invs.find((i) => i.status === "open")?.service ?? null;
  }
  const p1 = support.tickets.find((t) => t.status !== "closed" && t.impact === "P1");
  if (!p1) return null;
  return p1.report_id === "stores_down" ? "srv-payment" : p1.report_id === "network_down" ? "srv-api-gw" : null;
}

// AN ENGINEER-SHAPED VIEW for the shared sprite, cached so unchanged people keep their identity
const cache = new Map<string, { sig: string; eng: Engineer }>();

export function supportEngineerView(support: SupportState | null | undefined, id: string): Engineer | undefined {
  const member = support ? morningTeam(support).find((m) => m.owner_id === id) : undefined;
  if (support && member) {
    const hit = cache.get(id);
    if (hit && hit.sig === "morning") return hit.eng;
    const seated = support.agents.filter((a) => !a.remote).length;
    const index = morningTeam(support).indexOf(member);
    const eng: Engineer = {
      id, session_id: support.run_id, name: member.name, assigned_service_id: supportSeatService({ seat: seated + index }),
      core_competency: "gateway", stress_index: 10, stamina: 100, on_call_status: "on_duty", hired_at_tick: 0,
      level: TIER_LEVEL[member.tier],
    };
    cache.set(id, { sig: "morning", eng });
    return eng;
  }
  const agent = support?.agents.find((a) => a.agent_id === id);
  if (!support || !agent) return undefined;
  const stress = supportStress(support, agent);
  const onBreak = agent.task?.kind === "break";
  const sig = `${agent.energy}:${stress}:${onBreak}:${agent.tier}:${agent.name}`;
  const hit = cache.get(id);
  if (hit && hit.sig === sig) return hit.eng;
  const eng: Engineer = {
    id,
    session_id: support.run_id,
    name: agent.name,
    assigned_service_id: supportSeatService(agent),
    core_competency: "gateway",
    stress_index: stress,
    stamina: agent.energy,
    on_call_status: onBreak ? "resting" : "on_duty",
    hired_at_tick: 0,
    level: TIER_LEVEL[agent.tier],
  };
  cache.set(id, { sig, eng });
  return eng;
}
