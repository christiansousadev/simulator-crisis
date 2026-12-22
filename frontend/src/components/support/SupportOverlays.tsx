import { Award, ClipboardList, Flag, History, Home, Play, RotateCcw, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { SupportRecord, SupportState } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { beginSupportShift, launchSupportMode } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { CareerReceiptCard, useCareerReceiptSync } from "./CareerReceipt";
import { HandoffReport, NightBriefing } from "./NightPanels";
import { TimeBriefing, TimeScoreCard } from "./TimePanels";
import { CrisisBriefing, CrisisDebrief } from "./CrisisPanels";
import { SurvivalBriefing, SurvivalResult } from "./SurvivalPanels";
import { ManagementBriefing, ManagementResult } from "./ManagementPanels";
import { IspBriefing, IspResult } from "./IspPanels";
import { DailyResultCard } from "./DailyPanels";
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
        <p className="iz-label">{t.briefing.kicker} · {formatClock(support.clock_minute)}</p>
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
  const t = useTranslation().support;
  const result = support.result!;
  return (
    <div className="space-y-4">
      <TimeScoreCard support={support} />
      <CrisisDebrief support={support} />
      <SurvivalResult support={support} />
      <ManagementResult support={support} />
      <IspResult support={support} />
      <DailyResultCard support={support} />
      <HandoffReport support={support} />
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
        {support.mode_id === "survival" ? <p className="text-xs text-ink-400">{t.survival.indicatorsNote}</p> : <IndicatorsGrid metrics={result.metrics} />}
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
    </div>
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
    await launchSupportMode({
      modeId: support.mode_id,
      difficulty: support.difficulty,
      seed: career ? null : support.seed,
      missionId: career ? support.mission_id : null,
      label: t.catalog.starting,
      replaceRunId: support.run_id,
    });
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
          <RotateCcw className="h-4 w-4" aria-hidden /> {t.result.playAgain}
        </button>
      </ModalFooter>
    </Modal>
  );
}

// HISTORY OF FINISHED SUPPORT GAMES OF THIS PROFILE (statistics and records)
export function SupportHistoryModal() {
  const tr = useTranslation();
  const t = tr.support;
  const open = useSupportStore((s) => s.historyOpen);
  const close = useSupportStore((s) => s.closeHistory);
  const language = useGameStore((s) => s.language);
  const [rows, setRows] = useState<SupportRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    setRows(null);
    setFailed(false);
    api.supportRecords().then(setRows).catch(() => setFailed(true));
  }, [open]);
  return (
    <Modal open={open} onClose={close} size="xl" labelledBy="support-history-title" layer="system">
      <ModalHeader id="support-history-title" title={t.history.title} icon={<History className="h-5 w-5 text-info-300" aria-hidden />} onClose={close} closeLabel={tr.common.close} />
      <ModalBody className="px-5 py-4" data-testid="support-history">
        {failed && <p role="alert" className="text-sm text-crit-200">{t.errors.network}</p>}
        {!rows && !failed && <p role="status" className="text-sm text-ink-300">{t.catalog.loading}</p>}
        {rows && rows.length === 0 && <p className="text-sm text-ink-300">{t.history.empty}</p>}
        {rows && rows.length > 0 && (
          <table className="w-full text-left text-sm">
            <thead className="iz-label">
              <tr>
                <th className="py-1">{t.history.columns.when}</th>
                <th>{t.history.columns.mode}</th>
                <th>{t.history.columns.difficulty}</th>
                <th>{t.history.columns.outcome}</th>
                <th className="text-right">{t.history.columns.closed}</th>
                <th className="text-right">{t.history.columns.sla}</th>
                <th className="text-right">{t.history.columns.csat}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-ink-100">
              {rows.map((r) => (
                <tr key={r.run_id} className="border-t border-ink-700/60">
                  <td className="py-1.5">{r.recorded_at ? new Date(r.recorded_at + (r.recorded_at.endsWith("Z") ? "" : "Z")).toLocaleString(language) : ""}</td>
                  <td>{t.modes[r.mode_id]?.title ?? r.mode_id}</td>
                  <td>{t.difficulty[r.difficulty]?.name ?? r.difficulty}</td>
                  <td className={r.outcome === "victory" ? "text-ok-300" : "text-crit-300"}>{r.outcome === "victory" ? t.result.victory : r.outcome === "abandoned" ? t.result.abandoned : t.result.defeat}</td>
                  <td className="text-right">{r.closed}</td>
                  <td className="text-right">{r.sla === null ? t.metrics.noSample : `${r.sla.toFixed(1)}%`}</td>
                  <td className="text-right">{r.csat === null ? t.metrics.noSample : r.csat.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
      <ModalBody className="px-5 py-4 text-sm text-ink-200">{t.pause.abandonBody}</ModalBody>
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
