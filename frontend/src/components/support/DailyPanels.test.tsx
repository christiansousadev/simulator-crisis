import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { DailyAttempt, DailyView, SupportState } from "../../types/support";
import { getOrCreatePlayerId } from "../../utils/playerId";
import * as launches from "../../utils/supportLaunch";
import SaveMenu from "../modals/SaveMenu";
import { useConfirmReplacement } from "../modals/useConfirmReplacement";
import { DailyModal } from "./DailyPanels";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";

const challenge = {
  challenge_id: "daily_20260104", date: "2026-01-04", row: 3, code: "service_sprint",
  mode_id: "time_attack", seed: 20260104, difficulty: "standard", rules_version: "v1",
  extra: { fact: "first_response", minimum: 1 },
} as const;

const view: DailyView = {
  server_time: "2026-01-04T12:00:00Z", next_change: "2026-01-05T00:00:00Z",
  edition: challenge, official_available: true, official_attempt: null, streak: 0, history: [], best: [], board: "mine",
};

function ReplacementTest({ onStart }: { onStart: () => void }) {
  const { guard, confirmation } = useConfirmReplacement();
  return <><button onClick={() => guard(onStart)}>Classic</button>{confirmation}</>;
}

beforeEach(() => {
  const support = {
    run_id: "current", variant: "daily_challenge", challenge_id: challenge.challenge_id, daily_kind: "official",
    mode_id: "time_attack", tick: 3, phase: "running",
  } as SupportState;
  useGameStore.setState((s) => ({
    language: "en", titleScreenVisible: true,
    telemetry: { ...s.telemetry, tick: 3, run_id: "current", support, player_id: getOrCreatePlayerId() },
  }));
  useSupportStore.setState({ dailyOpen: true, briefingRunId: null });
});

afterEach(() => vi.restoreAllMocks());

describe("daily attempt safeguards", () => {
  it.each(["en", "pt-BR", "es"] as const)("only warns about forfeiting the active official run (%s)", (language) => {
    useGameStore.setState({ language });
    const { rerender } = render(<OfficialAttemptWarning runId="current" />);
    expect(screen.getByRole("alert")).toHaveTextContent(TRANSLATIONS[language].support.daily.forfeitWarning);
    rerender(<OfficialAttemptWarning runId="another" />);
    expect(screen.queryByRole("alert")).toBeNull();
    const { telemetry } = useGameStore.getState();
    useGameStore.setState({ telemetry: { ...telemetry, support: { ...telemetry.support!, daily_kind: "practice" } } });
    rerender(<OfficialAttemptWarning runId="current" />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks the server again after a failed load", async () => {
    const daily = vi.spyOn(api, "daily").mockRejectedValueOnce(new Error("offline")).mockResolvedValue(view);
    render(<DailyModal />);
    fireEvent.click(await screen.findByRole("button", { name: TRANSLATIONS.en.support.catalog.retry }));
    expect(await screen.findByTestId("daily-start")).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(daily).toHaveBeenCalledTimes(2);
  });

  it.each([2, 30])("keeps the official row visible exactly once after %i practice attempts", async (count) => {
    const official: DailyAttempt = {
      ...challenge, run_id: "original", kind: "official", status: "defeat", base_outcome: "defeat",
      extra_met: false, challenge_won: false, points: 175, closed_in_sla: 1, closed_late: 3, reopenings: 0, final_tick: 48,
    };
    const practice = Array.from({ length: count }, (_, i) => ({
      ...official, run_id: `practice-${i}`, kind: "practice" as const, points: 100,
    }));
    vi.spyOn(api, "daily").mockResolvedValue({
      ...view, official_available: false, official_attempt: official, history: [...practice, official].slice(0, 30),
    });
    useGameStore.setState((s) => ({ telemetry: { ...s.telemetry, support: null } }));
    render(<DailyModal />);
    expect(await screen.findByTestId("daily-attempt-official")).toHaveTextContent("175 pts");
    expect(screen.getAllByTestId("daily-attempt-practice")).toHaveLength(Math.min(count, 8));
  });

  it("resumes the current official attempt without posting a second launch", async () => {
    vi.spyOn(api, "daily").mockResolvedValue({ ...view, official_available: false });
    const start = vi.spyOn(launches, "launchSupportMode");
    render(<DailyModal />);
    await screen.findByTestId("daily-edition");
    expect(screen.getByTestId("daily-availability")).toHaveTextContent("Official attempt");
    fireEvent.click(screen.getByTestId("daily-start"));
    expect(start).not.toHaveBeenCalled();
    expect(useGameStore.getState().titleScreenVisible).toBe(false);
    expect(useSupportStore.getState().dailyOpen).toBe(false);
  });

  it("requests replacement only after the player confirms the run identified by the server", async () => {
    vi.spyOn(api, "daily").mockResolvedValue(view);
    useGameStore.setState((s) => ({ telemetry: { ...s.telemetry, support: null } }));
    const start = vi.spyOn(launches, "launchSupportMode")
      .mockResolvedValueOnce({ kind: "conflict", runId: "another", modeId: "help_desk", gameMode: "support", tick: 4 })
      .mockResolvedValueOnce({ kind: "started", runId: "daily" });
    render(<DailyModal />);
    await screen.findByTestId("daily-edition");
    fireEvent.click(screen.getByTestId("daily-start"));
    const confirm = await screen.findByTestId("daily-replace-confirm");
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0][0].replaceRunId).toBeUndefined();
    fireEvent.click(confirm);
    expect(start.mock.calls[1][0].replaceRunId).toBe("another");
    await vi.waitFor(() => expect(useSupportStore.getState().dailyOpen).toBe(false));
  });

  it("disables saving and loading over the running challenge and explains why", async () => {
    vi.spyOn(api, "saves").mockResolvedValue([{
      slot: 1, name: "Previous", tick: 1, saved_at: "2026-01-01", scenario_id: null, difficulty: "intern", budget: 500,
    }]);
    render(<SaveMenu />);
    fireEvent.click(screen.getByTestId("open-saves"));
    await screen.findByTestId("save-slot-1");
    expect(screen.getByText(/Saved games are off/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Load" })).toBeDisabled();
    for (const button of screen.getAllByRole("button", { name: "Save" })) expect(button).toBeDisabled();
  });

  it("does not discard a daily attempt when a classic launch is cancelled", () => {
    const start = vi.fn();
    render(<ReplacementTest onStart={start} />);
    fireEvent.click(screen.getByText("Classic"));
    expect(screen.getByRole("alert")).toHaveTextContent(TRANSLATIONS.en.support.daily.forfeitWarning);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Classic"));
    fireEvent.click(screen.getByTestId("classic-replace-confirm"));
    expect(start).toHaveBeenCalledOnce();
  });
});
