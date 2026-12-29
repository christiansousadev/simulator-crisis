import { AlarmClock, Flag, Hourglass, Medal, Timer, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import type { QueueSort } from "../../store/useSupportStore";
import type { SupportState, SupportTicket, TimeModeState, TimeScore } from "../../types/support";
import { playCountdownTickSound } from "../../utils/sound";
import { clockAt } from "./supportFormat";

// M09 AGAINST THE CLOCK: a strip of four wave marks that advances with the morning, the final
// minutes, the live estimate and the score settled once by the server. Nothing here counts time or
// points: the strip and the numbers only show what the server published.

export function timeState(support: SupportState | null | undefined): TimeModeState | null {
  return support?.mode_id === "time_attack" ? (support.mode_state as unknown as TimeModeState) : null;
}

const RANK: Record<string, number> = { P1: 1, P2: 2, P3: 3, P4: 4, N1: 1, N2: 2, N3: 3 };

// queue order for the four sorts of the spec; the server order (deadline risk) is the default and
// the selected ticket keeps its own focus because rows are keyed by id
export function sortTickets(tickets: SupportTicket[], sort: QueueSort): SupportTicket[] {
  if (sort === "risk") return tickets;
  const open = (t: SupportTicket) => (t.status === "closed" ? 1 : 0);
  const key = (t: SupportTicket): number => {
    if (sort === "service") return t.estimate_ticks ?? 999;
    if (sort === "tier") return RANK[t.hints.suggested_tier ?? t.min_tier] ?? 9;
    return RANK[t.priority_declared ?? t.impact ?? "P4"] ?? 9;
  };
  // stable: ties keep the server order
  return tickets.map((t, i) => ({ t, i })).sort((a, b) => open(a.t) - open(b.t) || key(a.t) - key(b.t) || a.i - b.i).map((x) => x.t);
}

// THE STRIP in the top bar: four marks, the morning's progress and, in the last 30 minutes, the time
// and the critical pending items in text. Screen readers hear milestones only, never the seconds.
export function TimeStrip() {
  const t = useTranslation().support;
  const tt = t.time;
  const support = useGameStore((s) => s.telemetry.support);
  const state = timeState(support);
  const [announce, setAnnounce] = useState("");
  const released = state?.waves.filter((w) => w.released).length ?? 0;
  const finalMinutes = state?.final_minutes ?? false;
  const seen = useRef<{ released: number; final: boolean; run: string } | null>(null);
  useEffect(() => {
    if (!state || !support) return;
    const prev = seen.current;
    seen.current = { released, final: finalMinutes, run: support.run_id };
    if (!prev || prev.run !== support.run_id || support.phase === "finished") return;
    if (released > prev.released) setAnnounce(tt.announceWave(released, state.waves[released - 1]?.count ?? 0));
    if (finalMinutes && !prev.final) {
      setAnnounce(tt.announceFinal(state.ticks_left * 5, state.open_p1.length));
      playCountdownTickSound();
    }
  }, [released, finalMinutes, state, support, tt]);
  if (!state || !support) return null;
  const end = support.end_tick;
  const pct = Math.min(100, (support.tick / Math.max(1, end)) * 100);
  return (
    <div className="flex flex-col gap-1" data-testid="time-strip" data-final={finalMinutes}>
      <div className="relative h-3 w-44" role="img" aria-label={tt.strip}>
        <span className="absolute inset-x-0 top-1 h-1.5 rounded-full bg-ink-700" aria-hidden />
        <span className={`time-strip-fill absolute left-0 top-1 h-1.5 rounded-full ${finalMinutes ? "bg-warn-400" : "bg-brand-400"}`} style={{ width: `${pct}%` }} aria-hidden />
        {state.waves.map((w) => (
          <span key={w.index} title={tt.wave(w.index + 1, clockAt(support, w.tick), w.count)}
            className={`time-mark absolute top-0 h-3 w-1.5 -translate-x-1/2 rounded-sm ${w.released ? "bg-ink-50" : "bg-ink-500"}`}
            style={{ left: `${(w.tick / end) * 100}%` }} data-released={w.released} aria-hidden />
        ))}
      </div>
      {finalMinutes && support.phase !== "finished" && (
        <span className="time-final text-caption font-bold text-warn-200" data-testid="time-final">
          <AlarmClock className="mr-1 inline h-3 w-3" aria-hidden />
          {tt.finalMinutes(state.ticks_left * 5, state.open_p1.length)}
        </span>
      )}
      <span className="sr-only" aria-live="polite">{announce}</span>
    </div>
  );
}

function ScoreRows({ score }: { score: TimeScore }) {
  const tt = useTranslation().support.time;
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm tabular-nums" data-testid="time-score-parts">
      <dt className="text-ink-300">{tt.parts.service}</dt><dd className="text-right font-bold text-ink-50" data-part="service">{score.service}</dd>
      <dt className="text-ink-300">{tt.parts.penalty}</dt><dd className="text-right font-bold text-crit-200" data-part="penalty">−{score.penalty}</dd>
      <dt className="text-ink-300">{tt.parts.time_bonus}</dt><dd className="text-right font-bold text-ok-200" data-part="time_bonus">+{score.time_bonus}</dd>
      <dt className="border-t border-ink-700 pt-1 font-extrabold text-ink-100">{tt.parts.total}</dt>
      <dd className="border-t border-ink-700 pt-1 text-right text-lg font-black text-brand-200" data-part="total">{score.total}</dd>
    </dl>
  );
}

