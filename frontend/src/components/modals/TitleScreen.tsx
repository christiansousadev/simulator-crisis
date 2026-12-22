import { CalendarDays,
  Award,
  Building2,
  ChevronRight,
  Compass,
  GraduationCap,
  Info,
  Play,
  Settings,
  Shield,
  Volume2,
  VolumeX,
} from "lucide-react";
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { session, signOut, accessText } from "../../services/access";
import { translateDifficulty } from "../../i18n/dynamicContent";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { fetchBackendVersion, formatVersionLine } from "../../utils/appInfo";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import { isAudioMuted, playUiConfirmSound, playUiHoverSound, setMuted, startAmbientMusic } from "../../utils/sound";
import { preloadFlowChunks } from "../flow/lazyModals";
import { handleMenuKeys } from "../flow/menuNav";
import "../flow/flow.css";
import { simPause } from "../../utils/simPause";
import { companies, getOrCreatePlayerId } from "../../utils/playerId";
import CompanyMenu from "./CompanyMenu";
import SaveMenu from "./SaveMenu";
import { scenarioName } from "../../utils/scenarioName";
import { useSupportStore } from "../../store/useSupportStore";
import { formatClock } from "../support/supportFormat";

// stagger step of the staged entrance (logo -> title -> tagline -> pillars -> buttons)
const STEP_MS = 52;
const OFFLINE_AFTER_MS = 4000;

function stage(index: number) {
  return { animationDelay: `${index * STEP_MS}ms` };
}

interface MenuRowProps {
  icon: ReactNode;
  label: string;
  hint?: string;
  onActivate: () => void;
  innerRef?: React.Ref<HTMLButtonElement>;
  primary?: boolean;
  children?: ReactNode;
  testId?: string;
}

// ONE ROW OF THE MAIN MENU: hover accent bar, icon nudge, hover / confirm sounds
function MenuRow({ icon, label, hint, onActivate, innerRef, primary, children, testId }: MenuRowProps) {
  return (
    <button
      ref={innerRef}
      type="button"
      data-menu-item
      data-testid={testId}
      onMouseEnter={playUiHoverSound}
      onClick={() => {
        playUiConfirmSound();
        onActivate();
      }}
      className={`group w-full text-left rounded-[14px] ${
        primary
          ? "menu-launch px-3 py-3"
          : "menu-choice px-3 py-2.5"
      }`}
    >
      <span className="flex items-center justify-between gap-3">
        <span className={`flex items-center gap-3 font-extrabold tracking-[-0.01em] ${primary ? "text-base" : "text-sm"}`}>
          <span className="menu-icon transition-transform duration-base ease-out-expo group-hover:scale-110 group-focus-visible:scale-110">
            {icon}
          </span>
          {label}
        </span>
        {hint && <span className={`ml-auto text-[11px] font-bold uppercase tracking-[0.08em] ${primary ? "text-ink-900/70" : "text-ink-400"}`}>{hint}</span>}
        <ChevronRight
          aria-hidden="true"
          className="w-4 h-4 shrink-0 opacity-0 -translate-x-1 transition-all duration-base group-hover:opacity-70 group-hover:translate-x-0 group-focus-visible:opacity-70 group-focus-visible:translate-x-0"
        />
      </span>
      {children}
    </button>
  );
}

