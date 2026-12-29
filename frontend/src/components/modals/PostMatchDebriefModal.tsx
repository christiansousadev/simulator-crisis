import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import {
  sentence,
  translateDifficulty,
  translateNextChallenge,
  translateObjective,
  translateOperatorRank,
  translateOutcome,
} from "../../i18n/dynamicContent";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { DifficultyId, ScenarioObjective } from "../../types/game";
import { deriveRunPrestige, findPreviousBest, isNewPersonalRecord, rankProgress } from "../../utils/careerProgress";
import { DebriefStageId, planDebrief } from "../../utils/debriefTimeline";
import { gradeForSla } from "../../utils/grading";
import { campaign, campaignLabels } from "../../utils/campaign";
import { launchScenario } from "../../utils/launchFlow";
import {
  playDefeatSting,
  playStampSound,
  playSuccessSound,
  playVictoryFanfare,
} from "../../utils/sound";
import CableNav, { CableOption } from "../menu/CableNav";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";
import { useDebriefData } from "../flow/useDebriefData";
import "../flow/flow.css";
import { scenarioName } from "../../utils/scenarioName";

const METRIC_COUNT = 5;

// number that counts up from zero once its tile is revealed; shows the final value when skipped
function CountUp({ value, active, skipped, format }: { value: number; active: boolean; skipped: boolean; format: (n: number) => string }) {
  const tween = useAnimatedNumber(active ? value : 0, 800);
  return <>{format(skipped ? value : tween)}</>;
}

