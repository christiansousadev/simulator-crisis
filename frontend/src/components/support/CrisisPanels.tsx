import { Activity, Flag, Megaphone, ShieldAlert, Siren, Trophy, UserCog } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CrisisIncident, CrisisModeState, SupportState } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { officeLife } from "../office/behaviour/officeLife";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { agentName, clockAt } from "./supportFormat";

// M08 CRISIS ROOM: confidence, one card per outage (lead, staged public updates, the two
// deadlines, stability checks) and the debrief. Every rule is the server's: the panel offers the
// next update only when the server says the record supports it.

export function crisisState(support: SupportState | null | undefined): CrisisModeState | null {
  return support?.mode_id === "crisis_room" || support?.mode_id === "survival" ? (support.mode_state as unknown as CrisisModeState) : null;
}

export function ConfidenceMeter({ state, compact = false }: { state: CrisisModeState; compact?: boolean }) {
  const c = useTranslation().support.crisis;
  const value = state.confidence;
  const tone = value >= 70 ? "bg-ok-400" : value >= state.min_confidence ? "bg-warn-400" : "bg-crit-400";
  return (
    <div className={`flex flex-col gap-1 ${compact ? "" : "min-w-[12rem]"}`} data-testid="crisis-confidence" data-value={value}>
      <span className="flex items-center justify-between gap-2 text-xs font-bold text-ink-100">
        <span className="flex items-center gap-1"><ShieldAlert className="h-3.5 w-3.5" aria-hidden />{c.confidence}</span>
        <span className="tabular-nums">{value} · {c.minimum(state.min_confidence)}</span>
      </span>
      <span className="relative h-2 rounded-full bg-ink-700" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}
        aria-label={c.confidenceAria(value, state.min_confidence)}>
        <span className={`crisis-meter-fill absolute inset-y-0 left-0 rounded-full ${tone}`} style={{ width: `${value}%` }} />
        <span className="absolute inset-y-[-2px] w-0.5 bg-ink-50/80" style={{ left: `${state.min_confidence}%` }} aria-hidden />
      </span>
    </div>
  );
}

