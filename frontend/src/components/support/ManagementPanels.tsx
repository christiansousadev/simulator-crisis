import { Briefcase, Building2, GraduationCap, HandCoins, PhoneCall, PhoneOff, Play, Save, ShieldCheck, TrendingUp, UserPlus, Wallet } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { ManagementModeState, SupportState, SupportTicket } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { beginSupportShift } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import EventBanner from "./EventBanner";
import { clockAt, delayLabel } from "./supportFormat";

// M05 IT MANAGEMENT and M07 SUPPORT COMPANY: the team and its cost, the cash in BRL cents, the
// portfolio and offers (M07), the daily summary that holds the clock and the statements. The server
// prices, validates and settles everything; the panel only offers what the state allows.

export function managementState(support: SupportState | null | undefined): ManagementModeState | null {
  return support && (support.mode_id === "it_management" || support.mode_id === "managed_services")
    ? (support.mode_state as unknown as ManagementModeState)
    : null;
}

const isCompany = (support: SupportState) => support.mode_id === "managed_services";

export function ClientFilter({ support, value, onChange }: {
  support: SupportState; value: string; onChange: (client: string) => void;
}) {
  const t = useTranslation().support;
  const contracts = managementState(support)?.contracts;
  if (!contracts) return null;
  return (
    <select aria-label={t.management.portfolioTitle} className="max-w-44 rounded-md bg-ink-800 px-1.5 py-1 text-xs text-ink-50"
      value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t.management.portfolioTitle} · {t.hud.filterAll}</option>
      {contracts.map((c) => <option key={c.client_id} value={c.client_id}>{t.management.client[c.client_id]}</option>)}
    </select>
  );
}

