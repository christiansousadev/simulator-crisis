// strings of the M06 internet provider panel (fictitious network, readings, outages, field crew,
// transit recovery and subscriber-minutes). Merged into SupportStrings as `isp`; pt-BR and es live in
// locales/<lang>/isp.ts.

export interface IspStrings {
  tab: string;
  networkTitle: string;
  segment: Record<string, string>;
  area: Record<string, string>;
  signal: Record<string, string>;
  noReading: string;
  readAt: (clock: string) => string;
  inspect: string;
  declare: string;
  impactTitle: string;
  impact: (n: number, max: number) => string;
  availability: (pct: string) => string;
  offlineNow: (n: number) => string;
  balance: (cents: number) => string;
  outagesTitle: string;
  noOutages: string;
  outageStatus: Record<string, string>;
  linked: (n: number) => string;
  inform: string;
  repair: (cents: number) => string;
  failover: (cents: number, minutes: number) => string;
  provider: (minutes: number) => string;
  crewTitle: string;
  crewStatus: Record<string, string>;
  missionPhase: Record<string, string>;
  arrives: (clock: string) => string;
  back: (clock: string) => string;
  linkTo: (incident: string) => string;
  subscriber: (id: string, area: string) => string;
  waiting: string;
  briefingTitle: string;
  briefing: (max: number) => string;
  briefingRules: string;
  resultTitle: string;
  faultsTitle: string;
  fault: (event: string, minutes: number) => string;
  spent: (cents: number) => string;
  stillOffline: (n: number) => string;
}

const brl = (cents: number) => `R$ ${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export const ispEn: IspStrings = {
  tab: "Network",
  networkTitle: "Network (fictitious)",
  segment: { transit: "Shared transit link", center_pop: "Center distribution point", center_link: "Center local link",
    north_pop: "North distribution point", north_link: "North local link", south_pop: "South distribution point", south_link: "South local link" },
  area: { center: "Center", north: "North", south: "South" },
  signal: { normal: "Normal", optical_loss: "Optical loss", power_lost: "No power", transit_down: "Transit down" },
  noReading: "not read yet",
  readAt: (c) => `read at ${c}`,
  inspect: "Read",
  declare: "Declare outage",
  impactTitle: "Subscriber-minutes without service",
  impact: (n, max) => `${n.toLocaleString("en-US")} / ${max.toLocaleString("en-US")}`,
  availability: (p) => `Availability ${p}%`,
  offlineNow: (n) => `${n} subscriber${n === 1 ? "" : "s"} offline now`,
  balance: (c) => `Intervention budget ${brl(c)}`,
  outagesTitle: "Outages",
  noOutages: "No outage declared.",
  outageStatus: { open: "Open", restored: "Restored" },
  linked: (n) => `${n} linked report${n === 1 ? "" : "s"}`,
  inform: "Inform linked",
  repair: (c) => `Send the crew · ${brl(c)}`,
  failover: (c, m) => `Failover by the N3 · ${brl(c)} · ${m} min`,
  provider: (m) => `Wait for the provider · free · ${m} min`,
  crewTitle: "Field crew",
  crewStatus: { base: "At base", mission: "On a mission" },
  missionPhase: { outbound: "On the way", repair: "Repairing", return: "Coming back", done: "Done" },
  arrives: (c) => `arrives ${c}`,
  back: (c) => `back ${c}`,
  linkTo: (i) => `Link to ${i}`,
  subscriber: (id, area) => `Subscriber ${id} · ${area}`,
  waiting: "Area restored, still without signal: waiting for another fault",
  briefingTitle: "Operations centre",
  briefing: (max) => `600 fictitious subscribers in three areas behind one transit link. Keep the impact under ${max.toLocaleString("en-US")} subscriber-minutes.`,
  briefingRules: "Read a segment before declaring an outage, link the reports of its area, inform them and send the crew or the failover. Each subscriber still confirms on their own.",
  resultTitle: "Network review",
  faultsTitle: "Faults",
  fault: (e, m) => `${e}: ${m} min`,
  spent: (c) => `Spent ${brl(c)}`,
  stillOffline: (n) => `${n} still offline`,
};
