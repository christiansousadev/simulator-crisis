import { ArrowLeft, Award, BadgeCheck, Briefcase, CheckCircle2, ChevronLeft, ChevronRight, Circle, GraduationCap, Lock, MessageCircle, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CareerView, SupportDifficulty } from "../../types/support";
import { newCommandId } from "../../utils/supportCommands";
import { launchSupportMode } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { CareerReceiptCard } from "./CareerReceipt";
import ModeScene from "./ModeScene";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";

const DIFFICULTIES: SupportDifficulty[] = ["intern", "standard", "chaos"];

// M11 CAREER PANEL: role on the badge, XP towards the next promotion, the concrete mission, its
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
      label: c.starting,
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
  const progressPct = mission && view?.xp !== undefined ? Math.min(100, Math.round((100 * view.xp) / mission.xp_required)) : 100;
  const intro = view?.started && view.intro_pending && view.rank_id ? c.ranks[view.rank_id]?.intro : "";

  return (
    <Modal open={open} onClose={close} size="xl" labelledBy="career-title" panelClass="max-h-[92vh]" initialFocusRef={primaryRef}>
      <ModalHeader id="career-title" title={c.title} icon={<GraduationCap className="h-5 w-5 text-brand-300" aria-hidden />} onClose={close} closeLabel={tr.common.close}>
        {view?.started && view.rank_id && <span className="iz-chip" data-testid="career-rank-chip">{rankTitle(view.rank_id)}</span>}
      </ModalHeader>
      <ModalBody className="px-5 py-4" data-testid="career-panel" data-rank={view?.rank_id ?? "none"}>
        {!view && !error && <p role="status" className="text-sm text-ink-300">{c.loading}</p>}
        {error && (
          <div role="alert" className="iz-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-crit-200">
            {c.unavailable}
            <button type="button" className="iz-btn iz-btn-secondary" onClick={() => load(page)}>{c.retry}</button>
          </div>
        )}

        {view && !view.started && (
          <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]" data-testid="career-first-day">
            <div className="flex flex-col gap-3">
              <span className="iz-label">{c.firstDay.kicker}</span>
              <h3 className="iz-title text-xl">{c.firstDay.title}</h3>
              <p className="text-sm text-ink-200">{c.firstDay.body}</p>
              <ul className="grid gap-1.5 text-sm text-ink-100">
                {c.firstDay.points.map((p) => (
                  <li key={p} className="iz-well flex items-start gap-2 p-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden />{p}</li>
                ))}
              </ul>
              <p className="text-xs text-ink-400">{c.practiceNote}</p>
            </div>
            <ModeScene modeId="help_desk" caption={s.modes.help_desk?.scene ?? ""} />
          </div>
        )}

        {view?.started && view.rank_id && (
          <div className="flex flex-col gap-4">
            {intro && (
              <section className="iz-card flex flex-wrap items-start gap-3 border border-info-400/30 p-4" data-testid="career-intro" aria-live="polite">
                <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-info-300" aria-hidden />
                <div className="min-w-[13rem] flex-1">
                  <p className="iz-label">{c.colleague}</p>
                  <p className="mt-1 text-sm text-ink-50">{intro}</p>
                </div>
                <div className="ml-auto flex shrink-0 gap-2">
                  <button type="button" className="iz-btn iz-btn-ghost" onClick={() => seenIntro(view.rank_id!)} data-testid="career-intro-skip">{c.skip}</button>
                  <button type="button" className="iz-btn iz-btn-secondary" onClick={() => seenIntro(view.rank_id!)}>{c.understood}</button>
                </div>
              </section>
            )}

            {view.pending_receipt && (
              <div className="flex flex-col gap-2">
                <CareerReceiptCard receipt={view.pending_receipt} />
                <button type="button" className="iz-btn iz-btn-ghost self-end" onClick={() => ackReceipt(view.pending_receipt!.run_id)} data-testid="career-receipt-ack">
                  {c.receipt.continue}
                </button>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
              {/* the badge: current role, XP and the concrete task */}
              <section className="career-badge-card iz-card p-4" data-testid="career-badge">
                <div className="flex items-center gap-3">
                  <span className="career-badge-icon"><Award className="h-6 w-6" aria-hidden /></span>
                  <div className="min-w-0">
                    <p className="iz-label">{c.currentRank}</p>
                    <p className="truncate text-lg font-extrabold text-ink-50" data-testid="career-rank">{rankTitle(view.rank_id)}</p>
                  </div>
                  <span className="ml-auto text-base font-extrabold tabular-nums text-brand-200" data-testid="career-xp">{c.xp(view.xp ?? 0)}</span>
                </div>
                {mission && (
                  <>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-800" role="progressbar" aria-valuemin={0} aria-valuemax={mission.xp_required} aria-valuenow={view.xp} aria-label={c.xpProgress(view.xp ?? 0, mission.xp_required)}>
                      <div className="h-full rounded-full bg-brand-400 transition-[width] duration-500" style={{ width: `${progressPct}%` }} />
                    </div>
                    <p className="mt-1 flex justify-between text-xs text-ink-300">
                      <span>{c.xpProgress(view.xp ?? 0, mission.xp_required)}</span>
                      <span data-testid="career-xp-missing">{mission.xp_missing > 0 ? c.xpMissing(mission.xp_missing) : c.xpReady}</span>
                    </p>
                    <p className="iz-well mt-3 p-2.5 text-sm text-ink-50" data-testid="career-task">
                      <Briefcase className="mr-1.5 inline h-4 w-4 text-brand-300" aria-hidden />
                      {c.ranks[view.rank_id]?.task}
                    </p>
                  </>
                )}
                {view.complete && <p className="mt-3 text-sm text-ok-200">{c.complete}</p>}
                {view.rewards && view.rewards.length > 0 && (
                  <div className="mt-3">
                    <h3 className="iz-label mb-1.5">{c.rewardsTitle}</h3>
                    <ul className="flex flex-wrap gap-1.5" data-testid="career-rewards">
                      {view.rewards.map((r) => <li key={r} className="iz-chip">{c.rewards[r] ?? r}</li>)}
                    </ul>
                  </div>
                )}
              </section>

              {/* the next promotion: what it asks, its reward, level and start (or why it is blocked) */}
              {mission && (
                <section className="iz-card p-4" data-testid="career-mission" data-available={mission.available || undefined}>
                  <p className="iz-label">{c.mission}</p>
                  <h3 className="mt-0.5 text-base font-extrabold text-ink-50">{c.nextPromotion(rankTitle(mission.rank_id))}</h3>
                  <h4 className="iz-label mb-1 mt-3">{c.requirementsTitle}</h4>
                  <ul className="grid gap-1 text-sm">
                    {mission.requirements.map((r) => (
                      <li key={r.requirement_id} className="flex items-center gap-2" data-testid={`career-req-${r.requirement_id}`}>
                        {r.met ? <CheckCircle2 className="h-4 w-4 shrink-0 text-ok-300" aria-hidden /> : r.available ? <Circle className="h-4 w-4 shrink-0 text-ink-400" aria-hidden /> : <Lock className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />}
                        <span className="text-ink-100">{c.requirement[r.requirement_id]?.(r.minimum) ?? r.requirement_id}</span>
                        <span className="ml-auto text-xs font-bold uppercase text-ink-400">{r.met ? c.requirementDone : c.requirementPending}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-sm text-ink-200"><span className="iz-label mr-1.5">{c.rewardTitle}</span>{mission.rewards.map((r) => c.rewards[r] ?? r).join(" · ")}</p>
                  {mission.available ? (
                    <fieldset className="mt-3">
                      <legend className="iz-label mb-1.5">{c.chooseDifficulty}</legend>
                      <div className="grid grid-cols-3 gap-2">
                        {DIFFICULTIES.map((d) => (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={difficulty === d}
                            onClick={() => setDifficulty(d)}
                            data-testid={`career-difficulty-${d}`}
                            className={`iz-card iz-card-interactive p-2 text-left text-xs ${difficulty === d ? "ring-2 ring-brand-400" : ""}`}
                          >
                            <span className="block font-extrabold text-ink-50">{s.difficulty[d].name}</span>
                            <span className="text-ok-300">{c.victoryXp(view.victory_xp[d])}</span>
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-ink-400">{c.learningNote(view.learning_xp)}</p>
                    </fieldset>
                  ) : (
                    <div className="iz-well mt-3 p-3 text-sm text-warn-100" data-testid="career-blocked">
                      <Lock className="mr-1.5 inline h-4 w-4" aria-hidden />
                      {c.blocked[mission.blocked_reason ?? "version_limit"]}
                    </div>
                  )}
                  {conflictRunId && (
                    <div role="alertdialog" aria-labelledby="career-replace-title" className="iz-card mt-3 border border-warn-400/40 p-3">
                      <h4 id="career-replace-title" className="font-extrabold text-warn-200">{s.catalog.replaceTitle}</h4>
                      <OfficialAttemptWarning runId={conflictRunId} />
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" className="iz-btn iz-btn-secondary" onClick={() => setConflictRunId(null)}>{s.catalog.keepPlaying}</button>
                        <button type="button" className="iz-btn iz-btn-danger" data-testid="career-replace-confirm" disabled={busy} onClick={() => void start(conflictRunId)}>{s.catalog.replaceConfirm}</button>
                      </div>
                    </div>
                  )}
                  {launchError && <p role="alert" className="mt-2 text-sm text-crit-200">{launchError}</p>}
                </section>
              )}
              {view.retrospective && (
                <section className="iz-card career-retro p-4" data-testid="career-retrospective">
                  <p className="iz-label">{c.retro.title}</p>
                  <p className="mt-1 text-sm text-ink-200">{c.retro.intro}</p>
                  <p className="mt-2 text-sm font-bold text-brand-100" data-testid="career-retro-totals">
                    {c.retro.totals(view.retrospective.attempts, view.retrospective.victories, view.retrospective.xp)}
                  </p>
                  <h4 className="iz-label mb-1 mt-3">{c.retro.promotions}</h4>
                  <ol className="grid gap-1 text-xs">
                    {view.retrospective.promotions.map((p) => (
                      <li key={p.rank_id} className="iz-well grid grid-cols-[1fr_auto] gap-2 px-2 py-1">
                        <span className="font-bold text-ink-50">{rankTitle(p.rank_id)}</span>
                        <span className="text-ink-300">{c.retro.via(s.modes[p.mode_id]?.title ?? p.mode_id, s.difficulty[p.difficulty as keyof typeof s.difficulty]?.name ?? p.difficulty)}{p.recorded_at ? ` · ${new Date(p.recorded_at).toLocaleDateString()}` : ""}</span>
                      </li>
                    ))}
                  </ol>
                  <h4 className="iz-label mb-1 mt-3">{c.retro.perGame}</h4>
                  <ul className="flex flex-wrap gap-1.5">
                    {Object.entries(view.retrospective.by_mode).map(([mode, m]) => (
                      <li key={mode} className="iz-chip">{s.modes[mode]?.title ?? mode}: {c.retro.wins(m.victories, m.attempts)}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            {/* timeline: reached roles, the current one, the next and those that need a later version */}
            <section aria-labelledby="career-timeline-title">
              <h3 id="career-timeline-title" className="iz-label mb-2">{c.timeline}</h3>
              <ol className="career-timeline" data-testid="career-timeline">
                {view.ladder.map((r, i) => {
                  const state = i < rankIndex ? "done" : i === rankIndex ? "now" : i === rankIndex + 1 ? (mission?.available ? "next" : "version") : "later";
                  return (
                    <li key={r.rank_id} className="career-step" data-state={state} data-testid={`career-step-${r.rank_id}`}>
                      <span className="career-step-dot" aria-hidden>{state === "done" ? <BadgeCheck className="h-3.5 w-3.5" /> : state === "version" ? <Lock className="h-3 w-3" /> : null}</span>
                      <span className="career-step-name">{rankTitle(r.rank_id)}</span>
                      <span className="career-step-xp">{c.xp(r.xp)}</span>
                      <span className="sr-only">
                        {state === "done" ? c.timelineDone : state === "now" ? c.timelineNow : state === "version" ? c.timelineVersion : c.timelineLater}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section aria-labelledby="career-history-title">
              <h3 id="career-history-title" className="iz-label mb-2">{c.history}</h3>
              {view.history && view.history.items.length === 0 && <p className="text-sm text-ink-400">{c.historyEmpty}</p>}
              <ul className="grid gap-1.5" data-testid="career-history">
                {view.history?.items.map((r) => (
                  <li key={r.run_id} className="iz-well flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                    <span className={`font-bold ${r.outcome === "victory" ? "text-ok-300" : r.outcome === "abandoned" ? "text-ink-400" : "text-crit-300"}`}>{c.outcome[r.outcome]}</span>
                    <span className="text-ink-100">{c.historyRow(s.modes[r.mode_id]?.title ?? r.mode_id, s.difficulty[r.difficulty].name, r.xp_awarded)}</span>
                    {r.promoted && <span className="iz-chip text-brand-200">{c.receipt.promoted(rankTitle(r.rank_after))}</span>}
                    {r.recorded_at && <span className="ml-auto text-xs text-ink-400">{new Date(r.recorded_at + (/[zZ]|[+-]\d\d:\d\d$/.test(r.recorded_at) ? "" : "Z")).toLocaleDateString(language)}</span>}
                  </li>
                ))}
              </ul>
              {pages > 1 && (
                <div className="mt-2 flex items-center justify-end gap-2 text-xs text-ink-300">
                  <button type="button" className="iz-btn iz-btn-ghost" disabled={page <= 1} onClick={() => load(page - 1)}><ChevronLeft className="h-4 w-4" aria-hidden />{c.previous}</button>
                  <span>{c.page(page, pages)}</span>
                  <button type="button" className="iz-btn iz-btn-ghost" disabled={page >= pages} onClick={() => load(page + 1)}>{c.next}<ChevronRight className="h-4 w-4" aria-hidden /></button>
                </div>
              )}
            </section>
          </div>
        )}
      </ModalBody>
      <ModalFooter className="flex-wrap justify-between">
        <button type="button" className="iz-btn iz-btn-ghost" onClick={close}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> {tr.common.close}
        </button>
        <div className="flex flex-wrap gap-2">
          {view?.started && (
            <button type="button" className="iz-btn iz-btn-secondary" data-testid="career-practice" onClick={() => { close(); openCatalog(); }}>
              {c.practice}
            </button>
          )}
          {view && !view.started && (
            <button ref={primaryRef} type="button" className="iz-btn iz-btn-primary" disabled={busy} onClick={() => void begin()} data-testid="career-begin">
              <BadgeCheck className="h-4 w-4" aria-hidden /> {c.firstDay.begin}
            </button>
          )}
          {view?.started && mission?.available && (
            <button ref={primaryRef} type="button" className="iz-btn iz-btn-primary" disabled={busy || Boolean(conflictRunId)} onClick={() => void start()} data-testid="career-start">
              <Play className="h-4 w-4" aria-hidden /> {busy ? c.starting : c.start}
            </button>
          )}
        </div>
      </ModalFooter>
    </Modal>
  );
}
