import {
  AlertTriangle,
  Beaker,
  CheckCircle2,
  Flame,
  Globe2,
  Lock,
  LucideIcon,
  Shield,
  ShieldAlert,
  Target,
  Zap,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { useFlowStore } from "../../store/useFlowStore";
import { campaign, campaignLabels, missionCopy } from "../../utils/campaign";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { CareerRecord, DifficultyId, DifficultyPresetInfo, ScenarioCatalogEntry } from "../../types/game";
import { launchScenario } from "../../utils/launchFlow";
import { useConfirmReplacement } from "./useConfirmReplacement";
import { playUiConfirmSound, playUiHoverSound } from "../../utils/sound";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import Spinner from "../common/Spinner";

const DIFFICULTY_IDS: DifficultyId[] = ["intern", "standard", "chaos"];

const SCENARIO_ICONS: Partial<Record<string, LucideIcon>> = {
  black_friday_rush: Zap,
  ransomware_infiltration: ShieldAlert,
  chaos_engineering_drill: AlertTriangle,
};

export default function ScenarioSelectModal() {
  const t = useTranslation();
  const open = useGameStore((s) => s.scenarioSelectOpen);
  const closeScenarioSelect = useGameStore((s) => s.closeScenarioSelect);
  const openScenarioBuilder = useGameStore((s) => s.openScenarioBuilder);
  const { guard, confirmation } = useConfirmReplacement();

  const [catalog, setCatalog] = useState<ScenarioCatalogEntry[]>([]);
  const [sandboxBest, setSandboxBest] = useState<CareerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState<string | null>(null);
  const difficulty = useFlowStore((s) => s.difficulty);
  const [rates, setRates] = useState<DifficultyPresetInfo[]>([]);
  const [selected, setSelected] = useState("sandbox");
  const language = useGameStore((s) => s.language);
  const labels = campaignLabels[language];
  const { ordered, next, wins } = campaign(catalog);
  const polish = screenPolishStrings(language);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void api.getDifficultyPresets().then((items) => { if (!cancelled) setRates(items); }).catch(() => {});

    Promise.all([api.getScenarioCatalog().catch(() => []), api.getCareerRecords("recorded_at", "sandbox").catch(() => [])])
      .then(([entries, sandboxRecords]) => {
        if (cancelled) return;
        setCatalog(entries);
        setSelected(campaign(entries).next?.scenario_id ?? "sandbox");
        if (sandboxRecords && sandboxRecords.length > 0) {
          const best = sandboxRecords.reduce((prev, curr) => {
            if (curr.outcome === "victory" && prev.outcome !== "victory") return curr;
            if (curr.outcome !== "victory" && prev.outcome === "victory") return prev;
            return curr.final_sla_percentage > prev.final_sla_percentage ? curr : prev;
          }, sandboxRecords[0]);
          setSandboxBest(best);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleLaunch = async (scenarioId: string | undefined, label: string) => {
    setLaunching(scenarioId ?? "sandbox");
    await launchScenario({ scenarioId, difficulty, label });
    setLaunching(null);
  };

  const sandboxName = t.scenarios.sandbox;

  return (
    <Modal open={open} onClose={closeScenarioSelect} title={t.scenarios.selectModeTitle} size="xl" layer="system">
      <ModalHeader
        title={t.scenarios.selectModeTitle}
        onClose={closeScenarioSelect}
        closeLabel={t.common.close}
        icon={<span className="iz-icon-tile text-brand-400"><Shield className="w-4 h-4" aria-hidden="true" /></span>}
      />

      <ModalBody className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 id="difficulty-heading" className="iz-label !text-ink-200">{labels[3]}</h3>
          <span className="text-xs text-ink-400">{t.difficulty.budgetDim} · {t.difficulty.incidentRateDim}</span>
        </div>
        <div role="radiogroup" aria-labelledby="difficulty-heading" className="grid grid-cols-3 gap-2.5 mb-4">
          {DIFFICULTY_IDS.map((id, index) => {
            const cfg = rates.find((item) => item.id === id);
            return <button key={id} type="button" role="radio" data-testid={`difficulty-${id}`} aria-checked={difficulty === id}
              onMouseEnter={playUiHoverSound}
              onClick={() => { playUiConfirmSound(); useFlowStore.setState({ difficulty: id }); }}
              className={`level level-${id}`}>
              <span className="flex items-center justify-between gap-1 flex-wrap text-sm font-bold">
                {t.difficulty[id]}
                <span className="flex gap-1">{[0, 1, 2].map((i) => <Flame key={i} size={15} className={i <= index ? "" : "opacity-20"} fill="currentColor" />)}</span>
              </span>
              <span className="block mt-1.5 text-ink-300 text-xs font-semibold tabular-nums">
                {cfg ? `$${cfg.starting_budget / 1000}k · ${cfg.hazard_multiplier.toFixed(1)}×` : labels[6 + index]}
              </span>
            </button>;
          })}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
          <div className="space-y-1.5" data-testid="campaign-list">
            <div className="flex items-center justify-between py-1">
              <span className="iz-label !text-ink-200">{labels[0]}</span>
              <span className="iz-chip text-brand-300 tabular-nums">{labels[4]} {wins} / {ordered.length}</span>
            </div>
            {ordered.map((entry, index) => {
              const locked = entry.unlocked === false;
              const lockReason = locked ? polish.lockedHint(missionCopy(entry, language).unlock ?? t.scenarios.locked) : undefined;
              return <button type="button" key={entry.scenario_id} onClick={() => setSelected(entry.scenario_id)}
                aria-pressed={selected === entry.scenario_id} className="chapter" data-testid={`chapter-${entry.scenario_id}`}
                title={lockReason}>
                <span className="chapter-num" aria-hidden={locked || undefined}>{index + 1}</span>
                <span className="min-w-0 flex-1 break-words">{t.scenarios.names[entry.scenario_id] ?? entry.display_name}</span>
                {locked ? <Lock size={14} className="shrink-0 text-warn-300" aria-label={t.scenarios.locked} /> : entry.best_record?.outcome === "victory" ?
                  <CheckCircle2 size={15} className="shrink-0 text-ok-300" aria-label={polish.completed} /> : entry === next ? <Target size={15} className="shrink-0 text-brand-300" aria-label={labels[1]} /> : null}
              </button>;
            })}
            {!loading && !ordered.length && <p role="alert" className="text-sm text-warn-300">{labels[5]}</p>}
            <button className="chapter" type="button" aria-pressed={selected === "sandbox"} onClick={() => setSelected("sandbox")} data-testid="chapter-sandbox">
              <span className="chapter-num !text-ok-300"><Globe2 size={14} aria-hidden="true" /></span>{sandboxName}
            </button>
          </div>
          {selected === "sandbox" && <ScenarioCard
            name={sandboxName}
            description={t.scenarios.sandboxDescription}
            durationLabel={t.flow.durationLabel(720, 30)}
            objectives={t.flow.sandboxObjectives}
            specialConditions={[labels[2]]}
            icon={Globe2}
            unlocked
            unlockRequirement={null}
            bestRecord={
              sandboxBest
                ? {
                    sla: sandboxBest.final_sla_percentage,
                    outcome: sandboxBest.outcome,
                    difficulty: (sandboxBest.difficulty ?? "standard").toUpperCase(),
                  }
                : null
            }
            launching={launching === "sandbox"}
            busy={launching !== null}
            onLaunch={() => guard(() => void handleLaunch(undefined, sandboxName))}
          />}

          {ordered.filter((entry) => entry.scenario_id === selected).map((entry) => {
            const name = t.scenarios.names[entry.scenario_id] ?? entry.display_name;
            const { description, objectives, unlock } = missionCopy(entry, language);
            return (
              <ScenarioCard
                key={entry.scenario_id}
                name={name}
                description={description}
                durationLabel={t.flow.durationLabel(entry.duration_ticks, Math.ceil(entry.duration_ticks / 24))}
                objectives={objectives}
                specialConditions={[]}
                icon={SCENARIO_ICONS[entry.scenario_id] ?? Zap}
                unlocked={entry.unlocked !== false}
                unlockRequirement={unlock}
                bestRecord={
                  entry.best_record
                    ? {
                        sla: entry.best_record.final_sla_percentage,
                        outcome: entry.best_record.outcome,
                        difficulty: entry.best_record.difficulty.toUpperCase(),
                      }
                    : null
                }
                launching={launching === entry.scenario_id}
                busy={launching !== null}
                onLaunch={() => guard(() => void handleLaunch(entry.scenario_id, name))}
              />
            );
          })}

          {loading && catalog.length === 0 && (
            <>
              <div aria-hidden="true" className="h-56 iz-skeleton" />
              <div className="col-span-full flex justify-center">
                <Spinner label={t.flow.loading} />
              </div>
            </>
          )}
        </div>
      </ModalBody>

      <ModalFooter className="justify-between">
        <button
          type="button"
          data-testid="open-builder"
          onClick={openScenarioBuilder}
          className="iz-btn iz-btn-ghost border-dashed !border-ink-600/70"
        >
          <Beaker className="w-3.5 h-3.5" aria-hidden="true" />
          {t.scenarioBuilder.openBuilder}
        </button>

        <span className="text-[11px] text-ink-400">
          {t.flow.activeDifficulty}: <strong className="text-ink-300 font-bold uppercase">{t.difficulty[difficulty]}</strong>
        </span>
      </ModalFooter>
      {confirmation}
    </Modal>
  );
}

interface ScenarioCardProps {
  name: string;
  description: string;
  durationLabel: string;
  objectives: string[];
  specialConditions: string[];
  icon: LucideIcon;
  unlocked: boolean;
  unlockRequirement: string | null;
  bestRecord: { sla: number; outcome: string; difficulty: string } | null;
  launching: boolean;
  // any launch in flight: every card's button waits
  busy: boolean;
  onLaunch: () => void;
}

function ScenarioCard({
  name,
  description,
  durationLabel,
  objectives,
  specialConditions,
  icon: Icon,
  unlocked,
  unlockRequirement,
  bestRecord,
  launching,
  busy,
  onLaunch,
}: ScenarioCardProps) {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const polish = screenPolishStrings(language);
  const reasonId = useId();
  const reason = !unlocked ? unlockRequirement ?? t.scenarios.locked : busy && !launching ? polish.launchInProgress : null;
  return (
    <div
      className={`mission-detail animate-item-in rounded-[14px] border p-5 flex flex-col gap-3.5 transition-colors duration-base ${
        unlocked ? "border-ink-600/60" : "border-ink-700/60 opacity-80"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`iz-icon-tile iz-icon-tile-lg ${unlocked ? "text-brand-400" : "text-ink-400"}`}>
            <Icon className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="iz-title text-lg leading-tight break-words">{name}</h3>
            <span className="text-[11px] font-semibold text-ink-400 tabular-nums">{durationLabel}</span>
          </div>
        </div>

        {!unlocked ? (
          <span className="shrink-0 px-2 py-0.5 rounded-full text-micro font-bold border border-warn-500/30 bg-warn-950/30 text-warn-300 flex items-center gap-1">
            <Lock className="w-3 h-3" aria-hidden="true" />
            {t.scenarios.locked}
          </span>
        ) : bestRecord ? (
          <span
            className={`shrink-0 px-2 py-0.5 rounded-full text-micro font-num font-bold border ${
              bestRecord.outcome === "victory"
                ? "border-ok-500/30 bg-ok-950/30 text-ok-300"
                : "border-ink-700 bg-ink-800 text-ink-300"
            }`}
          >
            {t.flow.bestLabel(bestRecord.sla, bestRecord.difficulty)}
          </span>
        ) : null}
      </div>

      <p className="text-xs text-ink-300 leading-relaxed">{description}</p>

      {objectives.length > 0 && (
        <div className="iz-well p-3 flex flex-col gap-1.5">
          <span className="iz-label flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-info-400" aria-hidden="true" />
            {t.scenarios.objectives}
          </span>
          <ul className="flex flex-col gap-1 text-xs text-ink-200">
            {objectives.map((obj) => (
              <li key={obj} className="flex items-start gap-1.5">
                <span aria-hidden="true" className="w-1 h-1 mt-1.5 rounded-full bg-info-400 shrink-0" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {specialConditions.length > 0 && (
        <div className="iz-well p-3 flex flex-col gap-1.5">
          <span className="iz-label !text-warn-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3 h-3 text-warn-400" aria-hidden="true" />
            {t.scenarios.specialConditions}
          </span>
          <ul className="flex flex-col gap-1 text-[11px] text-ink-300">
            {specialConditions.map((cond) => (
              <li key={cond} className="flex items-start gap-1.5">
                <span aria-hidden="true" className="w-1 h-1 mt-1.5 rounded-full bg-warn-400 shrink-0" />
                <span>{cond}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!unlocked && unlockRequirement && (
        <div id={reasonId} className="text-caption font-semibold text-warn-300 border border-warn-500/25 bg-warn-950/25 p-2 rounded-lg flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{unlockRequirement}</span>
        </div>
      )}

      <button data-testid="launch-mission"
        type="button"
        onClick={onLaunch}
        onMouseEnter={playUiHoverSound}
        disabled={!unlocked || busy}
        aria-busy={launching || undefined}
        aria-describedby={!unlocked && unlockRequirement ? reasonId : undefined}
        title={reason ?? undefined}
        aria-label={unlocked ? `${t.scenarios.launch}: ${name}` : `${t.scenarios.locked}: ${name}`}
        className={`iz-btn mt-auto !py-2.5 !text-sm ${unlocked ? "iz-btn-primary" : "iz-btn-secondary"}`}
      >
        {launching && <Spinner size="sm" />}
        {unlocked ? (launching ? t.flow.launching : t.scenarios.launch) : (
          <>
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            {t.scenarios.locked}
          </>
        )}
      </button>
    </div>
  );
}
