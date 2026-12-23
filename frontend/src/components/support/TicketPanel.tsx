import { ArrowUpRight, Clock3, HelpCircle, Lightbulb, MessageSquare, Play, UserCheck, Wrench } from "lucide-react";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type {
  EscalationReason,
  SupportCategory,
  SupportPriority,
  SupportQuestion,
  SupportState,
  SupportTicket,
  SupportTier,
  UpdateTemplate,
} from "../../types/support";
import { sendSupportCommand, sendSupportSequence } from "../../utils/supportCommands";
import Modal, { ModalBody, ModalHeader } from "../common/Modal";
import { PRIORITY_SHAPE, PRIORITY_TONE, agentName, agentStatus, clockAt } from "./supportFormat";
import { FieldTicketSection } from "./FieldPanels";
import { InvestigationTicketSection } from "./InvestigationPanels";
import { TimeTicketFacts } from "./TimePanels";
import { ManagementTicketFacts } from "./ManagementPanels";
import { IspTicketSection } from "./IspPanels";
import "./support.css";

const CATEGORIES: SupportCategory[] = ["printing", "access", "workstation", "sales", "erp", "network"];
const PRIORITIES: SupportPriority[] = ["P1", "P2", "P3", "P4"];
const TEMPLATES: UpdateTemplate[] = ["acknowledge", "investigating", "workaround", "eta", "resolved_check"];
const REASONS: EscalationReason[] = ["needs_tier", "needs_access", "needs_specialist", "second_opinion"];
const RANK: Record<SupportTier, number> = { N1: 1, N2: 2, N3: 3 };

function Section({ title, icon, children, testId }: { title: string; icon?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section className="border-t border-ink-700/60 px-4 py-3" data-testid={testId}>
      <h3 className="iz-label mb-2 flex items-center gap-1.5">{icon}{title}</h3>
      {children}
    </section>
  );
}

function Deadline({ label, due, done, violated, support }: { label: string; due: number; done: number | null; violated: boolean; support: SupportState }) {
  const t = useTranslation().support;
  const left = due - support.tick;
  const state = done !== null ? (violated ? t.ticket.breached : t.ticket.met) : violated ? t.ticket.overdueBy(-left) : t.ticket.inTicks(left);
  const tone = violated ? "text-crit-300" : done !== null ? "text-ok-300" : left <= 2 ? "text-warn-300" : "text-ink-200";
  return (
    <div className="iz-well flex-1 p-2">
      <p className="iz-label">{label}</p>
      <p className="font-num text-sm font-bold text-ink-50">{clockAt(support, due)}</p>
      <p className={`text-xs font-semibold ${tone}`}>{state}</p>
    </div>
  );
}

