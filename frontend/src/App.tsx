import "./game.css";
import { effectiveQuality, useDisplay } from "./store/useDisplay";
import { useEffect, useRef } from "react";
import AchievementToast from "./components/common/AchievementToast";
import FloatingCombatText from "./components/common/FloatingCombatText";
import IncidentResolutionSummary from "./components/common/IncidentResolutionSummary";
import ImpactFlash from "./components/common/ImpactFlash";
import BottomDock from "./components/layout/BottomDock";
import CorporateNewsTicker from "./components/layout/CorporateNewsTicker";
import ScreenTransition from "./components/layout/ScreenTransition";
import Topbar from "./components/layout/Topbar";
import CABDilemmaModal from "./components/modals/CABDilemmaModal";
import OnboardingModal from "./components/modals/OnboardingModal";
import TitleScreen from "./components/modals/TitleScreen";
import AcademyModal from "./components/tutorial/AcademyModal";
import GlossaryModal from "./components/tutorial/GlossaryModal";
import ServiceMapView from "./components/map/ServiceMapView";
import IsometricOffice from "./components/office/IsometricOffice";
import LazyDialogs from "./components/flow/LazyDialogs";
import LazyModalHost from "./components/flow/LazyModalHost";
import { HallOfFameModal, PostMatchDebriefModal, preloadGameplayChunks, ScenarioSelectModal } from "./components/flow/lazyModals";
import { usePresenceFlag } from "./hooks/usePresence";
import { useRunAchievements } from "./hooks/useRunAchievements";
import { useSimulationHolds } from "./hooks/useSimulationHolds";
import { useFlowStore } from "./store/useFlowStore";
import { useBackgroundMusic } from "./hooks/useBackgroundMusic";
import { useGameAudio } from "./hooks/useGameAudio";
import { useGameShortcuts } from "./hooks/useGameShortcuts";
import { useScenarioObjectives } from "./hooks/useScenarioObjectives";
import { useSimulationSocket } from "./hooks/useSimulationSocket";
import { useGameStore } from "./store/useGameStore";
import { computeDefconLevel } from "./utils/defcon";
import CareerModal from "./components/support/CareerModal";
import { CareerPromotionOverlay } from "./components/support/CareerReceipt";
import ModeCatalogModal from "./components/support/ModeCatalogModal";
import SupportDock from "./components/support/SupportDock";
import SupportTopbar from "./components/support/SupportTopbar";
import TicketPanel from "./components/support/TicketPanel";
import EventBanner from "./components/support/EventBanner";
import { SupportAbandonDialog, SupportBriefing, SupportHistoryModal, SupportResultModal } from "./components/support/SupportOverlays";
import { SurvivalSummary } from "./components/support/SurvivalPanels";
import { ManagementSummary } from "./components/support/ManagementPanels";
import { DailyModal } from "./components/support/DailyPanels";
import { useSupportSession } from "./hooks/useSupportSession";

// every dialog that is not needed for the first paint is code-split in components/flow/lazyModals.ts
// (LazyDialogs + the hosts below); the title screen warms the chunks while idle, and LazyModalHost
// shows a skeleton if one is still arriving. CAB stays eager (a timed decision never waits on a chunk); the live incident dialogs are fetched the
// moment the title is dismissed.

// how long the title screen stays mounted to play its exit
const TITLE_EXIT_MS = 420;
// how long the HUD entrance classes stay on the root after the title is dismissed
const OFFICE_INTRO_MS = 1300;

