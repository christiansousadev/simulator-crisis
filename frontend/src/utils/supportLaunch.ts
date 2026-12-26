// HOW A SUPPORT GAME STARTS (B05): catalog -> difficulty -> briefing -> replace confirmation when a
// game is in progress -> POST /api/modes/start -> the office opens PAUSED on the shift briefing.
// The clock only runs when the player presses "Begin shift".

import { ApiError, api } from "../services/api";
import { useFlowStore } from "../store/useFlowStore";
import { useGameStore } from "../store/useGameStore";
import { useSupportStore } from "../store/useSupportStore";
import type { SupportDifficulty, SupportState } from "../types/support";
import { simPause } from "./simPause";
import { playReadySound, playUiConfirmSound } from "./sound";
import { newCommandId, supportErrorMessage } from "./supportCommands";

export type LaunchOutcome =
  | { kind: "started"; runId: string }
  | { kind: "conflict"; runId: string; modeId: string | null; gameMode: string; tick: number }
  | { kind: "failed"; message: string };

export interface SupportLaunch {
  modeId: string;
  difficulty: SupportDifficulty;
  label: string;
  seed?: number | null;
  replaceRunId?: string | null;
  // one request id per user intention: a double click re-sends the same id and gets the same game
  requestId?: string;
  // training options (B04 unexpected events)
  events?: boolean;
  // M11: a career attempt of this promotion mission (the server validates it and draws the seed)
  missionId?: string | null;
  // M12: today's daily challenge (the server decides the seed and the difficulty)
  challengeId?: string | null;
}

// A new attempt keeps its variant. The server supplies the seed in career
// and daily games and decides whether a daily run is official or practice.
export function replayOptions(run: SupportState, label: string): SupportLaunch {
  return {
    modeId: run.mode_id,
    difficulty: run.difficulty,
    label,
    replaceRunId: run.run_id,
    ...(run.variant === "career" ? { missionId: run.mission_id }
      : run.variant === "daily_challenge" ? { challengeId: run.challenge_id }
        : { seed: run.seed, events: run.events_enabled }),
  };
}

// the server's own rule for "a game is in progress" (it will ask before replacing one)
function mayAskToReplace(): boolean {
  const t = useGameStore.getState().telemetry;
  if (t.support) return t.support.phase !== "finished";
  return t.tick > 0 && t.status !== "bankrupted" && t.status !== "victory";
}

export async function launchSupportMode(opts: SupportLaunch): Promise<LaunchOutcome> {
  // the door only closes on a start the player already agreed to: with a game in progress and no
  // confirmation yet, the answer is a question, and the wall must not slam shut just to ask it
  if (opts.replaceRunId || !mayAskToReplace()) useFlowStore.getState().setDeploying(opts.label);
  playUiConfirmSound();
  try {
    const response = await api.startMode({
      request_id: opts.requestId ?? newCommandId(),
      mode_id: opts.modeId,
      difficulty: opts.difficulty,
      ...(opts.missionId ? { variant: "career" as const, mission_id: opts.missionId } : {}),
      ...(opts.challengeId ? { variant: "daily_challenge" as const, challenge_id: opts.challengeId } : {}),
      ...(!opts.missionId && !opts.challengeId && opts.seed !== undefined && opts.seed !== null ? { seed: opts.seed } : {}),
      ...(opts.replaceRunId ? { replace_run_id: opts.replaceRunId } : {}),
      ...(opts.events && !opts.missionId && !opts.challengeId ? { options: { events: true } } : {}),
    });
    const game = useGameStore.getState();
    game.setTelemetry(response.state);
    // the new game is defined to run at 1x once every hold (title, briefing) is released
    simPause.rebase({ running: true, speed: 1 });
    const support = response.state.support;
    const ui = useSupportStore.getState();
    ui.resetForRun();
    ui.setLastStart({ modeId: opts.modeId, difficulty: opts.difficulty, seed: support?.seed ?? null, missionId: opts.missionId ?? null });
    ui.setCareerReceipt(null);
    ui.closeCareer();
    ui.closeDaily();
    ui.openBriefing(response.run_id);
    ui.closeCatalog();
    game.closeScenarioSelect();
    game.closePauseMenu();
    if (useGameStore.getState().titleScreenVisible) game.hideTitleScreen();
    playReadySound();
    return { kind: "started", runId: response.run_id };
  } catch (err) {
    if (err instanceof ApiError && err.code === "active_session") {
      return {
        kind: "conflict",
        runId: String(err.params.run_id ?? ""),
        modeId: (err.params.mode_id as string | null) ?? null,
        gameMode: String(err.params.game_mode ?? "classic"),
        tick: Number(err.params.tick ?? 0),
      };
    }
    return { kind: "failed", message: supportErrorMessage(err) };
  } finally {
    useFlowStore.getState().setDeploying(null);
  }
}

// "Begin shift": close the briefing and run the clock at 1x
export async function beginSupportShift(): Promise<void> {
  useSupportStore.getState().closeBriefing();
  await simPause.settled();
  try {
    if (!useGameStore.getState().telemetry.is_running) await api.startSimulation();
  } catch {
    // the topbar play button stays available
  }
}
