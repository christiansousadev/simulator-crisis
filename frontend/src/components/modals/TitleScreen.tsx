import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { session, signOut, accessText } from "../../services/access";
import { menuStrings } from "../../i18n/menuStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import { fetchBackendVersion, formatVersionLine } from "../../utils/appInfo";
import { companies, getOrCreatePlayerId } from "../../utils/playerId";
import { simPause } from "../../utils/simPause";
import { isAudioMuted, playUiConfirmSound, setMuted, startAmbientMusic } from "../../utils/sound";
import { preloadFlowChunks } from "../flow/lazyModals";
import "../flow/flow.css";
import CableNav, { CableOption } from "../menu/CableNav";
import "../menu/menu.css";
import Wordmark from "../menu/Wordmark";
import { lookAtCover, type CoverShot } from "../office/coverShots";
import CompanyMenu from "./CompanyMenu";
import RunSheet from "./RunSheet";
import SaveMenu from "./SaveMenu";

const OFFLINE_AFTER_MS = 4000;
// the sign's counter turns to zero once per visit, not every time the player comes back to the menu
let signTurned = false;

// THE TITLE: the company's reception wall in front of the living office. The menu is mounted on the
// wall, the camera behind it looks at whatever the selected entry is about, and a run in progress
// hangs over the office as a shift sheet. Nothing here advances the clock (useSimulationHolds).
export default function TitleScreen({ closing = false }: { closing?: boolean }) {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const m = menuStrings(language);
  const hideTitleScreen = useGameStore((s) => s.hideTitleScreen);
  const openScenarioSelect = useGameStore((s) => s.openScenarioSelect);
  const openSettings = useGameStore((s) => s.openSettings);
  const openCredits = useGameStore((s) => s.openCredits);
  const openHallOfFame = useGameStore((s) => s.openHallOfFame);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const connected = useGameStore((s) => s.connected);
  const tick = useGameStore((s) => s.telemetry.tick);
  const support = useGameStore((s) => s.telemetry.support ?? null);
  const openCatalog = useSupportStore((s) => s.openCatalog);
  const openCareer = useSupportStore((s) => s.openCareer);
  const openDaily = useSupportStore((s) => s.openDaily);
  const openBriefing = useSupportStore((s) => s.openBriefing);

  const [muted, setMutedState] = useState(isAudioMuted());
  const [backendVersion, setBackendVersion] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [flip] = useState(!signTurned);
  const primaryRef = useRef<HTMLButtonElement>(null);

  // keyboard users land on the primary action; mouse users are unaffected
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
    signTurned = true;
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

  const [player, setPlayer] = useState(getOrCreatePlayerId);
  const owner = useGameStore((s) => s.telemetry.player_id);
  const otherCompany = owner !== player && companies().some((row) => row.id === owner);
  const hasProgress = (tick > 0 || (support !== null && support.phase !== "finished")) && !otherCompany;

  const serverLabel = connected ? t.flow.serverOnline : offline ? t.flow.serverOffline : t.flow.serverConnecting;

  return (
    <div data-testid="title-screen" data-leaving={closing || undefined} className={`m-title z-title text-white select-none ${closing ? "pointer-events-none" : ""}`}>
      <div className="m-wall">
        <main className="m-wall-body">
          <Wordmark flip={flip} />
          <p className="m-sign-sub">{t.flow.productLine}</p>

          <CableNav label={t.flow.navLabel} className="m-title-nav" onCurrent={(key) => lookAtCover(key as CoverShot)}>
            <CableOption
              primary
              preselected
              itemKey="shift"
              testId="title-primary"
              innerRef={primaryRef}
              label={hasProgress ? t.titleScreen.continue : t.flow.startOperation}
              onClick={withMusicStart(() => {
                if (otherCompany) return openScenarioSelect();
                if (useGameStore.getState().telemetry.fresh_session) simPause.rebase({ running: true, speed: 1 });
                // a support game that never started reopens on its briefing
                const live = useGameStore.getState().telemetry;
                if (live.support && live.support.tick === 0 && !live.is_running && live.support.phase !== "finished") openBriefing(live.support.run_id);
                hideTitleScreen();
              })}
            />
            <CableOption itemKey="catalog" testId="new-game" label={t.titleScreen.newGame} onClick={withMusicStart(openCatalog)} />
            <CableOption itemKey="career" testId="career" label={t.career.menu} onClick={withMusicStart(openCareer)} />
            <CableOption itemKey="daily" testId="daily" label={t.support.daily.open} onClick={withMusicStart(openDaily)} />
            <SaveMenu key={player} />
            <CableOption itemKey="hall" label={t.titleScreen.hallOfFame} onClick={withMusicStart(openHallOfFame)} />
            <div className="m-gap" />
            <CableOption minor itemKey="settings" label={t.titleScreen.settings} onClick={withMusicStart(openSettings)} />
            <CableOption minor itemKey="credits" label={t.titleScreen.credits} onClick={withMusicStart(openCredits)} />
          </CableNav>
        </main>

        <footer className="m-skirt">
          {session ? (
            <button type="button" data-testid="sign-out" onClick={signOut} className="m-plate">
              <span className="truncate">{accessText().exit} ({session.account})</span>
            </button>
          ) : (
            <CompanyMenu player={player} onSelect={setPlayer} />
          )}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={muted}
            aria-label={muted ? t.flow.unmuteAudio : t.flow.muteAudio}
            title={muted ? m.soundOff : m.soundOn}
            className="m-switch"
          >
            {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>
          <span className="ml-auto flex min-w-0 flex-col items-end text-right leading-tight">
            <span data-testid="title-server-status" role="status" className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="m-led" data-state={connected ? "up" : offline ? "down" : "wait"} />
              {serverLabel}
            </span>
            <span data-testid="title-version" className="truncate text-xs opacity-75">{formatVersionLine(backendVersion)}</span>
          </span>
        </footer>
      </div>

      {hasProgress && <RunSheet player={player} />}
    </div>
  );
}
