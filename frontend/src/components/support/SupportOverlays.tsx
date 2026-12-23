import { Award, ClipboardList, Flag, History, Home, Play, RotateCcw, XCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { SupportRecord, SupportResult, SupportState } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { beginSupportShift, launchSupportMode, replayOptions } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { CareerReceiptCard, useCareerReceiptSync } from "./CareerReceipt";
import { HandoffReport, NightBriefing } from "./NightPanels";
import { TimeBriefing, TimeScoreCard } from "./TimePanels";
import { CrisisBriefing, CrisisDebrief } from "./CrisisPanels";
import { SurvivalBriefing, SurvivalResult } from "./SurvivalPanels";
import { ManagementBriefing, ManagementResult } from "./ManagementPanels";
import { IspBriefing, IspResult } from "./IspPanels";
import { DailyResultCard } from "./DailyPanels";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";
import { IndicatorsGrid } from "./SupportDock";
import { clockAt, delayLabel, formatClock, goalText, objectiveText, staffSummary } from "./supportFormat";

// THE SHIFT BRIEFING: the game opens paused on it; "Begin shift" starts the clock at 1x
export function SupportBriefing() {
  const tr = useTranslation();
  const t = tr.support;
  const support = useGameStore((s) => s.telemetry.support);
  const runId = useSupportStore((s) => s.briefingRunId);
  const beginRef = useRef<HTMLButtonElement>(null);
  const open = Boolean(support && runId === support.run_id && support.phase !== "finished");
  if (!support) return null;
  const copy = t.modes[support.mode_id];
  return (
    <Modal open={open} onClose={() => void beginSupportShift()} size="lg" labelledBy="support-briefing-title" initialFocusRef={beginRef}>
      <ModalHeader id="support-briefing-title" title={`${copy?.title ?? support.mode_id} · ${t.difficulty[support.difficulty].name}`}
        icon={<ClipboardList className="h-5 w-5 text-brand-300" aria-hidden />} />
      <ModalBody className="space-y-4 px-5 py-4" data-testid="support-briefing">
        <p className="iz-label">{t.briefing.kicker} · {formatClock(support.clock_minute)}
          {support.daily_kind && ` · ${support.daily_kind === "official" ? t.daily.official : t.daily.practice}`}
        </p>
        <p className="text-sm text-ink-100">{copy?.decision}</p>
        <section>
          <h3 className="iz-label mb-2">{t.briefing.goalsTitle(clockAt(support, support.end_tick))}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {support.objectives.map((o) => <li key={o.id} className="iz-chip">{goalText(o, t)}</li>)}
          </ul>
          <p className="mt-2 text-xs text-ink-300">{t.difficultyFacts.staff(staffSummary(support.agents.map((a) => a.tier)))}</p>
        </section>
        <NightBriefing support={support} />
        <TimeBriefing support={support} />
        <CrisisBriefing support={support} />
        <SurvivalBriefing support={support} />
        <ManagementBriefing support={support} />
        <IspBriefing support={support} />
        <section>
          <h3 className="iz-label mb-2">{t.briefing.howTo}</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-200">
            {t.briefing.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </section>
        <p className="text-xs text-ink-400">{t.briefing.tips}</p>
      </ModalBody>
      <ModalFooter>
        <button ref={beginRef} type="button" className="iz-btn iz-btn-primary" data-testid="support-begin" onClick={() => void beginSupportShift()}>
          <Play className="h-4 w-4" aria-hidden /> {t.briefing.begin}
        </button>
      </ModalFooter>
    </Modal>
  );
}

function ResultBody({ support }: { support: SupportState }) {
  return (
    <div className="space-y-4">
      <TimeScoreCard support={support} />
      <CrisisDebrief support={support} />
      <SurvivalResult support={support} />
      <ManagementResult support={support} />
      <IspResult support={support} />
      <DailyResultCard support={support} />
      <HandoffReport support={support} />
      <ResultSummary result={support.result!} modeId={support.mode_id} />
    </div>
  );
}

// The history only needs the result stored at settlement, never a restored game or live HUD.
function ResultSummary({ result, modeId }: { result: SupportResult; modeId: string }) {
  const t = useTranslation().support;
  return (
    <>
      <section>
        <h3 className="iz-label mb-2">{t.result.objectives}</h3>
        <ul className="grid gap-1.5 sm:grid-cols-2" data-testid="result-objectives">
          {result.objectives.map((o) => (
            <li key={o.id} className={`iz-well flex items-center justify-between gap-2 p-2 text-sm ${o.met ? "text-ok-200" : "text-crit-200"}`}>
              <span>{objectiveText(o, t)}</span>
              <span className="text-xs font-bold uppercase">{o.met ? t.result.met : t.result.missed}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="iz-label mb-2">{t.result.metricsTitle}</h3>
        {/* M10 archives every shift: its indicators would only describe the last one */}
        {modeId === "survival" ? <p className="text-xs text-ink-400">{t.survival.indicatorsNote}</p> : <IndicatorsGrid metrics={result.metrics} />}
      </section>
      <section className="grid gap-3 md:grid-cols-3" data-testid="result-insights">
        <div>
          <h3 className="iz-label mb-1.5">{t.result.whatHappened}</h3>
          <ul className="space-y-1 text-sm text-ink-100">
            {result.insights.map((i) => {
              const details = (i.tickets ?? []).map((item) => i.id === "delay_reason" ? delayLabel(item, t) : item).join(", ");
              return (
                <li key={`${i.id}:${i.incident ?? ""}:${details}`}>
                  {i.incident && <strong className="text-info-200">{i.incident} · </strong>}
                  {t.result.insight[i.id]?.(i.count, details) ?? i.id}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="iz-label mb-1.5">{t.result.howAffected}</h3>
          <ul className="space-y-1 text-sm text-ink-200">
            {[...new Set(result.insights.map((i) => i.effect))].map((e) => <li key={e}>{t.result.effect[e] ?? e}</li>)}
          </ul>
        </div>
        <div>
          <h3 className="iz-label mb-1.5">{t.result.tryNext}</h3>
          <ul className="space-y-1 text-sm text-brand-100">
            {[...new Set(result.insights.map((i) => i.try))].slice(0, 3).map((e) => <li key={e}>{t.result.tryIt[e] ?? e}</li>)}
          </ul>
        </div>
      </section>
    </>
  );
}

// END OF THE SHIFT: goals, indicators with their samples, what happened and what to try next
export function SupportResultModal() {
  const tr = useTranslation();
  const t = tr.support;
  const support = useGameStore((s) => s.telemetry.support);
  const dismissed = useSupportStore((s) => s.resultDismissedRunId);
  const dismiss = useSupportStore((s) => s.dismissResult);
  const openHistory = useSupportStore((s) => s.openHistory);
  const showTitleScreen = useGameStore((s) => s.showTitleScreen);
  const [busy, setBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const careerReceipt = useSupportStore((s) => s.careerReceipt);
  const openCareer = useSupportStore((s) => s.openCareer);
  useCareerReceiptSync();
  const open = Boolean(support?.result && dismissed !== support.run_id);
  const receipt = careerReceipt && support && careerReceipt.run_id === support.run_id ? careerReceipt : null;
  // a receipt without promotion is acknowledged once the result shows it; a promotion is
  // acknowledged by its own overlay
  useEffect(() => {
    if (open && receipt && !receipt.promoted && !receipt.acknowledged) {
      void api.ackCareerReceipt(receipt.run_id).catch(() => undefined);
    }
  }, [open, receipt]);
  if (!support || !support.result) return null;
  const outcome = support.result.outcome;
  const career = support.variant === "career" && Boolean(support.mission_id);
  // "Try again" is another legitimate attempt: same game and level; a career attempt gets a new
  // server-drawn seed, a standalone game repeats its seed
  const again = async () => {
    if (career && receipt?.promoted) {
      // the mission is done: the next attempt belongs to the next promotion
      dismiss(support.run_id);
      openCareer();
      return;
    }
    setBusy(true);
    setRetryError(null);
    const result = await launchSupportMode(replayOptions(support, t.catalog.starting));
    if (result.kind !== "started") setRetryError(result.kind === "failed" ? result.message : t.errors.stale_revision);
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={() => dismiss(support.run_id)} size="xl" labelledBy="support-result-title" panelClass="max-h-[92vh]">
      <ModalHeader
        id="support-result-title"
        title={support.mode_id.startsWith("academy_") && outcome !== "abandoned"
          ? (outcome === "victory" ? t.result.lessonPassed : t.result.lessonFailed)
          : outcome === "victory" ? t.result.victory : outcome === "abandoned" ? t.result.abandoned : t.result.defeat}
        icon={outcome === "victory" ? <Award className="h-5 w-5 text-ok-300" aria-hidden /> : <XCircle className="h-5 w-5 text-crit-300" aria-hidden />}
        onClose={() => dismiss(support.run_id)}
        closeLabel={tr.common.close}
      >
        <span className="iz-chip">{t.result.subtitle(t.modes[support.mode_id]?.title ?? support.mode_id, t.difficulty[support.difficulty].name)}</span>
      </ModalHeader>
      <ModalBody className="px-5 py-4" data-testid="support-result" data-outcome={outcome}>
        {receipt && <div className="mb-4"><CareerReceiptCard receipt={receipt} /></div>}
        <ResultBody support={support} />
      </ModalBody>
      <ModalFooter className="flex-wrap">
        {retryError && <p role="alert" className="basis-full text-sm text-crit-200">{retryError}</p>}
        <button type="button" className="iz-btn iz-btn-ghost" onClick={() => { dismiss(support.run_id); showTitleScreen(); }} data-testid="result-menu">
          <Home className="h-4 w-4" aria-hidden /> {t.result.backToMenu}
        </button>
        {career && (
          <button type="button" className="iz-btn iz-btn-secondary" onClick={() => { dismiss(support.run_id); openCareer(); }} data-testid="result-career">
            {tr.career.receipt.openCareer}
          </button>
        )}
        <button type="button" className="iz-btn iz-btn-secondary" onClick={openHistory} data-testid="result-history">
          <History className="h-4 w-4" aria-hidden /> {t.result.history}
        </button>
        <button type="button" className="iz-btn iz-btn-primary" disabled={busy} onClick={() => void again()} title={t.result.playAgainHint} data-testid="result-again">
          <RotateCcw className="h-4 w-4" aria-hidden /> {support.variant === "daily_challenge" ? t.daily.startPractice : t.result.playAgain}
        </button>
      </ModalFooter>
    </Modal>
  );
}

// HISTORY OF FINISHED SUPPORT GAMES OF THIS PROFILE (statistics and records)
function HistoryItem({ row }: { row: SupportRecord }) {
  const { support: t, career } = useTranslation();
  const language = useGameStore((s) => s.language);
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const outcome = row.daily?.status ?? row.outcome;
  const score = row.daily?.points ?? row.score;
  const { script_version: script, score: breakdown } = row.result.summary;
  const shifts = (breakdown as { shifts_complete?: number } | undefined)?.shifts_complete;
  const variant = row.variant === "daily_challenge" ? t.daily.title : row.variant === "career" ? career.menu : t.history.standalone;
  const when = row.recorded_at && new Date(row.recorded_at + (/[zZ]|[+-]\d\d:\d\d$/.test(row.recorded_at) ? "" : "Z")).toLocaleString(language);
  return (
    <li className="iz-well overflow-hidden">
      <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}
        className="grid w-full gap-2 p-3 text-left text-sm hover:bg-ink-700/50 sm:grid-cols-[1fr_auto]">
        <span className="flex flex-col gap-1">
          <span className="font-bold text-ink-50">{t.modes[row.mode_id]?.title ?? row.mode_id} · {t.difficulty[row.difficulty].name}</span>
          <span className="text-xs text-ink-200">
            {variant}
            {row.daily && ` · ${row.daily.kind === "official" ? t.daily.officialLabel : t.daily.practiceLabel} · ${row.daily.date}`}
            {" · "}{when}
          </span>
          <span className="text-xs text-ink-300">
            {t.history.rules(row.rules_version)}{typeof script === "string" && ` · ${script}`} · {t.history.seed(row.seed)}
          </span>
          {row.mode_id !== "survival" && <span className="text-xs text-ink-300">
            {t.history.columns.closed} {row.closed} · {t.history.columns.sla} {row.sla == null ? t.metrics.noSample : `${row.sla.toFixed(1)}%`}
            {" · "}{t.history.columns.csat} {row.csat == null ? t.metrics.noSample : row.csat.toFixed(1)}
          </span>}
        </span>
        <span className="flex flex-wrap items-center gap-2 sm:justify-end">
          <span className={outcome === "victory" ? "text-ok-200" : "text-crit-200"}>
            {outcome === "victory" ? t.result.victory : outcome === "abandoned" ? t.result.abandoned : t.result.defeat}
          </span>
          {typeof shifts === "number" && <span className="text-xs text-ink-200">{t.history.shifts(shifts)}</span>}
          {score != null && <span className="font-num font-bold text-brand-100">{t.time.points(score)}</span>}
          {row.position != null && <span className="iz-chip text-brand-200">{t.history.position(row.position)}</span>}
          <span className="basis-full text-xs font-semibold text-info-200 sm:text-right">{t.history.review} {expanded ? "▴" : "▾"}</span>
        </span>
      </button>
      <div id={id} hidden={!expanded} className="space-y-4 border-t border-ink-700 p-3">
        {expanded && <>
          {row.daily && <p className="text-sm text-ink-100">
            {row.outcome === "victory" ? t.daily.baseWon : t.daily.baseLost} · {row.daily.extra_met ? t.daily.extraMet : t.daily.extraMissed}
          </p>}
          <ResultSummary result={row.result} modeId={row.mode_id} />
        </>}
      </div>
    </li>
  );
}

export function SupportHistoryModal() {
  const tr = useTranslation();
  const t = tr.support;
  const open = useSupportStore((s) => s.historyOpen);
  const close = useSupportStore((s) => s.closeHistory);
  const [rows, setRows] = useState<SupportRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    setRows(null);
    setFailed(false);
    let active = true;
    api.supportRecords().then((records) => {
      if (active) setRows(records);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [open]);
  return (
    <Modal open={open} onClose={close} size="xl" labelledBy="support-history-title" layer="system">
      <ModalHeader id="support-history-title" title={t.history.title} icon={<History className="h-5 w-5 text-info-300" aria-hidden />} onClose={close} closeLabel={tr.common.close} />
      <ModalBody className="px-5 py-4" data-testid="support-history">
        {failed && <p role="alert" className="text-sm text-crit-200">{t.errors.network}</p>}
        {!rows && !failed && <p role="status" className="text-sm text-ink-300">{t.catalog.loading}</p>}
        {rows && rows.length === 0 && <p className="text-sm text-ink-300">{t.history.empty}</p>}
        {rows && rows.length > 0 && (
          <>
            {rows.some((row) => row.position != null) && <p className="mb-3 text-xs text-ink-300">{t.history.groups}</p>}
            <ul className="space-y-2">{rows.map((row) => <HistoryItem key={row.run_id} row={row} />)}</ul>
          </>
        )}
      </ModalBody>
    </Modal>
  );
}

// VOLUNTARY END: needs an explicit confirmation and produces an "abandoned" result
export function SupportAbandonDialog() {
  const tr = useTranslation();
  const t = tr.support;
  const open = useSupportStore((s) => s.abandonOpen);
  const setOpen = useSupportStore((s) => s.setAbandonOpen);
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal open={open} onClose={() => setOpen(false)} role="alertdialog" size="sm" labelledBy="support-abandon-title" layer="system" initialFocusRef={cancelRef}>
      <ModalHeader id="support-abandon-title" title={t.pause.abandon} icon={<Flag className="h-5 w-5 text-crit-300" aria-hidden />} />
      <ModalBody className="px-5 py-4 text-sm text-ink-200">
        {t.pause.abandonBody}
        <OfficialAttemptWarning />
      </ModalBody>
      <ModalFooter>
        <button ref={cancelRef} type="button" className="iz-btn iz-btn-secondary" onClick={() => setOpen(false)}>{tr.flow.cancel}</button>
        <button type="button" className="iz-btn iz-btn-danger" data-testid="abandon-confirm" onClick={async () => {
          setOpen(false);
          useGameStore.getState().closePauseMenu();
          await sendSupportCommand("abandon_run", { confirm: true });
        }}>
          {t.pause.abandonConfirm}
        </button>
      </ModalFooter>
    </Modal>
  );
}
