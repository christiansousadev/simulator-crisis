// strings of the M10 survival operation (status bar, reserve, debits, hand-off, shift summary and
// result). Merged into SupportStrings as `survival`; pt-BR and es live in locales/<lang>/survival.ts.

export interface SurvivalStrings {
  tab: string;
  kind: Record<"day" | "evening" | "night", string>;
  shift: (n: number) => string;
  day: (n: number) => string;
  stability: string;
  stabilityAria: (n: number) => string;
  tokens: (n: number, max: number) => string;
  queue: (open: number, limit: number) => string;
  queueAria: (open: number, limit: number) => string;
  reserveTitle: string;
  reserveStatus: Record<"available" | "en_route" | "active", string>;
  callReserve: string;
  reserveArrives: (clock: string) => string;
  reserveUntil: (clock: string) => string;
  reserveHint: string;
  noTokens: string;
  debitsTitle: string;
  noDebits: string;
  debit: Record<string, (points: number, ref: string) => string>;
  nextWave: (clock: string, size: number) => string;
  handoffTitle: string;
  handoffOpensAt: (clock: string) => string;
  handoffIntro: string;
  owner: string;
  action: string;
  followUp: string;
  actions: Record<string, string>;
  saveHandoff: string;
  handoffComplete: string;
  handoffMissing: (n: number) => string;
  nothingPending: string;
  specialistTitle: string;
  page: string;
  specialistStatus: Record<"on_call" | "paged" | "covering", string>;
  summaryTitle: (n: number, kind: string) => string;
  summaryStability: (n: number) => string;
  summaryBonus: (n: number) => string;
  summaryRefill: (tokens: number) => string;
  summarySlaDelays: (n: number) => string;
  summaryPending: (n: number) => string;
  summaryNext: (kind: string, clock: string) => string;
  recordAtStake: (total: number, shifts: number) => string;
  continue: string;
  save: string;
  retire: string;
  retireBlocked: string;
  blockers: Record<string, string>;
  resultTitle: string;
  scoreParts: { shifts: string; inSla: string; crises: string; stability: string; total: string };
  endReason: Record<string, string>;
  collapseQueue: (open: number, limit: number) => string;
  collapseStability: string;
  previousBest: (shifts: number, points: number, reopenings: number) => string;
  firstLoss: string;
  briefingTitle: string;
  briefing: (limit: number, tokens: number) => string;
  briefingRules: string;
  points: (n: number) => string;
  indicatorsNote: string;
}

export const survivalEn: SurvivalStrings = {
  tab: "Operation",
  kind: { day: "Day team · 08:00", evening: "Evening team · 16:00", night: "Night team · 00:00" },
  shift: (n) => `Shift ${n}`,
  day: (n) => `Day ${n}`,
  stability: "Stability",
  stabilityAria: (n) => `Operational stability ${n} of 100`,
  tokens: (n, max) => `${n}/${max} reserve tokens`,
  queue: (open, limit) => `Queue ${open}/${limit}`,
  queueAria: (open, limit) => `${open} open tickets, the operation collapses above ${limit}`,
  reserveTitle: "Reserve N2",
  reserveStatus: { available: "Available with a token", en_route: "On the way", active: "Taking work" },
  callReserve: "Call the reserve",
  reserveArrives: (c) => `arrives at ${c}`,
  reserveUntil: (c) => `takes new work until ${c}`,
  reserveHint: "One token brings an N2 for an hour (no lead). A clean shift gives a token back, up to three.",
  noTokens: "No token left.",
  debitsTitle: "Stability changes",
  noDebits: "No change so far.",
  debit: {
    sla: (p, r) => `${r}: deadline missed (${p})`,
    first_update: (p, r) => `${r}: first update late (${p})`,
    late_restore: (p, r) => `${r}: restored past the deadline (${p})`,
    saturation: (p) => `Every service already in crisis (${p})`,
    handoff: (p) => `Incomplete hand-off (${p})`,
  },
  nextWave: (c, n) => `Next wave at ${c} · ${n} cases`,
  handoffTitle: "Hand-off to the next team",
  handoffOpensAt: (c) => `The hand-off opens at ${c}.`,
  handoffIntro: "One entry per pending ticket: who takes it, the next action and when to follow up.",
  owner: "Next owner",
  action: "Next action",
  followUp: "Follow up at",
  actions: {
    retest: "Retest with the requester",
    contact_requester: "Contact the requester",
    continue_diagnosis: "Continue the diagnosis",
    confirm_resolution: "Confirm the resolution",
  },
  saveHandoff: "Save the hand-off",
  handoffComplete: "Hand-off complete",
  handoffMissing: (n) => `${n} pending item${n === 1 ? "" : "s"} without an entry`,
  nothingPending: "Nothing pending to hand over.",
  specialistTitle: "On-call N3",
  page: "Page the specialist",
  specialistStatus: { on_call: "At home, on call", paged: "Paged, joining remotely", covering: "Online remotely" },
  summaryTitle: (n, kind) => `Shift ${n} complete · ${kind}`,
  summaryStability: (n) => `Stability ${n}`,
  summaryBonus: (n) => (n > 0 ? `+${n} for a clean shift` : "No clean-shift bonus"),
  summaryRefill: (t) => `A reserve token came back (${t} now)`,
  summarySlaDelays: (n) => (n === 0 ? "No new deadline missed" : `${n} deadline${n === 1 ? "" : "s"} missed this shift`),
  summaryPending: (n) => (n === 0 ? "Nothing pending" : `${n} ticket${n === 1 ? "" : "s"} handed over`),
  summaryNext: (kind, c) => `Next: ${kind} from ${c}`,
  recordAtStake: (total, shifts) => `Score so far: ${total} points in ${shifts} shift${shifts === 1 ? "" : "s"}`,
  continue: "Continue to the next shift",
  save: "Saved games",
  retire: "Retire with this record",
  retireBlocked: "You can retire after a complete shift with no P1 open, no crisis active and stability above zero:",
  blockers: {
    no_summary: "finish a shift first",
    stability: "stability is at zero",
    open_p1: "a P1 is still open",
    active_crisis: "an outage is still active",
  },
  resultTitle: "Survival record",
  scoreParts: { shifts: "Complete shifts ×500", inSla: "Closed within SLA ×10", crises: "Crises restored on time ×50", stability: "Remaining stability", total: "Total" },
  endReason: { retired: "Retired after a complete shift", queue: "The queue went over the limit", stability: "Stability reached zero", stopped: "Stopped" },
  collapseQueue: (open, limit) => `${open} open tickets, above the limit of ${limit}`,
  collapseStability: "Operational stability reached zero",
  previousBest: (shifts, points, reopenings) => `Previous best for losses with this seed · ${shifts} complete shift${shifts === 1 ? "" : "s"} · ${points} pts · ${reopenings} reopening${reopenings === 1 ? "" : "s"}`,
  firstLoss: "First loss with this seed and difficulty under these rules.",
  briefingTitle: "A 24-hour operation",
  briefing: (limit, tokens) => `Shifts change at 08:00, 16:00 and 00:00. More than ${limit} open tickets ends the run. You have ${tokens} reserve token${tokens === 1 ? "" : "s"}.`,
  briefingRules: "Each shift brings four waves and one or two outages. Missed deadlines, late updates and incomplete hand-offs cost stability; a clean shift gives 5 back. Retire at any summary to keep the record.",
  points: (n) => `${n} pts`,
  indicatorsNote: "Indicators are kept per shift; the record above counts every closed ticket of the operation.",
};
