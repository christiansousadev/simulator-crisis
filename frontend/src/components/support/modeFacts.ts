import type { SupportStrings } from "../../i18n/supportStrings";
import type { ModeCatalogEntry, SupportDifficulty } from "../../types/support";
import { staffSummary } from "./supportFormat";

export const DIFFICULTIES: SupportDifficulty[] = ["intern", "standard", "chaos"];

export interface ModeFact { key: string; text: string }

// what the server really changes for one level of one game, in words
export function modeFacts(mode: ModeCatalogEntry, level: SupportDifficulty, s: SupportStrings): ModeFact[] {
  const f = mode.difficulties[level];
  if (!f) return [];
  const t = s.difficultyFacts;
  const out: ModeFact[] = [];
  const add = (key: string, text: string) => out.push({ key, text });
  const num = (key: string, format: (n: number) => string) => {
    const v = (f as Record<string, unknown>)[key];
    if (typeof v === "number") add(key, format(v));
  };
  const count = (key: string, format: (n: number) => string) => {
    const v = (f as Record<string, unknown>)[key];
    if (Array.isArray(v)) add(key, format(v.length));
  };
  num("tickets", t.tickets);
  if (f.staff) add("staff", t.staff(staffSummary(f.staff)));
  num("min_closed", t.minClosed);
  num("min_sla", t.minSla);
  num("min_csat", t.minCsat);
  num("stock_per_part", t.stock);
  num("restock_ticks", (n) => t.restock(n * 5));
  count("waves", t.waves);
  num("energy", t.energy);
  num("n3_wait", (n) => t.n3Wait(n * 5));
  num("pages", t.pages);
  count("extras", t.extras);
  num("per_wave", t.perWave);
  count("incidents", t.incidentsCount);
  num("leads", t.leads);
  num("first_update_ticks", (n) => t.firstUpdate(n * 5));
  num("restore_ticks", (n) => t.restoreWithin(n * 5));
  num("confidence", t.startConfidence);
  num("initial_wave", t.initialWave);
  num("wave_cap", t.waveCap);
  num("tokens", t.tokensStart);
  num("queue_limit", t.queueLimit);
  num("second_crisis_shift", t.secondCrisis);
  num("budget", t.budget);
  num("cash", t.cash);
  num("min_morale", t.minMorale);
  num("min_reserve", t.minReserve);
  num("min_clients", t.minClients);
  num("min_monthly", t.minMonthly);
  num("reputation", t.startReputation);
  num("individual", t.individual);
  count("events", t.eventsCount);
  num("max_impact", t.maxImpact);
  if (typeof f.estimate === "string") add("estimate", t.estimateAt(f.estimate));
  if (f.hints) add("hints", t.hints);
  if (f.hide_ambiguous_impact === true) add("hide_ambiguous_impact", t.hiddenReach);
  return out;
}

// facts in one shared order for every level, so the same row always compares the same thing; a level
// without the fact keeps an empty row. Facts equal at every level are left out (they do not decide).
export function compareLevels(mode: ModeCatalogEntry, levels: SupportDifficulty[], s: SupportStrings) {
  const per = levels.map((d) => new Map(modeFacts(mode, d, s).map((f) => [f.key, f.text])));
  const keys = [...new Set(per.flatMap((m) => [...m.keys()]))];
  const differs = (k: string) => levels.length < 2 || new Set(per.map((m) => m.get(k) ?? "")).size > 1;
  const rows = keys.filter(differs);
  return { rows, text: (i: number, key: string) => per[i].get(key) ?? "", shared: keys.length - rows.length };
}

// what has to be true at the end to win
export function winConditions(mode: ModeCatalogEntry, level: SupportDifficulty, s: SupportStrings): string[] {
  const f = mode.difficulties[level];
  const t = s.difficultyFacts;
  const id = mode.mode_id;
  const out: string[] = [];
  if (f?.min_closed !== undefined) out.push(t.minClosed(f.min_closed));
  if (f?.min_sla !== undefined) out.push(t.minSla(f.min_sla));
  if (f?.min_csat !== undefined) out.push(t.minCsat(f.min_csat));
  if (typeof f?.min_morale === "number") out.push(t.minMorale(f.min_morale));
  if (typeof f?.min_reserve === "number") out.push(t.minReserve(f.min_reserve));
  if (typeof f?.min_clients === "number") out.push(t.minClients(f.min_clients));
  if (typeof f?.min_monthly === "number") out.push(t.minMonthly(f.min_monthly));
  if (typeof f?.max_impact === "number") out.push(t.maxImpact(f.max_impact));
  if (id === "help_desk" || id === "time_attack") out.push(t.noOpenP1);
  if (id === "survival") out.push(s.survival.retire, s.objectives.stability("> 0", "100"));
  if (id === "crisis_room") {
    out.push(
      s.objectives.all_closed("0", "0"),
      `${s.crisis.stage.investigating} → ${s.crisis.stage.identified} → ${s.crisis.stage.mitigating}`,
      s.objectives.confidence("≥ 50", "100"),
    );
  }
  if (id === "field_support") out.push(t.noOpenP2);
  if (id === "technical_investigation") out.push(s.objectives.local_cases_closed("0", "0"));
  if (id === "night_shift") out.push(t.criticalOnTime, t.maxPending((f?.max_pending as number | undefined) ?? 2), t.handoffRequired);
  return out;
}
