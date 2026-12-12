import {
  Award,
  ChevronRight,
  Compass,
  Info,
  Play,
  Settings,
  Shield,
  Volume2,
  VolumeX,
} from "lucide-react";
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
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
      className={`flow-menu-btn group w-full text-left rounded-xl transition-colors duration-fast ${
        primary
          ? "menu-launch px-5 py-4 text-slate-950"
          : "menu-choice px-5 py-3.5 text-slate-100"
      }`}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5 text-sm font-bold">
          <span className="transition-transform duration-base ease-out-expo group-hover:translate-x-1 group-focus-visible:translate-x-1">
            {icon}
          </span>
          {label}
        </span>
        {hint && <span className={`text-[11px] font-mono font-normal ${primary ? "text-slate-800" : "text-slate-400"}`}>{hint}</span>}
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
  const hasProgress = tick > 0 && !otherCompany;
  const scenarioTitle = scenarioName(t, scenarioId);
  const clock = `${t.common.day} ${getDayNumber(tick)} · ${getHourOfDay(tick).toString().padStart(2, "0")}:00`;

  const serverLabel = connected ? t.flow.serverOnline : offline ? t.flow.serverOffline : t.flow.serverConnecting;
  const serverTone = connected
    ? "border-emerald-500/30 bg-emerald-950/40 text-emerald-300"
    : offline
    ? "border-rose-500/30 bg-rose-950/40 text-rose-300"
    : "border-amber-500/30 bg-amber-950/40 text-amber-300";
  const serverDot = connected ? "bg-emerald-400" : offline ? "bg-rose-400" : "bg-amber-400 animate-pulse";

  return (
    <div
      data-testid="title-screen"
      className={`game-cover fixed inset-0 z-title flex flex-col text-white select-none overflow-y-auto ${closing ? "pointer-events-none flow-card-out" : ""}`}
    >
      <header className="cover-mast">
        <div className="flex items-center gap-3">
          <svg width="44" height="44" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path d="M4 13 24 2 44 13 24 24Z" fill="#86f1ef"/>
            <path d="M4 17 22 27V46L4 36Z" fill="#38bdf8"/>
            <path d="M26 27 44 17V36L26 46Z" fill="#0d7499"/>
            <path d="M1 25H11L15 17 20 34 26 21 30 25H47" stroke="#081825" strokeWidth="3"/>
          </svg>
          <span className="font-mono text-xs uppercase tracking-[.19em] text-cyan-100">{t.flow.productLine}</span>
        </div>
        <div className="flex items-center gap-3">
        <CompanyMenu player={player} onSelect={setPlayer} />
        <button type="button" onClick={handleToggleMute} onMouseEnter={playUiHoverSound} aria-pressed={muted}
          aria-label={muted ? t.flow.unmuteAudio : t.flow.muteAudio}
          className="p-3 rounded-full bg-slate-950/60 border border-white/20 hover:bg-slate-800">
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        </div>
      </header>

      <main className="cover-main">
        <h1 className="animate-slide-up-in" style={stage(0)}>Incident<span>Zero</span></h1>
        <p className="animate-slide-up-in text-slate-300 mb-7" style={stage(1)}>
          {language === "pt-BR" ? "Lidere a equipe. Contenha a crise. Mantenha a cidade online." :
            language === "es" ? "Lidera el equipo. Contén la crisis. Mantén la ciudad conectada." :
            "Lead your team. Contain the crisis. Keep the city online."}
        </p>

        <nav ref={navRef} aria-label={t.flow.navLabel} onKeyDown={handleNavKeyDown} className="flex flex-col gap-2.5">
          <div className="animate-slide-up-in" style={stage(4)}>
            <MenuRow
              primary
              testId="title-primary"
              innerRef={primaryRef}
              icon={<Play className="w-4 h-4 fill-current" aria-hidden="true" />}
              label={hasProgress ? t.titleScreen.continue : t.flow.startOperation}
              hint={hasProgress ? undefined : t.flow.startOperationHint}
              onActivate={withMusicStart(() => {
                if (otherCompany) return openScenarioSelect();
                if (useGameStore.getState().telemetry.fresh_session) simPause.rebase({ running: true, speed: 1 });
                hideTitleScreen();
              })}
            >
              {hasProgress && (
                <span className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 rounded-lg bg-slate-950/85 px-3 py-2 font-mono text-xs text-sky-50">
                  <span className="col-span-3 truncate font-sans text-xs font-semibold text-white">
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
              icon={<Compass className="w-4 h-4 text-sky-400" aria-hidden="true" />}
              testId="new-game"
              label={t.titleScreen.newGame}
              hint={language === "pt-BR" ? "Campanha" : language === "es" ? "Campaña" : "Campaign"}
              onActivate={withMusicStart(openScenarioSelect)}
            />
          </div>

          <div className="animate-slide-up-in" style={stage(6)}>
            <MenuRow
              icon={<Award className="w-4 h-4 text-amber-400" aria-hidden="true" />}
              label={t.titleScreen.hallOfFame}
              hint={t.flow.hallOfFameHint}
              onActivate={withMusicStart(openHallOfFame)}
            />
          </div>

          <div className="animate-slide-up-in grid grid-cols-2 gap-2 pt-1" style={stage(7)}>
            <MenuRow
              icon={<Settings className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
              label={t.titleScreen.settings}
              onActivate={withMusicStart(openSettings)}
            />
            <MenuRow
              icon={<Info className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
              label={t.titleScreen.credits}
              onActivate={withMusicStart(openCredits)}
            />
          </div>
          <SaveMenu key={player} />
        </nav>

      </main>
      <footer className="cover-mast text-xs font-mono text-slate-400">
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
