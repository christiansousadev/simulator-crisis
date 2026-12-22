import { Activity, Link2, Megaphone, Network, Radio, Truck, Wrench, Zap } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { IspModeState, SupportState, SupportTicket } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { clockAt } from "./supportFormat";

// M06 INTERNET PROVIDER: the fictitious network (a transit link and three areas), readings by an
// N2/N3, outages declared on a current reading, the field crew, the transit recovery and the
// subscriber-minutes. The private fault agenda never reaches the browser: segments show their last
// reading, not their real state.

export function ispState(support: SupportState | null | undefined): IspModeState | null {
  return support?.mode_id === "isp_support" ? (support.mode_state as unknown as IspModeState) : null;
}

const TONE: Record<string, string> = { normal: "text-ok-200", optical_loss: "text-crit-200", power_lost: "text-crit-200", transit_down: "text-crit-200" };

function NetworkSection({ support, state }: { support: SupportState; state: IspModeState }) {
  const s = useTranslation().support.isp;
  const connected = useGameStore((st) => st.connected);
  const analysts = support.agents.filter((a) => (a.tier === "N2" || a.tier === "N3") && !a.busy_reason);
  const [agent, setAgent] = useState<string>("");
  const pick = agent && analysts.some((a) => a.agent_id === agent) ? agent : analysts[0]?.agent_id ?? "";
  const open = new Set(state.outages.filter((o) => o.status !== "restored").map((o) => o.segment));
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="isp-network">
      <h3 className="iz-label flex items-center gap-1.5"><Network className="h-3.5 w-3.5" aria-hidden />{s.networkTitle}</h3>
      <label className="flex items-center gap-1 text-[11px] text-ink-300">N2/N3
        <select className="rounded-md bg-ink-800 px-1.5 py-0.5 text-xs text-ink-50" value={pick} onChange={(e) => setAgent(e.target.value)} data-testid="isp-analyst">
          {analysts.map((a) => <option key={a.agent_id} value={a.agent_id}>{a.name} · {a.tier}</option>)}
        </select>
      </label>
      <ul className="space-y-1 text-xs" role="list">
        {state.segments.map((seg) => {
          const reading = seg.last_reading;
          const abnormal = reading && reading.signal !== "normal";
          return (
            <li key={seg.segment_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5" data-testid={`segment-${seg.segment_id}`}
              data-signal={reading?.signal ?? "unknown"}>
              <span className="min-w-0">
                <span className="font-semibold text-ink-50">{s.segment[seg.segment_id]}</span>
                <span className={`ml-1.5 text-[11px] font-bold ${reading ? TONE[reading.signal] ?? "text-ink-200" : "text-ink-400"}`}>
                  {reading ? `${s.signal[reading.signal] ?? reading.signal} · ${s.readAt(clockAt(support, reading.tick))}` : s.noReading}
                </span>
              </span>
              <span className="flex gap-1">
                <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-0.5 text-[11px]" data-testid={`inspect-${seg.segment_id}`}
                  disabled={!connected || !pick || support.phase === "finished"}
                  onClick={() => void sendSupportCommand("inspect_segment", { segment_id: seg.segment_id, agent_id: pick })}>
                  <Activity className="h-3 w-3" aria-hidden /> {s.inspect}
                </button>
                {abnormal && !open.has(seg.segment_id) && (
                  <button type="button" className="iz-btn iz-btn-primary !px-2 !py-0.5 text-[11px]" data-testid={`declare-${seg.segment_id}`}
                    disabled={!connected || support.phase === "finished"}
                    onClick={() => void sendSupportCommand("declare_outage", { segment_id: seg.segment_id, evidence_id: reading!.reading_id })}>
                    {s.declare}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function OutagesSection({ support, state }: { support: SupportState; state: IspModeState }) {
  const s = useTranslation().support.isp;
  const connected = useGameStore((st) => st.connected);
  const select = useSupportStore((st) => st.selectTicket);
  const n3 = support.agents.find((a) => a.tier === "N3" && !a.busy_reason);
  const disabled = !connected || support.phase === "finished";
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="isp-outages">
      <h3 className="iz-label flex items-center gap-1.5"><Radio className="h-3.5 w-3.5" aria-hidden />{s.outagesTitle}</h3>
      {state.outages.length === 0 && <p className="text-xs text-ink-400">{s.noOutages}</p>}
      {state.outages.map((o) => (
        <article key={o.incident_id} className="rounded-md border border-ink-700/60 p-2 text-xs" data-testid={`outage-${o.incident_id}`} data-status={o.status}>
          <p className="font-bold text-ink-50">
            {o.incident_id} · {s.segment[o.segment]} · <span className={o.status === "restored" ? "text-ok-200" : "text-crit-200"}>{s.outageStatus[o.status] ?? o.status}</span>
          </p>
          <p className="mt-0.5 text-ink-300">
            {s.signal[o.signal] ?? o.signal} · {s.linked(o.links.length)}
            {o.links.length > 0 && ": "}
            {o.links.map((tid) => (
              <button key={tid} type="button" className="ml-1 underline-offset-2 hover:underline" onClick={() => select(tid)}>{tid}</button>
            ))}
          </p>
          {o.status !== "restored" && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {o.links.length > 0 && (
                <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-0.5 text-[11px]" data-testid={`inform-${o.incident_id}`} disabled={disabled}
                  onClick={() => void sendSupportCommand("publish_update", { incident_id: o.incident_id, template_id: "investigating" })}>
                  <Megaphone className="h-3 w-3" aria-hidden /> {s.inform}
                </button>
              )}
              {o.segment !== "transit" && !o.mission_id && (
                <button type="button" className="iz-btn iz-btn-primary !px-2 !py-0.5 text-[11px]" data-testid={`repair-${o.incident_id}`}
                  disabled={disabled || state.crew.status !== "base"}
                  onClick={() => void sendSupportCommand("dispatch_repair", { incident_id: o.incident_id, crew_id: state.crew.crew_id })}>
                  <Truck className="h-3 w-3" aria-hidden /> {s.repair(o.segment === "south_pop" ? 40_000 : 30_000)}
                </button>
              )}
              {o.segment === "transit" && !o.recovery && (
                <>
                  <button type="button" className="iz-btn iz-btn-primary !px-2 !py-0.5 text-[11px]" data-testid={`failover-${o.incident_id}`}
                    disabled={disabled || !n3 || state.balance < state.prices.failover}
                    onClick={() => void sendSupportCommand("request_recovery", { incident_id: o.incident_id, method: "failover", agent_id: n3!.agent_id })}>
                    <Zap className="h-3 w-3" aria-hidden /> {s.failover(state.prices.failover, state.prices.failover_ticks * 5)}
                  </button>
                  <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-0.5 text-[11px]" data-testid={`provider-${o.incident_id}`}
                    disabled={disabled || !n3}
                    onClick={() => void sendSupportCommand("request_recovery", { incident_id: o.incident_id, method: "provider", agent_id: n3!.agent_id })}>
                    {s.provider(state.prices.provider_ticks * 5)}
                  </button>
                </>
              )}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

function ImpactSection({ support, state }: { support: SupportState; state: IspModeState }) {
  const s = useTranslation().support.isp;
  const pct = Math.min(100, (state.impact / Math.max(1, state.max_impact)) * 100);
  const mission = state.crew.mission;
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="isp-impact" data-impact={state.impact}>
      <h3 className="iz-label">{s.impactTitle}</h3>
      <p className="text-lg font-black tabular-nums text-ink-50">{s.impact(state.impact, state.max_impact)}</p>
      <span className="relative h-2 rounded-full bg-ink-700" role="meter" aria-valuemin={0} aria-valuemax={state.max_impact} aria-valuenow={state.impact}
        aria-label={s.impactTitle}>
        <span className={`crisis-meter-fill absolute inset-y-0 left-0 rounded-full ${pct > 85 ? "bg-crit-400" : pct > 60 ? "bg-warn-400" : "bg-ok-400"}`} style={{ width: `${pct}%` }} />
      </span>
      <p className="text-[11px] text-ink-300">{s.availability(state.availability.toFixed(2))} · <span data-testid="isp-offline">{s.offlineNow(state.offline_now)}</span></p>
      <p className="text-[11px] text-ink-300">{Object.entries(state.offline_by_area).map(([a, n]) => `${s.area[a] ?? a} ${n}`).join(" · ")}</p>
      <p className="text-xs font-semibold text-ink-100" data-testid="isp-balance">{s.balance(state.balance)}</p>
      <div className="mt-1" data-testid="isp-crew" data-status={state.crew.status}>
        <p className="iz-label flex items-center gap-1"><Wrench className="h-3 w-3" aria-hidden />{s.crewTitle}</p>
        <p className="text-xs text-ink-100">
          {s.crewStatus[state.crew.status]}
          {mission ? ` · ${s.missionPhase[mission.phase] ?? mission.phase} · ${s.arrives(clockAt(support, mission.arrive_tick))} · ${s.back(clockAt(support, mission.back_tick))}` : ""}
        </p>
      </div>
    </section>
  );
}

export function IspDockPanel({ support }: { support: SupportState }) {
  const state = ispState(support);
  if (!state) return null;
  return (
    <div className="grid h-full min-h-0 gap-2 overflow-y-auto px-2 pb-2 lg:grid-cols-[1.3fr_1.2fr_1fr]" data-testid="isp-panel">
      <NetworkSection support={support} state={state} />
      <OutagesSection support={support} state={state} />
      <ImpactSection support={support} state={state} />
    </div>
  );
}

// the ticket section: subscriber, area, link to an outage of a compatible area
export function IspTicketSection({ ticket, support, disabled }: { ticket: SupportTicket; support: SupportState; disabled: boolean }) {
  const s = useTranslation().support.isp;
  const t = useTranslation().support;
  const state = ispState(support);
  if (!state || !ticket.subscriber) return null;
  const actions = new Set(ticket.allowed_actions);
  const areaCode = ticket.subscriber[0];
  const options = state.outages.filter((o) => o.status !== "restored" && o.areas.includes(areaCode));
  return (
    <section className="border-t border-ink-700/60 px-4 py-3" data-testid="ticket-isp">
      <h3 className="iz-label mb-1 flex items-center gap-1.5"><Network className="h-3.5 w-3.5" aria-hidden />{s.subscriber(ticket.subscriber, s.area[ticket.area ?? ""] ?? ticket.area ?? "")}</h3>
      {ticket.incident_id && <p className="text-sm font-semibold text-info-200">{t.investigation.linkedTo(ticket.incident_id)}</p>}
      {ticket.waiting_other_fault && <p className="text-xs text-warn-200">{s.waiting}</p>}
      <div className="mt-1 flex flex-wrap gap-1.5">
        {actions.has("link_incident") && options.map((o) => (
          <button key={o.incident_id} type="button" className="iz-btn iz-btn-secondary !px-2 !py-1 text-xs" disabled={disabled} data-testid={`isp-link-${o.incident_id}`}
            onClick={() => void sendSupportCommand("link_incident", { ticket_id: ticket.ticket_id, incident_id: o.incident_id })}>
            <Link2 className="h-3.5 w-3.5" aria-hidden /> {s.linkTo(o.incident_id)}
          </button>
        ))}
        {actions.has("unlink_incident") && (
          <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-1 text-xs" disabled={disabled}
            onClick={() => void sendSupportCommand("unlink_incident", { ticket_id: ticket.ticket_id })}>{t.investigation.unlink}</button>
        )}
      </div>
    </section>
  );
}

export function IspBriefing({ support }: { support: SupportState }) {
  const s = useTranslation().support.isp;
  const state = ispState(support);
  if (!state) return null;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3 text-sm" data-testid="isp-briefing">
      <h3 className="iz-label flex items-center gap-1.5"><Network className="h-3.5 w-3.5" aria-hidden />{s.briefingTitle}</h3>
      <p className="text-ink-100">{s.briefing(state.max_impact)}</p>
      <p className="text-ink-300">{s.briefingRules}</p>
    </section>
  );
}

export function IspResult({ support }: { support: SupportState }) {
  const s = useTranslation().support.isp;
  const state = ispState(support);
  const summary = support.result?.summary as { faults?: { event: string; minutes: number }[]; spent?: number; still_offline?: number; availability?: number } | undefined;
  if (!state || !summary?.faults) return null;
  return (
    <section className="iz-card grid gap-3 p-4 md:grid-cols-2" data-testid="isp-result" data-impact={state.impact}>
      <div className="flex flex-col gap-1.5">
        <h3 className="iz-label">{s.resultTitle}</h3>
        <p className="font-num text-3xl font-black tabular-nums text-brand-100">{s.impact(state.impact, state.max_impact)}</p>
        <p className="text-sm text-ink-100">{s.availability((summary.availability ?? 100).toFixed(2))}</p>
        <p className="text-xs text-ink-300">{s.spent(summary.spent ?? 0)} · {s.stillOffline(summary.still_offline ?? 0)}</p>
      </div>
      <div>
        <h3 className="iz-label mb-1">{s.faultsTitle}</h3>
        <ul className="space-y-0.5 text-xs text-ink-200">{summary.faults.map((f) => <li key={f.event}>{s.fault(f.event, f.minutes)}</li>)}</ul>
        <div className="mt-2 flex h-16 items-end gap-0.5" aria-hidden>
          {state.impact_log.map((p) => <span key={p.tick} className="w-1.5 rounded-t bg-crit-400/70" style={{ height: `${Math.max(4, (p.offline / 600) * 100)}%` }} />)}
        </div>
      </div>
    </section>
  );
}