// THE END OF A CLASSIC GAME: the verdict goes up on the wall, the team stands in the room behind, and
// the briefing sheet comes back filled in. It is written in stages; any key or click finishes it.
export default function PostMatchDebriefModal() {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const status = useGameStore((s) => s.telemetry.status);
  const tick = useGameStore((s) => s.telemetry.tick);
  const finalSla = useGameStore((s) => s.telemetry.sla_percentage);
  const finalBudget = useGameStore((s) => s.telemetry.budget);
  const finalTechDebt = useGameStore((s) => s.telemetry.tech_debt);
  const finalReputation = useGameStore((s) => s.telemetry.reputation);
  const difficulty: DifficultyId = useGameStore((s) => s.telemetry.difficulty) ?? "standard";
  const scenarioId = useGameStore((s) => s.telemetry.active_scenario?.scenario_id ?? null);
  const objectives = useGameStore((s) => s.telemetry.active_scenario?.objectives);
  const recentAudits = useGameStore((s) => s.telemetry.recent_audits);
  const activeCount = useGameStore((s) => s.telemetry.active_incidents.length);
  const unlockedCount = useGameStore((s) => s.telemetry.achievements_unlocked?.length ?? 0);
  const lifetimeFromTelemetry = useGameStore((s) => s.telemetry.prestige_points);
  const runAchievements = useFlowStore((s) => s.runAchievements);
  const openScenarioSelect = useGameStore((s) => s.openScenarioSelect);
  const showTitleScreen = useGameStore((s) => s.showTitleScreen);
  const openHallOfFame = useGameStore((s) => s.openHallOfFame);
  const reduced = useReducedMotion();

  const isVictory = status === "victory";
  const isScenarioDefeat = !isVictory && Boolean(scenarioId);
  const data = useDebriefData(isVictory);
  const [launching, setLaunching] = useState(false);
  const playAgainRef = useRef<HTMLButtonElement>(null);

  const objectiveList: ScenarioObjective[] = objectives ?? [];

  // ---- staged reveal -------------------------------------------------------------------------
  const plan = useMemo(
    () =>
      planDebrief({
        metricCount: METRIC_COUNT,
        objectiveCount: objectiveList.length,
        hasRecord: true,
        hasPrestige: true,
        hasAchievements: true,
        reduced,
      }),
    [objectiveList.length, reduced]
  );
  const [reached, setReached] = useState<Set<DebriefStageId>>(() => (reduced ? new Set(plan.steps.map((s) => s.id)) : new Set()));
  const [skipped, setSkipped] = useState(reduced);
  const done = reached.has("actions");

  useEffect(() => {
    if (plan.totalMs === 0) {
      setReached(new Set(plan.steps.map((s) => s.id)));
      setSkipped(true);
      return;
    }
    // the first stage waits a beat so the backdrop transition has a state to animate from
    const timers = plan.steps.map((step) =>
      setTimeout(() => setReached((prev) => new Set(prev).add(step.id)), Math.max(step.at, 40))
    );
    return () => timers.forEach(clearTimeout);
  }, [plan]);

  // any key or click skips straight to the final state
  const skipAll = () => {
    setSkipped(true);
    setReached(new Set(plan.steps.map((s) => s.id)));
  };
  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      skipAll();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // skipAll only closes over the stable plan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, plan]);

  const has = (id: DebriefStageId) => reached.has(id);

  // sounds: the result sting once, a stamp thud per stamp
  useEffect(() => {
    if (isVictory) playVictoryFanfare();
    else playDefeatSting();
  }, [isVictory]);
  const stampSeen = has("stamp");
  const gradeSeen = has("grade");
  useEffect(() => {
    if (stampSeen && !skipped) playStampSound();
  }, [stampSeen, skipped]);
  useEffect(() => {
    if (gradeSeen && !skipped) playStampSound();
  }, [gradeSeen, skipped]);

  // keyboard users land on "Play again" the moment the buttons appear
  useEffect(() => {
    if (done) playAgainRef.current?.focus({ preventScroll: true });
  }, [done]);

  // ---- derived run facts ----------------------------------------------------------------------
  const daysSurvived = Math.floor(tick / 24);
  const latestRecord = data.records[0];
  const auditResolved = (recentAudits || []).filter((a) => a.event_type === "RUNBOOK_EXECUTED" && a.details?.fully_resolved === true).length;
  const auditTriggered = (recentAudits || []).filter((a) => a.event_type === "INCIDENT_RAISED").length;
  const fallbackTotal = Math.max(auditTriggered, auditResolved + activeCount);
  const resolvedIncidents = latestRecord?.incidents_resolved ?? auditResolved;
  const totalIncidents = latestRecord?.incidents_total ?? fallbackTotal;

  const previousBest = useMemo(() => findPreviousBest(data.records, scenarioId, difficulty), [data.records, scenarioId, difficulty]);
  const isNewRecord = isNewPersonalRecord(finalSla, isVictory, previousBest);
  const recordRevealed = has("record") && !data.loading && isNewRecord;
  useEffect(() => {
    if (recordRevealed && !skipped) playSuccessSound();
  }, [recordRevealed, skipped]);
  const slaDelta = previousBest ? finalSla - previousBest.final_sla_percentage : null;
  const grade = gradeForSla(finalSla);
  const runPrestige = deriveRunPrestige(latestRecord, data.summary, isVictory);

  const scenarioTitle = scenarioName(
    t,
    scenarioId,
    data.scenarios.find((s) => s.scenario_id === scenarioId)?.display_name
  );
  const nextMission = isVictory && scenarioId !== "custom" ? campaign(data.scenarios).next : undefined;
  const recommended = data.summary?.recommended_challenge;

  const newAchievementNames = runAchievements.map((id) => data.achievements.find((a) => a.id === id)?.name ?? id);
  const totalAchievements = data.achievements.length;

  // ---- actions -------------------------------------------------------------------------------
  const handleLaunch = async (targetScenario: string | null, targetDifficulty: DifficultyId) => {
    setLaunching(true);
    const label = scenarioName(t, targetScenario);
    await launchScenario({ scenarioId: targetScenario, difficulty: targetDifficulty, label });
    setLaunching(false);
  };

  const title = isVictory ? t.debrief.titleVictory : isScenarioDefeat ? t.debrief.titleDefeat : t.debrief.titleLiquidation;
  const count = (value: number, format: (n: number) => string) => <CountUp value={value} active={has("metrics")} skipped={skipped} format={format} />;
  const whole = (n: number) => String(Math.round(n));
  const facts: Array<[string, JSX.Element, boolean?]> = [
    [t.debrief.survivalDuration, <>{count(tick, (n) => t.flow.ticksUnit(Math.round(n)))} ({daysSurvived}d)</>],
    [t.debrief.finalSla, count(finalSla, (n) => `${n.toFixed(2)}%`), finalSla < 99],
    [t.debrief.remainingBudget, count(Math.max(0, finalBudget), (n) => `$${Math.round(n).toLocaleString(language)}`), finalBudget <= 0],
    [t.debrief.incidentsResolved, <>{count(resolvedIncidents, whole)} / {totalIncidents}</>],
    [t.debrief.techDebt, count(finalTechDebt, whole)],
    [t.debrief.reputation, count(finalReputation, whole)],
  ];
  const rpAfter = runPrestige ? rankProgress(runPrestige.after) : null;
  const signed = (n: number, digits: number, unit: string) => `${n > 0 ? "+" : ""}${n.toFixed(digits)}${unit}`;
  const nextIsNew = nextMission && nextMission.scenario_id !== scenarioId;
  const advice = recommended ? translateNextChallenge(recommended, language) : null;

  return (
    <Stage
      open
      onClose={done ? showTitleScreen : skipAll}
      title={title}
      layer="system"
      className="m-result m-debrief"
      dataOutcome={isVictory ? "victory" : "defeat"}
      heading={
        <>
          <p role="status" className="sr-only">{`${title}. ${scenarioTitle}. SLA ${finalSla.toFixed(2)}%. ${t.debrief.auditGrade} ${grade}.`}</p>
          <h1 className="m-verdict" data-tone={isVictory ? "won" : "lost"}>{title}</h1>
          <p className="m-subtitle">{scenarioTitle}, {sentence(translateDifficulty(difficulty, language))}</p>
          <p className="m-subtitle !mt-2">{isVictory ? t.debrief.subtitleVictory : isScenarioDefeat ? t.debrief.subtitleDefeat : t.debrief.subtitleLiquidation}</p>
        </>
      }
      wall={done ? (
        <CableNav label={title} className="mt-[clamp(0.5rem,3vh,2rem)]">
          <CableOption primary preselected itemKey="again" testId="play-again" innerRef={playAgainRef} disabled={launching} label={t.debrief.playAgain}
            onClick={() => void handleLaunch(scenarioId, difficulty)} />
          {nextIsNew ? (
            <CableOption itemKey="next" disabled={launching} label={campaignLabels[language][1]} detail={scenarioName(t, nextMission.scenario_id)}
              onClick={() => void handleLaunch(nextMission.scenario_id, difficulty)} />
          ) : recommended && advice && (
            <CableOption itemKey="challenge" disabled={launching} label={t.debrief.acceptChallenge} detail={advice.title}
              onClick={() => void handleLaunch(recommended.scenario_id, recommended.difficulty)} />
          )}
          <CableOption itemKey="other" label={t.debrief.selectAnotherScenario} onClick={openScenarioSelect} />
          <CableOption itemKey="records" label={t.debrief.viewCareerRecord} onClick={openHallOfFame} />
          <CableOption itemKey="menu" testId="debrief-menu" label={t.support.result.backToMenu} onClick={showTitleScreen} />
        </CableNav>
      ) : <p className="m-note" aria-hidden="true">{t.flow.skipHint}</p>}
      view={<ModeScene modeId="result" view={[-250, -140, 500, 418]} shift={138} outcome={isVictory ? "victory" : "defeat"} />}
      sheet={
        <article className="m-paper m-clip m-report" onPointerDown={() => !done && skipAll()}>
          <div className="m-report-body">
            {has("grade") && <div className="m-grade" data-grade={grade}><b>{grade}</b><span>{t.debrief.auditGrade}</span></div>}
            <section>
              <h3>{t.debrief.runSummary}</h3>
              <dl className="m-figures">
                {facts.map(([label, value, bad]) => <div key={label} data-bad={bad || undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            </section>
            {objectiveList.length > 0 && has("objectives") && (
              <section>
                <h3>{t.debrief.scenarioObjectives}</h3>
                <ul className="m-tally">
                  {objectiveList.map((o, i) => <li key={o.id} data-met={o.done} style={{ animationDelay: `${i * 90}ms` }}><span>{translateObjective(o.id, o.description, language)}</span></li>)}
                </ul>
              </section>
            )}
            {has("record") && (
              <section aria-busy={data.loading}>
                <h3>{t.debrief.comparisonHeader}{isNewRecord && !data.loading && <em className="m-stamp">{t.flow.newRecord}</em>}</h3>
                {data.loading ? <p>{t.flow.comparisonLoading}</p> : previousBest ? (
                  <table className="m-versus">
                    <tbody>
                      <tr><th scope="row">{t.debrief.slaVsPriorBest}</th><td>{finalSla.toFixed(2)}%</td><td>{previousBest.final_sla_percentage.toFixed(2)}%</td>
                        <td data-up={(slaDelta ?? 0) >= 0}>{slaDelta !== null && Math.abs(slaDelta) >= 0.005 ? signed(slaDelta, 2, "%") : "="}</td></tr>
                      <tr><th scope="row">{t.debrief.survivalVsPriorBest}</th><td>{daysSurvived}d</td><td>{previousBest.days_survived}d</td>
                        <td data-up={daysSurvived >= previousBest.days_survived}>{daysSurvived !== previousBest.days_survived ? signed(daysSurvived - previousBest.days_survived, 0, "d") : "="}</td></tr>
                      <tr><th scope="row">{t.debrief.priorOutcome}</th><td>{sentence(translateOutcome(isVictory ? "victory" : isScenarioDefeat ? "scenario_defeat" : "bankrupted", language))}</td><td>{sentence(translateOutcome(previousBest.outcome, language))}</td><td /></tr>
                    </tbody>
                  </table>
                ) : <p>{t.debrief.firstRunRecord}</p>}
              </section>
            )}
            {has("prestige") && !data.loading && (
              <section>
                <h3>{t.debrief.careerProgression}{data.summary && <span>{translateOperatorRank(data.summary.operator_rank_key, data.summary.operator_rank, language)}</span>}</h3>
                {runPrestige && rpAfter ? (
                  <>
                    <p className="flex justify-between gap-4"><strong><CountUp value={runPrestige.earned} active skipped={skipped} format={(n) => t.flow.prestigeEarnedRun(Math.round(n))} /></strong>
                      <span>{runPrestige.after}{rpAfter.next !== null ? ` / ${rpAfter.next}` : ""}</span></p>
                    <div role="progressbar" aria-label={t.debrief.careerProgression} aria-valuemin={0} aria-valuemax={rpAfter.next ?? runPrestige.after} aria-valuenow={runPrestige.after} className="m-bar">
                      <i style={{ transform: `scaleX(${rpAfter.fraction})` }} />
                    </div>
                    <p>{rpAfter.next === null ? t.flow.topRankReached : t.flow.nextRankAt(rpAfter.next)}</p>
                  </>
                ) : <p>{t.flow.prestigeUnavailable}</p>}
                <p>{t.debrief.totalRunsLabel} {data.summary?.total_runs ?? 1}, {t.debrief.victoriesLabel.toLowerCase()} {data.summary?.victories ?? (isVictory ? 1 : 0)}, {t.debrief.lifetimePrestigeLabel.toLowerCase()} {data.summary?.lifetime_prestige ?? lifetimeFromTelemetry}</p>
              </section>
            )}
            {has("achievements") && (
              <section>
                <h3>{t.flow.newAchievementsHeader}{totalAchievements > 0 && <span>{t.flow.achievementsProgress(unlockedCount, totalAchievements)}</span>}</h3>
                {newAchievementNames.length > 0 ? <ul className="m-tally">{newAchievementNames.map((name) => <li key={name} data-met="true">{name}</li>)}</ul> : <p>{t.flow.noNewAchievements}</p>}
              </section>
            )}
            {done && advice && recommended && (
              <section>
                <h3>{t.debrief.nextChallengeHeader}<span>{sentence(translateDifficulty(recommended.difficulty, language))}</span></h3>
                <p><strong>{advice.title}.</strong> {advice.description}</p>
                {recommended.target_achievement_name && <p>{t.debrief.targetGoal(recommended.target_achievement_name)}</p>}
              </section>
            )}
          </div>
        </article>
      }
    />
  );
}
