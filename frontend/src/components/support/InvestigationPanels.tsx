import { FileSearch, Link2, Link2Off, Microscope, Play, Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import type { SupportStrings } from "../../i18n/supportStrings";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CrisisIncident, Investigation, InvestigationModeState, SupportState, SupportTicket } from "../../types/support";
import { CrisisCardExtras, CrisisHeader } from "./CrisisPanels";
import { sendSupportCommand } from "../../utils/supportCommands";
import { agentName, clockAt } from "./supportFormat";

// M02 TECHNICAL INVESTIGATION (B04 correlation): link reports, read sources, back a hypothesis with
// a requester clue and a technical reading, and let the N3 run a procedure. The browser only shows
// what the server published; it never knows the true cause.

export function investigationState(support: SupportState): InvestigationModeState | null {
  // M04 night shift reuses the same investigation state for its 00:00 wave
  // M08 crisis room adds leads, staged updates and two deadlines to the same cards
  return support.mode_id === "technical_investigation" || support.mode_id === "academy_diagnosis" || support.mode_id === "night_shift" || support.mode_id === "crisis_room" || support.mode_id === "survival"
    || support.mode_id === "it_management" || support.mode_id === "managed_services"
    ? (support.mode_state as unknown as InvestigationModeState)
    : null;
}

function clueLabel(t: SupportStrings, support: SupportState, ref: string): string {
  // CLUE-T-001-other_device -> the requester's own words
  const match = /^CLUE-(T-\d+)-(.+)$/.exec(ref);
  if (!match) return ref;
  const ticket = support.tickets.find((x) => x.ticket_id === match[1]);
  const answer = ticket?.answers.find((a) => a.question_id === match[2]);
  return `${t.investigation.clueFrom(match[1])}: ${answer ? t.answer[answer.answer_id] ?? answer.answer_id : ref}`;
}

