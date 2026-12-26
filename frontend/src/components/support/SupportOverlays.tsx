import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { SupportRecord, SupportResult, SupportState } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { beginSupportShift, launchSupportMode, replayOptions } from "../../utils/supportLaunch";
import { playUiConfirmSound } from "../../utils/sound";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import CableNav, { CableOption } from "../menu/CableNav";
import Key from "../menu/Key";
import LockoutTag from "../menu/LockoutTag";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";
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
    <Modal open={open} onClose={() => void beginSupportShift()} size="lg" labelledBy="support-briefing-title" initialFocusRef={beginRef} material="paper" backdropClass="m-beside">
      <ModalHeader id="support-briefing-title" title={copy?.title ?? support.mode_id} />
      <ModalBody className="space-y-4 px-6 pb-5" data-testid="support-briefing">
        <p className="text-ink-300">
          {t.briefing.kicker}, {formatClock(support.clock_minute)}. {t.difficulty[support.difficulty].name}
          {support.daily_kind && `, ${(support.daily_kind === "official" ? t.daily.official : t.daily.practice).toLowerCase()}`}.
        </p>
        <p className="text-xl font-bold leading-snug text-ink-50">{copy?.decision}</p>
        <section>
          <h3 className="iz-label">{t.briefing.goalsTitle(clockAt(support, support.end_tick))}</h3>
          <ul className="m-checks">
            {support.objectives.map((o) => <li key={o.id}>{goalText(o, t)}</li>)}
          </ul>
          <p className="mt-2 text-ink-300">{t.difficultyFacts.staff(staffSummary(support.agents.map((a) => a.tier)))}</p>
        </section>
        <NightBriefing support={support} />
        <TimeBriefing support={support} />
        <CrisisBriefing support={support} />
        <SurvivalBriefing support={support} />
        <ManagementBriefing support={support} />
        <IspBriefing support={support} />
        <details className="m-howto">
          <summary>{t.briefing.howTo}</summary>
          <ol className="list-decimal space-y-1.5 pl-5 pt-2">
            {t.briefing.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </details>
      </ModalBody>
      <ModalFooter className="flex-wrap !px-6">
        <p className="mr-auto max-w-[24rem] text-sm text-ink-300">{t.briefing.tips}</p>
        <Key ref={beginRef} tone="go" size="lg" data-testid="support-begin" onClick={() => { playUiConfirmSound(); void beginSupportShift(); }}>{t.briefing.begin}</Key>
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
        <ul className="m-tally" data-testid="result-objectives">
          {result.objectives.map((o) => (
            <li key={o.id} data-met={o.met}>
              <span>{objectiveText(o, t)}</span>
              <small>{o.met ? t.result.met : t.result.missed}</small>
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
                  {i.incident && <strong className="text-info-200">{i.incident}: </strong>}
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
    <Stage
      open={open}
      onClose={() => dismiss(support.run_id)}
      labelledBy="support-result-title"
      testId="support-result"
      dataOutcome={outcome}
      className="m-result"
      back={{ label: tr.common.close, onClick: () => dismiss(support.run_id) }}
      heading={
        <>
          <h2 id="support-result-title" className="m-verdict" data-tone={outcome === "victory" ? "won" : outcome === "abandoned" ? "flat" : "lost"}>
            {support.mode_id.startsWith("academy_") && outcome !== "abandoned"
              ? (outcome === "victory" ? t.result.lessonPassed : t.result.lessonFailed)
              : outcome === "victory" ? t.result.victory : outcome === "abandoned" ? t.result.abandoned : t.result.defeat}
          </h2>
          <p className="m-subtitle">{t.modes[support.mode_id]?.title ?? support.mode_id}, {t.difficulty[support.difficulty].name}</p>
        </>
      }
      wall={
        <>
          {retryError && <p role="alert" className="m-note !text-[#ffb29c]">{retryError}</p>}
          <CableNav label={t.result.subtitle(t.modes[support.mode_id]?.title ?? support.mode_id, t.difficulty[support.difficulty].name)} className="mt-[clamp(0.5rem,3vh,2rem)]">
            <CableOption primary preselected itemKey="again" disabled={busy} title={t.result.playAgainHint} testId="result-again"
              label={support.variant === "daily_challenge" ? t.daily.startPractice : t.result.playAgain} onClick={() => void again()} />
            {career && <CableOption itemKey="career" testId="result-career" label={tr.career.receipt.openCareer} onClick={() => { dismiss(support.run_id); openCareer(); }} />}
            <CableOption itemKey="history" testId="result-history" label={t.result.history} onClick={openHistory} />
            <CableOption itemKey="menu" testId="result-menu" label={t.result.backToMenu} onClick={() => { dismiss(support.run_id); showTitleScreen(); }} />
          </CableNav>
        </>
      }
      view={<ModeScene modeId="result" view={[-250, -140, 500, 418]} shift={138} outcome={outcome} />}
      sheet={
        <article className="m-paper m-clip m-report">
          <div className="m-report-body">
            {receipt && <div className="mb-5"><CareerReceiptCard receipt={receipt} /></div>}
            <ResultBody support={support} />
          </div>
        </article>
      }
    />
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
    <Modal open={open} onClose={close} size="xl" labelledBy="support-history-title" layer="system" material="paper">
      <ModalHeader id="support-history-title" title={t.history.title} onClose={close} closeLabel={tr.common.close} />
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
    <Modal open={open} onClose={() => setOpen(false)} role="alertdialog" size="md" labelledBy="support-abandon-title" layer="system" initialFocusRef={cancelRef} material="tag">
      <LockoutTag
        bare
        titleId="support-abandon-title"
        title={t.pause.abandon}
        body={t.pause.abandonBody}
        keepRef={cancelRef}
        keep={{ label: tr.flow.cancel, onClick: () => setOpen(false) }}
        go={{ label: t.pause.abandonConfirm, testId: "abandon-confirm", onClick: () => {
          setOpen(false);
          useGameStore.getState().closePauseMenu();
          void sendSupportCommand("abandon_run", { confirm: true });
        } }}
      >
        <OfficialAttemptWarning />
      </LockoutTag>
    </Modal>
  );
}
