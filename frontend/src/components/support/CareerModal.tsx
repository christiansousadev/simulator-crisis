import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CareerView, SupportDifficulty } from "../../types/support";
import { playPlugSound, playUiConfirmSound } from "../../utils/sound";
import { newCommandId } from "../../utils/supportCommands";
import { launchSupportMode } from "../../utils/supportLaunch";
import Key from "../menu/Key";
import LockoutTag from "../menu/LockoutTag";
import Stage from "../menu/Stage";
import { SceneCanvas } from "../menu/scenes/kit";
import ModeScene from "../menu/scenes/ModeScene";
import { BadgePhoto } from "../menu/scenes/sets";
import { CareerReceiptCard } from "./CareerReceipt";
import { DIFFICULTIES } from "./modeFacts";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";

// THE CAREER: your badge hangs on the wall and you stand on your step of the staircase. Role, XP towards the next promotion, the concrete mission, its
// reward and why it may be blocked, the timeline, rewards and the paged history. The server decides
// every number; this panel only starts a career attempt of the mission the server offers.
export default function CareerModal() {
  const tr = useTranslation();
  const c = tr.career;
  const s = tr.support;
  const open = useSupportStore((st) => st.careerOpen);
  const close = useSupportStore((st) => st.closeCareer);
  const openCatalog = useSupportStore((st) => st.openCatalog);
  const language = useGameStore((st) => st.language);
  const [view, setView] = useState<CareerView | null>(null);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [difficulty, setDifficulty] = useState<SupportDifficulty>("intern");
  const [busy, setBusy] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [conflictRunId, setConflictRunId] = useState<string | null>(null);
  const requestId = useRef(newCommandId());
  const primaryRef = useRef<HTMLButtonElement>(null);

  const load = useCallback((p = 1) => {
    setError(false);
    api
      .getCareer(p)
      .then((v) => {
        setView(v);
        setPage(p);
      })
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    if (!open) return;
    setView(null);
    setLaunchError(null);
    setConflictRunId(null);
    requestId.current = newCommandId();
    load(1);
  }, [open, load]);

  // keyboard users land on the primary action when the panel content changes stage
  const focusKey = view ? `${view.started}:${view.rank_id ?? ""}` : "";
  useEffect(() => {
    if (open && focusKey) primaryRef.current?.focus({ preventScroll: true });
  }, [open, focusKey]);

  const rankTitle = (id: string) => c.ranks[id]?.title ?? id;
  const begin = async () => {
    setBusy(true);
    try {
      setView(await api.beginCareer());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const seenIntro = (rankId: string) => {
    setView((v) => (v ? { ...v, intro_pending: false } : v));
    void api.careerIntroSeen(rankId).catch(() => undefined);
  };
  const ackReceipt = (runId: string) => {
    setView((v) => (v ? { ...v, pending_receipt: null } : v));
    void api.ackCareerReceipt(runId).catch(() => undefined);
  };

  const mission = view?.next_mission ?? null;
  const pending = mission?.requirements.find((r) => !r.met && r.available) ?? null;
  const start = async (replaceRunId?: string) => {
    if (!mission || !pending || busy) return;
    setBusy(true);
    setLaunchError(null);
    useFlowStore.setState({ difficulty });
    const outcome = await launchSupportMode({
      modeId: pending.mode_id,
      difficulty,
      label: rankTitle(mission.rank_id),
      missionId: mission.mission_id,
      replaceRunId: replaceRunId ?? null,
      requestId: requestId.current,
    });
    setBusy(false);
    if (outcome.kind === "conflict") {
      requestId.current = newCommandId();
      setConflictRunId(outcome.runId);
    } else if (outcome.kind === "failed") {
      setLaunchError(outcome.message);
    }
  };

  const pages = view?.history ? Math.max(1, Math.ceil(view.history.total / view.history.page_size)) : 1;
  const rankIndex = view?.rank_index ?? 0;
  const progress = mission && view?.xp !== undefined ? Math.min(1, view.xp / mission.xp_required) : 1;
  const when = (iso: string) => new Date(iso + (/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? "" : "Z")).toLocaleDateString(language);
  const intro = view?.started && view.intro_pending && view.rank_id ? c.ranks[view.rank_id]?.intro : "";

  const first = view && !view.started;

  const wall = (
    <>
      {!view && !error && <p role="status" className="m-note">{c.loading}</p>}
      {error && (
        <div role="alert" className="m-note">
          <p>{c.unavailable}</p>
          <Key className="mt-3" onClick={() => load(page)}>{c.retry}</Key>
        </div>
      )}
      {first && (
        <div className="m-brief">
          <p>{c.firstDay.body}</p>
          <p className="mt-4 text-[0.9em] opacity-80">{c.practiceNote}</p>
        </div>
      )}
      {view?.started && view.rank_id && (
        <>
          {/* the badge: current role and the experience towards the next one */}
          <section className="m-paper m-badge" data-testid="career-badge">
            <span className="m-badge-slot" aria-hidden="true" />
            <div className="m-badge-photo" aria-hidden="true">
              <SceneCanvas view={[-32, -62, 64, 28]}><BadgePhoto /></SceneCanvas>
            </div>
            <p className="m-badge-rank" data-testid="career-rank">{rankTitle(view.rank_id)}</p>
            <div className="m-badge-xp mt-2">
              <b data-testid="career-xp">{c.xp(view.xp ?? 0)}</b>
              {mission && <span data-testid="career-xp-missing">{mission.xp_missing > 0 ? c.xpMissing(mission.xp_missing) : c.xpReady}</span>}
            </div>
            {mission && (
              <div className="m-bar" role="progressbar" aria-valuemin={0} aria-valuemax={mission.xp_required} aria-valuenow={view.xp} aria-label={c.xpProgress(view.xp ?? 0, mission.xp_required)}>
                <i style={{ transform: `scaleX(${progress})` }} />
              </div>
            )}
          </section>
          {view.complete && <p className="m-side"><strong>{c.complete}</strong></p>}
          {view.rewards && view.rewards.length > 0 && (
            <section className="m-side">
              <h3>{c.rewardsTitle}</h3>
              <ul data-testid="career-rewards">{view.rewards.map((r) => <li key={r}>{c.rewards[r] ?? r}</li>)}</ul>
            </section>
          )}
          <section className="m-side" aria-labelledby="career-history-title">
            <h3 id="career-history-title">{c.history}</h3>
            {view.history && view.history.items.length === 0 && <p>{c.historyEmpty}</p>}
            <ul className={view.history?.items.length ? "m-ledger" : ""} data-testid="career-history">
              {view.history?.items.map((r) => (
                <li key={r.run_id}>
                  <span className={r.outcome === "victory" ? "won" : r.outcome === "abandoned" ? "" : "lost"}>{c.outcome[r.outcome]}</span>
                  <span>{s.modes[r.mode_id]?.title ?? r.mode_id}, {s.difficulty[r.difficulty].name}</span>
                  <span className="end">{c.receipt.xpGained(r.xp_awarded)}</span>
                  <small className="basis-full">
                    {r.recorded_at && when(r.recorded_at)}{r.promoted && ` ${c.receipt.promoted(rankTitle(r.rank_after))}`}
                  </small>
                </li>
              ))}
            </ul>
            {pages > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2 text-sm">
                <Key size="sm" disabled={page <= 1} onClick={() => load(page - 1)}>{c.previous}</Key>
                <span>{c.page(page, pages)}</span>
                <Key size="sm" disabled={page >= pages} onClick={() => load(page + 1)}>{c.next}</Key>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );

  const missionPanel = mission && view ? (
    <section className="m-mission" data-testid="career-mission" data-available={mission.available || undefined}>
      <div>
        <h3>{c.nextPromotion(rankTitle(mission.rank_id))}</h3>
        <p className="mt-1" data-testid="career-task">{c.ranks[view.rank_id!]?.task}</p>
        <h4>{c.requirementsTitle}</h4>
        <ul className="m-tasks">
          {mission.requirements.map((r) => (
            <li key={r.requirement_id} data-met={r.met} data-testid={`career-req-${r.requirement_id}`}>
              <i aria-hidden="true" />
              <span>{c.requirement[r.requirement_id]?.(r.minimum) ?? r.requirement_id}</span>
              <small>{r.met ? c.requirementDone : c.requirementPending}</small>
            </li>
          ))}
        </ul>
        <h4>{c.rewardTitle}</h4>
        <p>{mission.rewards.map((r) => c.rewards[r] ?? r).join(", ")}</p>
      </div>
      <div className="flex flex-col">
        {mission.available ? (
          <fieldset>
            <legend className="text-[0.9375rem] font-medium text-[#9cbcb1]">{c.chooseDifficulty}</legend>
            <div className="m-pick">
              {DIFFICULTIES.map((d) => (
                <button key={d} type="button" aria-pressed={difficulty === d} onClick={() => { playPlugSound(); setDifficulty(d); }} data-testid={`career-difficulty-${d}`}>
                  {s.difficulty[d].name}<small>{c.victoryXp(view.victory_xp[d])}</small>
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm leading-snug text-[#a9c4bb]">{c.learningNote(view.learning_xp)}</p>
          </fieldset>
        ) : (
          <p className="text-[#ffd98a]" data-testid="career-blocked">{c.blocked[mission.blocked_reason ?? "version_limit"]}</p>
        )}
        {launchError && <p role="alert" className="mt-2 font-semibold text-crit-200">{launchError}</p>}
        <div className="m-go mt-auto pt-3">
          <Key data-testid="career-practice" onClick={() => { close(); openCatalog(); }}>{c.practice}</Key>
          {mission.available && (
            <Key ref={primaryRef} tone="go" size="lg" disabled={busy || Boolean(conflictRunId)} onClick={() => { playUiConfirmSound(); void start(); }} data-testid="career-start">
              {busy ? c.starting : c.start}
            </Key>
          )}
        </div>
      </div>
    </section>
  ) : null;

  const retro = view?.retrospective && (
    <section className="m-mission" data-testid="career-retrospective">
      <div>
        <h3>{c.retro.title}</h3>
        <p className="mt-1">{c.retro.intro}</p>
        <p className="mt-2 font-semibold text-white" data-testid="career-retro-totals">{c.retro.totals(view.retrospective.attempts, view.retrospective.victories, view.retrospective.xp)}</p>
        <h4>{c.retro.perGame}</h4>
        <ul className="m-tasks">
          {Object.entries(view.retrospective.by_mode).map(([mode, r]) => (
            <li key={mode}><span>{s.modes[mode]?.title ?? mode}</span><small>{c.retro.wins(r.victories, r.attempts)}</small></li>
          ))}
        </ul>
      </div>
      <div>
        <h4 className="!mt-0">{c.retro.promotions}</h4>
        <ol className="m-tasks">
          {view.retrospective.promotions.map((p) => (
            <li key={p.rank_id}>
              <span><b className="text-white">{rankTitle(p.rank_id)}</b> {c.retro.via(s.modes[p.mode_id]?.title ?? p.mode_id, s.difficulty[p.difficulty as keyof typeof s.difficulty]?.name ?? p.difficulty)}</span>
              {p.recorded_at && <small>{when(p.recorded_at)}</small>}
            </li>
          ))}
        </ol>
        <div className="m-go"><Key ref={primaryRef} data-testid="career-practice" onClick={() => { close(); openCatalog(); }}>{c.practice}</Key></div>
      </div>
    </section>
  );

  // the ladder: reached roles, the current one, the next and those that need a later version
  const ladder = view?.started && (
    <ol className="m-ladder" data-testid="career-timeline" aria-label={c.timeline}>
      {view.ladder.map((r, i) => {
        const state = i < rankIndex ? "done" : i === rankIndex ? "now" : i === rankIndex + 1 ? (mission?.available ? "next" : "version") : "later";
        return (
          <li key={r.rank_id} data-state={state} data-testid={`career-step-${r.rank_id}`} aria-current={state === "now" ? "step" : undefined}>
            {rankTitle(r.rank_id)}
            <small>{c.xp(r.xp)}</small>
            <span className="sr-only">{state === "done" ? c.timelineDone : state === "now" ? c.timelineNow : state === "version" ? c.timelineVersion : c.timelineLater}</span>
          </li>
        );
      })}
    </ol>
  );

  const sheet = first ? (
    <article className="m-paper m-clip m-order" data-testid="career-first-day">
      <h3>{c.firstDay.kicker}</h3>
      <p className="m-order-lead">{c.firstDay.title}</p>
      <ul className="m-checks !grid-cols-1 mt-3">{c.firstDay.points.map((p) => <li key={p} className="!font-medium">{p}</li>)}</ul>
      <Key ref={primaryRef} tone="go" size="lg" className="w-full" disabled={busy} onClick={() => { playUiConfirmSound(); void begin(); }} data-testid="career-begin">{c.firstDay.begin}</Key>
    </article>
  ) : view?.pending_receipt ? (
    <article className="m-paper m-clip m-order">
      <CareerReceiptCard receipt={view.pending_receipt} />
      <Key tone="paper" className="w-full" onClick={() => ackReceipt(view.pending_receipt!.run_id)} data-testid="career-receipt-ack">{c.receipt.continue}</Key>
    </article>
  ) : intro ? (
    <aside className="m-memo" data-testid="career-intro" aria-live="polite">
      <h3>{c.colleague}</h3>
      <p>{intro}</p>
      <div>
        <button type="button" className="m-back" onClick={() => seenIntro(view!.rank_id!)} data-testid="career-intro-skip">{c.skip}</button>
        <Key size="sm" tone="paper" onClick={() => seenIntro(view!.rank_id!)}>{c.understood}</Key>
      </div>
    </aside>
  ) : undefined;

  return (
    <Stage
      open={open}
      onClose={close}
      labelledBy="career-title"
      initialFocusRef={primaryRef}
      testId="career-panel"
      dataRank={view?.rank_id ?? "none"}
      className="m-career"
      back={{ label: tr.common.close, onClick: close }}
      heading={<h2 id="career-title" className="m-stage-title">{c.title}</h2>}
      wall={wall}
      view={
        <>
          <ModeScene modeId="career" rank={rankIndex} ranks={view?.ladder.length || 10} />
          {conflictRunId && (
            <LockoutTag
              titleId="career-replace-title"
              title={s.catalog.replaceTitle}
              body={null}
              keep={{ label: s.catalog.keepPlaying, onClick: () => setConflictRunId(null) }}
              go={{ label: s.catalog.replaceConfirm, onClick: () => void start(conflictRunId), testId: "career-replace-confirm", disabled: busy }}
            >
              <OfficialAttemptWarning runId={conflictRunId} />
            </LockoutTag>
          )}
        </>
      }
      sheet={sheet}
      board={view?.started ? <>{ladder}{missionPanel}{retro}</> : undefined}
    />
  );
}