// THE TICKET'S INVESTIGATION SECTION: link/unlink and reading a source with the assigned analyst
export function InvestigationTicketSection({ ticket, support, disabled }: { ticket: SupportTicket; support: SupportState; disabled: boolean }) {
  const t = useTranslation().support;
  const state = investigationState(support);
  // in the night shift only the 00:00 reports (or a report the player linked) belong to the wave
  if (!state || (ticket.wave === undefined && !ticket.incident_id)) return null;
  const actions = new Set(ticket.allowed_actions);
  const wave = state.waves.find((w) => w.index === ticket.wave);
  const crisis = support.mode_id === "crisis_room" || support.mode_id === "survival";
  const open = crisis ? (state.investigations as CrisisIncident[]).filter((i) => i.status !== "recovered" || actions.has("link_incident")) : [];
  return (
    <section className="border-t border-ink-700/60 px-4 py-3" data-testid="ticket-investigation">
      <h3 className="iz-label mb-2 flex items-center gap-1.5"><Microscope className="h-3.5 w-3.5" aria-hidden />{crisis ? t.crisis.tab : t.investigation.wave((ticket.wave ?? 0) + 1)}</h3>
      {ticket.incident_id && <p className="mb-2 text-sm font-semibold text-info-200">{t.investigation.linkedTo(ticket.incident_id)}</p>}
      <div className="flex flex-wrap gap-1.5">
        {crisis && actions.has("link_incident") && open.map((inv) => (
          <button key={inv.incident_id} type="button" className="iz-btn iz-btn-secondary !px-2 !py-1 text-xs" disabled={disabled}
            data-testid={`link-${inv.incident_id}`}
            onClick={() => void sendSupportCommand("link_incident", { ticket_id: ticket.ticket_id, incident_id: inv.incident_id })}>
            <Link2 className="h-3.5 w-3.5" aria-hidden /> {t.crisis.linkTo(inv.incident_id, t.crisis.service[inv.service ?? ""] ?? inv.service ?? "")}
          </button>
        ))}
        {!crisis && actions.has("link_incident") && wave?.incident_id && (
          <button type="button" className="iz-btn iz-btn-secondary !px-2 !py-1 text-xs" disabled={disabled} data-testid="link-incident"
            onClick={() => void sendSupportCommand("link_incident", { ticket_id: ticket.ticket_id, incident_id: wave.incident_id })}>
            <Link2 className="h-3.5 w-3.5" aria-hidden /> {t.investigation.link} {wave.incident_id}
          </button>
        )}
        {actions.has("unlink_incident") && (
          <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-1 text-xs" disabled={disabled} data-testid="unlink-incident"
            onClick={() => void sendSupportCommand("unlink_incident", { ticket_id: ticket.ticket_id })}>
            <Link2Off className="h-3.5 w-3.5" aria-hidden /> {t.investigation.unlink}
          </button>
        )}
      </div>
      {actions.has("collect_evidence") && (
        <div className="mt-2">
          <p className="mb-1 text-xs text-ink-400">{t.investigation.collect} · {agentName(support, ticket.agent_id)}</p>
          <div className="flex flex-wrap gap-1.5">
            {state.sources.map((source) => (
              <button key={source} type="button" className={`rounded-md px-2 py-1 text-xs font-semibold ${ticket.hints && (ticket.hints as { compare_sources?: string[] }).compare_sources?.includes(source) ? "bg-brand-500/25 text-brand-100 ring-1 ring-brand-400/60" : "bg-ink-800 text-ink-100 hover:bg-ink-700"}`}
                disabled={disabled} data-testid={`collect-${source}`}
                onClick={() => void sendSupportCommand("collect_evidence", { ticket_id: ticket.ticket_id, source_id: source })}>
                <FileSearch className="mr-1 inline h-3 w-3" aria-hidden />{t.investigation.source[source]}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function InvestigationCard({ inv, support, state }: { inv: Investigation; support: SupportState; state: InvestigationModeState }) {
  const t = useTranslation().support;
  const select = useSupportStore((s) => s.selectTicket);
  const connected = useGameStore((s) => s.connected);
  const sending = useSupportStore((s) => s.sending > 0);
  const disabled = sending || !connected || support.phase === "finished";
  const [cause, setCause] = useState(state.causes[0]);
  const [picked, setPicked] = useState<string[]>([]);
  const [runbook, setRunbook] = useState(state.runbooks[0]);
  const observations = state.observations.filter((o) => inv.evidence.includes(o.obs_id));
  const clues = inv.links.flatMap((tid) => support.tickets.find((x) => x.ticket_id === tid)?.clue_refs ?? []);
  const n3 = support.agents.filter((a) => a.tier === "N3" && (!a.busy_reason || (a.busy_reason === "assigned" && a.ticket_id && inv.links.includes(a.ticket_id))));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  // a fix already applied and under watch takes no new hypothesis or procedure
  const recovered = inv.status === "recovered" || inv.status === "stabilizing";
  return (
    <article className="iz-card flex flex-col gap-2 p-3" data-testid={`investigation-${inv.incident_id}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-extrabold text-ink-50">
          {t.investigation.incident(inv.incident_id)} · {support.mode_id === "crisis_room" || support.mode_id === "survival" ? t.crisis.service[inv.service ?? ""] ?? inv.service : t.investigation.wave((inv.wave ?? 0) + 1)}
        </h3>
        {recovered && inv.recovered_tick !== null && <span className="iz-chip text-ok-200">{t.investigation.recovered(clockAt(support, inv.recovered_tick))}</span>}
      </header>
      {(support.mode_id === "crisis_room" || support.mode_id === "survival") && <CrisisCardExtras inv={inv as CrisisIncident} support={support} />}
      <div>
        <p className="iz-label mb-1">{t.investigation.links}</p>
        <div className="flex flex-wrap gap-1">
          {inv.links.length === 0 && <span className="text-xs text-ink-400">—</span>}
          {inv.links.map((tid) => (
            <button key={tid} type="button" className="iz-chip hover:bg-ink-700" onClick={() => select(tid)}>{tid}</button>
          ))}
        </div>
      </div>
      <div>
        <p className="iz-label mb-1">{t.investigation.evidence}</p>
        {observations.length === 0 && <p className="text-xs text-ink-400">{t.investigation.noEvidence}</p>}
        <ul className="space-y-1.5">
          {observations.map((o) => (
            <li key={o.obs_id} className="iz-well p-2 text-xs" data-testid={`observation-${o.obs_id}`}>
              <p className="font-semibold text-ink-50"><span className="font-num text-ink-400">{o.obs_id}</span> · {t.investigation.source[o.source]} · {clockAt(support, o.tick)}</p>
              <p className="mt-0.5 text-brand-100">▸ {t.investigation.signal[o.signal] ?? o.signal}</p>
              <p className="mt-0.5 text-ink-400">{o.lines.map((l) => t.investigation.context[l] ?? l).join(" · ")}</p>
            </li>
          ))}
        </ul>
      </div>
      {!recovered && (
        <div>
          <p className="iz-label mb-1">{t.investigation.hypothesis}</p>
          {inv.hypothesis && (
            <p className={`mb-1 text-xs font-semibold ${inv.hypothesis.status === "sustained" ? "text-ok-200" : "text-crit-200"}`} data-testid="hypothesis-status">
              {t.investigation.causeName[inv.hypothesis.cause_id]} · {inv.hypothesis.status === "sustained"
                ? t.investigation.sustained
                : t.investigation.contradicted(t.investigation.contradiction[inv.hypothesis.contradiction ?? ""] ?? "")}
            </p>
          )}
          {inv.hypothesis?.status !== "sustained" && (
            <>
              <p className="mb-1 text-[11px] text-ink-400">{t.investigation.chooseEvidence}</p>
              <ul className="mb-1.5 space-y-0.5 text-xs">
                {[...clues, ...observations.map((o) => o.obs_id)].map((id) => (
                  <li key={id}>
                    <label className="flex items-start gap-1.5 text-ink-200">
                      <input type="checkbox" checked={picked.includes(id)} onChange={() => toggle(id)} data-testid={`pick-${id}`} />
                      <span>{id.startsWith("CLUE-") ? clueLabel(t, support, id) : `${id} · ${t.investigation.signal[state.observations.find((o) => o.obs_id === id)?.signal ?? ""] ?? ""}`}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-1.5">
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={cause} onChange={(e) => setCause(e.target.value)} aria-label={t.investigation.cause} data-testid="hypothesis-cause">
                  {state.causes.map((c) => <option key={c} value={c}>{t.investigation.causeName[c] ?? c}</option>)}
                </select>
                <button type="button" className="iz-btn iz-btn-secondary !px-2 !py-1 text-xs" disabled={disabled || picked.length === 0} data-testid="hypothesis-submit"
                  onClick={() => void sendSupportCommand("submit_hypothesis", { incident_id: inv.incident_id, cause_id: cause, evidence_ids: picked }).then((ok) => ok && setPicked([]))}>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden /> {t.investigation.proposeCause}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {!recovered && inv.hypothesis?.status === "sustained" && (
        <div>
          <p className="iz-label mb-1">{t.investigation.runbook}</p>
          {inv.runbook_task_id ? (
            <p className="text-xs text-info-200" role="status">{t.investigation.runbookRunning(clockAt(support, support.agents.find((a) => a.task?.task_id === inv.runbook_task_id)?.task?.end_tick ?? support.tick))}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={runbook} onChange={(e) => setRunbook(e.target.value)} aria-label={t.investigation.runbook} data-testid="runbook-select">
                {state.runbooks.map((r) => <option key={r} value={r}>{t.investigation.runbookName[r] ?? r}</option>)}
              </select>
              <button type="button" className="iz-btn iz-btn-primary !px-2 !py-1 text-xs" disabled={disabled || n3.length === 0} title={n3.length === 0 ? t.investigation.needsN3 : undefined}
                data-testid="runbook-apply"
                onClick={() => void sendSupportCommand("apply_runbook", { incident_id: inv.incident_id, agent_id: n3[0].agent_id, runbook_id: runbook })}>
                <Play className="h-3.5 w-3.5" aria-hidden /> {t.investigation.applyRunbook}
              </button>
            </div>
          )}
          {inv.runbook_attempts.length > 0 && (
            <p className="mt-1 text-[11px] text-ink-400">{t.investigation.attempts}: {inv.runbook_attempts.map((a) => `${t.investigation.runbookName[a.runbook_id] ?? a.runbook_id} ${a.ok ? "✓" : "✗"}`).join(" · ")}</p>
          )}
        </div>
      )}
    </article>
  );
}

// THE DOCK'S INVESTIGATIONS TAB
export function InvestigationDockPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const state = investigationState(support);
  if (!state) return null;
  const suggestion = state.suggestions[0];
  return (
    <div className="h-full min-h-0 overflow-y-auto px-2 pb-2" data-testid="support-investigations">
      <CrisisHeader support={support} />
      {suggestion && <p className="mb-2 rounded-md bg-info-500/15 px-3 py-1.5 text-xs text-info-100" role="status">{t.investigation.suggestion(suggestion.tickets.length)}</p>}
      {state.investigations.length === 0 && <p className="text-sm text-ink-400">{t.investigation.noIncidents}</p>}
      <div className="grid gap-2 xl:grid-cols-2">
        {[...state.investigations].reverse().map((inv) => <InvestigationCard key={inv.incident_id} inv={inv} support={support} state={state} />)}
      </div>
    </div>
  );
}
