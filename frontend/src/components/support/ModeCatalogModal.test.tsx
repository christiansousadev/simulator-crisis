import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { api } from "../../services/api";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { ModeCatalog } from "../../types/support";
import * as players from "../../utils/playerId";
import * as launches from "../../utils/supportLaunch";
import ModeCatalogModal from "./ModeCatalogModal";

vi.mock("../menu/scenes/ModeScene", () => ({ default: () => null }));

const copy = TRANSLATIONS.en.support.catalog;
const conflict = { kind: "conflict", runId: "current", modeId: "help_desk", gameMode: "support", tick: 4 } as const;

function catalog(score: number): ModeCatalog {
  return {
    tick_seconds_1x: 5,
    modes: ["help_desk", "time_attack"].map((mode_id) => ({
      mode_id, group: "support", rules_version: "v1", duration_ticks: 48, real_seconds_1x: 240,
      difficulties: { standard: { tickets: 12 } }, capabilities: ["events"],
      best: { standard: { score, outcome: "victory", closed: 12, seed: 17, sla: 100, csat: 100 } },
    })),
  };
}

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function reopen(playerId: string) {
  act(() => useSupportStore.getState().closeCatalog());
  vi.mocked(players.getOrCreatePlayerId).mockReturnValue(playerId);
  act(() => useSupportStore.getState().openCatalog());
}

async function briefing(mode = "help_desk") {
  fireEvent.click(await screen.findByTestId(`mode-${mode}`));
  fireEvent.click(screen.getByTestId("catalog-next"));
  return screen.getByTestId("catalog-start");
}

beforeEach(() => {
  vi.spyOn(players, "getOrCreatePlayerId").mockReturnValue("first");
  vi.spyOn(api, "getModes").mockResolvedValue(catalog(351));
  useGameStore.setState({ language: "en" });
  useFlowStore.setState({ difficulty: "standard" });
  useSupportStore.setState({ catalogOpen: true });
});

afterEach(() => vi.restoreAllMocks());

describe("catalog records", () => {
  it("keeps the current company's list while refreshing, but hides it even if the next company's request fails", async () => {
    render(<ModeCatalogModal />);
    await screen.findByText(/351 pts/);
    const refresh = pending<ModeCatalog>();
    vi.mocked(api.getModes).mockReturnValueOnce(refresh.promise).mockRejectedValueOnce(new Error("offline"));
    reopen("first");
    expect(screen.getByText(/351 pts/)).toBeVisible();
    reopen("second");
    expect(screen.queryByText(/351 pts/)).toBeNull();
    const retry = await screen.findByRole("button", { name: copy.retry });
    expect(screen.queryByTestId("mode-help_desk")).toBeNull();
    vi.mocked(api.getModes).mockResolvedValueOnce(catalog(722));
    fireEvent.click(retry);
    await screen.findByText(/722 pts/);
    await act(async () => refresh.resolve(catalog(990)));
    expect(screen.queryByText(/990 pts/)).toBeNull();
    expect(screen.getByText(/722 pts/)).toBeVisible();
  });

  it("ignores a late response even when both requests are for the same company", async () => {
    const old = pending<ModeCatalog>();
    vi.mocked(api.getModes).mockReturnValueOnce(old.promise);
    render(<ModeCatalogModal />);
    reopen("first");
    await screen.findByText(/351 pts/);
    await act(async () => old.resolve(catalog(990)));
    expect(screen.getByText(/351 pts/)).toBeVisible();
    expect(screen.queryByText(/990 pts/)).toBeNull();
  });
});

describe("catalog replacement", () => {
  it("cancels just the confirmation on Escape and returns focus to the unchanged briefing", async () => {
    const launch = vi.spyOn(launches, "launchSupportMode").mockResolvedValue(conflict);
    render(<ModeCatalogModal />);
    const start = await briefing();
    fireEvent.click(screen.getByTestId("catalog-events"));
    fireEvent.click(start);
    const keep = await screen.findByRole("button", { name: copy.keepPlaying });
    expect(keep).toHaveFocus();
    fireEvent.keyDown(keep, { key: "Escape" });
    expect(screen.queryByTestId("replace-confirm")).toBeNull();
    expect(screen.getByTestId("catalog-events")).toBeChecked();
    expect(start).toHaveFocus();
    fireEvent.keyDown(start, { key: "Escape" });
    expect(screen.getByTestId("mode-difficulty-standard")).toHaveFocus();
    expect(launch).toHaveBeenCalledOnce();
  });

  it("discards a conflict from a previous briefing even while a different launch is pending", async () => {
    const old = pending<launches.LaunchOutcome>();
    const next = pending<launches.LaunchOutcome>();
    const launch = vi.spyOn(launches, "launchSupportMode")
      .mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    render(<ModeCatalogModal />);
    fireEvent.click(await briefing());
    fireEvent.click(screen.getByRole("button", { name: copy.back }));
    fireEvent.click(screen.getByRole("button", { name: copy.back }));
    const start = await briefing("time_attack");
    fireEvent.click(start);
    await act(async () => old.resolve(conflict));
    expect(screen.queryByTestId("replace-confirm")).toBeNull();
    expect(start).toBeDisabled();
    expect(launch.mock.calls[0][0].requestId).not.toBe(launch.mock.calls[1][0].requestId);
    await act(async () => next.resolve({ kind: "failed", message: "Try later" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Try later");
    expect(start).toBeEnabled();
  });

  it("clears a pending launch when the catalog closes and reopens", async () => {
    const old = pending<launches.LaunchOutcome>();
    vi.spyOn(launches, "launchSupportMode").mockReturnValueOnce(old.promise);
    render(<ModeCatalogModal />);
    fireEvent.click(await briefing());
    reopen("first");
    await act(async () => old.resolve(conflict));
    const start = await briefing();
    expect(start).toBeEnabled();
    expect(screen.queryByTestId("replace-confirm")).toBeNull();
  });

  it("only sends the run id with explicit confirmation, and reuses its request id for retries", async () => {
    const launch = vi.spyOn(launches, "launchSupportMode")
      .mockResolvedValueOnce(conflict)
      .mockResolvedValueOnce({ kind: "failed", message: "Retry replacement" })
      .mockResolvedValueOnce({ kind: "started", runId: "new" });
    render(<ModeCatalogModal />);
    fireEvent.click(await briefing());
    const confirm = await screen.findByTestId("replace-confirm-btn");
    expect(launch.mock.calls[0][0].replaceRunId).toBeNull();
    fireEvent.click(confirm);
    await screen.findByText("Retry replacement");
    expect(launch.mock.calls[1][0].replaceRunId).toBe("current");
    expect(launch.mock.calls[1][0].requestId).not.toBe(launch.mock.calls[0][0].requestId);
    fireEvent.click(confirm);
    expect(launch.mock.calls[2][0]).toEqual(launch.mock.calls[1][0]);
  });
});
