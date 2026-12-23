import { Activity, BellRing, CalendarClock, Flag, LifeBuoy, LogOut, Play, Save, ShieldCheck, Trophy, UserPlus, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { SupportState, SurvivalModeState } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { beginSupportShift } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { clockAt } from "./supportFormat";

// M10 SURVIVAL: the 24-hour operation. Stability, tokens, the queue limit, the reserve, the night
// on-call, the hand-off to the next team, the summary between shifts and the final record. The
// server decides everything; the panel only offers what the published state allows.

export function survivalState(support: SupportState | null | undefined): SurvivalModeState | null {
  return support?.mode_id === "survival" ? (support.mode_state as unknown as SurvivalModeState) : null;
}

function stabilityTone(n: number) {
  return n >= 70 ? "bg-ok-400" : n >= 35 ? "bg-warn-400" : "bg-crit-400";
}

// the status strip in the top bar: shift and team, tokens, stability and the queue against its limit
export function SurvivalStatus() {
  const t = useTranslation().support.survival;
  const support = useGameStore((s) => s.telemetry.support);
  const state = survivalState(support);
  if (!state) return null;
  const load = state.queue.open / Math.max(1, state.queue.limit);
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="survival-status" data-stability={state.stability} data-tokens={state.tokens}>
      <span className="iz-chip text-ink-50" data-testid="survival-shift">{t.shift(state.shift)} · {t.day(state.day)} · {t.kind[state.kind]}</span>
      <span className="iz-chip" title={t.tokens(state.tokens, state.max_tokens)} aria-label={t.tokens(state.tokens, state.max_tokens)}>
        <LifeBuoy className="mr-1 inline h-3 w-3" aria-hidden />
        {Array.from({ length: state.max_tokens }, (_, i) => (i < state.tokens ? "●" : "○")).join("")}
      </span>
      <span className="flex min-w-[7rem] flex-col gap-0.5">
        <span className="flex items-center justify-between text-[11px] font-bold text-ink-100">
          <span><ShieldCheck className="mr-1 inline h-3 w-3" aria-hidden />{t.stability}</span><span className="tabular-nums">{state.stability}</span>
        </span>
        <span className="relative h-1.5 rounded-full bg-ink-700" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.stability} aria-label={t.stabilityAria(state.stability)}>
          <span className={`crisis-meter-fill absolute inset-y-0 left-0 rounded-full ${stabilityTone(state.stability)}`} style={{ width: `${state.stability}%` }} />
        </span>
      </span>
      <span className={`iz-chip tabular-nums ${load > 0.85 ? "text-crit-200" : load > 0.6 ? "text-warn-200" : "text-ink-100"}`}
        aria-label={t.queueAria(state.queue.open, state.queue.limit)} data-testid="survival-queue">
        {t.queue(state.queue.open, state.queue.limit)}
      </span>
    </div>
  );
}

function ReserveCard({ support, state }: { support: SupportState; state: SurvivalModeState }) {
  const t = useTranslation().support.survival;
  const connected = useGameStore((s) => s.connected);
  const reserve = state.reserve;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3" data-testid="survival-reserve" data-status={reserve.status}>
      <h3 className="iz-label flex items-center gap-1.5"><UserPlus className="h-3.5 w-3.5" aria-hidden />{t.reserveTitle}</h3>
      <p className="text-sm font-bold text-ink-50">{t.reserveStatus[reserve.status]}</p>
      <p className="text-xs text-ink-300">
        {reserve.status === "en_route" && reserve.arrival_tick !== null && t.reserveArrives(clockAt(support, reserve.arrival_tick))}
        {reserve.status === "active" && reserve.accept_until !== null && t.reserveUntil(clockAt(support, reserve.accept_until + 1))}
        {reserve.status === "available" && t.tokens(state.tokens, state.max_tokens)}
      </p>
      {reserve.status === "available" && (
        <button type="button" className="iz-btn iz-btn-primary self-start !py-1.5 text-xs" data-testid="survival-call-reserve"
          disabled={!connected || state.tokens < 1 || state.phase !== "active" || support.phase === "finished"}
          onClick={() => void sendSupportCommand("survival_call_reserve", { agent_id: state.reserve_id })}>
          <UserPlus className="h-3.5 w-3.5" aria-hidden /> {state.tokens < 1 ? t.noTokens : t.callReserve}
        </button>
      )}
      <p className="text-[11px] text-ink-400">{t.reserveHint}</p>
    </section>
  );
}

