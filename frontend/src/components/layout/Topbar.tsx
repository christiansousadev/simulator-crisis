import { useMemo } from "react";
import { Award, Building2, ChevronDown, Gamepad2, Gauge, HelpCircle, Moon, Network, Pause, Play, Settings, Sun } from "lucide-react";
import { memo, useRef, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { moraleBand, reputationBand, techDebtBand } from "../../utils/kpiBands";
import { hudTone } from "../common/tone";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import CreditCounter from "../common/CreditCounter";
import { companies } from "../../utils/playerId";
import DefconMeter from "../common/DefconMeter";
import ErrorBudgetMeter from "../common/ErrorBudgetMeter";
import HudPopover from "../common/HudPopover";
import MoraleMeter from "../common/MoraleMeter";
import ReputationMeter from "../common/ReputationMeter";
import ShieldGauge from "../common/ShieldGauge";
import TechDebtMeter from "../common/TechDebtMeter";

const SPEED_OPTIONS = [1, 2, 5];

// TICK-TO-CLOCK DISPLAY, TREATING EACH TICK AS ONE SIMULATED OFFICE HOUR
function formatOfficeClock(tick: number, dayLabel: string): string {
  return `${dayLabel} ${getDayNumber(tick)} · ${getHourOfDay(tick).toString().padStart(2, "0")}:00`;
}

// the clock is the only thing in the identity block that changes every tick, so it subscribes alone
const OfficeClock = memo(function OfficeClock() {
  const t = useTranslation();
  const tick = useGameStore((s) => s.telemetry.tick);
  const factor = useGameStore((s) => s.telemetry.traffic_factor ?? 1);
  const load = factor > 1 ? "peak" : factor < 1 ? "night" : "normal";
  const tone = load === "peak" ? "text-warn-300" : load === "night" ? "text-info-300" : "text-ink-400";
  const hour = getHourOfDay(tick);
  const daytime = hour >= 7 && hour < 19;
  const DayIcon = daytime ? Sun : Moon;
  return (
    <p className="flex items-center gap-1 text-caption font-semibold leading-tight text-ink-300 tabular-nums">
      <DayIcon className={`h-3 w-3 shrink-0 ${daytime ? "text-brand-400" : "text-info-300"}`} aria-hidden />
      {formatOfficeClock(tick, t.common.day)}
      <span className={`ml-1.5 hidden min-[1600px]:inline ${tone}`} title={t.evolution.traffic.hint(factor.toFixed(1))}>
        · {t.evolution.traffic[load]}
      </span>
    </p>
  );
});

export const ConnectionPill = memo(function ConnectionPill() {
  const t = useTranslation();
  const connected = useGameStore((s) => s.connected);
  return (
    <div role="status" aria-label={connected ? t.topbar.live : t.topbar.reconnecting} title={connected ? t.topbar.live : t.topbar.reconnecting} className={`iz-chip shrink-0 ${connected ? "text-ok-300" : "text-crit-300"}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${connected ? "bg-ok-400" : "bg-crit-400 animate-pulse"}`} />
      <span className="hidden min-[1720px]:inline">{connected ? t.topbar.live : t.topbar.reconnecting}</span>
    </div>
  );
});

// each meter reads only its own value, so a tick that moves one kpi re-renders one meter
const ConnectedShield = memo(function ConnectedShield() {
  return <ShieldGauge slaPercentage={useGameStore((s) => s.telemetry.sla_percentage)} />;
});
const ConnectedErrorBudget = memo(function ConnectedErrorBudget() {
  const ratio = useGameStore((s) => s.telemetry.error_budget_remaining_ratio);
  const frozen = useGameStore((s) => s.telemetry.feature_freeze_active);
  return <ErrorBudgetMeter remainingRatio={ratio} frozen={frozen} />;
});
const ConnectedCash = memo(function ConnectedCash() {
  return <CreditCounter budget={useGameStore((s) => s.telemetry.budget)} />;
});
const ConnectedTechDebt = memo(function ConnectedTechDebt() {
  return <TechDebtMeter techDebt={useGameStore((s) => s.telemetry.tech_debt)} />;
});
const ConnectedMorale = memo(function ConnectedMorale() {
  return <MoraleMeter happiness={useGameStore((s) => s.telemetry.user_happiness)} />;
});
const ConnectedReputation = memo(function ConnectedReputation() {
  return <ReputationMeter reputation={useGameStore((s) => s.telemetry.reputation)} />;
});

// the three secondary indicators, mounted exactly once: inline on wide screens, or in the popover
function SecondaryMeters({ className }: { className: string }) {
  return (
    <div className={className}>
      <ConnectedTechDebt />
      <ConnectedMorale />
      <ConnectedReputation />
    </div>
  );
}

// "Indicators" button: a labelled trigger with three tiny status dots, so the popover never hides a
// problem -- a red dot is visible without opening it
const SecondaryPopover = memo(function SecondaryPopover() {
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tdBand = useGameStore((s) => techDebtBand(s.telemetry.tech_debt));
  const mBand = useGameStore((s) => moraleBand(s.telemetry.user_happiness));
  const rBand = useGameStore((s) => reputationBand(s.telemetry.reputation));
  const dots = [
    hudTone("techDebt", tdBand).dot,
    hudTone("morale", mBand).dot,
    hudTone("reputation", rBand).dot,
  ];

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t.hud.topbar.indicatorsAria}
        className={`flex items-center gap-1.5 rounded-[10px] border px-2 py-2 text-caption font-semibold transition-colors ${
          open
            ? "border-info-400/50 bg-info-500/15 text-info-100"
            : "border-ink-600/50 bg-ink-800/70 text-ink-300 shadow-glass hover:text-ink-50"
        }`}
      >
        <Gauge className="h-3.5 w-3.5" aria-hidden />
        <span className="iz-label hidden !text-inherit min-[1800px]:inline">{t.hud.topbar.indicators}</span>
        <span className="flex items-center gap-0.5" aria-hidden>
          {dots.map((dot, i) => (
            <span key={i} className={`h-1.5 w-1.5 rounded-full transition-colors duration-slow ${dot}`} />
          ))}
        </span>
        <ChevronDown className={`h-3 w-3 transition-transform duration-base ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <HudPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        placement="bottom-end"
        id="topbar-indicators"
        label={t.hud.topbar.indicatorsPanel}
        className="w-60 p-3"
      >
        <SecondaryMeters className="flex flex-col gap-3" />
      </HudPopover>
    </div>
  );
});

// compact badge text so a veteran career balance never widens the toolbar: 950, 1.2k, 12k
export function formatPrestigeBadge(points: number): string {
  if (points >= 10_000) return `${Math.floor(points / 1000)}k`;
  if (points >= 1000) return `${(Math.floor(points / 100) / 10).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.max(0, Math.floor(points)));
}

const ICON_BUTTON = "iz-icon-btn";

// HALL OF FAME TRIGGER WITH A PRESTIGE BALANCE BADGE. Subscribes to prestige_points alone, so a
// telemetry tick only re-renders this button when the balance actually moves; the badge is keyed on
// the balance so the bump animation replays on every earn or spend (and is muted by reduced motion).
export const HallOfFameButton = memo(function HallOfFameButton() {
  const t = useTranslation();
  const openHallOfFame = useGameStore((s) => s.openHallOfFame);
  const points = useGameStore((s) => s.telemetry.prestige_points ?? 0);
  const hasPrestige = points > 0;
  const label = hasPrestige ? t.hud.topbar.hallOfFamePrestige(points) : t.hud.topbar.hallOfFameTitle;

  return (
    <button
      type="button"
      onClick={openHallOfFame}
      className={`relative ${ICON_BUTTON} ${hasPrestige ? "!text-brand-300" : ""}`}
      title={label}
      aria-label={label}
    >
      <Award className="h-4 w-4" aria-hidden />
      {hasPrestige && (
        <span
          key={points}
          data-testid="prestige-badge"
          aria-hidden
          className="pointer-events-none absolute -right-1.5 -top-1.5 min-w-[1.1rem] rounded-full border border-brand-200/80 bg-brand-400 px-1 text-center font-num text-[9px] font-extrabold leading-[14px] text-ink-950 shadow-lift tabular-nums animate-badge-bump"
        >
          {formatPrestigeBadge(points)}
        </span>
      )}
    </button>
  );
});

export const SpeedControls = memo(function SpeedControls() {
  const t = useTranslation();
  const isRunning = useGameStore((s) => s.telemetry.is_running);
  const multiplier = useGameStore((s) => (s.telemetry.is_running ? Math.round(1 / s.telemetry.tick_rate_seconds) : 0));
  const openPauseMenu = useGameStore((s) => s.openPauseMenu);

  const handleSpeedChange = async (speed: number) => {
    try {
      if (speed === 0) {
        await api.pauseSimulation();
      } else {
        if (!useGameStore.getState().telemetry.is_running) {
          await api.startSimulation();
        }
        await api.setSpeed(speed);
      }
    } catch {
      // best-effort; the next telemetry frame reconciles actual engine state
    }
  };

  return (
    <div className="iz-glass flex items-center gap-1 !rounded-[12px] p-1">
      {/* opens the tactical pause menu (a different thing from the pause toggle right of it) */}
      <button
        type="button"
        onClick={openPauseMenu}
        aria-keyshortcuts="Escape"
        title={t.hud.topbar.menuTitle}
        className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-extrabold uppercase tracking-[0.08em] text-ink-200 transition-colors hover:bg-ink-700/80 hover:text-ink-50"
      >
        <span>{t.hud.topbar.menu}</span>
        <kbd className="iz-kbd hidden min-[1800px]:inline-block">Esc</kbd>
      </button>
      <div className="my-auto h-5 w-px bg-ink-600/60" />
      {/* the single pause/resume control; while paused it names the state itself, so there is no
          separate "PAUSED" badge repeating it */}
      <button
        type="button"
        onClick={() => handleSpeedChange(isRunning ? 0 : 1)}
        aria-pressed={!isRunning}
        aria-keyshortcuts="Space"
        title={isRunning ? t.hud.topbar.pauseTitle : t.hud.topbar.resumeTitle}
        className={`flex items-center gap-1 rounded-lg p-1.5 transition-colors ${
          !isRunning ? "bg-warn-400/20 text-warn-200 ring-1 ring-inset ring-warn-400/60" : "text-ink-300 hover:bg-ink-700/80 hover:text-ink-50"
        }`}
      >
        {isRunning ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        {!isRunning && <span className="hidden text-caption font-bold tracking-wide hd:inline">{t.hud.topbar.paused}</span>}
      </button>
      {SPEED_OPTIONS.map((x) => (
        <button
          type="button"
          key={x}
          onClick={() => handleSpeedChange(x)}
          aria-pressed={isRunning && multiplier === x}
          aria-keyshortcuts={String(x)}
          title={t.hud.topbar.speedTitle(x)}
          className={`flex items-center gap-0.5 rounded-lg px-2.5 py-1 text-xs font-extrabold tabular-nums transition-colors ${
            isRunning && multiplier === x
              ? "bg-gradient-to-b from-ok-300 to-ok-500 text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]"
              : "text-ink-300 hover:bg-ink-700/80 hover:text-ink-50"
          }`}
        >
          {x}x
        </button>
      ))}
    </div>
  );
});

export default function Topbar() {
  const owner = useGameStore((s) => s.telemetry.player_id);
  const company = useMemo(() => companies().find((row) => row.id === owner)?.name ?? "IncidentZero Corp.", [owner]);
  const t = useTranslation();
  const openScenarioSelect = useGameStore((s) => s.openScenarioSelect);
  const openAcademy = useGameStore((s) => s.openAcademy);
  const openSettings = useGameStore((s) => s.openSettings);
  const stageView = useGameStore((s) => s.stageView);
  const toggleStageView = useGameStore((s) => s.toggleStageView);
  // wide screens show the secondary indicators inline; below that they live in the popover. only
  // one copy is ever mounted.
  // Reserve space for the wider Portuguese labels, company name and paused controls.
  const wide = useMediaQuery("(min-width: 2160px)");

  const iconButton = ICON_BUTTON;

  return (
    <header className="hud-topbar relative z-20 flex h-16 items-center justify-between gap-2 px-2 text-ink-100 sm:gap-3 sm:px-4">
      {/* company identity */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {/* company emblem: the one sunflower badge in the HUD, the player's flag */}
        <div className="hud-emblem grid h-10 w-10 shrink-0 place-items-center rounded-[12px] text-ink-950">
          <Building2 className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        </div>
        {/* the company name only appears once there is room for it next to the full KPI cluster */}
        <div className="hidden md:block">
          <h1 className="iz-title hidden min-[1880px]:block text-[0.9375rem] leading-tight truncate max-w-[11rem]" title={company}>{company}</h1>
          <OfficeClock />
        </div>
        <div className="mx-1 hidden h-8 w-px bg-ink-600/50 min-[1880px]:block" />
        <ConnectionPill />
      </div>

      {/* status cluster: the critical ops metrics (threat level, sla, error budget, and cash) share one
          elevated container, every piece fixed-width so nothing re-centers when a label changes */}
      <div className="mx-auto flex min-w-0 shrink items-center justify-center gap-2" data-tour="topbar-kpis" role="group" aria-label={t.hud.topbar.kpiCluster}>
        <div className="iz-glass flex shrink-0 items-center gap-1.5 !rounded-[14px] px-1.5 py-1.5 min-[1880px]:gap-2.5 min-[1880px]:px-2.5">
          <DefconMeter />
          <div className="h-8 w-px bg-ink-600/45" />
          <ConnectedShield />
          <div className="h-8 w-px bg-ink-600/45" />
          <ConnectedErrorBudget />
          <div className="h-8 w-px bg-ink-600/45" />
          <ConnectedCash />
        </div>
        {wide ? <SecondaryMeters className="flex shrink items-center gap-1" /> : <SecondaryPopover />}
      </div>

      {/* meta controls and simulation speed, kept as their own group so they never share visual
          weight with the metrics above */}
      <div className="relative z-10 flex shrink-0 items-center gap-2">
        <div className="iz-glass flex items-center gap-0.5 !rounded-[12px] p-1">
          <button
            type="button"
            onClick={toggleStageView}
            aria-pressed={stageView === "graph"}
            className={`${iconButton} ${stageView === "graph" ? "bg-info-500/20 !text-info-200" : ""}`}
            title={stageView === "graph" ? t.evolution.stage.showOffice : t.evolution.stage.showGraph}
            aria-label={stageView === "graph" ? t.evolution.stage.showOffice : t.evolution.stage.showGraph}
          >
            <Network className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={openScenarioSelect} className={iconButton} title={t.topbar.newGame}>
            <Gamepad2 className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={openAcademy}
            className={iconButton}
            title={t.hud.topbar.helpTitle}
            aria-label={t.topbar.help}
            aria-keyshortcuts="? h"
          >
            <HelpCircle className="h-4 w-4" aria-hidden />
          </button>
          <HallOfFameButton />
          <button type="button" onClick={openSettings} className={iconButton} title={t.topbar.settings}>
            <Settings className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <SpeedControls />
      </div>
    </header>
  );
}
