import { CheckCircle2, CircleDashed, Clock3, Headset, HelpCircle, History, Settings } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import { ConnectionPill, SpeedControls } from "../layout/Topbar";
import { formatClock, objectiveText, remainingMinutes } from "./supportFormat";
import { TimeStrip } from "./TimePanels";
import { CrisisAnnouncer, ConfidenceMeter, crisisState } from "./CrisisPanels";
import { SurvivalStatus } from "./SurvivalPanels";
import { ManagementStatus } from "./ManagementPanels";

// SUPPORT GAMES TOP BAR (B05): time, rhythm, goals and immediate risks; the scene stays the main area
const ShiftClock = memo(function ShiftClock() {
  const t = useTranslation().support;
  const minute = useGameStore((s) => s.telemetry.support?.clock_minute ?? 0);
  const tick = useGameStore(({ telemetry: { support } }) =>
    support?.shift_length !== undefined ? support.shift_tick : support?.tick ?? 0
  );
  const end = useGameStore((s) => s.telemetry.support?.shift_length ?? s.telemetry.support?.end_tick ?? 96);
  const shift = useGameStore((s) => s.telemetry.support?.shift_index ?? 1);
  // M04: the night crosses midnight; the server says which day it is (never the machine's clock)
  const day = useGameStore((s) => (s.telemetry.support?.mode_id === "night_shift" ? (s.telemetry.support.mode_state as { day?: number }).day ?? null : null));
  const remaining = useGameStore((s) => (s.telemetry.support ? remainingMinutes(s.telemetry.support) : 0));
  // M09: the wave strip replaces the plain meter
  const timed = useGameStore((s) => s.telemetry.support?.mode_id === "time_attack");
  const clock = formatClock(minute);
  const pct = Math.min(100, (tick / Math.max(1, end)) * 100);
  return (
    <div className="flex flex-col gap-1" aria-label={t.hud.clockAria(clock)} data-testid="support-clock">
      <p className="flex items-center gap-1.5 text-sm font-extrabold tabular-nums text-ink-50">
        <Clock3 className="h-3.5 w-3.5 text-brand-300" aria-hidden />
        {clock}
        {day !== null && <span className="text-caption font-semibold text-info-200" data-testid="night-day">· {t.night.day(day)}</span>}
        <span className="text-caption font-semibold text-ink-400">· {t.hud.shift(shift)} · {t.hud.remaining(remaining)}</span>
      </p>
      {timed ? (
        <TimeStrip />
      ) : (
        <span className="iz-meter h-1.5 w-44" role="progressbar" aria-valuemin={0} aria-valuemax={end} aria-valuenow={tick}>
          <span className="iz-meter-fill block h-full bg-brand-400" style={{ width: `${pct}%` }} />
        </span>
      )}
    </div>
  );
});

const Goals = memo(function Goals() {
  const t = useTranslation().support;
  const objectives = useGameStore((s) => s.telemetry.support?.objectives ?? []);
  return (
    <ul className="flex flex-wrap items-center justify-center gap-1.5" aria-label={t.hud.objectives} data-testid="support-goals">
      {objectives.map((o) => (
        <li
          key={o.id}
          className={`iz-chip gap-1 tabular-nums ${o.met ? "text-ok-200 ring-1 ring-inset ring-ok-400/40" : "text-ink-100"}`}
        >
          {o.met ? <CheckCircle2 className="h-3 w-3" aria-hidden /> : <CircleDashed className="h-3 w-3" aria-hidden />}
          {objectiveText(o, t)}
        </li>
      ))}
    </ul>
  );
});

// M08: the operation's confidence next to the goals
function TopbarConfidence() {
  const support = useGameStore((s) => s.telemetry.support);
  const state = crisisState(support);
  return state && support?.mode_id === "crisis_room" ? <ConfidenceMeter state={state} compact /> : null;
}

export default function SupportTopbar() {
  const tr = useTranslation();
  const t = tr.support;
  const modeId = useGameStore((s) => s.telemetry.support?.mode_id ?? "");
  const difficulty = useGameStore((s) => s.telemetry.support?.difficulty ?? "standard");
  const daily = useGameStore((s) => s.telemetry.support?.variant === "daily_challenge");
  const dailyKind = useGameStore((s) => s.telemetry.support?.daily_kind);
  const openAcademy = useGameStore((s) => s.openAcademy);
  const openSettings = useGameStore((s) => s.openSettings);
  const openHistory = useSupportStore((s) => s.openHistory);
  const sending = useSupportStore((s) => s.sending > 0);
  return (
    <header className="hud-topbar relative z-20 flex min-h-16 flex-wrap items-center justify-between gap-2 px-2 py-1 text-ink-100 sm:px-4" data-testid="support-topbar">
      <div className="flex shrink-0 items-center gap-3">
        <div className="hud-emblem grid h-10 w-10 shrink-0 place-items-center rounded-[12px] text-ink-950">
          <Headset className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        </div>
        <div className="min-w-0">
          <h1 className="iz-title max-w-[14rem] truncate text-[0.9375rem] leading-tight">
            {t.modes[modeId]?.title ?? modeId} <span className="text-caption font-semibold text-ink-400">· {t.difficulty[difficulty].name}</span>
          </h1>
          <ShiftClock />
        </div>
        {daily && <span className="iz-chip text-brand-100" data-testid="daily-chip">
          {t.daily.title}{dailyKind && ` · ${dailyKind === "official" ? t.daily.officialLabel : t.daily.practiceLabel}`}
        </span>}
        <ConnectionPill />
        {sending && <span role="status" className="iz-chip text-info-200">{t.hud.sending}</span>}
      </div>
      <div className="mx-auto flex min-w-0 shrink flex-wrap items-center justify-center gap-3">
        <Goals />
        <TopbarConfidence />
        <SurvivalStatus />
        <ManagementStatus />
        <CrisisAnnouncer />
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-2">
        <div className="iz-glass flex items-center gap-0.5 !rounded-[12px] p-1">
          <button type="button" className="iz-icon-btn" onClick={openHistory} title={t.result.history} aria-label={t.result.history}>
            <History className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className="iz-icon-btn" onClick={openAcademy} title={tr.hud.topbar.helpTitle} aria-label={tr.topbar.help}>
            <HelpCircle className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className="iz-icon-btn" onClick={openSettings} title={tr.topbar.settings} aria-label={tr.topbar.settings}>
            <Settings className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <SpeedControls />
      </div>
    </header>
  );
}