export function TimeDockPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const tt = t.time;
  const state = timeState(support);
  if (!state) return null;
  const score = state.score ?? state.estimate;
  return (
    <div className="grid h-full min-h-0 gap-2 overflow-y-auto px-2 pb-2 md:grid-cols-[1.2fr_1fr]" data-testid="time-panel">
      <section className="iz-well flex flex-col gap-2 p-3">
        <h3 className="iz-label flex items-center gap-1.5"><Hourglass className="h-3.5 w-3.5" aria-hidden />{tt.strip}</h3>
        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {state.waves.map((w) => (
            <li key={w.index} data-testid={`time-wave-${w.index}`} data-released={w.released}
              className={`rounded-md px-2 py-1.5 text-xs ${w.released ? "bg-ink-700/70 text-ink-50" : "bg-ink-800 text-ink-300"}`}>
              <span className="block font-bold tabular-nums">{clockAt(support, w.tick)}</span>
              <span>{w.count} · {w.released ? tt.waveReleased : tt.wavePending}</span>
            </li>
          ))}
        </ol>
        <p className="text-sm font-semibold text-ink-100" data-testid="time-next">
          {state.next_wave ? tt.nextWave(clockAt(support, state.next_wave.tick), state.next_wave.count) : tt.allReleased}
        </p>
        <p className="text-xs text-ink-300">
          {tt.released(state.released, state.total)} · {tt.ticksLeft(state.ticks_left * 5)} ·{" "}
          <span className={state.open_p1.length ? "font-bold text-crit-200" : ""}>{tt.openP1(state.open_p1.length)}</span>
        </p>
      </section>
      {score && (
        <section className="iz-well flex flex-col gap-2 p-3" data-testid="time-estimate">
          <h3 className="iz-label flex items-center gap-1.5"><Medal className="h-3.5 w-3.5" aria-hidden />{state.score ? tt.scoreTitle : tt.estimateTitle}</h3>
          <ScoreRows score={score} />
          <p className="text-[11px] text-ink-400">{tt.closedOnTime(score.closed_on_time)} · {tt.closedLate(score.closed_late)}</p>
          {!state.score && <p className="text-[11px] text-ink-400">{tt.estimateNote}</p>}
        </section>
      )}
    </div>
  );
}

// the settled score in the result: parts, the reason for the end and the same-sequence note
export function TimeScoreCard({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const tt = t.time;
  const state = timeState(support);
  if (!state?.score || !support.result) return null;
  const score = state.score;
  const reason = state.end_reason ?? "time_up";
  return (
    <section className="iz-card grid gap-3 p-4 md:grid-cols-[1fr_1.2fr]" data-testid="time-score" data-total={score.total} data-reason={reason}>
      <div className="flex flex-col gap-1.5">
        <h3 className="iz-label flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-brand-300" aria-hidden />{tt.scoreTitle}</h3>
        <p className="font-num text-4xl font-black text-brand-100 tabular-nums">{tt.points(score.total)}</p>
        <p className="flex items-center gap-1 text-sm font-semibold text-ink-100">
          <Flag className="h-3.5 w-3.5" aria-hidden />{tt.endReason[reason](clockAt(support, state.final_tick ?? support.tick))}
        </p>
        <p className="text-xs text-ink-300">{tt.closedOnTime(score.closed_on_time)} · {tt.closedLate(score.closed_late)} · {tt.reopenings(score.reopenings)}</p>
        <p className="text-xs text-ink-400">{score.time_bonus > 0 ? tt.bonusRule : tt.noBonus}</p>
        <p className="text-[11px] text-ink-500">{tt.sameSeed(support.seed, state.script_version)}</p>
      </div>
      <ScoreRows score={score} />
    </section>
  );
}

export function TimeBriefing({ support }: { support: SupportState }) {
  const tt = useTranslation().support.time;
  const state = timeState(support);
  if (!state) return null;
  return (
    <section className="iz-well flex flex-col gap-1.5 p-3 text-sm" data-testid="time-briefing">
      <h3 className="iz-label flex items-center gap-1.5"><Timer className="h-3.5 w-3.5" aria-hidden />{tt.strip}</h3>
      <p className="text-ink-100">{tt.briefingWaves}</p>
      <p className="text-ink-300">{tt.briefingScore}</p>
      <p className="text-xs text-ink-400">{tt.bonusRule}</p>
    </section>
  );
}

// ticket detail extras: the suggested level (intern) and the known work time (after triage / first contact)
export function TimeTicketFacts({ ticket }: { ticket: SupportTicket }) {
  const tt = useTranslation().support.time;
  if (ticket.estimate_ticks == null && !ticket.hints.suggested_tier && ticket.points === undefined) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-1.5 text-xs" data-testid="time-ticket-facts">
      {ticket.hints.suggested_tier && <span className="iz-chip text-brand-100">{tt.suggestedTier(ticket.hints.suggested_tier)}</span>}
      {ticket.estimate_ticks != null && <span className="iz-chip">{tt.estimate(ticket.estimate_ticks * 5)}</span>}
      {ticket.points !== undefined && <span className="iz-chip text-ok-200">{tt.points(ticket.points)}</span>}
    </p>
  );
}
