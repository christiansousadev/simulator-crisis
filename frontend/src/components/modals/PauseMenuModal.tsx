import SaveMenu from "./SaveMenu";
import { AlertTriangle, Building2, Compass, DollarSign, Flag, GraduationCap, HelpCircle, Home, Play, RotateCcw, Settings, Shield } from "lucide-react";
import { useSupportStore } from "../../store/useSupportStore";
import { formatClock, formatRatio } from "../support/supportFormat";
import { launchSupportMode, replayOptions } from "../../utils/supportLaunch";
import { KeyboardEvent, ReactNode, RefObject, useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { launchScenario } from "../../utils/launchFlow";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import { playUiBackSound, playUiConfirmSound, playUiHoverSound } from "../../utils/sound";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { handleMenuKeys } from "../flow/menuNav";
import { scenarioName } from "../../utils/scenarioName";

interface RowProps {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  tone?: "default" | "quiet";
  buttonRef?: RefObject<HTMLButtonElement>;
}

function MenuRow({ icon, label, onClick, tone = "default", buttonRef }: RowProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      data-menu-item
      onMouseEnter={playUiHoverSound}
      onClick={onClick}
      className={`group w-full flex items-center gap-3 px-3 py-2 rounded-[14px] text-[13px] font-extrabold text-left transition-[filter,transform] duration-fast hover:brightness-110 ${
        tone === "quiet" ? "iz-btn-ghost border border-transparent !text-ink-400 hover:!text-ink-100" : "menu-choice"
      }`}
    >
      <span className="menu-icon transition-transform duration-base group-hover:scale-110">{icon}</span>
      {label}
    </button>
  );
}