export default function App() {
  useSimulationSocket();
  useGameAudio();
  useBackgroundMusic();
  useScenarioObjectives();
  useGameShortcuts();
  useSimulationHolds();
  useRunAchievements();
  useSupportSession();
  // an IT support game owns the session: its own top bar, queue dock and ticket panel (B05)
  const supportMode = useGameStore((s) => Boolean(s.telemetry.support));

  const status = useGameStore((s) => s.telemetry.status);
  // select the derived level only: subscribing to the whole telemetry object re-rendered the
  // entire tree (office svg, dock, every modal) on every single tick
  const defconLevel = useGameStore((s) => computeDefconLevel(s.telemetry));
  const reducedMotionPref = useGameStore((s) => s.reducedMotionPref);
  const titleScreenVisible = useGameStore((s) => s.titleScreenVisible);
  const language = useGameStore((s) => s.language);
  const hallOfFameOpen = useGameStore((s) => s.hallOfFameOpen);
  const closeHallOfFame = useGameStore((s) => s.closeHallOfFame);
  const scenarioSelectOpen = useGameStore((s) => s.scenarioSelectOpen);
  const closeScenarioSelect = useGameStore((s) => s.closeScenarioSelect);
  const officeIntro = useFlowStore((s) => s.officeIntro);
  const title = usePresenceFlag(titleScreenVisible, TITLE_EXIT_MS);
  const stageView = useGameStore((s) => s.stageView);
  const highContrast = useGameStore((s) => s.highContrast);
  const colorblindSafe = useGameStore((s) => s.colorblindSafe);
  const rootRef = useRef<HTMLDivElement>(null);
  const { quality, effects, largeText } = useDisplay();
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.quality = effectiveQuality(quality, navigator.hardwareConcurrency);
    html.dataset.effects = String(effects);
    html.dataset.largeText = String(largeText);
  }, [quality, effects, largeText]);

  // mirror the effective reduced-motion choice onto <html> so the CSS rules in index.css apply
  useEffect(() => {
    const el = document.documentElement;
    if (reducedMotionPref === "system") el.removeAttribute("data-reduce-motion");
    else el.setAttribute("data-reduce-motion", reducedMotionPref);
  }, [reducedMotionPref]);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.highContrast = String(highContrast);
    html.dataset.colorblindSafe = String(colorblindSafe);
  }, [highContrast, colorblindSafe]);

  // keep <html lang> in step with the language setting (screen readers pick the voice from it)
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // the live-incident dialogs are lazy chunks: fetch them as soon as the player enters the office
  useEffect(() => {
    if (!titleScreenVisible) preloadGameplayChunks();
  }, [titleScreenVisible]);

  // title -> office: wipe line, then the HUD slides in piece by piece (classes on the root)
  const titleWasVisible = useRef(titleScreenVisible);
  useEffect(() => {
    const was = titleWasVisible.current;
    titleWasVisible.current = titleScreenVisible;
    if (!was || titleScreenVisible) return;
    const flow = useFlowStore.getState();
    flow.markTitleLeaving();
    flow.beginOfficeIntro();
    const timer = setTimeout(() => useFlowStore.getState().endOfficeIntro(), OFFICE_INTRO_MS);
    return () => clearTimeout(timer);
  }, [titleScreenVisible]);

  // screen shake lives on the office scene itself (useSceneShake in IsometricOffice), so the HUD
  // around it never trembles

  // modals reachable from the title screen or gameplay
  const alwaysMountedModals = (
    <>
      <LazyModalHost open={hallOfFameOpen} onCancel={closeHallOfFame}>
        <HallOfFameModal />
      </LazyModalHost>
      <LazyModalHost open={scenarioSelectOpen} onCancel={closeScenarioSelect}>
        <ScenarioSelectModal />
      </LazyModalHost>
      <LazyDialogs />
      <ModeCatalogModal />
      <SupportHistoryModal />
      <CareerModal />
      <CareerPromotionOverlay />
    </>
  );

  return (
    <div
      ref={rootRef}
      data-high-contrast={highContrast || undefined}
      data-colorblind-safe={colorblindSafe || undefined}
      className={`h-screen w-screen flex flex-col overflow-hidden select-none relative ${officeIntro ? "office-intro" : ""}`}
    >
      {!titleScreenVisible && <>
      <div className="defcon-vignette" data-defcon={defconLevel} />
      {effects && <ImpactFlash />}
      <IncidentResolutionSummary />

      {supportMode ? <SupportTopbar /> : <Topbar />}
      {!supportMode && <CorporateNewsTicker />}
      </>}
      {/* wrapper for the title's slow camera drift: a transform on this div never touches the
          office's own pan/zoom camera inside it */}
      <div className={`flex-1 min-h-0 flex flex-col overflow-hidden ${titleScreenVisible ? "title-stage" : ""}`} aria-hidden={titleScreenVisible || undefined}>
        <div className={`flex-1 min-h-0 flex flex-col ${title.mounted ? (title.closing ? "flow-title-drift-out" : "flow-title-drift") : ""}`}>
          {!titleScreenVisible && stageView === "graph" && !supportMode ? <ServiceMapView /> : <IsometricOffice />}
        </div>
      </div>
      {!titleScreenVisible && (supportMode ? <SupportDock /> : <BottomDock />)}
      {!titleScreenVisible && supportMode && (
        <>
          <TicketPanel />
          <EventBanner />
          <SupportBriefing />
          <SurvivalSummary />
          <ManagementSummary />
          <DailyModal />
          <SupportResultModal />
          <SupportAbandonDialog />
        </>
      )}
      {/* one polite announcement per support event batch (sound is never the only cue) */}
      <div id="support-announcer" role="status" aria-live="polite" className="sr-only" />

      <FloatingCombatText />
      {/* Living Main Menu Overlay */}
      {title.mounted && <TitleScreen closing={title.closing} />}
      <ScreenTransition />

      {!titleScreenVisible && !supportMode && <CABDilemmaModal />}
      <OnboardingModal />
      <AcademyModal />
      <GlossaryModal />
      <AchievementToast />
      {alwaysMountedModals}

      {(status === "bankrupted" || status === "victory") && (
        <LazyModalHost open>
          <PostMatchDebriefModal />
        </LazyModalHost>
      )}
    </div>
  );
}
