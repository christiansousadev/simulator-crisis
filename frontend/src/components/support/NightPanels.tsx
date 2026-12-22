import { AlertTriangle, BellRing, CheckCircle2, ClipboardList, Moon, PhoneCall, Save, Sunrise } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { HandoffEntry, NightModeState, SupportState, SupportTicket } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { clockAt } from "./supportFormat";

// M04 NIGHT SHIFT: the on-call N3 (paged remotely), the 03:10 sales warning and the hand-off report
// to the morning team. Validity, versions and staleness come from the server; the form only helps
// the player fill one entry per pending item with the keyboard.

export function nightState(support: SupportState): NightModeState | null {
  return support.mode_id === "night_shift" ? (support.mode_state as unknown as NightModeState) : null;
}

type Draft = Record<string, { next_owner_id: string; next_action_id: string; follow_up_tick: number }>;

// a sensible default the player can change: a compatible owner and action, follow-up at 06:00
function defaultEntry(ticket: SupportTicket, night: NightModeState): Draft[string] {
  const vendor = ticket.status === "waiting_external";
  const action = vendor ? "follow_up_vendor" : ticket.status === "resolved" ? "confirm_resolution" : "continue_diagnosis";
  const owner = night.handoff.next_shift.find((m) => m.tier === (ticket.handoff_min_tier ?? ticket.min_tier)) ?? night.handoff.next_shift[0];
  return { next_owner_id: owner.owner_id, next_action_id: action, follow_up_tick: vendor ? ticket.external_eta ?? night.vendor_eta_tick : night.handoff.window[0] };
}

export function SpecialistCard({ support, night }: { support: SupportState; night: NightModeState }) {
  const t = useTranslation().support;
  const n = t.night;
  const connected = useGameStore((s) => s.connected);
  const [reason, setReason] = useState(night.page_reasons[0]);
  const spec = night.specialist;
  const finished = support.phase === "finished";
  return (
    <section className="iz-well flex flex-col gap-2 p-3" data-testid="night-specialist" data-status={spec.status}>
      <h3 className="iz-label flex items-center gap-1.5"><PhoneCall className="h-3.5 w-3.5" aria-hidden />{n.specialistTitle}</h3>
      <p className="text-sm font-bold text-ink-50">{n.specialistStatus[spec.status]}</p>
      <p className="text-xs text-ink-300">
        {spec.status === "paged" && spec.arrival_tick !== null && n.arrives(clockAt(support, spec.arrival_tick))}
        {spec.status === "covering" && spec.coverage_end !== null && n.coverageUntil(clockAt(support, spec.coverage_end))}
        {spec.status === "on_call" && n.waitTicks(spec.wait * 5)}
        {" · "}{n.pagesLeft(spec.pages_left)}
      </p>
      {spec.status === "on_call" && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs text-ink-300">
            {n.pageReason}
            <select className="rounded-md bg-ink-800 px-2 py-1.5 text-sm text-ink-50" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="page-reason">
              {night.page_reasons.map((r) => <option key={r} value={r}>{n.reasons[r] ?? r}</option>)}
            </select>
          </label>
          <button type="button" className="iz-btn iz-btn-primary !py-1.5 text-xs" data-testid="page-specialist"
            disabled={finished || !connected || spec.pages_left < 1}
            onClick={() => void sendSupportCommand("page_specialist", { reason_id: reason })}>
            <BellRing className="h-3.5 w-3.5" aria-hidden /> {n.page}
          </button>
        </div>
      )}
      {spec.pages.length > 0 && (
        <ol className="text-xs text-ink-300" aria-label={n.pagesLog}>
          {spec.pages.map((p) => (
            <li key={p.tick}><span className="font-num">{clockAt(support, p.tick)}</span> · {n.reasons[p.reason_id] ?? p.reason_id} → {clockAt(support, p.arrival_tick)}</li>
          ))}
        </ol>
      )}
      <p className="text-[11px] text-ink-400">{n.remoteNote}</p>
    </section>
  );
}