export default function TitleScreen({ closing = false }: { closing?: boolean }) {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const hideTitleScreen = useGameStore((s) => s.hideTitleScreen);
  const openScenarioSelect = useGameStore((s) => s.openScenarioSelect);
  const openSettings = useGameStore((s) => s.openSettings);
  const openCredits = useGameStore((s) => s.openCredits);
  const openHallOfFame = useGameStore((s) => s.openHallOfFame);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const connected = useGameStore((s) => s.connected);

  const tick = useGameStore((s) => s.telemetry.tick);
  const sla = useGameStore((s) => s.telemetry.sla_percentage);
  const budget = useGameStore((s) => s.telemetry.budget);
  const difficulty = useGameStore((s) => s.telemetry.difficulty);
  const scenarioId = useGameStore((s) => s.telemetry.active_scenario?.scenario_id ?? null);
  const openIncidents = useGameStore((s) => s.telemetry.active_incidents.length);
  // a support game in progress (B05 "Continue": mode, difficulty, shift and pending goal)
  const support = useGameStore((s) => s.telemetry.support ?? null);
  const openCatalog = useSupportStore((s) => s.openCatalog);
  const openCareer = useSupportStore((s) => s.openCareer);
  const openDaily = useSupportStore((s) => s.openDaily);
  const openBriefing = useSupportStore((s) => s.openBriefing);

  const [muted, setMutedState] = useState(isAudioMuted());
  const [backendVersion, setBackendVersion] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);

  // keyboard users land on the primary action; mouse users are unaffected
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);

  // warm the lazy dialog chunks while the title sits idle, and read the server version
  useEffect(() => {
    preloadFlowChunks();
    let cancelled = false;
    void fetchBackendVersion().then((v) => {
      if (!cancelled) setBackendVersion(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // "connecting" turns into "offline" only after a grace period (the socket needs a moment)
  useEffect(() => {
    if (connected) {
      setOffline(false);
      return;
    }
    const timer = setTimeout(() => setOffline(true), OFFLINE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [connected]);

  // the mute state can be changed from the settings dialog opened over this screen
  useEffect(() => {
    setMutedState(isAudioMuted());
  }, [settingsOpen]);

  // browsers need a gesture before audio can start: every menu action counts as one
  const withMusicStart = (action: () => void) => () => {
    startAmbientMusic();
    action();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMutedState(next);
    setMuted(next);
    if (!next) playUiConfirmSound();
  };

  const handleNavKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (handleMenuKeys(e, navRef.current)) playUiHoverSound();
  };

  const [player, setPlayer] = useState(getOrCreatePlayerId);
  const owner = useGameStore((s) => s.telemetry.player_id);
  const otherCompany = owner !== player && companies().some((row) => row.id === owner);
  const hasProgress = (tick > 0 || (support !== null && support.phase !== "finished")) && !otherCompany;
  const pendingGoal = support?.objectives.find((o) => !o.met);
  const scenarioTitle = scenarioName(t, scenarioId);
  const clock = `${t.common.day} ${getDayNumber(tick)} · ${getHourOfDay(tick).toString().padStart(2, "0")}:00`;

  const serverLabel = connected ? t.flow.serverOnline : offline ? t.flow.serverOffline : t.flow.serverConnecting;
  const serverTone = connected
    ? "border-ok-500/30 bg-ok-950/40 text-ok-300"
    : offline
    ? "border-crit-500/30 bg-crit-950/40 text-crit-300"
    : "border-warn-500/30 bg-warn-950/40 text-warn-300";
  const serverDot = connected ? "bg-ok-400" : offline ? "bg-crit-400" : "bg-warn-400 animate-pulse";

  return (
    <div
      data-testid="title-screen"
      className={`game-cover fixed inset-0 z-title flex flex-col text-white select-none overflow-y-auto ${closing ? "pointer-events-none flow-card-out" : ""}`}
    >
      <header className="cover-mast">
        <div className="flex items-center gap-3">
          {/* the studio mark: a small isometric office block with a heartbeat, in the warm palette */}
          <svg width="44" height="44" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path d="M4 14 24 3 44 14 24 25Z" fill="#ffd77a"/>
            <path d="M4 18 22 28V46L4 36Z" fill="#f5b42a"/>
            <path d="M26 28 44 18V36L26 46Z" fill="#b07a1c"/>
            <path d="M3 26H12L15.5 19 20 34 25.5 22 29 26H45" stroke="#1a1d2c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="iz-label hidden sm:inline !text-xs !tracking-[.12em] text-ink-200">{t.flow.productLine}</span>
        </div>
        <div className="flex items-center gap-3">
        {session ? <button type="button" data-testid="sign-out" onClick={signOut}
          className="rounded-lg bg-ink-800 px-3 py-2 text-sm font-bold text-ink-100">
          {accessText().exit} ({session.account})
        </button> : <CompanyMenu player={player} onSelect={setPlayer} />}
        <button type="button" onClick={handleToggleMute} onMouseEnter={playUiHoverSound} aria-pressed={muted}
          aria-label={muted ? t.flow.unmuteAudio : t.flow.muteAudio}
          className="iz-icon-btn !p-3 !rounded-full border border-ink-600/70 bg-ink-800/80 shadow-glass">
          {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
        </button>
        </div>
      </header>

      <main className="cover-main">
        <span className="cover-kicker animate-slide-up-in" style={stage(0)}>
          <i aria-hidden="true"><Building2 className="w-3 h-3" strokeWidth={2.5} /></i>
          {t.flow.titleKicker}
        </span>
        <h1 className="animate-slide-up-in" style={stage(1)}>Incident<span>Zero</span></h1>
        <p className="animate-slide-up-in mb-7" style={stage(2)}>
          {t.flow.tagline}
        </p>

        <nav ref={navRef} aria-label={t.flow.navLabel} onKeyDown={handleNavKeyDown} className="flex flex-col gap-2">
          <div className="animate-slide-up-in" style={stage(4)}>
            <MenuRow
              primary
              testId="title-primary"
              innerRef={primaryRef}
              icon={<Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />}
              label={hasProgress ? t.titleScreen.continue : t.flow.startOperation}
              hint={hasProgress ? undefined : t.flow.startOperationHint}
              onActivate={withMusicStart(() => {
                if (otherCompany) return openScenarioSelect();
                if (useGameStore.getState().telemetry.fresh_session) simPause.rebase({ running: true, speed: 1 });
                // a support game that never started reopens on its briefing
                const live = useGameStore.getState().telemetry;
                if (live.support && live.support.tick === 0 && !live.is_running && live.support.phase !== "finished") openBriefing(live.support.run_id);
                hideTitleScreen();
              })}
            >
              {hasProgress && support && (
                <span className="cover-run mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 px-3 py-2 text-xs font-semibold tabular-nums" data-testid="continue-support">
                  <span className="col-span-3 truncate text-xs font-bold text-ink-50">
                    {t.support.modes[support.mode_id]?.title ?? support.mode_id} · {t.support.difficulty[support.difficulty].name}
                  </span>
                  <span>{formatClock(support.clock_minute)} · {t.support.hud.shift(support.shift_index)}</span>
                  <span>{t.support.metrics.backlog}: {support.metrics.backlog.open}</span>
                  <span>{t.support.metrics.sla} {support.metrics.sla.value === null ? "—" : `${support.metrics.sla.value.toFixed(1)}%`}</span>
                  {pendingGoal && <span className="col-span-3 text-warn-200">{t.support.objectives[pendingGoal.id]?.(String(pendingGoal.value ?? "—"), String(pendingGoal.target))}</span>}
                </span>
              )}
              {hasProgress && !support && (
                <span className="cover-run mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 px-3 py-2 text-xs font-semibold tabular-nums">
                  <span className="col-span-3 truncate text-xs font-bold text-ink-50">
                    {scenarioTitle} · {translateDifficulty(difficulty ?? "standard", language)}
                  </span>
                  <span>{clock}</span>
                  <span className="flex items-center gap-1">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    <span className="sr-only">{t.flow.slaLabel}</span>
                    {sla.toFixed(1)}%
                  </span>
                  <span>
                    <span className="sr-only">{t.flow.cashLabel}</span>${Math.round(budget).toLocaleString()}
                  </span>
                  <span className="col-span-3">{t.flow.incidentsOpen(openIncidents)}</span>
                </span>
              )}
            </MenuRow>
          </div>

          <div className="animate-slide-up-in" style={stage(5)}>
            <MenuRow
              icon={<Compass className="w-4 h-4 text-info-300" aria-hidden="true" />}
              testId="new-game"
              label={t.titleScreen.newGame}
              hint={t.flow.campaignHint}
              onActivate={withMusicStart(openCatalog)}
            />
          </div>

          <div className="animate-slide-up-in" style={stage(6)}>
            <MenuRow
              icon={<GraduationCap className="w-4 h-4 text-brand-300" aria-hidden="true" />}
              testId="career"
              label={t.career.menu}
              hint={t.career.menuHint}
              onActivate={withMusicStart(openCareer)}
            />
          </div>

          <div className="animate-slide-up-in" style={stage(6)}>
            <MenuRow
              icon={<CalendarDays className="w-4 h-4 text-brand-300" aria-hidden="true" />}
              testId="daily"
              label={t.support.daily.open}
              hint={t.support.daily.conditions}
              onActivate={withMusicStart(openDaily)}
            />
          </div>

          <div className="animate-slide-up-in" style={stage(6)}>
            <MenuRow
              icon={<Award className="w-4 h-4 text-brand-300" aria-hidden="true" />}
              label={t.titleScreen.hallOfFame}
              hint={t.flow.hallOfFameHint}
              onActivate={withMusicStart(openHallOfFame)}
            />
          </div>

          <div className="animate-slide-up-in grid grid-cols-2 gap-2 pt-1" style={stage(7)}>
            <MenuRow
              icon={<Settings className="w-4 h-4 text-ink-300" aria-hidden="true" />}
              label={t.titleScreen.settings}
              onActivate={withMusicStart(openSettings)}
            />
            <MenuRow
              icon={<Info className="w-4 h-4 text-ink-300" aria-hidden="true" />}
              label={t.titleScreen.credits}
              onActivate={withMusicStart(openCredits)}
            />
          </div>
          <div className="animate-slide-up-in" style={stage(8)}>
            <SaveMenu key={player} />
          </div>
        </nav>

      </main>
      <footer className="cover-mast text-xs font-semibold text-ink-400">
        <div className="flex items-center gap-4">
          <span data-testid="title-server-status" role="status" className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 ${serverTone}`}>
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${serverDot}`} />{serverLabel}
          </span>
          <span data-testid="title-version">{formatVersionLine(backendVersion)}</span>
        </div>
        <span aria-hidden="true" className="hidden md:inline">{t.flow.navHint}</span>
      </footer>
    </div>
  );
}
