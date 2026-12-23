import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { DailyAttempt, DailyView, SupportState } from "../../types/support";
import { getOrCreatePlayerId } from "../../utils/playerId";
import { launchSupportMode } from "../../utils/supportLaunch";
import { playUiConfirmSound } from "../../utils/sound";
import Key from "../menu/Key";
import LockoutTag from "../menu/LockoutTag";
import Stage from "../menu/Stage";
import ModeScene from "../menu/scenes/ModeScene";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";

// M12 DAILY CHALLENGE: today's edition decided by the server's UTC date, the official attempt (one
// per profile or account), practice afterwards, and "my results". Nothing here computes points or
// dates: the panel shows what GET /api/support/daily returned.

function timeAt(iso: string, utc: boolean, language: string): string {
  const d = new Date(iso);
  return utc ? d.toISOString().slice(11, 16) : d.toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });
}

export function useDailyView(open: boolean) {
  const [view, setView] = useState<DailyView | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
  }, [open, attempt]);
  return { view, failed, retry: () => setAttempt((n) => n + 1) };
}

function AttemptRow({ attempt, best = false }: { attempt: DailyAttempt; best?: boolean }) {
  const t = useTranslation().support;
  const d = t.daily;
  return (
    <li data-testid={best ? "daily-record" : `daily-attempt-${attempt.kind}`}>
      <span className={attempt.challenge_won ? "won" : attempt.status === "running" ? "" : "lost"}>{d.status[attempt.status] ?? attempt.status}</span>
      <span>{t.modes[attempt.mode_id]?.title ?? attempt.mode_id}</span>
      <span className="end">{d.points(attempt.points)}</span>
      <small className="basis-full">{attempt.date}, {attempt.kind === "official" ? d.officialLabel : d.practiceLabel}</small>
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
  const { view, failed, retry } = useDailyView(open);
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
  // the sheet arrives with the server's answer: the keyboard lands on its button then
  const loaded = Boolean(view);
  useEffect(() => { if (open && loaded) startRef.current?.focus({ preventScroll: true }); }, [open, loaded]);
  const day = edition ? new Date(`${edition.date}T00:00:00Z`) : null;
  const language = useGameStore.getState().language;
  return (
    <Stage
      open={open}
      onClose={close}
      labelledBy="daily-title"
      initialFocusRef={startRef}
      testId="daily-panel"
      className="m-daily"
      back={{ label: tr.common.close, onClick: close }}
      heading={<h2 id="daily-title" className="m-stage-title">{d.title}</h2>}
      wall={
        <>
          {failed && <><p className="m-note" role="alert">{d.noServer}</p><Key className="mt-3" onClick={retry}>{t.catalog.retry}</Key></>}
          {!failed && !view && <p role="status" className="m-note">{t.catalog.loading}</p>}
          {edition && view && day && (
            <>
              <div className="m-calendar" aria-label={d.edition(edition.date)} role="img">
                <b>{day.toLocaleDateString(language, { month: "long", timeZone: "UTC" })}</b>
                <strong>{day.getUTCDate()}</strong>
              </div>
              <section className="m-side" data-testid="daily-availability" data-official={view.official_available}>
                <p><strong>{resuming
                  ? `${support?.daily_kind === "practice" ? d.practice : d.official}: ${d.status.running}`
                  : view.official_available ? d.officialAvailable : d.officialUsed}</strong></p>
                <p className="mt-1" data-testid="daily-streak">{d.streak(view.streak)}</p>
                <p className="mt-1 text-[#a9c4bb]">{d.changesAt(timeAt(view.next_change, true, language), timeAt(view.next_change, false, language))}</p>
                <p className="mt-1 text-[#a9c4bb]">{d.seed(edition.seed)}. {t.difficulty.standard.name}.</p>
              </section>
              <section className="m-side">
                <h3>{d.myResults}</h3>
                {recent.length === 0 ? <p>{d.noResults}</p> : (
                  <ul className="m-ledger" data-testid="daily-history">{recent.map((a) => <AttemptRow key={a.run_id} attempt={a} />)}</ul>
                )}
              </section>
              {view.best.length > 0 && <section className="m-side">
                <h3>{d.bestTitle}</h3>
                <ul className="m-ledger" data-testid="daily-best">{view.best.map((a) => <AttemptRow key={a.run_id} attempt={a} best />)}</ul>
              </section>}
            </>
          )}
        </>
      }
      view={
        <>
          <ModeScene modeId="daily" shift={72} day={day ? String(day.getUTCDate()) : undefined} />
          {conflict && !resuming && (
            <LockoutTag
              titleId="daily-replace-title"
              title={t.catalog.replaceTitle}
              body={t.catalog.replaceBody(conflict.label, conflict.tick)}
              keep={{ label: tr.flow.cancel, onClick: () => setConflict(null) }}
              go={{ label: t.catalog.replaceConfirm, onClick: () => void start(conflict.runId), testId: "daily-replace-confirm", disabled: busy }}
            >
              <OfficialAttemptWarning runId={conflict.runId} />
            </LockoutTag>
          )}
        </>
      }
      sheet={edition && view ? (
        <article className="m-paper m-clip m-order" data-testid="daily-edition" data-challenge={edition.challenge_id}>
          <h3>{d.game(t.modes[edition.mode_id]?.title ?? edition.mode_id)}</h3>
          <p className="m-order-lead">{d.mission[edition.code] ?? edition.code}</p>
          <ul className="m-checks !grid-cols-1 mt-3">
            <li>{d.baseWon}</li>
            <li data-testid="daily-extra">{d.extra[edition.code]}</li>
          </ul>
          <p className="mt-4 text-[var(--m-ink-soft)]">{d.conditions}</p>
          <p className="mt-2 text-[var(--m-ink-soft)]">{d.noXp}</p>
          {view.official_available && !resuming && <p className="mt-3 font-semibold text-[#8a4a08]">{d.consumeWarning}</p>}
          {message && <p className="m-order-error" role="alert">{message}</p>}
          <Key ref={startRef} tone="go" size="lg" className="w-full" data-testid="daily-start" disabled={!edition || busy} onClick={() => { playUiConfirmSound(); void start(); }}>
            {resuming ? tr.titleScreen.continue : view.official_available ? d.startOfficial : d.startPractice}
          </Key>
        </article>
      ) : undefined}
    />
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
    <section className="grid gap-3 md:grid-cols-[auto_1fr] md:gap-8" data-testid="daily-result" data-points={attempt.points}
      data-kind={attempt.kind} data-won={attempt.challenge_won}>
      <div>
        <h3 className="iz-label">{d.resultTitle}, {attempt.kind === "official" ? d.officialLabel : d.practiceLabel}</h3>
        <p className="text-5xl font-extrabold tabular-nums tracking-tight text-ink-50">{d.points(attempt.points)}</p>
        <p className={`font-bold ${attempt.challenge_won ? "text-ok-200" : "text-crit-200"}`}>{attempt.challenge_won ? d.challengeWon : d.challengeLost}</p>
      </div>
      <ul className="self-end text-base">
        <li className={attempt.base_outcome === "victory" ? "text-ok-200" : "text-crit-200"}>{attempt.base_outcome === "victory" ? d.baseWon : d.baseLost}</li>
        <li className={attempt.extra_met ? "text-ok-200" : "text-crit-200"} data-testid="daily-extra-result">{attempt.extra_met ? d.extraMet : d.extraMissed}</li>
        <li className="text-sm text-ink-300">{d.breakdown(attempt.closed_in_sla, attempt.closed_late, attempt.reopenings)}</li>
        <li className="text-sm text-ink-300">{d.noXp}</li>
      </ul>
    </section>
  );
}
