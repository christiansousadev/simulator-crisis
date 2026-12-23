import { CalendarCheck, CalendarDays, Flame, Play, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { DailyAttempt, DailyView, SupportState } from "../../types/support";
import { getOrCreatePlayerId } from "../../utils/playerId";
import { launchSupportMode } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";

// M12 DAILY CHALLENGE: today's edition decided by the server's UTC date, the official attempt (one
// per profile or account), practice afterwards, and "my results". Nothing here computes points or
// dates: the panel shows what GET /api/support/daily returned.

function timeAt(iso: string, utc: boolean): string {
  const d = new Date(iso);
  return utc ? d.toISOString().slice(11, 16) : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function useDailyView(open: boolean) {
  const [view, setView] = useState<DailyView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) {
      setView(null);
      return;
    }
    let alive = true;
    setFailed(false);
    api.daily().then((v) => alive && setView(v)).catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [open]);
  return { view, failed };
}

function AttemptRow({ attempt, best = false }: { attempt: DailyAttempt; best?: boolean }) {
  const t = useTranslation().support;
  const d = t.daily;
  return (
    <li className="iz-well grid grid-cols-[auto_1fr_auto] items-center gap-2 p-2 text-xs" data-testid={best ? "daily-record" : `daily-attempt-${attempt.kind}`}>
      <span className="font-num font-bold text-ink-50">{attempt.date}</span>
      <span className="text-ink-200">
        {t.modes[attempt.mode_id]?.title ?? attempt.mode_id} · {attempt.kind === "official" ? d.officialLabel : d.practiceLabel} · {d.status[attempt.status] ?? attempt.status}
      </span>
      <span className={`font-bold tabular-nums ${attempt.challenge_won ? "text-ok-200" : "text-ink-300"}`}>{d.points(attempt.points)}</span>
    </li>
  );
}

export function DailyModal() {
  const tr = useTranslation();
  const t = tr.support;
  const d = t.daily;
  const open = useSupportStore((s) => s.dailyOpen);
  const close = useSupportStore((s) => s.closeDaily);
  const playerId = useGameStore((s) => s.telemetry.player_id);
  const support = useGameStore((s) => s.telemetry.support);
  const startRef = useRef<HTMLButtonElement>(null);
  const { view, failed } = useDailyView(open);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<{ runId: string; label: string; tick: number } | null>(null);
  const edition = view?.edition;
  const recent = view?.history.slice(0, 8) ?? [];
  const official = view?.official_attempt;
  // Keep today's official attempt accessible after any number of practice runs.
  if (official && !recent.some((attempt) => attempt.run_id === official.run_id)) recent.unshift(official);
  const resuming = Boolean(edition && support?.variant === "daily_challenge" && support.phase !== "finished"
    && support.challenge_id === edition.challenge_id && playerId === getOrCreatePlayerId());
  useEffect(() => {
    if (!open) {
      setMessage(null);
      setConflict(null);
    }
  }, [open]);
  const start = async (replaceRunId?: string) => {
    if (!edition || busy) return;
    if (resuming && support) {
      close();
      const game = useGameStore.getState();
      if (support.tick === 0 && !game.telemetry.is_running) useSupportStore.getState().openBriefing(support.run_id);
      game.closePauseMenu();
      game.hideTitleScreen();
      return;
    }
    setBusy(true);
    setMessage(null);
    const label = d.mission[edition.code] ?? edition.code;
    const outcome = await launchSupportMode({ modeId: edition.mode_id, difficulty: edition.difficulty, label,
      challengeId: edition.challenge_id, replaceRunId });
    setBusy(false);
    if (outcome.kind === "started") close();
    else if (outcome.kind === "failed") setMessage(outcome.message);
    else {
      const title = outcome.modeId ? t.modes[outcome.modeId]?.title ?? outcome.modeId : t.modes.classic.title;
      setConflict({ runId: outcome.runId, label: title, tick: outcome.tick });
    }
  };
  return (
    <Modal open={open} onClose={close} size="lg" labelledBy="daily-title" initialFocusRef={startRef}>
      <ModalHeader id="daily-title" title={d.title} icon={<CalendarDays className="h-5 w-5 text-brand-300" aria-hidden />} onClose={close} />
      <ModalBody className="space-y-3 px-5 py-4" data-testid="daily-panel">
        {failed && <p className="text-sm text-crit-200" role="alert">{d.noServer}</p>}
        {!failed && !view && <p role="status" className="text-sm text-ink-300">{t.catalog.loading}</p>}
        {edition && view && (
          <>
            <section className="iz-well flex flex-col gap-1.5 p-3" data-testid="daily-edition" data-challenge={edition.challenge_id}>
              <p className="iz-label">{d.edition(edition.date)}</p>
              <h3 className="iz-title text-lg">{d.mission[edition.code] ?? edition.code}</h3>
              <p className="text-sm text-ink-100">{d.game(t.modes[edition.mode_id]?.title ?? edition.mode_id)}</p>
              <p className="text-sm font-semibold text-brand-100" data-testid="daily-extra">{d.extra[edition.code]}</p>
              <p className="text-xs text-ink-300">{d.difficulty} · {d.seed(edition.seed)} · {d.changesAt(timeAt(view.next_change, true), timeAt(view.next_change, false))}</p>
              <p className="text-xs text-ink-400">{d.conditions}</p>
            </section>
            <section className="flex flex-wrap items-center gap-2" data-testid="daily-availability" data-official={view.official_available}>
              <span className={`iz-chip ${view.official_available ? "text-ok-200" : "text-ink-200"}`}>
                <CalendarCheck className="mr-1 inline h-3 w-3" aria-hidden />{resuming
                  ? `${support?.daily_kind === "practice" ? d.practice : d.official} · ${d.status.running}`
                  : view.official_available ? d.officialAvailable : d.officialUsed}
              </span>
              <span className="iz-chip text-warn-100" data-testid="daily-streak"><Flame className="mr-1 inline h-3 w-3" aria-hidden />{d.streak(view.streak)}</span>
            </section>
            {view.official_available && <p className="text-xs text-warn-200">{d.consumeWarning}</p>}
            <section>
              <h3 className="iz-label mb-1.5">{d.myResults}</h3>
              {recent.length === 0 ? <p className="text-xs text-ink-400">{d.noResults}</p> : (
                <ul className="space-y-1" data-testid="daily-history">{recent.map((a) => <AttemptRow key={a.run_id} attempt={a} />)}</ul>
              )}
            </section>
            {view.best.length > 0 && <section>
              <h3 className="iz-label mb-1.5">{d.bestTitle}</h3>
              <ul className="space-y-1" data-testid="daily-best">
                {view.best.map((a) => <AttemptRow key={a.run_id} attempt={a} best />)}
              </ul>
            </section>}
            <p className="text-[11px] text-ink-400">{d.noXp}</p>
          </>
        )}
        {message && <p className="text-sm text-crit-200" role="alert">{message}</p>}
      </ModalBody>
      <ModalFooter>
        {conflict && !resuming ? (
          <div role="alertdialog" aria-labelledby="daily-replace-title" className="space-y-2 text-sm">
            <h3 id="daily-replace-title" className="font-bold text-warn-200">{t.catalog.replaceTitle}</h3>
            <p>{t.catalog.replaceBody(conflict.label, conflict.tick)}</p>
            <OfficialAttemptWarning runId={conflict.runId} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" autoFocus className="iz-btn iz-btn-secondary" disabled={busy} onClick={() => setConflict(null)}>{tr.flow.cancel}</button>
              <button type="button" className="iz-btn iz-btn-danger" data-testid="daily-replace-confirm" disabled={busy} onClick={() => void start(conflict.runId)}>
                {t.catalog.replaceConfirm}
              </button>
            </div>
          </div>
        ) : (
          <button ref={startRef} type="button" className="iz-btn iz-btn-primary" data-testid="daily-start" disabled={!edition || busy}
            onClick={() => void start()}>
            <Play className="h-4 w-4" aria-hidden /> {resuming ? tr.titleScreen.continue : view?.official_available ? d.startOfficial : d.startPractice}
          </button>
        )}
      </ModalFooter>
    </Modal>
  );
}

