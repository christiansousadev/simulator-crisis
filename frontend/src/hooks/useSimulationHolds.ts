import { useEffect } from "react";
import { useGameStore } from "../store/useGameStore";
import { simPause } from "../utils/simPause";
import { useSupportStore } from "../store/useSupportStore";

// WHICH SCREENS PAUSE THE SIMULATION WHILE THEY ARE OPEN. Pure so the mapping is unit-testable.
export function pauseReasons(state: {
  titleScreenVisible: boolean;
  pauseMenuOpen: boolean;
  scenarioBriefingOpen: boolean;
  supportBriefingOpen?: boolean;
  catalogOpen?: boolean;
}): string[] {
  const reasons: string[] = [];
  if (state.titleScreenVisible) reasons.push("title");
  if (state.pauseMenuOpen) reasons.push("pause-menu");
  if (state.scenarioBriefingOpen) reasons.push("briefing");
  if (state.supportBriefingOpen) reasons.push("support-briefing");
  if (state.catalogOpen) reasons.push("catalog");
  return reasons;
}

// KEEPS THE BACKEND ENGINE PAUSED UNDER THE TITLE SCREEN, THE PAUSE MENU AND THE SCENARIO
// BRIEFING, AND PUTS THE PRE-OPEN RUN STATE BACK WHEN THE LAST OF THEM CLOSES
export function useSimulationHolds() {
  const titleScreenVisible = useGameStore((s) => s.titleScreenVisible);
  const pauseMenuOpen = useGameStore((s) => s.pauseMenuOpen);
  const scenarioBriefingOpen = useGameStore((s) => s.scenarioBriefing !== null);
  const supportBriefingOpen = useSupportStore((s) => s.briefingRunId !== null);
  const catalogOpen = useSupportStore((s) => s.catalogOpen);
  // wait for the socket: before it connects there may be no backend to talk to at all
  const connected = useGameStore((s) => s.connected);

  useEffect(() => {
    if (!connected) return;
    void simPause.sync(pauseReasons({ titleScreenVisible, pauseMenuOpen, scenarioBriefingOpen, supportBriefingOpen, catalogOpen }));
  }, [connected, titleScreenVisible, pauseMenuOpen, scenarioBriefingOpen, supportBriefingOpen, catalogOpen]);
}
