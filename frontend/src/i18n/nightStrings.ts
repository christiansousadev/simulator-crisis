// strings of the M04 night shift panel (on-call N3, sales warning, hand-off report). Merged into
// SupportStrings as `night`; pt-BR and es live in locales/<lang>/night.ts.

export interface NightStrings {
  tab: string;
  day: (n: number) => string;
  specialistTitle: string;
  specialistStatus: Record<"on_call" | "paged" | "covering", string>;
  arrives: (clock: string) => string;
  coverageUntil: (clock: string) => string;
  pagesLeft: (n: number) => string;
  waitTicks: (minutes: number) => string;
  page: string;
  pageReason: string;
  reasons: Record<string, string>;
  pagesLog: string;
  remoteNote: string;
  warningTitle: string;
  warning: Record<string, string>;
  warningHint: string;
  handoffTitle: string;
  handoffClosed: (clock: string) => string;
  handoffIntro: string;
  owner: string;
  action: string;
  followUp: string;
  actions: Record<string, string>;
  save: string;
  saved: (version: number, clock: string) => string;
  noVersion: string;
  complete: string;
  incomplete: (n: number) => string;
  state: Record<"ok" | "missing" | "stale", string>;
  changed: string;
  nothingPending: string;
  attached: (priority: string, remaining: string) => string;
  vendorEta: (clock: string) => string;
  report: string;
  reportEmpty: string;
  morningTeam: string;
  inherited: string;
  kind: Record<string, string>;
}

export const nightEn: NightStrings = {
  tab: "On call",
  day: (n) => `Day ${n}`,
  specialistTitle: "On-call specialist (N3)",
  specialistStatus: { on_call: "At home, on call", paged: "Paged, joining remotely", covering: "Online remotely" },
  arrives: (c) => `online at ${c}`,
  coverageUntil: (c) => `takes new work until ${c}`,
  pagesLeft: (n) => `${n} page${n === 1 ? "" : "s"} left`,
  waitTicks: (m) => `answers in ${m} min`,
  page: "Page the specialist",
  pageReason: "Reason",
  reasons: {
    investigation: "Shared failure under investigation",
    critical_incident: "Critical incident open",
    preventive_warning: "Preventive, after a warning",
    field_backup: "Backup while someone is on site",
  },
  pagesLog: "Pages tonight",
  remoteNote: "Works from home: no walk to the office, the work shows on the panel.",
  warningTitle: "Warning",
  warning: { sales_instability: "Sales instability detected at 03:10. No ticket yet; you may page the specialist now." },
  warningHint: "A warning opens no ticket and scores nothing.",
  handoffTitle: "Hand-off to the morning",
  handoffClosed: (c) => `The hand-off opens at ${c}.`,
  handoffIntro: "One entry per pending item: who takes it in the morning, the next action and when to follow up.",
  owner: "Morning owner",
  action: "Next action",
  followUp: "Follow up at",
  actions: {
    retest: "Retest with the requester",
    contact_requester: "Contact the requester",
    continue_diagnosis: "Continue the diagnosis",
    confirm_resolution: "Collect the confirmation",
    follow_up_vendor: "Chase the vendor",
  },
  save: "Save hand-off version",
  saved: (v, c) => `Version ${v} saved at ${c}`,
  noVersion: "No version saved yet",
  complete: "Hand-off complete",
  incomplete: (n) => `${n} item${n === 1 ? "" : "s"} still need an entry`,
  state: { ok: "ready", missing: "missing", stale: "review again" },
  changed: "changed since the last version",
  nothingPending: "Nothing pending right now.",
  attached: (p, r) => `${p} · ${r}`,
  vendorEta: (c) => `vendor answers at ${c}`,
  report: "Hand-off report",
  reportEmpty: "No hand-off was saved.",
  morningTeam: "Morning team",
  inherited: "Inherited from the evening shift",
  kind: {
    inherited: "Inherited", desk: "Desk", wave: "Wave", field: "On site", critical: "Critical", vendor: "Vendor", extra: "Extra",
  },
};
