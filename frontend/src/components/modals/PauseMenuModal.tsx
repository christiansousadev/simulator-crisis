import SaveMenu from "./SaveMenu";
import { useEffect, useRef, useState } from "react";
import { menuStrings } from "../../i18n/menuStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import { launchScenario } from "../../utils/launchFlow";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import { scenarioName } from "../../utils/scenarioName";
import { playUiBackSound } from "../../utils/sound";
import { launchSupportMode, replayOptions } from "../../utils/supportLaunch";
import CableNav, { CableOption } from "../menu/CableNav";
import LockoutTag from "../menu/LockoutTag";
import Stage from "../menu/Stage";
import { formatClock, formatRatio } from "../support/supportFormat";

// PAUSE. The reception wall slides in from the left and the shift stays in sight, frozen, at its
// right. Opening it holds the simulation (see useSimulationHolds); closing it, by any route, puts the
// run state back exactly as it was.
export default function PauseMenuModal() {
  const t = useTranslation();
  const m = menuStrings(useGameStore((s) => s.language));
  const open = useGameStore((s) => s.pauseMenuOpen);
  const closePauseMenu = useGameStore((s) => s.closePauseMenu);
  const showTitleScreen = useGameStore((s) => s.showTitleScreen);
  const openSettings = useGameStore((s) => s.openSettings);
  const openAcademy = useGameStore((s) => s.openAcademy);
  const tick = useGameStore((s) => s.telemetry.tick);
  const sla = useGameStore((s) => s.telemetry.sla_percentage);
  const budget = useGameStore((s) => s.telemetry.budget);
  const activeIncidents = useGameStore((s) => s.telemetry.active_incidents.length);
  const scenarioId = useGameStore((s) => s.telemetry.active_scenario?.scenario_id ?? null);
  // support games keep their own clock, indicators and restart path (B01/B05)
  const support = useGameStore((s) => s.telemetry.support ?? null);
  const openCatalog = useSupportStore((s) => s.openCatalog);
  const openCareer = useSupportStore((s) => s.openCareer);
  const setAbandonOpen = useSupportStore((s) => s.setAbandonOpen);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);

  // a half-answered "restart?" must not greet the player on the next pause
  useEffect(() => {
    setConfirmRestart(false);
    setRestartError(null);
  }, [open, support?.run_id]);

  const handleResume = () => {
    playUiBackSound();
    closePauseMenu();
  };
  // the tag had the focus: give it back to the option that raised it, never to <body>
  const keepPlaying = () => {
    setConfirmRestart(false);
    restartRef.current?.focus({ preventScroll: true });
  };

  const handleRestart = async () => {
    const s = useGameStore.getState();
    if (s.telemetry.support) {
      const run = s.telemetry.support;
      if (restarting || run.variant === "daily_challenge") return;
      setRestarting(true);
      setRestartError(null);
      const result = await launchSupportMode(replayOptions(run, t.support.catalog.starting));
      setRestarting(false);
      if (result.kind !== "started") {
        setRestartError(result.kind === "failed" ? result.message : t.support.errors.stale_revision);
        setConfirmRestart(false);
      }
      return;
    }
    const id = s.telemetry.active_scenario?.scenario_id ?? null;
    void launchScenario({ scenarioId: id, difficulty: s.telemetry.difficulty ?? "standard", label: scenarioName(t, id), skipBriefing: true });
  };

  const name = support ? t.support.modes[support.mode_id]?.title ?? support.mode_id : scenarioName(t, scenarioId);
  const clock = support ? formatClock(support.clock_minute) : `${t.common.day} ${getDayNumber(tick)}, ${getHourOfDay(tick).toString().padStart(2, "0")}:00`;
  const facts: Array<[string, string, boolean?]> = support
    ? [
        [t.support.metrics.sla, support.metrics.sla.value === null ? t.support.metrics.noSample : `${formatRatio(support.metrics.sla, t.support)}%`],
        [t.support.metrics.csat, formatRatio(support.metrics.csat, t.support)],
        [t.support.metrics.backlog, String(support.metrics.backlog.open)],
      ]
    : [
        ["SLA", `${sla.toFixed(2)}%`, sla < 99],
        [t.flow.runway, `$${Math.round(budget).toLocaleString()}`],
        [t.flow.incidents, t.flow.openCount(activeIncidents), activeIncidents > 0],
      ];

  return (
    <Stage
      open={open}
      onClose={confirmRestart ? keepPlaying : handleResume}
      labelledBy="pause-title"
      initialFocusRef={resumeRef}
      through
      testId="pause-menu"
      heading={
        <>
          <h2 id="pause-title" className="m-stage-title">{t.flow.pauseTitle}</h2>
          <p className="m-subtitle">{name}, {clock}</p>
          <dl className="m-dials" data-testid={support ? "pause-support-stats" : undefined}>
            {facts.map(([label, value, bad]) => <div key={label} data-bad={bad || undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </>
      }
      wall={
        <>
          {restartError && <p role="alert" className="m-note !text-[#ffb29c]">{restartError}</p>}
          <CableNav label={t.flow.pauseTitle} className="m-pause-nav">
            <CableOption primary preselected silent itemKey="resume" innerRef={resumeRef} label={t.flow.resume} onClick={handleResume} />
            <SaveMenu />
            {support?.variant !== "daily_challenge" && (
              <CableOption itemKey="restart" innerRef={restartRef} label={support ? t.support.pause.restartMode : t.flow.restart} onClick={() => setConfirmRestart(true)} />
            )}
            {/* B05: "new game" always goes through the game catalog */}
            <CableOption itemKey="change" label={t.flow.changeMission} onClick={() => { closePauseMenu(); openCatalog(); }} />
            {support && support.phase !== "finished" && (
              <CableOption itemKey="abandon" label={t.support.pause.abandon} onClick={() => setAbandonOpen(true)} />
            )}
            <div className="m-gap" />
            <CableOption minor itemKey="career" label={t.career.menu} onClick={() => { closePauseMenu(); openCareer(); }} />
            <CableOption minor itemKey="settings" label={t.flow.audioDisplayPrefs} onClick={openSettings} />
            <CableOption minor itemKey="guide" label={t.flow.cheatSheet} onClick={() => { closePauseMenu(); openAcademy(); }} />
            <CableOption minor itemKey="exit" label={t.flow.exitToTitle} onClick={() => { closePauseMenu(); showTitleScreen(); }} />
          </CableNav>
        </>
      }
      foot={<span>{t.flow.pauseHint}</span>}
      sheet={confirmRestart ? (
        <LockoutTag
          titleId="pause-restart-title"
          title={t.flow.restartPrompt}
          body={m.restartBody}
          keep={{ label: t.flow.cancel, onClick: keepPlaying }}
          go={{ label: t.flow.confirm, onClick: () => void handleRestart(), disabled: restarting }}
        />
      ) : undefined}
    />
  );
}