function StageChips({ inv, support }: { inv: CrisisIncident; support: SupportState }) {
  const c = useTranslation().support.crisis;
  const stages = [...useCrisisStages(support), "recovered"];
  return (
    <ol className="flex flex-wrap gap-1" aria-label={c.stagesTitle}>
      {stages.map((stage) => {
        const at = inv.stages[stage];
        return (
          <li key={stage} data-testid={`stage-${inv.incident_id}-${stage}`} data-done={at !== undefined}
            className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${at !== undefined ? "bg-ok-500/20 text-ok-100" : "bg-ink-800 text-ink-400"}`}>
            {at !== undefined ? "✓ " : "○ "}{c.stage[stage] ?? stage}{at !== undefined ? ` · ${clockAt(support, at)}` : ""}
          </li>
        );
      })}
    </ol>
  );
}

function useCrisisStages(support: SupportState): string[] {
  return crisisState(support)?.stages ?? ["investigating", "identified", "mitigating"];
}

// the lead, the next public update and the deadlines of one outage (inside the investigation card)
export function CrisisCardExtras({ inv, support }: { inv: CrisisIncident; support: SupportState }) {
  const t = useTranslation().support;
  const c = t.crisis;
  const state = crisisState(support);
  const connected = useGameStore((s) => s.connected);
  const sending = useSupportStore((s) => s.sending > 0);
  const disabled = sending || !connected || support.phase === "finished";
  const candidates = support.agents.filter((a) => a.lead_enabled && a.agent_id !== inv.lead);
  const freeLead = candidates.find((a) => !a.leading && !a.busy_reason) ?? candidates.find((a) => !a.leading) ?? candidates[0];
  const [lead, setLead] = useState<string>(freeLead?.agent_id ?? "");
  useEffect(() => {
    if (!candidates.some((a) => a.agent_id === lead) && freeLead) setLead(freeLead.agent_id);
  }, [candidates, lead, freeLead]);
  if (!state) return null;
  const recovered = inv.status === "recovered";
  const next = inv.stage_ready;
  const pending = state.stages.find((s) => inv.stages[s] === undefined);
  const firstOnTime = inv.stages.investigating === undefined || inv.stages.investigating <= inv.first_update_due;
  return (
    <div className="flex flex-col gap-2" data-testid={`crisis-${inv.incident_id}`} data-status={inv.status}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className={`iz-chip ${inv.status === "open" ? "text-crit-200" : inv.status === "stabilizing" ? "text-warn-200" : "text-ok-200"}`}>
          <Activity className="mr-1 inline h-3 w-3" aria-hidden />{c.status[inv.status]}
        </span>
        <span className="iz-chip">{c.service[inv.service ?? ""] ?? inv.service}</span>
        <span className="text-ink-300">{c.signal[inv.signal] ?? inv.signal}</span>
      </div>
      {!recovered && (
        <p className="text-xs font-semibold text-info-100" data-testid={`crisis-next-${inv.incident_id}`}>
          {inv.next_due ? c.nextDue[inv.next_due.kind](clockAt(support, inv.next_due.tick)) : ""}
          {inv.status === "stabilizing" && <span className="ml-2 text-warn-200">{c.healthy(inv.healthy)}</span>}
          {inv.relapses > 0 && <span className="ml-2 text-crit-200">{c.relapsed(inv.relapses)}</span>}
        </p>
      )}
      <p className="text-[11px] text-ink-400">
        <span className={firstOnTime ? "" : "text-crit-300"}>{c.firstUpdateDue(clockAt(support, inv.first_update_due))}</span>
        {" · "}
        {recovered && inv.recovered_tick !== null
          ? c.restoredAt(clockAt(support, inv.recovered_tick), inv.recovered_tick <= inv.restore_due)
          : c.restoreDue(clockAt(support, inv.restore_due))}
      </p>
      <div>
        <p className="iz-label mb-1 flex items-center gap-1"><UserCog className="h-3 w-3" aria-hidden />{c.lead}</p>
        <p className="mb-1 text-sm font-bold text-ink-50" data-testid={`crisis-lead-${inv.incident_id}`}>{inv.lead ? agentName(support, inv.lead) : c.noLead}</p>
        {!recovered && candidates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={lead} onChange={(e) => setLead(e.target.value)}
              aria-label={c.chooseLead} data-testid={`crisis-lead-select-${inv.incident_id}`}>
              {candidates.map((a) => (
                <option key={a.agent_id} value={a.agent_id}>{a.name}{a.leading ? ` · ${c.leading(a.leading)}` : ""}</option>
              ))}
            </select>
            <button type="button" className="iz-btn iz-btn-secondary !px-2 !py-1 text-xs" disabled={disabled || !lead}
              data-testid={`crisis-assign-${inv.incident_id}`}
              onClick={() => void sendSupportCommand("crisis_assign_lead", { incident_id: inv.incident_id, agent_id: lead })}>
              {inv.lead ? c.swapLead : c.assignLead}
            </button>
          </div>
        )}
      </div>
      <div>
        <p className="iz-label mb-1 flex items-center gap-1"><Megaphone className="h-3 w-3" aria-hidden />{c.stagesTitle}</p>
        <StageChips inv={inv} support={support} />
        {!recovered && pending && (
          next ? (
            <button type="button" className="iz-btn iz-btn-primary mt-1.5 !px-2 !py-1 text-xs" disabled={disabled}
              data-testid={`crisis-publish-${inv.incident_id}`}
              onClick={() => void sendSupportCommand("publish_update", { incident_id: inv.incident_id, template_id: next })}>
              <Megaphone className="h-3.5 w-3.5" aria-hidden /> {c.publish(c.stage[next] ?? next)}
            </button>
          ) : (
            <p className="mt-1 text-[11px] text-ink-400" data-testid={`crisis-not-ready-${inv.incident_id}`}>{c.notReady[pending] ?? ""}</p>
          )
        )}
      </div>
    </div>
  );
}

// the head of the Crisis tab: confidence, how many outages so far and every loss with its reason
export function CrisisHeader({ support }: { support: SupportState }) {
  const c = useTranslation().support.crisis;
  const state = crisisState(support);
  if (!state || support.mode_id !== "crisis_room") return null;
  return (
    <section className="iz-well mb-2 grid gap-2 p-3 md:grid-cols-[minmax(12rem,1fr)_2fr]" data-testid="crisis-header">
      <div className="flex flex-col gap-1">
        <ConfidenceMeter state={state} />
        <p className="text-[11px] text-ink-400">{c.incidents(state.incidents_started, state.incidents_total)}</p>
      </div>
      <div>
        <p className="iz-label mb-1">{c.lossesTitle}</p>
        {state.losses.length === 0 ? (
          <p className="text-xs text-ink-400">{c.noLosses}</p>
        ) : (
          <ul className="flex flex-wrap gap-1 text-[11px]" data-testid="crisis-losses">
            {state.losses.map((l) => (
              <li key={`${l.incident_id}-${l.kind}`} className="iz-chip text-crit-200">{clockAt(support, l.tick)} · {c.loss[l.kind]?.(l.incident_id, l.points) ?? l.kind}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// a polite announcement each time a service is restored (screen readers hear milestones only)
export function CrisisAnnouncer() {
  const c = useTranslation().support.crisis;
  const support = useGameStore((s) => s.telemetry.support);
  const state = crisisState(support);
  const [text, setText] = useState("");
  const seen = useRef<Set<string> | null>(null);
  const briefed = useRef<number | null>(null);
  const reduced = useReducedMotion();
  // a new lead walks over to the team (the office only reflects a confirmed assignment)
  useEffect(() => {
    if (!support || !state) return;
    const leads = support.events.filter((e) => e.kind === "lead_assigned");
    const last = leads.length ? leads[leads.length - 1].seq : 0;
    if (briefed.current === null) {
      briefed.current = last;
      return;
    }
    for (const e of leads) if (e.seq > briefed.current && e.agent_id && !reduced) officeLife.briefTeam(e.agent_id);
    briefed.current = Math.max(briefed.current, last);
  }, [support, state, reduced]);
  useEffect(() => {
    if (!state) return;
    const restored = state.investigations.filter((i) => i.status === "recovered").map((i) => i.incident_id);
    if (seen.current === null) {
      seen.current = new Set(restored);
      return;
    }
    const fresh = state.investigations.find((i) => i.status === "recovered" && !seen.current!.has(i.incident_id));
    for (const id of restored) seen.current.add(id);
    if (fresh) setText(c.announceRestored(c.service[fresh.service ?? ""] ?? fresh.service ?? ""));
  }, [state, c]);
  if (!state) return null;
  return <span className="sr-only" aria-live="polite">{text}</span>;
}

export function CrisisBriefing({ support }: { support: SupportState }) {
  const c = useTranslation().support.crisis;
  const state = crisisState(support);
  if (!state || support.mode_id !== "crisis_room") return null;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3 text-sm" data-testid="crisis-briefing">
      <h3 className="iz-label flex items-center gap-1.5"><Siren className="h-3.5 w-3.5" aria-hidden />{c.briefingTitle}</h3>
      <p className="text-ink-100">{c.briefing(state.incidents_total, state.leads.length)}</p>
      <p className="text-ink-300">{c.briefingRules}</p>
      <ConfidenceMeter state={state} compact />
    </section>
  );
}

// the debrief: score parts, the reason for the end and a timeline with both kinds of deadline
export function CrisisDebrief({ support }: { support: SupportState }) {
  const c = useTranslation().support.crisis;
  const state = crisisState(support);
  const result = support.result;
  if (!state?.score || !result || support.mode_id !== "crisis_room") return null;
  const score = state.score;
  const timeline = (result.summary as { timeline?: CrisisTimelineRow[] }).timeline ?? [];
  const reason = (state.end_reason ?? "time_up") as keyof typeof c.endReason;
  const rows: [string, string, number][] = [
    ["restored", c.scoreParts.restored, 100 * score.restored_on_time],
    ["first", c.scoreParts.firstUpdates, 30 * score.first_updates_on_time],
    ["sla", c.scoreParts.inSla, 10 * score.closed_in_sla],
    ["confidence", c.scoreParts.confidence, score.confidence],
  ];
  return (
    <section className="iz-card grid gap-3 p-4 md:grid-cols-[1fr_1.3fr]" data-testid="crisis-debrief" data-total={score.total}>
      <div className="flex flex-col gap-1.5">
        <h3 className="iz-label flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-brand-300" aria-hidden />{c.debriefTitle}</h3>
        <p className="font-num text-4xl font-black tabular-nums text-brand-100">{c.points(score.total)}</p>
        <p className="flex items-center gap-1 text-sm font-semibold text-ink-100"><Flag className="h-3.5 w-3.5" aria-hidden />{c.endReason[reason]}</p>
        <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-sm tabular-nums">
          {rows.map(([id, label, value]) => (
            <div key={id} className="contents"><dt className="text-ink-300">{label}</dt><dd className="text-right font-bold text-ink-50">{value}</dd></div>
          ))}
          <dt className="border-t border-ink-700 pt-1 font-extrabold text-ink-100">{c.scoreParts.total}</dt>
          <dd className="border-t border-ink-700 pt-1 text-right font-black text-brand-200">{score.total}</dd>
        </dl>
      </div>
      <div>
        <h3 className="iz-label mb-1.5">{c.timeline}</h3>
        <ol className="space-y-1.5 text-xs" data-testid="crisis-timeline">
          {timeline.map((row) => (
            <li key={row.incident_id} className="iz-well p-2">
              <p className="font-semibold text-ink-50">
                {row.incident_id} · {c.timelineRow(c.service[row.service] ?? row.service, clockAt(support, row.opened), row.restored === null ? null : clockAt(support, row.restored))}
              </p>
              <p className="mt-0.5 text-ink-300">
                {["investigating", "identified", "mitigating"].map((s) => `${c.stage[s]} ${row.stages[s] !== undefined ? clockAt(support, row.stages[s]) : "—"}`).join(" · ")}
              </p>
              <p className="mt-0.5 text-ink-400">
                {c.firstUpdateDue(clockAt(support, row.first_update_due))} · {c.restoreDue(clockAt(support, row.restore_due))}
                {row.relapses > 0 ? ` · ${c.relapsed(row.relapses)}` : ""}
                {row.penalties.map((p) => ` · −${p.points}`).join("")}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

interface CrisisTimelineRow {
  incident_id: string;
  service: string;
  opened: number;
  stages: Record<string, number>;
  restored: number | null;
  restore_due: number;
  first_update_due: number;
  relapses: number;
  penalties: { points: number; kind: string }[];
}