export function HandoffEditor({ support, night }: { support: SupportState; night: NightModeState }) {
  const tr = useTranslation();
  const t = tr.support;
  const n = t.night;
  const connected = useGameStore((s) => s.connected);
  const select = useSupportStore((s) => s.selectTicket);
  const handoff = night.handoff;
  const required = useMemo(
    () => handoff.status.required.map((id) => support.tickets.find((tk) => tk.ticket_id === id)).filter(Boolean) as SupportTicket[],
    [handoff.status.required, support.tickets]
  );
  const [draft, setDraft] = useState<Draft>({});
  // keep the draft aligned with the pending set: saved entries first, then a compatible default
  useEffect(() => {
    setDraft((prev) => {
      const next: Draft = {};
      for (const tk of required) {
        const saved: HandoffEntry | undefined = handoff.entries[tk.ticket_id];
        next[tk.ticket_id] = prev[tk.ticket_id] ?? (saved
          ? { next_owner_id: saved.next_owner_id, next_action_id: saved.next_action_id, follow_up_tick: saved.follow_up_tick }
          : defaultEntry(tk, night));
      }
      return next;
    });
  }, [required, handoff.entries, night]);
  const finished = support.phase === "finished";
  if (!handoff.open) {
    return (
      <section className="iz-well p-3 text-sm text-ink-300" data-testid="night-handoff" data-open="false">
        <h3 className="iz-label mb-1 flex items-center gap-1.5"><Sunrise className="h-3.5 w-3.5" aria-hidden />{n.handoffTitle}</h3>
        {n.handoffClosed(clockAt(support, handoff.opens_tick))}
      </section>
    );
  }
  const window: number[] = [];
  for (let tick = handoff.window[0]; tick <= handoff.window[1]; tick += 1) window.push(tick);
  const status = handoff.status;
  const last = handoff.versions[handoff.versions.length - 1];
  const stateOf = (id: string) => (status.ok.includes(id) ? "ok" : status.stale.includes(id) ? "stale" : "missing");
  const save = () => {
    const entries = required.map((tk) => ({ ticket_id: tk.ticket_id, ...draft[tk.ticket_id] })).filter((e) => e.next_owner_id);
    if (entries.length) void sendSupportCommand("handoff_shift", { entries });
  };
  return (
    <section className="flex flex-col gap-2" data-testid="night-handoff" data-open="true" data-complete={status.complete}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="iz-label flex items-center gap-1.5"><Sunrise className="h-3.5 w-3.5" aria-hidden />{n.handoffTitle}</h3>
        <span className={`text-xs font-bold ${status.complete ? "text-ok-300" : "text-warn-200"}`} role="status" data-testid="handoff-status">
          {status.complete ? n.complete : n.incomplete(status.missing.length + status.stale.length)}
          {" · "}{last ? n.saved(last.version, clockAt(support, last.tick)) : n.noVersion}
        </span>
      </div>
      <p className="text-xs text-ink-300">{n.handoffIntro}</p>
      {required.length === 0 && <p className="text-sm text-ink-400">{n.nothingPending}</p>}
      <ul className="space-y-1.5">
        {required.map((tk) => {
          const d = draft[tk.ticket_id];
          if (!d) return null;
          const state = stateOf(tk.ticket_id);
          const changed = handoff.changed_since_last.includes(tk.ticket_id);
          const vendor = tk.status === "waiting_external";
          const actions = handoff.actions.filter((a) => (vendor ? a === "follow_up_vendor" : a !== "follow_up_vendor"))
            .filter((a) => (tk.status === "resolved" ? a === "confirm_resolution" || a === "retest" : true))
            .filter((a) => (tk.status !== "resolved" && !vendor ? a !== "confirm_resolution" : true));
          const set = (patch: Partial<Draft[string]>) => setDraft((prev) => ({ ...prev, [tk.ticket_id]: { ...prev[tk.ticket_id], ...patch } }));
          return (
            <li key={tk.ticket_id} className="iz-well grid gap-2 p-2 text-sm md:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]"
              data-testid={`handoff-${tk.ticket_id}`} data-state={state}>
              <div className="min-w-0">
                <button type="button" className="font-bold text-ink-50 underline-offset-2 hover:underline" onClick={() => select(tk.ticket_id)}>
                  {tk.ticket_id}
                </button>
                <span className="ml-1.5 text-xs text-ink-300">{t.status[tk.status]}</span>
                <span className={`ml-1.5 text-[11px] font-bold uppercase ${state === "ok" ? "text-ok-300" : state === "stale" ? "text-warn-200" : "text-crit-300"}`}>
                  {n.state[state]}
                </span>
                {changed && <span className="block text-[11px] text-info-200">{n.changed}</span>}
                {vendor && tk.external_eta && <span className="block text-[11px] text-ink-400">{n.vendorEta(clockAt(support, tk.external_eta))}</span>}
              </div>
              <label className="flex flex-col gap-0.5 text-[11px] text-ink-300">
                {n.owner}
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={d.next_owner_id} onChange={(e) => set({ next_owner_id: e.target.value })} data-testid={`handoff-owner-${tk.ticket_id}`}>
                  {handoff.next_shift.map((m) => <option key={m.owner_id} value={m.owner_id}>{m.name} · {t.tier[m.tier]}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] text-ink-300">
                {n.action}
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={d.next_action_id} onChange={(e) => set({ next_action_id: e.target.value })} data-testid={`handoff-action-${tk.ticket_id}`}>
                  {actions.map((a) => <option key={a} value={a}>{n.actions[a] ?? a}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] text-ink-300">
                {n.followUp}
                <select className="rounded-md bg-ink-800 px-2 py-1 text-xs text-ink-50" value={d.follow_up_tick} onChange={(e) => set({ follow_up_tick: Number(e.target.value) })} data-testid={`handoff-follow-${tk.ticket_id}`}>
                  {window.map((tick) => <option key={tick} value={tick}>{clockAt(support, tick)}</option>)}
                </select>
              </label>
            </li>
          );
        })}
      </ul>
      <button type="button" className="iz-btn iz-btn-primary self-start !py-1.5 text-xs" data-testid="handoff-save"
        disabled={finished || !connected || required.length === 0} onClick={save}>
        <Save className="h-3.5 w-3.5" aria-hidden /> {n.save}
      </button>
    </section>
  );
}

export function NightDockPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const night = nightState(support);
  if (!night) return null;
  return (
    <div className="grid h-full min-h-0 gap-3 overflow-y-auto px-2 pb-2 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)]" data-testid="support-night">
      <div className="flex flex-col gap-2">
        <SpecialistCard support={support} night={night} />
        {night.warning && (
          <section className="iz-well border border-warn-400/40 p-3 text-sm" role="note" data-testid="night-warning">
            <h3 className="iz-label mb-1 flex items-center gap-1.5 text-warn-200"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />{t.night.warningTitle} · {clockAt(support, night.warning.tick)}</h3>
            <p className="text-ink-100">{t.night.warning[night.warning.kind] ?? night.warning.kind}</p>
            <p className="mt-1 text-[11px] text-ink-400">{t.night.warningHint}</p>
          </section>
        )}
      </div>
      <HandoffEditor support={support} night={night} />
    </div>
  );
}

// THE FINAL HAND-OFF REPORT in the result dialog (readable after the game, the clock never moves)
export function HandoffReport({ support }: { support: SupportState }) {
  const tr = useTranslation();
  const n = tr.support.night;
  const summary = support.result?.summary as { handoff?: { report: HandoffEntry[]; complete: boolean } } | undefined;
  const night = nightState(support);
  if (!summary?.handoff || !night) return null;
  const owner = (id: string) => night.handoff.next_shift.find((m) => m.owner_id === id)?.name ?? id;
  return (
    <section className="iz-well p-3" data-testid="handoff-report" data-complete={summary.handoff.complete}>
      <h3 className="iz-label mb-2 flex items-center gap-1.5"><ClipboardList className="h-3.5 w-3.5" aria-hidden />{n.report}</h3>
      {summary.handoff.report.length === 0 && <p className="text-sm text-ink-400">{n.reportEmpty}</p>}
      <ul className="space-y-1 text-sm">
        {summary.handoff.report.map((e) => (
          <li key={e.ticket_id} className="flex flex-wrap items-center gap-x-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-ok-300" aria-hidden />
            <span className="font-bold text-ink-50">{e.ticket_id}</span>
            <span className="text-ink-200">{owner(e.next_owner_id)} · {n.actions[e.next_action_id] ?? e.next_action_id} · {clockAt(support, e.follow_up_tick)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NightDayBadge({ support }: { support: SupportState }) {
  const n = useTranslation().support.night;
  const night = nightState(support);
  if (!night) return null;
  return (
    <span className="iz-chip flex items-center gap-1" data-testid="night-day"><Moon className="h-3 w-3" aria-hidden />{n.day(night.day)}</span>
  );
}

// THE OPENING HAND-OVER (22:00): who is on site and with how much energy, the on-call N3, the
// inherited ticket and the night's commitments, before the clock runs
export function NightBriefing({ support }: { support: SupportState }) {
  const tr = useTranslation();
  const t = tr.support;
  const n = t.night;
  const night = nightState(support);
  if (!night) return null;
  const inherited = support.tickets.filter((tk) => tk.night_kind === "inherited");
  return (
    <section className="grid gap-3 sm:grid-cols-2" data-testid="night-briefing">
      <div>
        <h3 className="iz-label mb-2">{n.specialistTitle}</h3>
        <ul className="space-y-1 text-sm">
          {support.agents.map((a) => (
            <li key={a.agent_id} className="flex items-center justify-between gap-2">
              <span className="text-ink-50">{a.name} · {t.tier[a.tier]}</span>
              <span className="text-xs tabular-nums text-ink-300">{a.remote ? n.specialistStatus.on_call : t.difficultyFacts.energy(a.energy)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-ink-400">{n.waitTicks(night.specialist.wait * 5)} · {n.pagesLeft(night.specialist.pages_left)}</p>
      </div>
      <div>
        <h3 className="iz-label mb-2">{n.inherited}</h3>
        <ul className="space-y-1 text-sm">
          {inherited.map((tk) => (
            <li key={tk.ticket_id} className="text-ink-100">
              <span className="font-bold">{tk.ticket_id}</span> · {t.report[tk.report_id]?.(tk.requester.name) ?? tk.report_id}
              <span className="block text-xs text-ink-300">{t.status[tk.status]} · {clockAt(support, tk.resolution_due_tick)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-ink-400">{n.handoffClosed(clockAt(support, night.handoff.opens_tick))}</p>
      </div>
    </section>
  );
}