// PAUSE MENU. Opening it holds the simulation (see useSimulationHolds); closing it, by any route,
// puts the run state back exactly as it was.
export default function PauseMenuModal() {
  const t = useTranslation();
  const open = useGameStore((s) => s.pauseMenuOpen);
  const closePauseMenu = useGameStore((s) => s.closePauseMenu);
  const showTitleScreen = useGameStore((s) => s.showTitleScreen);
  const openSettings = useGameStore((s) => s.openSettings);
  const openAcademy = useGameStore((s) => s.openAcademy);
  const tick = useGameStore((s) => s.telemetry.tick);
  const sla = useGameStore((s) => s.telemetry.sla_percentage);
  const budget = useGameStore((s) => s.telemetry.budget);
  const activeIncidents = useGameStore((s) => s.telemetry.active_incidents.length);
  // support games keep their own clock, indicators and restart path (B01/B05)
  const support = useGameStore((s) => s.telemetry.support ?? null);
  const openCatalog = useSupportStore((s) => s.openCatalog);
  const openCareer = useSupportStore((s) => s.openCareer);
  const setAbandonOpen = useSupportStore((s) => s.setAbandonOpen);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  // the restart row is swapped for the confirm strip and back: keep keyboard focus on the swap
  // instead of letting it fall to <body> (which would also break the dialog's focus trap)
  const refocusRestart = useRef(false);
  useEffect(() => {
    if (!confirmRestart && refocusRestart.current) {
      refocusRestart.current = false;
      restartRef.current?.focus({ preventScroll: true });
    }
  }, [confirmRestart]);

  // a half-answered "restart?" must not greet the player on the next pause
  useEffect(() => {
    setConfirmRestart(false);
    setRestartError(null);
  }, [open, support?.run_id]);

  const handleResume = () => {
    playUiBackSound();
    closePauseMenu();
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
      if (result.kind !== "started") setRestartError(result.kind === "failed" ? result.message : t.support.errors.stale_revision);
      return;
    }
    const scenarioId = s.telemetry.active_scenario?.scenario_id ?? null;
    const label = scenarioName(t, scenarioId);
    void launchScenario({ scenarioId, difficulty: s.telemetry.difficulty ?? "standard", label, skipBriefing: true });
  };

  const handleQuitToMenu = () => {
    playUiConfirmSound();
    closePauseMenu();
    showTitleScreen();
  };

  const onListKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (handleMenuKeys(e, listRef.current)) playUiHoverSound();
  };

  const dayStr = `${t.common.day} ${getDayNumber(tick)} · ${getHourOfDay(tick).toString().padStart(2, "0")}:00`;
  const slaTone = sla >= 99.9 ? "text-ok-400" : sla >= 99.0 ? "text-warn-400" : "text-crit-400 font-black";

  return (
    <Modal open={open} onClose={handleResume} title={t.flow.pauseTitle} size="md" initialFocusRef={resumeRef}>
      <ModalHeader
        title={t.flow.pauseTitle}
        onClose={handleResume}
        closeLabel={t.flow.resume}
        icon={
          <div className="hud-emblem grid h-9 w-9 place-items-center rounded-[11px] text-ink-950">
            <Building2 className="w-5 h-5" strokeWidth={2.25} aria-hidden="true" />
          </div>
        }
      >
        <span className="iz-chip whitespace-nowrap uppercase tracking-wider text-warn-300">
          {t.flow.tacticalHold}
        </span>
      </ModalHeader>

      <ModalBody className="p-5 flex flex-col gap-4">
        <p className="text-xs font-semibold text-ink-300 tabular-nums -mb-1">
          {support ? `${t.support.modes[support.mode_id]?.title ?? support.mode_id} · ${formatClock(support.clock_minute)}` : dayStr}
        </p>

        {support ? (
          <div className="iz-well grid grid-cols-3 gap-2.5 p-3 text-center" data-testid="pause-support-stats">
            <div className="flex flex-col items-center gap-1">
              <span className="iz-label">{t.support.metrics.sla}</span>
              <span className="iz-num text-lg leading-none text-ink-50">{support.metrics.sla.value === null ? t.support.metrics.noSample : `${formatRatio(support.metrics.sla, t.support)}%`}</span>
            </div>
            <div className="flex flex-col items-center gap-1 border-x border-ink-700/70">
              <span className="iz-label">{t.support.metrics.csat}</span>
              <span className="iz-num text-lg leading-none text-ink-50">{formatRatio(support.metrics.csat, t.support)}</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="iz-label">{t.support.metrics.backlog}</span>
              <span className="iz-num text-lg leading-none text-ink-50">{support.metrics.backlog.open}</span>
            </div>
          </div>
        ) : (
        <div className="iz-well grid grid-cols-3 gap-2.5 p-3 text-center">
          <div className="flex flex-col items-center gap-1">
            <span className="iz-label flex items-center gap-1">
              <Shield className="w-3 h-3 text-info-400" aria-hidden="true" /> SLA
            </span>
            <span className={`iz-num text-lg leading-none ${slaTone}`}>{sla.toFixed(2)}%</span>
          </div>
          <div className="flex flex-col items-center gap-1 border-x border-ink-700/70">
            <span className="iz-label flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-ok-400" aria-hidden="true" /> {t.flow.runway}
            </span>
            <span className="iz-num text-lg leading-none text-ink-50">${Math.round(budget).toLocaleString()}</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="iz-label flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 text-crit-400" aria-hidden="true" /> {t.flow.incidents}
            </span>
            <span className={`iz-num text-lg leading-none ${activeIncidents > 0 ? "text-crit-400" : "text-ok-400"}`}>
              {t.flow.openCount(activeIncidents)}
            </span>
          </div>
        </div>
        )}

        <div ref={listRef} onKeyDown={onListKeyDown} className="flex flex-col gap-2">
          <button
            ref={resumeRef}
            type="button"
            data-menu-item
            onMouseEnter={playUiHoverSound}
            onClick={handleResume}
            className="menu-launch w-full flex items-center justify-between rounded-[14px] px-3 py-2.5 text-[15px] font-extrabold transition-[filter] hover:brightness-105"
          >
            <span className="flex items-center gap-3">
              <span className="menu-icon"><Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" /></span>
              {t.flow.resume}
            </span>
            <kbd aria-hidden="true" className="iz-kbd !border-ink-950/30 !bg-ink-950/15 !text-ink-900">
              ESC
            </kbd>
          </button>
          <SaveMenu />

          {restartError && <p role="alert" className="text-sm text-crit-200">{restartError}</p>}
          {support?.variant === "daily_challenge" ? null : confirmRestart ? (
            <div role="alertdialog" aria-label={t.flow.restartPrompt} className="flex flex-wrap items-center gap-2 p-2 rounded-[14px] bg-crit-950/50 border border-crit-500/50 animate-item-in">
              <span className="min-w-0 flex-[1_1_10rem] text-xs text-crit-200 font-semibold px-2">{t.flow.restartPrompt}</span>
              <button
                type="button"
                data-menu-item
                disabled={restarting}
                onClick={() => void handleRestart()}
                className="iz-btn iz-btn-danger flex-1 py-1.5 px-3 text-xs"
              >
                {t.flow.confirm}
              </button>
              <button
                type="button"
                data-menu-item
                // the safe answer takes focus, so Enter right after "Restart" never wipes the run
                autoFocus
                onClick={() => {
                  refocusRestart.current = true;
                  setConfirmRestart(false);
                }}
                className="iz-btn iz-btn-secondary py-1.5 px-3 text-xs"
              >
                {t.flow.cancel}
              </button>
            </div>
          ) : (
            <MenuRow
              icon={<RotateCcw className="w-4 h-4 text-ink-400" aria-hidden="true" />}
              label={support ? t.support.pause.restartMode : t.flow.restart}
              buttonRef={restartRef}
              onClick={() => setConfirmRestart(true)}
            />
          )}

          <MenuRow
            icon={<Compass className="w-4 h-4 text-info-400" aria-hidden="true" />}
            label={t.flow.changeMission}
            onClick={() => {
              // B05: "new game" always goes through the game catalog
              closePauseMenu();
              openCatalog();
            }}
          />
          <MenuRow
            icon={<GraduationCap className="w-4 h-4 text-brand-300" aria-hidden="true" />}
            label={t.career.menu}
            onClick={() => {
              closePauseMenu();
              openCareer();
            }}
          />
          {support && support.phase !== "finished" && (
            <MenuRow
              icon={<Flag className="w-4 h-4 text-crit-300" aria-hidden="true" />}
              label={t.support.pause.abandon}
              onClick={() => setAbandonOpen(true)}
            />
          )}
          <MenuRow
            icon={<Settings className="w-4 h-4 text-ink-400" aria-hidden="true" />}
            label={t.flow.audioDisplayPrefs}
            onClick={openSettings}
          />
          <MenuRow
            icon={<HelpCircle className="w-4 h-4 text-ok-400" aria-hidden="true" />}
            label={t.flow.cheatSheet}
            onClick={() => {
              closePauseMenu();
              openAcademy();
            }}
          />

          <div className="h-px bg-ink-700/60 my-1" />

          <MenuRow
            tone="quiet"
            icon={<Home className="w-4 h-4" aria-hidden="true" />}
            label={t.flow.exitToTitle}
            onClick={handleQuitToMenu}
          />
        </div>
      </ModalBody>

      <ModalFooter className="justify-between">
        <span className="text-[11px] text-ink-400">{t.flow.pauseHint}</span>
      </ModalFooter>
    </Modal>
  );
}
