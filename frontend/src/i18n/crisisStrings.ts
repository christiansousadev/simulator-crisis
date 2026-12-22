// strings of the M08 crisis room (incident cards, leads, staged updates, confidence and the debrief).
// Merged into SupportStrings as `crisis`; pt-BR and es live in locales/<lang>/crisis.ts.

export interface CrisisStrings {
  tab: string;
  confidence: string;
  confidenceAria: (value: number, min: number) => string;
  minimum: (n: number) => string;
  incidents: (started: number, total: number) => string;
  noIncidents: string;
  service: Record<string, string>;
  signal: Record<string, string>;
  status: Record<"open" | "stabilizing" | "recovered", string>;
  lead: string;
  noLead: string;
  chooseLead: string;
  assignLead: string;
  swapLead: string;
  leading: (incident: string) => string;
  stagesTitle: string;
  stage: Record<string, string>;
  publish: (stage: string) => string;
  notReady: Record<string, string>;
  published: (clock: string) => string;
  firstUpdateDue: (clock: string) => string;
  restoreDue: (clock: string) => string;
  nextDue: Record<"first_update" | "restore", (clock: string) => string>;
  healthy: (n: number) => string;
  relapsed: (n: number) => string;
  restoredAt: (clock: string, onTime: boolean) => string;
  reports: (n: number) => string;
  linkTo: (incident: string, service: string) => string;
  lossesTitle: string;
  loss: Record<string, (incident: string, points: number) => string>;
  noLosses: string;
  briefingTitle: string;
  briefing: (incidents: number, leads: number) => string;
  briefingRules: string;
  debriefTitle: string;
  scoreParts: { restored: string; firstUpdates: string; inSla: string; confidence: string; total: string };
  timeline: string;
  timelineRow: (service: string, opened: string, restored: string | null) => string;
  endReason: Record<"all_done" | "time_up" | "confidence_zero", string>;
  points: (n: number) => string;
  announceRestored: (service: string) => string;
}

export const crisisEn: CrisisStrings = {
  tab: "Crisis",
  confidence: "Operation confidence",
  confidenceAria: (v, min) => `Operation confidence ${v} of 100, minimum ${min}`,
  minimum: (n) => `minimum ${n}`,
  incidents: (s, total) => `${s} of ${total} incidents so far`,
  noIncidents: "No incident yet.",
  service: {
    "srv-auth": "Authentication", "srv-payment": "Payments", "srv-api-gw": "API gateway / portal", "srv-notify": "Notifications",
    "srv-search": "Search",
  },
  signal: {
    login_failures_after_change: "Login failing after a change",
    payments_not_confirmed: "Payments not confirmed",
    portal_intermittent: "Portal intermittent",
    notice_queues_growing: "Notice queues growing",
  },
  status: { open: "Down", stabilizing: "Recovering · watching stability", recovered: "Restored" },
  lead: "Lead",
  noLead: "No lead yet",
  chooseLead: "Lead (N2)",
  assignLead: "Assign lead",
  swapLead: "Swap lead",
  leading: (i) => `leading ${i}`,
  stagesTitle: "Public updates",
  stage: { investigating: "Investigating", identified: "Identified", mitigating: "Mitigating", recovered: "Recovered" },
  publish: (stage) => `Publish “${stage}”`,
  notReady: {
    investigating: "Needs a lead and at least one linked report.",
    identified: "Needs a backed hypothesis.",
    mitigating: "Needs the procedure started.",
  },
  published: (c) => `published ${c}`,
  firstUpdateDue: (c) => `first update by ${c}`,
  restoreDue: (c) => `restore by ${c}`,
  nextDue: { first_update: (c) => `Next: first update by ${c}`, restore: (c) => `Next: restore by ${c}` },
  healthy: (n) => `${n} of 2 healthy checks`,
  relapsed: (n) => `relapsed ${n}×`,
  restoredAt: (c, ok) => `restored ${c}${ok ? "" : " (late)"}`,
  reports: (n) => `${n} report${n === 1 ? "" : "s"}`,
  linkTo: (i, s) => `Link to ${i} · ${s}`,
  lossesTitle: "Confidence losses",
  loss: {
    first_update: (i, p) => `${i}: first update late (−${p})`,
    late_restore: (i, p) => `${i}: restore past its deadline (−${p})`,
  },
  noLosses: "No loss so far.",
  briefingTitle: "Crisis plan",
  briefing: (n, leads) => `${n} outages arrive during the shift. ${leads} N2 can lead, one incident each; the N3 runs procedures.`,
  briefingRules: "Each incident needs Investigating → Identified → Mitigating, and the service must stay healthy for 10 minutes. Each requester confirms on their own.",
  debriefTitle: "Crisis score",
  scoreParts: { restored: "Restored on time ×100", firstUpdates: "First updates on time ×30", inSla: "Tickets closed within SLA ×10", confidence: "Final confidence", total: "Total" },
  timeline: "Timeline",
  timelineRow: (s, o, r) => `${s}: opened ${o}${r ? ` · restored ${r}` : " · not restored"}`,
  endReason: { all_done: "Every outage handled early", time_up: "End of the shift", confidence_zero: "Confidence reached zero" },
  points: (n) => `${n} pts`,
  announceRestored: (s) => `${s} restored`,
};
