import { Check, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { sentence, translateDifficulty } from "../../i18n/dynamicContent";
import { useTranslation } from "../../i18n/useTranslation";
import { useFlowStore } from "../../store/useFlowStore";
import { campaign, campaignLabels, missionCopy } from "../../utils/campaign";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { CareerRecord, DifficultyId, DifficultyPresetInfo, ScenarioCatalogEntry } from "../../types/game";
import { launchScenario } from "../../utils/launchFlow";
import { useConfirmReplacement } from "./useConfirmReplacement";
import CableNav, { CableOption } from "../menu/CableNav";
import { Choice } from "../menu/Controls";
import Key from "../menu/Key";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";
import { menuStrings } from "../../i18n/menuStrings";

const DIFFICULTY_IDS: DifficultyId[] = ["intern", "standard", "chaos"];

// THE CLASSIC CAMPAIGN: the chapters run down the wall in order, the network operations room is the
// view, and the ledge under it carries the mission, its pace and the start key.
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
  const chapterRef = useRef<HTMLButtonElement>(null);
  const difficultyRef = useRef<HTMLDivElement>(null);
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
        // in one step with the list, so the chapters mount once and keep the player's focus
        setLoading(false);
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
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  // A slow catalog can replace the initial sandbox button after it received focus.
  useEffect(() => {
    if (open && !loading && document.activeElement === document.body) chapterRef.current?.focus();
  }, [open, loading]);

  const selectChapter = (id: string, keyboard: boolean, locked = false) => {
    setSelected(id);
    if (keyboard && !locked) difficultyRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  };

  const handleLaunch = async (scenarioId: string | undefined, label: string) => {
    setLaunching(scenarioId ?? "sandbox");
    await launchScenario({ scenarioId, difficulty, label });
    setLaunching(null);
  };

  const m = menuStrings(language);
  const sandboxName = t.scenarios.sandbox;
  const entry = ordered.find((item) => item.scenario_id === selected) ?? null;
  const copy = entry ? missionCopy(entry, language) : null;
  const mission = entry && copy
    ? {
        id: entry.scenario_id as string | undefined,
        name: t.scenarios.names[entry.scenario_id] ?? entry.display_name,
        text: copy.description,
        goals: copy.objectives,
        length: t.flow.durationLabel(entry.duration_ticks, Math.ceil(entry.duration_ticks / 24)),
        locked: entry.unlocked === false ? copy.unlock ?? t.scenarios.locked : null,
        best: entry.best_record ? { sla: entry.best_record.final_sla_percentage, level: entry.best_record.difficulty } : null,
      }
    : {
        id: undefined,
        name: sandboxName,
        text: t.scenarios.sandboxDescription,
        goals: t.flow.sandboxObjectives,
        length: t.flow.durationLabel(720, 30),
        locked: null,
        best: sandboxBest ? { sla: sandboxBest.final_sla_percentage, level: sandboxBest.difficulty ?? "standard" } : null,
      };
  const busy = launching !== null;

  return (
    <Stage
      open={open}
      onClose={closeScenarioSelect}
      initialFocusRef={chapterRef}
      labelledBy="campaign-title"
      layer="system"
      className="m-campaign"
      back={{ label: t.common.close, onClick: closeScenarioSelect }}
      heading={
        <>
          <h2 id="campaign-title" className="m-stage-title">{labels[0]}</h2>
          <p className="m-subtitle">{labels[4]}: {wins}/{ordered.length}</p>
        </>
      }
      wall={
        <div data-testid="campaign-list" aria-busy={loading}>
          {loading && !catalog.length && <p role="status" className="m-note">{t.flow.loading}</p>}
          {!loading && !ordered.length && <p role="alert" className="m-note">{labels[5]}</p>}
          {/* Only the selected chapter is a Tab stop. Arrows can focus and select any chapter. */}
          <CableNav key={loading ? "loading" : "ready"} label={labels[0]} hover={false} className="m-list"
            onCurrent={(key) => { if (key !== "builder") setSelected(key); }}>
            {ordered.map((item, index) => {
              const locked = item.unlocked === false;
              const won = item.best_record?.outcome === "victory";
              return (
                <CableOption key={item.scenario_id} itemKey={item.scenario_id} testId={`chapter-${item.scenario_id}`} preselected={selected === item.scenario_id}
                  innerRef={selected === item.scenario_id ? chapterRef : undefined}
                  tabIndex={selected === item.scenario_id ? 0 : -1}
                  aria-pressed={selected === item.scenario_id} onClick={(event) => selectChapter(item.scenario_id, event.detail === 0, locked)}
                  title={locked ? polish.lockedHint(missionCopy(item, language).unlock ?? t.scenarios.locked) : undefined}
                  data-locked={locked || undefined}
                  label={
                    <span className="m-chapter">
                      {index + 1}. {t.scenarios.names[item.scenario_id] ?? item.display_name}
                      {locked ? <Lock size={16} aria-label={t.scenarios.locked} role="img" />
                        : won ? <Check size={19} strokeWidth={3} className="text-[#6df0b2]" aria-label={polish.completed} role="img" /> : null}
                    </span>
                  }
                  detail={!locked && item === next ? labels[1] : undefined} />
              );
            })}
            <div className="m-gap" />
            <CableOption itemKey="sandbox" testId="chapter-sandbox" label={sandboxName} preselected={selected === "sandbox"}
              innerRef={selected === "sandbox" ? chapterRef : undefined} tabIndex={selected === "sandbox" ? 0 : -1}
              aria-pressed={selected === "sandbox"} onClick={(event) => selectChapter("sandbox", event.detail === 0)} />
            <CableOption itemKey="builder" testId="open-builder" label={t.scenarioBuilder.openBuilder} onClick={openScenarioBuilder} />
          </CableNav>
        </div>
      }
      view={<><ModeScene modeId="classic" level={difficulty} />{mission.locked && <div className="m-dark" />}</>}
      board={
        <div className="m-mission">
          <div key={selected} className="m-swap">
            <h3>{mission.name}</h3>
            <p className="mt-1 leading-snug">{mission.text}</p>
            <ul className="m-tasks mt-2">{mission.goals.map((goal) => <li key={goal}><i aria-hidden="true" /><span>{goal}</span></li>)}</ul>
          </div>
          <div ref={difficultyRef}>
            <p id="difficulty-heading" className="text-[#9cbcb1]">{labels[3]}</p>
            <Choice labelledBy="difficulty-heading" value={difficulty} onPick={(id) => useFlowStore.setState({ difficulty: id })}
              options={DIFFICULTY_IDS.map((id, index) => {
                const cfg = rates.find((item) => item.id === id);
                return { id, label: t.difficulty[id], testId: `difficulty-${id}`, detail: cfg ? `$${cfg.starting_budget / 1000}k` : labels[6 + index] };
              })} />
            <dl className="m-lines">
              <div><dt>{m.length}</dt><dd>{mission.length}</dd></div>
              {rates.length > 0 && <div><dt>{t.difficulty.incidentRateDim}</dt><dd>{rates.find((r) => r.id === difficulty)?.hazard_multiplier.toFixed(1)}×</dd></div>}
              <div><dt>{m.record}</dt><dd>{mission.best ? `SLA ${mission.best.sla.toFixed(2)}% (${sentence(translateDifficulty(mission.best.level, language))})` : m.notPlayed}</dd></div>
            </dl>
            {!entry && <p className="m-bank-note">{labels[2]}</p>}
            {mission.locked && <p id="mission-lock" className="m-lockline"><Lock size={16} aria-hidden="true" />{mission.locked}</p>}
            <div className="m-go">
              <Key tone="go" size="lg" data-testid="launch-mission" disabled={Boolean(mission.locked) || busy} aria-busy={busy || undefined}
                aria-describedby={mission.locked ? "mission-lock" : undefined}
                title={mission.locked ?? (busy ? polish.launchInProgress : undefined)}
                aria-label={mission.locked ? `${t.scenarios.locked}: ${mission.name}` : `${t.scenarios.launch}: ${mission.name}`}
                onClick={() => guard(() => void handleLaunch(mission.id, mission.name))}>
                {busy ? t.flow.launching : t.scenarios.launch}
              </Key>
            </div>
          </div>
        </div>
      }
      sheet={confirmation || undefined}
    />
  );
}