// the result card of a daily attempt: the base game and the extra goal shown apart, then the points
export function DailyResultCard({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const d = t.daily;
  const [attempt, setAttempt] = useState<DailyAttempt | null>(null);
  const finished = support.phase === "finished";
  useEffect(() => {
    if (support.variant !== "daily_challenge" || !finished) return;
    let alive = true;
    api.daily().then((v) => {
      if (alive) setAttempt(v.history.find((a) => a.run_id === support.run_id) ?? null);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [support.variant, support.run_id, finished]);
  if (support.variant !== "daily_challenge" || !attempt) return null;
  return (
    <section className="iz-card daily-result grid gap-3 p-4 md:grid-cols-2" data-testid="daily-result" data-points={attempt.points}
      data-kind={attempt.kind} data-won={attempt.challenge_won}>
      <div className="flex flex-col gap-1.5">
        <h3 className="iz-label flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-brand-300" aria-hidden />{d.resultTitle} · {attempt.kind === "official" ? d.officialLabel : d.practiceLabel}</h3>
        <p className="font-num text-4xl font-black tabular-nums text-brand-100">{d.points(attempt.points)}</p>
        <p className={`text-sm font-bold ${attempt.challenge_won ? "text-ok-200" : "text-crit-200"}`}>{attempt.challenge_won ? d.challengeWon : d.challengeLost}</p>
      </div>
      <ul className="space-y-1 text-sm">
        <li className={attempt.base_outcome === "victory" ? "text-ok-200" : "text-crit-200"}>{attempt.base_outcome === "victory" ? d.baseWon : d.baseLost}</li>
        <li className={attempt.extra_met ? "text-ok-200" : "text-crit-200"} data-testid="daily-extra-result">{attempt.extra_met ? d.extraMet : d.extraMissed}</li>
        <li className="text-xs text-ink-300">{d.breakdown(attempt.closed_in_sla, attempt.closed_late, attempt.reopenings)}</li>
        <li className="text-[11px] text-ink-400">{d.noXp}</li>
      </ul>
    </section>
  );
}