function TicketBody({ ticket, support }: { ticket: SupportTicket; support: SupportState }) {
  const tr = useTranslation();
  const t = tr.support;
  const sending = useSupportStore((s) => s.sending > 0);
  const connected = useGameStore((s) => s.connected);
  const actions = new Set(ticket.allowed_actions);
  const disabled = sending || !connected || support.phase === "finished";
  const [category, setCategory] = useState<SupportCategory>(ticket.category_declared ?? "printing");
  const [priority, setPriority] = useState<SupportPriority>(ticket.priority_declared ?? ticket.impact ?? "P3");
  const [requestedTier, setRequestedTier] = useState<SupportTier>("N2");
  const [reason, setReason] = useState<EscalationReason>("needs_tier");

  useEffect(() => {
    setCategory(ticket.category_declared ?? "printing");
    setPriority(ticket.priority_declared ?? ticket.impact ?? "P3");
    // the selection follows the ticket, never a previous ticket's draft
  }, [ticket.ticket_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const holder = ticket.agent_id ? support.agents.find((a) => a.agent_id === ticket.agent_id) : undefined;
  // Escalation depends on the roster, including agents currently busy or on call.
  const higherTiers = (["N2", "N3"] as SupportTier[]).filter(
    (tier) => RANK[tier] > RANK[holder?.tier ?? ticket.min_tier] && support.agents.some((a) => a.tier === tier)
  );
  const targetTier = higherTiers.includes(requestedTier) ? requestedTier : higherTiers[0];
  // field support: assigning reserves someone at base; the trip starts with "send with part"
  const field = ticket.destination !== undefined;
  const free = useMemo(() => support.agents.filter((a) => !a.busy_reason), [support.agents]);
  const q = (id: SupportQuestion) => t.question[id];
  const send = (action: Parameters<typeof sendSupportCommand>[0], payload: Record<string, unknown>) => void sendSupportCommand(action, { ticket_id: ticket.ticket_id, ...payload });

  return (
    <div className="support-panel-in">
      <div className="px-4 pb-3">
        <p className="text-base font-bold text-ink-50" data-testid="ticket-report">{t.report[ticket.report_id]?.(ticket.requester.name) ?? ticket.report_id}</p>
        <p className="mt-1 text-xs text-ink-300">
          {t.ticket.requester}: {ticket.requester.name} · {t.sector[ticket.requester.sector] ?? ticket.requester.sector} · {t.ticket.channelLabel}: {t.channel[ticket.channel]} · {t.ticket.opened(clockAt(support, ticket.created_tick))}
        </p>
        <p className={`mt-2 inline-flex rounded-md px-2 py-1 text-xs font-bold ring-1 ring-inset ${ticket.impact ? PRIORITY_TONE[ticket.impact] : "bg-ink-700 text-ink-200 ring-ink-500"}`} data-testid="ticket-impact">
          {ticket.impact ? `${PRIORITY_SHAPE[ticket.impact]} ${t.impact[ticket.impact]}` : t.impactUnknown}
        </p>
        <div className="mt-3 flex gap-2">
          <Deadline label={t.ticket.responseDue} due={ticket.response_due_tick} done={ticket.first_response_tick} violated={ticket.response_violated} support={support} />
          <Deadline label={t.ticket.resolutionDue} due={ticket.resolution_due_tick} done={ticket.closed_tick} violated={ticket.resolution_violated} support={support} />
        </div>
        <p className="mt-2 text-xs text-ink-300">
          {t.status[ticket.status]}
          {holder ? ` · ${t.ticket.assignedTo(holder.name)}` : ""}
          {ticket.refusals ? ` · ${t.ticket.reopened(ticket.refusals)}` : ""}
          {ticket.min_tier !== "N1" ? ` · ${t.ticket.needsTier(ticket.min_tier)}` : ""}
        </p>
        <TimeTicketFacts ticket={ticket} />
        <ManagementTicketFacts ticket={ticket} />
        {ticket.task && (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-info-200" role="status">
            <Clock3 className="h-4 w-4" aria-hidden />
            {t.ticket.working(agentName(support, ticket.task.agent_id), Math.max(0, ticket.task.end_tick - support.tick))}
          </p>
        )}
        {ticket.status === "resolved" && <p className="mt-2 text-sm font-semibold text-info-200" role="status">{t.ticket.confirming}</p>}
        {ticket.pending_question && <p className="mt-2 text-sm font-semibold text-info-200" role="status">{t.ticket.awaitingAnswer}</p>}
      </div>

      {(ticket.hints.useful_question || ticket.hints.explain_priority) && (
        <Section title={t.ticket.hintTitle} icon={<Lightbulb className="h-3.5 w-3.5 text-brand-300" aria-hidden />} testId="ticket-hints">
          {ticket.hints.useful_question && <p className="text-sm text-brand-100">{t.ticket.hintQuestion(q(ticket.hints.useful_question))}</p>}
          {ticket.hints.explain_priority && ticket.hints.category && (
            <p className="text-sm text-brand-100">{t.ticket.hintPriority(t.category[ticket.hints.category], t.priority[ticket.hints.explain_priority])}</p>
          )}
        </Section>
      )}

      <Section title={t.ticket.clues} icon={<HelpCircle className="h-3.5 w-3.5" aria-hidden />} testId="ticket-clues">
        {ticket.answers.length === 0 ? (
          <p className="text-sm text-ink-400">{t.ticket.noClues}</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {ticket.answers.map((a) => (
              <li key={a.question_id}>
                <span className="text-ink-400">{q(a.question_id)}</span>
                <br />
                <span className="text-ink-50">{t.answer[a.answer_id] ?? a.answer_id}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {actions.size === 0 && <p className="border-t border-ink-700/60 px-4 py-3 text-sm text-ink-400">{t.ticket.noActions}</p>}

      {actions.has("triage_ticket") && (
        <Section title={t.ticket.triage} testId="ticket-triage">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-ink-300">
              {t.ticket.category}
              <select className="rounded-md bg-ink-800 px-2 py-1.5 text-sm text-ink-50" value={category} onChange={(e) => setCategory(e.target.value as SupportCategory)} data-testid="triage-category">
                {CATEGORIES.map((c) => <option key={c} value={c}>{t.category[c]}</option>)}
              </select>
            </label>
            <fieldset className="flex flex-col gap-1 text-xs text-ink-300">
              <legend className="mb-1">{t.ticket.priority}</legend>
              <div className="flex gap-1" role="radiogroup" aria-label={t.ticket.priority}>
                {PRIORITIES.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={priority === p} onClick={() => setPriority(p)} data-testid={`triage-${p}`}
                    className={`rounded-md px-2 py-1.5 text-xs font-black ring-1 ring-inset ${priority === p ? PRIORITY_TONE[p] : "bg-ink-800 text-ink-300 ring-ink-600"}`}>
                    <span aria-hidden>{PRIORITY_SHAPE[p]} </span>{p}
                  </button>
                ))}
              </div>
            </fieldset>
            <button type="button" className="iz-btn iz-btn-primary" disabled={disabled} data-testid="triage-save"
              onClick={() => send("triage_ticket", { category_id: category, priority })}>
              {t.ticket.saveTriage}
            </button>
          </div>
        </Section>
      )}

      {(actions.has("publish_update") || actions.has("ask_user")) && (
        <Section title={`${t.ticket.contact} · ${t.ticket.ask}`} icon={<MessageSquare className="h-3.5 w-3.5" aria-hidden />} testId="ticket-contact">
          {actions.has("ask_user") && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {support.questions.filter((id) => !ticket.asked.includes(id)).map((id) => (
                <button key={id} type="button" disabled={disabled} data-testid={`ask-${id}`}
                  className={`rounded-md px-2 py-1 text-left text-xs font-semibold ${ticket.hints.useful_question === id ? "bg-brand-500/25 text-brand-100 ring-1 ring-brand-400/60" : "bg-ink-800 text-ink-100 hover:bg-ink-700"}`}
                  onClick={() => send("ask_user", { question_id: id })}>
                  {q(id)}
                </button>
              ))}
            </div>
          )}
          {actions.has("publish_update") && (
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((id) => (
                <button key={id} type="button" disabled={disabled} data-testid={`update-${id}`}
                  className={`rounded-md px-2 py-1 text-xs font-semibold ${ticket.updates.includes(id) ? "bg-ink-800/60 text-ink-400" : "bg-info-500/15 text-info-100 hover:bg-info-500/25"}`}
                  onClick={() => send("publish_update", { template_id: id })}>
                  {t.template[id]}
                </button>
              ))}
            </div>
          )}
        </Section>
      )}

      <FieldTicketSection ticket={ticket} support={support} disabled={disabled} />
      <InvestigationTicketSection ticket={ticket} support={support} disabled={disabled} />
      <IspTicketSection ticket={ticket} support={support} disabled={disabled} />

      {actions.has("assign_ticket") && (
        <Section title={t.ticket.assign} icon={<UserCheck className="h-3.5 w-3.5" aria-hidden />} testId="ticket-assign">
          <ul className="space-y-1.5">
            {support.agents.map((a) => {
              const qualified = RANK[a.tier] >= RANK[ticket.min_tier];
              const available = !a.busy_reason;
              return (
                <li key={a.agent_id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-bold text-ink-50">{a.name}</span> <span className="text-xs text-ink-300">{t.tier[a.tier]} · {agentStatus(a, t)} · {t.agent.energy} {a.energy}</span>
                    {!qualified && <span className="ml-1 text-xs text-crit-300">({t.ticket.needsTier(ticket.min_tier)})</span>}
                  </span>
                  <button type="button" className="iz-btn iz-btn-secondary shrink-0 !px-2 !py-1 text-xs" data-testid={`assign-${a.agent_id}`}
                    disabled={disabled || !available || !qualified}
                    onClick={() => void (field
                      ? sendSupportCommand("assign_ticket", { ticket_id: ticket.ticket_id, agent_id: a.agent_id })
                      : sendSupportSequence([
                          ["assign_ticket", { ticket_id: ticket.ticket_id, agent_id: a.agent_id }],
                          ["start_work", { ticket_id: ticket.ticket_id }],
                        ]))}>
                    <Play className="h-3 w-3" aria-hidden /> {field ? t.ticket.assign : t.ticket.assignStart}
                  </button>
                </li>
              );
            })}
          </ul>
          {free.length === 0 && <p className="mt-1 text-xs text-warn-200">{t.errors.agent_unavailable}</p>}
        </Section>
      )}

      {actions.has("start_work") && !field && (
        <Section title={t.ticket.start}>
          <button type="button" className="iz-btn iz-btn-primary" disabled={disabled} data-testid="start-work" onClick={() => send("start_work", {})}>
            <Play className="h-4 w-4" aria-hidden /> {t.ticket.start}
          </button>
        </Section>
      )}

      {actions.has("apply_solution") && holder && (
        <Section title={t.ticket.solve} icon={<Wrench className="h-3.5 w-3.5" aria-hidden />} testId="ticket-solutions">
          <p className="mb-2 text-xs text-ink-400">{t.ticket.solveHint}</p>
          <ul className="space-y-1.5">
            {ticket.solutions.map((sol) => {
              const ok = RANK[holder.tier] >= RANK[sol.min_tier];
              return (
                <li key={sol.solution_id}>
                  <button type="button" disabled={disabled || !ok} data-testid={`solve-${sol.solution_id}`}
                    className="iz-card iz-card-interactive flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm disabled:opacity-50"
                    onClick={() => send("apply_solution", { solution_id: sol.solution_id })}>
                    <span className="font-semibold text-ink-50">{t.solution[sol.solution_id] ?? sol.solution_id}</span>
                    <span className="shrink-0 text-xs text-ink-300">
                      {sol.min_tier} · {t.ticket.ticks(sol.ticks)}{holder.tired ? ` ${t.ticket.tiredExtra}` : ""}
                      {!ok && <span className="ml-1 text-crit-300">{t.ticket.needsTier(sol.min_tier)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {actions.has("escalate_ticket") && targetTier && (
        <Section title={t.ticket.escalate} icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden />} testId="ticket-escalate">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-ink-300">
              {t.ticket.escalateTo}
              <select className="rounded-md bg-ink-800 px-2 py-1.5 text-sm text-ink-50" value={targetTier} onChange={(e) => setRequestedTier(e.target.value as SupportTier)} data-testid="escalate-tier">
                {higherTiers.map((tier) => <option key={tier} value={tier}>{t.tier[tier]}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-ink-300">
              {t.ticket.reasonLabel}
              <select className="rounded-md bg-ink-800 px-2 py-1.5 text-sm text-ink-50" value={reason} onChange={(e) => setReason(e.target.value as EscalationReason)}>
                {REASONS.map((r) => <option key={r} value={r}>{t.reason[r]}</option>)}
              </select>
            </label>
            <button type="button" className="iz-btn iz-btn-secondary" disabled={disabled} data-testid="escalate-send"
              onClick={() => send("escalate_ticket", { target_tier: targetTier, reason_id: reason })}>
              {t.ticket.escalate}
            </button>
          </div>
        </Section>
      )}

      <Section title={t.ticket.history} testId="ticket-history">
        <ol className="space-y-1 text-xs">
          {[...ticket.history].reverse().map((h, i) => (
            <li key={`${h.tick}-${i}`} className="flex gap-2 text-ink-200">
              <span className="font-num text-ink-400">{clockAt(support, h.tick)}</span>
              <span>
                {t.historyKind[h.kind]?.({
                  ...h,
                  agent_name: agentName(support, h.agent_id as string),
                  channel: t.channel[String(h.channel)] ?? h.channel,
                  category: t.category[String(h.category)] ?? h.category,
                }) ?? h.kind}
                {h.kind === "asked" && h.question ? `: ${q(h.question as SupportQuestion)}` : ""}
                {h.kind === "answered" && h.answer ? `: ${t.answer[String(h.answer)] ?? h.answer}` : ""}
                {h.kind === "solution_started" && h.solution_id ? `: ${t.solution[String(h.solution_id)] ?? h.solution_id}` : ""}
                {h.kind === "update" && h.template ? `: ${t.template[String(h.template)] ?? h.template}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

// THE SELECTED TICKET, docked on the right: the scene stays visible and clickable around it
export default function TicketPanel() {
  const tr = useTranslation();
  const support = useGameStore((s) => s.telemetry.support);
  const selectedId = useSupportStore((s) => s.selectedTicketId);
  const select = useSupportStore((s) => s.selectTicket);
  const ticket = support?.tickets.find((tk) => tk.ticket_id === selectedId) ?? null;
  return (
    <Modal open={Boolean(support && ticket)} onClose={() => select(null)} docked labelledBy="ticket-panel-title" panelClass="max-w-md">
      {support && ticket && (
        <>
          <ModalHeader
            id="ticket-panel-title"
            title={`${ticket.ticket_id} · ${tr.support.status[ticket.status]}`}
            onClose={() => select(null)}
            closeLabel={tr.support.hud.closeTicket}
            icon={
              <span className={`rounded-md px-1.5 py-0.5 text-xs font-black ring-1 ring-inset ${PRIORITY_TONE[ticket.priority_declared ?? ticket.impact ?? "P4"]}`}>
                {ticket.priority_declared ?? ticket.impact ?? "?"}
              </span>
            }
          />
          <ModalBody key={ticket.ticket_id} data-testid="ticket-panel">
            <TicketBody ticket={ticket} support={support} />
          </ModalBody>
        </>
      )}
    </Modal>
  );
}
