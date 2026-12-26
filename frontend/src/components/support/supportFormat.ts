// pure presentation helpers of the support HUD (no rules: deadlines, metrics and objectives come
// computed from the server; these only turn them into text)

import type { SupportStrings } from "../../i18n/supportStrings";
import type { Ratio, SupportAgent, SupportObjective, SupportState, SupportTicket, SupportTier } from "../../types/support";

export function formatClock(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// M05/M07: every working day starts at 08:00, so the wall clock counts from the shift origin
export function clockAt(support: Pick<SupportState, "start_minute"> & { clock_origin?: number }, tick: number): string {
  return formatClock(support.start_minute + 5 * (tick - (support.clock_origin ?? 0)));
}

export function delayLabel(reason: string, t: SupportStrings): string {
  const m = t.management;
  if (reason === "erp_p1") return m.erpP1;
  if (reason === "onboarding") return m.onboarding;
  if (reason === "field") return t.field.tab;
  return t.category[reason] ?? reason;
}

export function formatRatio(r: Ratio | null | undefined, t: SupportStrings, digits = 1): string {
  if (!r || r.value === null) return t.metrics.noSample;
  return r.value.toFixed(digits);
}

export function staffSummary(staff: readonly SupportTier[] | undefined): string {
  if (!staff?.length) return "";
  const counts = new Map<SupportTier, number>();
  for (const tier of staff) counts.set(tier, (counts.get(tier) ?? 0) + 1);
  return [...counts].map(([tier, n]) => `${n} ${tier}`).join(" · ");
}

export function objectiveText(o: SupportObjective, t: SupportStrings): string {
  const fmt = t.objectives[o.id];
  const value = o.value === null || o.value === undefined ? t.metrics.noSample : Number.isInteger(o.value) ? String(o.value) : o.value.toFixed(1);
  return fmt ? fmt(value, String(o.target)) : `${o.id} ${value}/${o.target}`;
}

// minutes left until the nearest pending deadline (negative once breached), from the server field
export function deadlineState(ticket: SupportTicket): "ok" | "soon" | "late" | "done" {
  if (ticket.status === "closed") return "done";
  const risk = ticket.breach_risk;
  if (risk === null) return "ok";
  if (risk < 0 || ticket.response_violated || ticket.resolution_violated) return "late";
  if (risk <= 2) return "soon";
  return "ok";
}

export const PRIORITY_TONE: Record<string, string> = {
  P1: "bg-crit-500/20 text-crit-200 ring-crit-400/50",
  P2: "bg-warn-500/20 text-warn-200 ring-warn-400/50",
  P3: "bg-info-500/15 text-info-200 ring-info-400/40",
  P4: "bg-ink-600/40 text-ink-200 ring-ink-400/40",
};

// a shape per priority so the marker is never colour alone (B05)
export const PRIORITY_SHAPE: Record<string, string> = { P1: "◆", P2: "▲", P3: "●", P4: "■" };

export function agentName(support: SupportState, id: string | null | undefined): string {
  if (!id) return "";
  return support.agents.find((a) => a.agent_id === id)?.name ?? id;
}

export function agentStatus(agent: SupportAgent, t: SupportStrings): string {
  if (!agent.busy_reason) return t.agent.free;
  return t.agent.busy[agent.busy_reason] ?? agent.busy_reason;
}

// time left in the current shift: one working day in the management games, one shift in Survival
export function remainingMinutes(support: SupportState): number {
  if (support.shift_length !== undefined) return Math.max(0, (support.shift_length - support.shift_tick) * 5);
  return Math.max(0, (support.end_tick - support.tick) * 5);
}

// a goal as a target, for the briefing ("≥ 11 closed", "SLA ≥ 80%")
export function goalText(o: SupportObjective, t: SupportStrings): string {
  switch (o.id) {
    case "closed":
      return t.difficultyFacts.minClosed(o.target);
    case "sla":
      return t.difficultyFacts.minSla(o.target);
    case "csat":
      return t.difficultyFacts.minCsat(o.target);
    case "no_open_p1":
      return t.difficultyFacts.noOpenP1;
    case "no_open_p2":
      return t.difficultyFacts.noOpenP2;
    case "causes_recovered":
      return t.objectives.causes_recovered(String(o.target), String(o.target));
    case "local_cases_closed":
      return t.objectives.local_cases_closed("0", "0");
    case "critical_on_time":
      return t.difficultyFacts.criticalOnTime;
    case "pending_max":
      return t.difficultyFacts.maxPending(o.target);
    case "handoff_valid":
      return t.difficultyFacts.handoffRequired;
    case "services_restored":
      return t.objectives.services_restored(String(o.target), String(o.target));
    case "all_closed":
      return t.objectives.all_closed("0", "0");
    case "updates_published":
      return t.objectives.updates_published(String(o.target), String(o.target));
    case "confidence":
      return t.difficultyFacts.startConfidence(o.target);
    case "stability":
      return t.objectives.stability("> 0", "100");
    case "queue_limit":
      return t.difficultyFacts.queueLimit(o.target);
    case "shifts_complete":
      return t.objectives.shifts_complete("≥ 1", "1");
    case "morale":
      return t.difficultyFacts.minMorale(o.target);
    case "reserve":
      return t.objectives.reserve("≥", String(o.target));
    case "closed_share":
      return t.objectives.closed_share("≥ 95", "95");
    case "no_open_p1_p2":
      return t.objectives.no_open_p1_p2("0", "0");
    case "active_clients":
      return t.difficultyFacts.minClients(o.target);
    case "monthly_revenue":
      return t.difficultyFacts.minMonthly(o.target * 100);
    case "profit":
      return t.objectives.profit("> 0", "0");
    case "impact":
      return t.difficultyFacts.maxImpact(o.target);
    case "segments_ok":
      return t.objectives.segments_ok("0", "0");
    default:
      return objectiveText(o, t);
  }
}