function Meter({ value, label, aria }: { value: number; label: string; aria: string }) {
  const tone = value >= 70 ? "bg-ok-400" : value >= 40 ? "bg-warn-400" : "bg-crit-400";
  return (
    <span className="flex min-w-[6.5rem] flex-col gap-0.5">
      <span className="flex items-center justify-between text-[11px] font-bold text-ink-100"><span>{label}</span><span className="tabular-nums">{value}</span></span>
      <span className="relative h-1.5 rounded-full bg-ink-700" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={aria}>
        <span className={`crisis-meter-fill absolute inset-y-0 left-0 rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </span>
    </span>
  );
}

// the status strip in the top bar
export function ManagementStatus() {
  const m = useTranslation().support.management;
  const support = useGameStore((s) => s.telemetry.support);
  const state = managementState(support);
  if (!support || !state) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="management-status" data-balance={state.balance}>
      <span className="iz-chip text-ink-50" data-testid="management-day">
        {m.day(Math.max(1, state.shift), state.month_shifts)}{state.month ? ` · ${m.month(state.month)}` : ""}
      </span>
      <span className={`iz-chip tabular-nums ${state.balance < 0 ? "text-crit-200" : "text-ok-100"}`} title={m.balance}>
        <Wallet className="mr-1 inline h-3 w-3" aria-hidden />{m.brl(state.balance)}
      </span>
      <Meter value={state.morale} label={m.morale} aria={m.moraleAria(state.morale)} />
      {isCompany(support) && state.reputation !== undefined && (
        <>
          <Meter value={state.reputation} label={m.reputation} aria={`${m.reputation} ${state.reputation}`} />
          <span className="iz-chip tabular-nums" title={m.monthly}><TrendingUp className="mr-1 inline h-3 w-3" aria-hidden />{m.perMonth(state.monthly ?? 0)}</span>
        </>
      )}
    </div>
  );
}

function TeamSection({ support, state }: { support: SupportState; state: ManagementModeState }) {
  const m = useTranslation().support.management;
  const t = useTranslation().support;
  const connected = useGameStore((s) => s.connected);
  const active = state.phase === "active" && support.phase !== "finished";
  const people = support.agents.filter((a) => !a.off);
  const staffCount = support.agents.filter((a) => a.role === "staff").length + state.hires.filter((h) => !h.agent_id).length;
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="management-team">
      <h3 className="iz-label flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5" aria-hidden />{m.teamTitle}</h3>
      <ul className="space-y-1 text-xs">
        {people.map((a) => (
          <li key={a.agent_id} className="flex flex-wrap items-center justify-between gap-1.5" data-testid={`management-person-${a.agent_id}`}>
            <span className="font-semibold text-ink-50">{a.name} · {t.tier[a.tier] ?? a.tier}</span>
            <span className="text-ink-300">
              {a.role === "relief" ? m.relief : m.wage(a.wage ?? 0)}
              {a.absent ? ` · ${m.absent}` : ""}
              {a.training_end ? ` · ${m.trainingUntil(clockAt(support, a.training_end))}` : ""}
              {a.promoted ? ` · ${m.promoted}` : ""}
            </span>
            {a.role === "staff" && (a.tier === "N1" || a.tier === "N2") && !a.promoted && !a.training_end && !a.absent && (
              <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-0.5 text-[11px]" data-testid={`management-train-${a.agent_id}`}
                disabled={!connected || !active || Boolean(a.busy_reason) || state.balance < state.prices.train || support.shift_tick > 84}
                onClick={() => void sendSupportCommand("train_technician", { agent_id: a.agent_id })}>
                <GraduationCap className="h-3 w-3" aria-hidden /> {m.train(state.prices.train)}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-ink-400">{m.hireTitle}</span>
        {(["N1", "N2", "N3"] as const).map((level) => (
          <button key={level} type="button" className="iz-btn iz-btn-secondary !px-2 !py-0.5 text-[11px]" data-testid={`management-hire-${level}`}
            disabled={!connected || support.phase === "finished" || staffCount >= state.max_staff || state.balance < state.prices.hire[level] || state.shift >= state.month_shifts}
            onClick={() => void sendSupportCommand("hire_technician", { level })}>
            <UserPlus className="h-3 w-3" aria-hidden /> {m.hire(level, state.prices.hire[level])}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {(["N1", "N2"] as const).map((level) => (
          <button key={level} type="button" className="iz-btn iz-btn-ghost !px-2 !py-0.5 text-[11px]" data-testid={`management-relief-${level}`}
            disabled={!connected || !active || state.relief_used || state.balance < state.prices.relief[level]}
            onClick={() => void sendSupportCommand("book_relief", { level })}>
            {m.bookRelief(level, state.prices.relief[level])}
          </button>
        ))}
        {state.relief_used && <span className="text-[11px] text-ink-400">{m.reliefUsed}</span>}
        <label className="ml-auto flex items-center gap-1 text-[11px] text-ink-300">{m.policy}
          <select className="rounded-md bg-ink-800 px-1.5 py-0.5 text-xs text-ink-50" value={state.dispatch_policy} data-testid="management-policy"
            disabled={!connected || support.phase === "finished"}
            onChange={(e) => void sendSupportCommand("set_dispatch_policy", { policy: e.target.value })}>
            {state.policies.map((p) => <option key={p} value={p}>{m.policies[p] ?? p}</option>)}
          </select>
        </label>
      </div>
    </section>
  );
}

function MoneySection({ support, state }: { support: SupportState; state: ManagementModeState }) {
  const m = useTranslation().support.management;
  const connected = useGameStore((s) => s.connected);
  const [client, setClient] = useState("");
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="management-money">
      <h3 className="iz-label flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5" aria-hidden />{m.balance}</h3>
      <p className="text-lg font-black tabular-nums text-ink-50">{m.brl(state.balance)}</p>
      <p className="text-[11px] tabular-nums text-ink-200">
        {m.payrollForecast} · {m.brl(state.projection.future_payroll)} ({m.perDay(state.payroll)})
      </p>
      <p className="text-[11px] text-ink-300" data-testid="management-projection">{m.projection(state.projection.final_balance, state.projection.remaining_shifts)}</p>
      {!isCompany(support) && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="management-prevention">
          <span className="text-[11px] text-ink-400">{m.preventionTitle}</span>
          {(["printer", "erp"] as const).map((cat) => (
            <button key={cat} type="button" className="iz-btn iz-btn-ghost !px-2 !py-0.5 text-[11px]"
              disabled={!connected || Boolean(state.prevention[cat]) || state.balance < state.prices.prevention || support.phase === "finished" || state.shift >= state.month_shifts}
              onClick={() => void sendSupportCommand("fund_prevention", { category: cat })}>
              {m.prevention[cat]} · {state.prevention[cat] ? m.funded : m.fund(state.prices.prevention)}
            </button>
          ))}
          {state.avoided > 0 && <span className="text-[11px] text-ok-200">{m.avoided(state.avoided)}</span>}
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
        <span className="iz-label">{m.ledgerTitle}</span>
        <ClientFilter support={support} value={client} onChange={setClient} />
      </div>
      <ul className="max-h-28 space-y-0.5 overflow-y-auto text-[11px] tabular-nums" data-testid="management-ledger">
        {[...state.ledger].reverse().filter((e) => !client || e.client === client).map((e) => (
          <li key={e.key} className="flex justify-between gap-2">
            <span className="text-ink-300">{m.ledgerKind[e.kind] ?? e.kind}{e.client ? ` · ${m.client[e.client] ?? e.client}` : ""}</span>
            <span className={e.cents < 0 ? "text-crit-200" : "text-ok-200"}>{e.cents < 0 ? "−" : "+"}{m.brl(Math.abs(e.cents))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PortfolioSection({ support, state, compact = false }: { support: SupportState; state: ManagementModeState; compact?: boolean }) {
  const tr = useTranslation();
  const m = tr.support.management;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<{ run: string; offer: string; day: number; phase: string } | null>(null);
  // the server takes signatures during the day and in its summary; an offer opened in one closes with it
  const offer = preview?.run === support.run_id && preview.day === state.shift && preview.phase === state.phase
    ? state.offers?.find((o) => o.offer_id === preview.offer) : undefined;
  const dismiss = () => setPreview(null);
  // A priority callback and credit are mutually exclusive until this review ends.
  const prioritized = state.phase === "summary"
    ? state.events?.find((e) => e.choice === "prioritize" && e.target_shift === state.shift + 1)?.contract_id
    : undefined;
  const connected = useGameStore((s) => s.connected);
  if (!isCompany(support) || !state.contracts) return null;
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="management-portfolio">
      <h3 className="iz-label flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" aria-hidden />{m.portfolioTitle} · {m.perMonth(state.monthly ?? 0)}</h3>
      <ul className="space-y-1 text-xs">
        {state.contracts.map((c) => (
          <li key={c.contract_id} className="flex flex-wrap items-center justify-between gap-1.5" data-testid={`contract-${c.client_id}`} data-status={c.status}>
            <span className="font-semibold text-ink-50">{m.client[c.client_id] ?? c.client_id}</span>
            <span className={`text-[11px] font-bold ${c.status === "at_risk" ? "text-warn-200" : c.status === "cancelled" ? "text-crit-200" : "text-ink-300"}`}>
              {m.contractStatus[c.status]} · {c.status === "cancelled" ? `−${m.perMonth(c.monthly)}` : m.perDay(c.daily)}
              {c.status === "at_risk" && c.reason?.length ? ` · ${c.reason.map((r) => m.reasons[r] ?? r).join(", ")}` : ""}
            </span>
            {c.status === "at_risk" && (
              c.contract_id === prioritized ? <span className="text-[11px] text-info-200">{tr.support.deck.resolved(tr.support.deck.option.prioritize)}</span>
              : c.credit_used ? <span className="text-[11px] text-ink-400">{m.creditUsed}</span> : (
                <button type="button" className="iz-btn iz-btn-secondary !px-2 !py-0.5 text-[11px]" data-testid={`credit-${c.client_id}`}
                  disabled={!connected || support.phase === "finished"}
                  onClick={() => void sendSupportCommand("offer_service_credit", { contract_id: c.contract_id })}>
                  <HandCoins className="h-3 w-3" aria-hidden /> {m.credit((c.monthly * 5) / 100)}
                </button>
              )
            )}
          </li>
        ))}
      </ul>
      {!compact && state.offers && (
        <>
          <p className="iz-label mt-1">{m.offersTitle}</p>
          <ul className="space-y-1.5 text-xs" data-testid="management-offers">
            {state.offers.map((o) => (
              <li key={o.offer_id} className="iz-well flex flex-wrap items-center justify-between gap-1.5 p-2" data-testid={`offer-${o.client_id}`}>
                <span className="font-semibold text-ink-50">{m.client[o.client_id] ?? o.client_id}</span>
                <span className="text-[11px] text-ink-300">{m.users(o.users)} · {m.perMonth(o.monthly)} · {m.perDay(o.daily)} · {m.volume(o.volume)} · {m.slaTarget(o.sla)} · {m.starts(o.starts)}</span>
                {o.missing.length > 0 && <span className="w-full text-[11px] text-warn-200">{o.missing.map((x) => m.missing[x] ?? x).join(" · ")}</span>}
                <button type="button" className="iz-btn iz-btn-primary !px-2 !py-0.5 text-[11px]" data-testid={`sign-${o.client_id}`}
                  disabled={!connected || o.missing.length > 0 || support.phase === "finished"}
                  onClick={() => setPreview({ run: support.run_id, offer: o.offer_id, day: state.shift, phase: state.phase })}>
                  {m.sign(o.fee)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {offer && (
        <Modal open onClose={dismiss} layer="critical" size="sm" material="paper" title={m.client[offer.client_id]} initialFocusRef={cancelRef}>
          <ModalHeader title={m.client[offer.client_id]} />
          <ModalBody className="space-y-3 px-5 py-4 text-sm text-ink-100">
            <p className="font-bold text-info-200" data-testid="offer-terms">
              {m.users(offer.users)} · {m.volume(offer.volume)} · {m.slaTarget(offer.sla)}
            </p>
            <div className="iz-well space-y-1 p-3">
              <p className="text-lg font-bold text-ok-200">{m.perMonth(offer.monthly)}</p>
              <p>{m.perDay(offer.daily)} · {m.starts(offer.starts)}</p>
            </div>
            <p>{m.balance} · {m.brl(state.balance)} → {m.brl(state.balance - offer.fee)}</p>
          </ModalBody>
          <ModalFooter>
            <button ref={cancelRef} type="button" className="iz-btn iz-btn-ghost" data-testid="cancel-offer" onClick={dismiss}>{tr.flow.cancel}</button>
            <button type="button" className="iz-btn iz-btn-primary" data-testid="confirm-offer"
              disabled={!connected || offer.missing.length > 0 || support.phase === "finished"}
              onClick={() => {
                dismiss();
                void sendSupportCommand("sign_contract", { client_id: offer.client_id, offer_id: offer.offer_id });
              }}>{m.sign(offer.fee)}</button>
          </ModalFooter>
        </Modal>
      )}
    </section>
  );
}

export function ManagementDockPanel({ support }: { support: SupportState }) {
  const state = managementState(support);
  if (!state) return null;
  return (
    <div className="grid h-full min-h-0 gap-2 overflow-y-auto px-2 pb-2 lg:grid-cols-3" data-testid="management-panel">
      <TeamSection support={support} state={state} />
      <MoneySection support={support} state={state} />
      {isCompany(support) ? <PortfolioSection support={support} state={state} /> : null}
    </div>
  );
}

// THE DAILY SUMMARY: the server holds the clock; planning decisions stay available here
export function ManagementSummary() {
  const m = useTranslation().support.management;
  const support = useGameStore((s) => s.telemetry.support);
  const openPauseMenu = useGameStore((s) => s.openPauseMenu);
  const connected = useGameStore((s) => s.connected);
  const briefing = useSupportStore((s) => s.briefingRunId);
  const continueRef = useRef<HTMLButtonElement>(null);
  const state = managementState(support);
  const open = Boolean(support && state && state.phase === "summary" && support.phase !== "finished" && !briefing);
  if (!support || !state) return null;
  const report = state.shift_reports[state.shift_reports.length - 1];
  const next = state.shift + 1;
  const go = async () => {
    if (await sendSupportCommand("it_continue", { shift_index: next })) await beginSupportShift();
  };
  return (
    <Modal open={open} onClose={() => undefined} size="lg" material="paper" labelledBy="management-summary-title" initialFocusRef={continueRef}>
      <ModalHeader id="management-summary-title" title={m.summaryTitle(state.shift)} />
      <ModalBody className="space-y-3 px-5 py-4" data-testid="management-summary">
        {isCompany(support) && <EventBanner inSummary />}
        {report && (
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            <li className="iz-well p-2 font-bold text-ink-50">{m.balance} · {m.brl(state.balance)}</li>
            <li className="iz-well p-2 text-ink-100">
              {m.moraleChange(report.morale_before, report.morale)}
              {report.changes.length > 0 && <span className="block text-[11px] text-ink-300">{report.changes.map((c) => m.changes[c.reason] ?? c.reason).join(" · ")}</span>}
            </li>
            {report.revenue !== undefined && <li className="iz-well p-2 text-ok-200">{m.revenue(report.revenue)}</li>}
            <li className="iz-well p-2 text-ink-200">{m.projection(state.projection.final_balance, state.projection.remaining_shifts)}</li>
          </ul>
        )}
        {report?.reviews && report.reviews.length > 0 && (
          <section>
            <h3 className="iz-label mb-1">{m.reviewTitle}</h3>
            <ul className="space-y-1 text-xs" data-testid="management-reviews">
              {report.reviews.map((r) => {
                const contract = state.contracts?.find((c) => c.contract_id === r.contract_id);
                const cancelled = contract?.status === "cancelled" && contract.ended_shift === report.shift;
                const warning = contract?.status === "at_risk";
                const Phone = cancelled ? PhoneOff : PhoneCall;
                return (
                  <li key={r.contract_id} data-testid={`review-contract-${r.client_id}`} data-status={contract?.status}
                    className={warning ? "text-warn-200" : r.verdict === "bad" ? "text-crit-200" : r.verdict === "good" ? "text-ok-200" : "text-ink-300"}>
                    {contract && (warning || cancelled) && (
                      <strong className="mr-1 inline-flex items-center gap-1 align-middle">
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        {m.contractStatus[contract.status]}{cancelled && ` · −${m.perMonth(contract.monthly)}`} ·
                      </strong>
                    )}
                    {m.client[r.client_id] ?? r.client_id} · {m.verdict[r.verdict]}
                    {r.sla !== null ? ` · SLA ${r.sla.toFixed(0)}%` : ""}{r.reasons.length ? ` · ${r.reasons.map((x) => m.reasons[x] ?? x).join(", ")}` : ""}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {report?.announce && <p className="rounded-md bg-warn-500/15 px-3 py-1.5 text-sm text-warn-100" role="status">{m.announce[report.announce]}</p>}
        {state.next_shift_events.filter((e) => e !== report?.announce).map((e) => <p key={e} className="text-xs text-info-100">{m.nextEvents[e] ?? e}</p>)}
        {isCompany(support) && (
          <section>
            <h3 className="iz-label mb-1">{m.planTitle}</h3>
            <PortfolioSection support={support} state={state} />
          </section>
        )}
      </ModalBody>
      <ModalFooter>
        <button type="button" className="iz-btn iz-btn-ghost" onClick={openPauseMenu}><Save className="h-4 w-4" aria-hidden /> {m.saved}</button>
        <button ref={continueRef} type="button" className="iz-btn iz-btn-primary" data-testid="management-continue" disabled={!connected}
          onClick={() => void go()}>
          <Play className="h-4 w-4" aria-hidden /> {m.continue}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export function ManagementBriefing({ support }: { support: SupportState }) {
  const m = useTranslation().support.management;
  const state = managementState(support);
  if (!state) return null;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3 text-sm" data-testid="management-briefing">
      <h3 className="iz-label flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{m.briefingTitle}</h3>
      <p className="text-ink-100">
        {isCompany(support) ? m.briefingCompany(m.brl(state.balance), m.perMonth(state.monthly ?? 0)) : m.briefingIt(m.brl(state.budget), m.brl(state.payroll))}
      </p>
      <p className="text-ink-300">{m.briefingRules}</p>
    </section>
  );
}

export function ManagementResult({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const m = t.management;
  const state = managementState(support);
  const parts = state?.result_parts;
  if (!state || !parts || !support.result) return null;
  const spent = (parts.spent ?? parts.expenses ?? {}) as Record<string, number>;
  const reason = state.end_reason ?? "stopped";
  return (
    <section className="iz-card grid gap-3 p-4 md:grid-cols-2" data-testid="management-result" data-reason={reason} data-balance={parts.balance}>
      <div className="flex flex-col gap-1.5">
        <h3 className="iz-label flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5 text-brand-300" aria-hidden />{m.resultTitle}</h3>
        <p className="font-num text-3xl font-black tabular-nums text-brand-100">{m.brl(parts.balance)}</p>
        <p className="text-sm font-semibold text-ink-100">{m.endReason[reason] ?? reason}</p>
        {parts.profit !== undefined && <p className={`text-sm font-bold ${parts.profit > 0 ? "text-ok-200" : "text-crit-200"}`}>{m.profit}: {m.brl(parts.profit)}</p>}
        {parts.revenue !== undefined && <p className="text-xs text-ink-300">{m.ledgerKind.revenue}: {m.brl(parts.revenue)}</p>}
        {parts.avoided ? <p className="text-xs text-ok-200">{m.avoided(parts.avoided)}</p> : null}
        {parts.delays && parts.delays.length > 0 && (
          <p className="text-xs text-ink-300">{m.delaysTitle}: {parts.delays.map((d) => `${delayLabel(d.reason, t)} (${d.count})`).join(" · ")}</p>
        )}
        {parts.cancelled && parts.cancelled.length > 0 && (
          <p className="text-xs text-crit-200">{m.cancelledTitle}: {parts.cancelled.map((c) => `${m.client[c.client_id] ?? c.client_id} (${m.perMonth(c.monthly_lost)})`).join(" · ")}</p>
        )}
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 self-start text-sm tabular-nums">
        <dt className="col-span-2 iz-label">{m.spentTitle}</dt>
        {Object.entries(spent).map(([kind, cents]) => (
          <div key={kind} className="contents"><dt className="text-ink-300">{m.ledgerKind[kind] ?? kind}</dt><dd className="text-right font-bold text-ink-50">{m.brl(cents)}</dd></div>
        ))}
        {parts.months && parts.months.length > 0 && (
          <>
            <dt className="col-span-2 iz-label mt-2">{m.monthsTitle}</dt>
            {parts.months.map((mo) => (
              <div key={mo.month} className="contents"><dt className="text-ink-300">{m.month(mo.month)}</dt><dd className="text-right font-bold text-ink-50">{m.brl(mo.balance)}</dd></div>
            ))}
          </>
        )}
      </dl>
    </section>
  );
}

// ticket facts: the client (M07) and the month events (M05)
export function ManagementTicketFacts({ ticket }: { ticket: SupportTicket }) {
  const m = useTranslation().support.management;
  const facts: string[] = [];
  if (ticket.client_id) facts.push(m.ticketClient(m.client[ticket.client_id] ?? ticket.client_id));
  if (ticket.onboarding) facts.push(m.onboarding);
  if (ticket.erp_p1) facts.push(m.erpP1);
  if (ticket.shared) facts.push(m.sharedErp);
  if (ticket.sector_move) facts.push(m.sectorMove);
  if (!facts.length) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-1.5 text-xs" data-testid="management-ticket-facts">
      {facts.map((f) => <span key={f} className="iz-chip">{f}</span>)}
    </p>
  );
}