function SpecialistMini({ state }: { state: SurvivalModeState }) {
  const t = useTranslation().support;
  const s = t.survival;
  const connected = useGameStore((st) => st.connected);
  const spec = state.specialist;
  if (!spec) return null;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3" data-testid="survival-specialist" data-status={spec.status}>
      <h3 className="iz-label flex items-center gap-1.5"><BellRing className="h-3.5 w-3.5" aria-hidden />{s.specialistTitle}</h3>
      <p className="text-sm font-bold text-ink-50">{s.specialistStatus[spec.status]}</p>
      <p className="text-xs text-ink-300">{t.night.waitTicks(spec.wait * 5)} · {t.night.pagesLeft(spec.pages_left)}</p>
      {spec.status === "on_call" && (
        <button type="button" className="iz-btn iz-btn-secondary self-start !py-1.5 text-xs" data-testid="survival-page"
          disabled={!connected || spec.pages_left < 1}
          onClick={() => void sendSupportCommand("page_specialist", { reason_id: "critical_incident" })}>
          <BellRing className="h-3.5 w-3.5" aria-hidden /> {s.page}
        </button>
      )}
    </section>
  );
}

type Draft = Record<string, { next_owner_id: string; next_action_id: string; follow_up_tick: number }>;

function HandoffEditor({ support, state }: { support: SupportState; state: SurvivalModeState }) {
  const t = useTranslation().support;
  const s = t.survival;
  const connected = useGameStore((st) => st.connected);
  const handoff = state.handoff;
  const pending = useMemo(() => support.tickets.filter((tk) => tk.status !== "closed"), [support.tickets]);
  const [draft, setDraft] = useState<Draft>({});
  useEffect(() => {
    setDraft((prev) => {
      const next: Draft = {};
      for (const tk of pending) {
        const need = tk.handoff_min_tier ?? tk.min_tier;
        const rank = { N1: 1, N2: 2, N3: 3 } as const;
        const owner = handoff.next_team.filter((m) => rank[m.tier] >= rank[need]).sort((a, b) => rank[a.tier] - rank[b.tier])[0] ?? handoff.next_team[0];
        const due = tk.resolution_due_tick;
        const follow = due >= handoff.window[0] && due <= handoff.window[1] ? Math.min(handoff.window[0], due) : handoff.window[0];
        next[tk.ticket_id] = prev[tk.ticket_id] ?? {
          next_owner_id: owner?.owner_id ?? "", next_action_id: tk.status === "resolved" ? "confirm_resolution" : "continue_diagnosis", follow_up_tick: follow,
        };
      }
      return next;
    });
  }, [pending, handoff.next_team, handoff.window]);
  if (!handoff.open) {
    return <p className="text-sm text-ink-400" data-testid="survival-handoff" data-open="false">{s.handoffOpensAt(clockAt(support, state.handoff.opens_tick))}</p>;
  }
  const window = Array.from({ length: handoff.window[1] - handoff.window[0] + 1 }, (_, i) => handoff.window[0] + i);
  const set = (id: string, patch: Partial<Draft[string]>) => setDraft((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const save = () => void sendSupportCommand("handoff_shift", { entries: pending.map((tk) => ({ ticket_id: tk.ticket_id, ...draft[tk.ticket_id] })) });
  return (
    <section className="flex flex-col gap-2" data-testid="survival-handoff" data-open="true" data-complete={handoff.complete}>
      <p className={`text-xs font-bold ${handoff.complete ? "text-ok-200" : "text-warn-200"}`} role="status">
        {handoff.complete ? s.handoffComplete : s.handoffMissing(handoff.missing.length + handoff.stale.length)}
      </p>
      <p className="text-xs text-ink-300">{s.handoffIntro}</p>
      {pending.length === 0 && <p className="text-sm text-ink-400">{s.nothingPending}</p>}
      <ul className="space-y-1.5">
        {pending.map((tk) => {
          const d = draft[tk.ticket_id];
          if (!d) return null;
          const actions = tk.status === "resolved" ? ["confirm_resolution", "retest"] : ["continue_diagnosis", "contact_requester", "retest"];
          return (
            <li key={tk.ticket_id} className="iz-well grid gap-2 p-2 text-sm md:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,1fr))]">
              <span className="font-bold text-ink-50">{tk.ticket_id} <span className="text-xs font-normal text-ink-300">{t.status[tk.status]}</span></span>
              <label className="flex flex-col gap-0.5 text-[11px] text-ink-300">{s.owner}
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={d.next_owner_id} onChange={(e) => set(tk.ticket_id, { next_owner_id: e.target.value })}>
                  {handoff.next_team.map((m) => <option key={m.owner_id} value={m.owner_id}>{m.name} · {m.tier}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] text-ink-300">{s.action}
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={d.next_action_id} onChange={(e) => set(tk.ticket_id, { next_action_id: e.target.value })}>
                  {actions.map((a) => <option key={a} value={a}>{s.actions[a]}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] text-ink-300">{s.followUp}
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={d.follow_up_tick} onChange={(e) => set(tk.ticket_id, { follow_up_tick: Number(e.target.value) })}>
                  {window.map((tick) => <option key={tick} value={tick}>{clockAt(support, tick)}</option>)}
                </select>
              </label>
            </li>
          );
        })}
      </ul>
      <button type="button" className="iz-btn iz-btn-primary self-start !py-1.5 text-xs" data-testid="survival-handoff-save"
        disabled={!connected || pending.length === 0 || support.phase === "finished"} onClick={save}>
        <Save className="h-3.5 w-3.5" aria-hidden /> {s.saveHandoff}
      </button>
    </section>
  );
}

export function SurvivalDockPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support.survival;
  const state = survivalState(support);
  if (!state) return null;
  return (
    <div className="grid h-full min-h-0 gap-2 overflow-y-auto px-2 pb-2 lg:grid-cols-[minmax(14rem,1fr)_2fr]" data-testid="survival-panel">
      <div className="flex flex-col gap-2">
        <ReserveCard support={support} state={state} />
        <SpecialistMini state={state} />
        <section className="iz-well p-3">
          <h3 className="iz-label mb-1 flex items-center gap-1.5"><Activity className="h-3.5 w-3.5" aria-hidden />{t.debitsTitle}</h3>
          {state.next_wave_tick !== null && <p className="mb-1 text-xs font-semibold text-info-100">{t.nextWave(clockAt(support, state.next_wave_tick), state.wave_size)}</p>}
          {state.debits.length === 0 ? <p className="text-xs text-ink-400">{t.noDebits}</p> : (
            <ul className="space-y-0.5 text-[11px] text-crit-200" data-testid="survival-debits">
              {[...state.debits].reverse().slice(0, 6).map((d) => (
                <li key={d.key}>{clockAt(support, d.tick)} · {t.debit[d.reason]?.(d.points, d.ticket_id ?? d.incident_id ?? "") ?? d.reason}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className="iz-well p-3">
        <h3 className="iz-label mb-1 flex items-center gap-1.5"><Users className="h-3.5 w-3.5" aria-hidden />{t.handoffTitle}</h3>
        <HandoffEditor support={support} state={state} />
      </section>
    </div>
  );
}

// THE SUMMARY BETWEEN SHIFTS: the clock is held by the server until the player continues or retires
export function SurvivalSummary() {
  const tr = useTranslation();
  const t = tr.support.survival;
  const support = useGameStore((s) => s.telemetry.support);
  const openPauseMenu = useGameStore((s) => s.openPauseMenu);
  const connected = useGameStore((s) => s.connected);
  const briefing = useSupportStore((s) => s.briefingRunId);
  const continueRef = useRef<HTMLButtonElement>(null);
  const state = survivalState(support);
  const open = Boolean(support && state && state.phase === "summary" && support.phase !== "finished" && !briefing);
  if (!support || !state) return null;
  const summary = state.summaries[state.summaries.length - 1];
  const next = state.shift + 1;
  const go = async () => {
    if (await sendSupportCommand("survival_continue", { shift_index: next })) await beginSupportShift();
  };
  return (
    <Modal open={open} onClose={() => undefined} size="lg" labelledBy="survival-summary-title" initialFocusRef={continueRef}>
      <ModalHeader id="survival-summary-title" title={summary ? t.summaryTitle(summary.shift, t.kind[summary.kind]) : t.shift(state.shift)}
        icon={<CalendarClock className="h-5 w-5 text-brand-300" aria-hidden />} />
      <ModalBody className="space-y-3 px-5 py-4" data-testid="survival-summary">
        {summary && (
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            <li className="iz-well p-2 font-bold text-ink-50">{t.summaryStability(summary.stability)}</li>
            <li className={`iz-well p-2 ${summary.bonus ? "text-ok-200" : "text-ink-300"}`}>{t.summaryBonus(summary.bonus)}</li>
            <li className="iz-well p-2 text-ink-200">{t.summarySlaDelays(summary.sla_delays)}</li>
            <li className="iz-well p-2 text-ink-200">{summary.token_refill ? t.summaryRefill(summary.tokens) : t.tokens(summary.tokens, state.max_tokens)}</li>
            <li className="iz-well p-2 text-ink-200">{t.summaryPending(summary.open.length)}</li>
            <li className="iz-well p-2 text-ink-200">{t.summaryNext(t.kind[summary.next_kind], clockAt(support, summary.tick))}</li>
          </ul>
        )}
        <p className="text-sm font-semibold text-brand-100" data-testid="survival-record">{t.recordAtStake(state.estimate?.total ?? 0, state.counters.shifts_complete)}</p>
        {state.retire_blockers.length > 0 && (
          <p className="text-xs text-ink-300" data-testid="survival-blockers">
            {t.retireBlocked} {state.retire_blockers.map((b) => t.blockers[b] ?? b).join(" · ")}
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        <button type="button" className="iz-btn iz-btn-ghost" onClick={openPauseMenu}><Save className="h-4 w-4" aria-hidden /> {t.save}</button>
        <button type="button" className="iz-btn iz-btn-secondary" data-testid="survival-retire" disabled={!connected || state.retire_blockers.length > 0}
          onClick={() => void sendSupportCommand("survival_retire", { shift_index: state.counters.shifts_complete })}>
          <LogOut className="h-4 w-4" aria-hidden /> {t.retire}
        </button>
        <button ref={continueRef} type="button" className="iz-btn iz-btn-primary" data-testid="survival-continue" disabled={!connected} onClick={() => void go()}>
          <Play className="h-4 w-4" aria-hidden /> {t.continue}
        </button>
      </ModalFooter>
    </Modal>
  );
}

export function SurvivalBriefing({ support }: { support: SupportState }) {
  const t = useTranslation().support.survival;
  const state = survivalState(support);
  if (!state) return null;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3 text-sm" data-testid="survival-briefing">
      <h3 className="iz-label flex items-center gap-1.5"><LifeBuoy className="h-3.5 w-3.5" aria-hidden />{t.briefingTitle}</h3>
      <p className="text-ink-100">{t.briefing(state.queue.limit, state.tokens)}</p>
      <p className="text-ink-300">{t.briefingRules}</p>
    </section>
  );
}

export function SurvivalResult({ support }: { support: SupportState }) {
  const t = useTranslation().support.survival;
  const state = survivalState(support);
  if (!state?.score || !support.result) return null;
  const score = state.score;
  const reason = state.end_reason ?? "stopped";
  const collapse = state.collapse;
  const previous = support.result.summary.previous_best as {
    shifts_complete: number; total: number; reopenings: number;
  } | null | undefined;
  const rows: [string, string, number][] = [
    ["shifts", t.scoreParts.shifts, 500 * score.shifts_complete],
    ["sla", t.scoreParts.inSla, 10 * score.closed_in_sla],
    ["crises", t.scoreParts.crises, 50 * score.crises_on_time],
    ["stability", t.scoreParts.stability, score.stability],
  ];
  return (
    <section className="iz-card grid gap-3 p-4 md:grid-cols-[1fr_1.2fr]" data-testid="survival-result" data-total={score.total} data-reason={reason}>
      <div className="flex flex-col gap-1.5">
        <h3 className="iz-label flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-brand-300" aria-hidden />{t.resultTitle}</h3>
        <p className="font-num text-4xl font-black tabular-nums text-brand-100">{t.points(score.total)}</p>
        <p className="flex items-center gap-1 text-sm font-semibold text-ink-100"><Flag className="h-3.5 w-3.5" aria-hidden />{t.endReason[reason] ?? reason}</p>
        {collapse?.reason === "queue" && collapse.open !== undefined && collapse.limit !== undefined && (
          <p className="text-sm font-bold text-crit-200" data-testid="survival-collapse">{t.collapseQueue(collapse.open, collapse.limit)}</p>
        )}
        {collapse?.reason === "stability" && <p className="text-sm font-bold text-crit-200" data-testid="survival-collapse">{t.collapseStability}</p>}
        {support.result.outcome === "defeat" && previous !== undefined && (
          <p className="mt-1 border-t border-ink-700 pt-2 text-xs text-ink-200" data-testid="survival-previous-best">
            {previous ? t.previousBest(previous.shifts_complete, previous.total, previous.reopenings) : t.firstLoss}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 self-start text-sm tabular-nums">
        {rows.map(([id, label, value]) => (
          <div key={id} className="contents"><dt className="text-ink-300">{label}</dt><dd className="text-right font-bold text-ink-50">{value}</dd></div>
        ))}
        <dt className="border-t border-ink-700 pt-1 font-extrabold text-ink-100">{t.scoreParts.total}</dt>
        <dd className="border-t border-ink-700 pt-1 text-right text-lg font-black text-brand-200">{score.total}</dd>
      </dl>
    </section>
  );
}
