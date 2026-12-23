import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { SupportRecord, SupportState } from "../../types/support";
import { SupportHistoryModal } from "./SupportOverlays";
import { SurvivalResult } from "./SurvivalPanels";

const ratio = { numerator: 8, denominator: 8, value: 100 };
const record: SupportRecord = {
  mode_id: "time_attack", run_id: "record", variant: "standalone", rules_version: "1.0.0",
  difficulty: "intern", seed: 909, outcome: "victory", finished_tick: 42, closed: 8,
  sla: 100, csat: 100, score: 580, position: 1, recorded_at: "2026-01-04T12:00:00+00:00", daily: null,
  result: {
    outcome: "victory", finished_tick: 42, decisions: 31, insights: [],
    summary: { score: { total: 580 }, script_version: "ta-1" },
    objectives: [{ id: "closed", value: 8, target: 7, met: true }],
    metrics: {
      tick: 42, tickets_total: 8, closed: 8, sla: ratio, csat: ratio, tme_minutes: ratio, tma_minutes: ratio,
      lead_time_minutes: ratio, fcr: ratio, reopen_rate: ratio, refusals_total: 0,
      backlog: { open: 0, overdue: 0, oldest_ticket_id: null, by_priority: { P1: 0, P2: 0, P3: 0, P4: 0 } },
    },
  },
};

beforeEach(() => {
  useGameStore.setState({ language: "en" });
  useSupportStore.setState({ historyOpen: true });
});

afterEach(() => { vi.restoreAllMocks(); });

describe("personal support history", () => {
  it.each(["en", "pt-BR", "es"] as const)("shows the previous comparable loss beside the current survival score (%s)", (language) => {
    const t = TRANSLATIONS[language].support.survival;
    useGameStore.setState({ language });
    const previous = { shifts_complete: 2, total: 1490, reopenings: 1 };
    const support = {
      mode_id: "survival",
      mode_state: {
        end_reason: "queue", collapse: { reason: "queue", open: 21, limit: 20 },
        score: { shifts_complete: 1, closed_in_sla: 12, crises_on_time: 1, stability: 60, total: 730 },
      },
      result: { ...record.result, outcome: "defeat", summary: { previous_best: previous } },
    } as unknown as SupportState;
    const { rerender } = render(<SurvivalResult support={support} />);
    expect(screen.getByTestId("survival-previous-best")).toHaveTextContent(t.previousBest(2, 1490, 1));
    expect(screen.getByTestId("survival-result")).toHaveAttribute("data-total", "730");
    expect(screen.getByTestId("survival-collapse")).toHaveTextContent(t.collapseQueue(21, 20));
    rerender(<SurvivalResult support={{ ...support, result: { ...support.result!, summary: { previous_best: null } } }} />);
    expect(screen.getByTestId("survival-previous-best")).toHaveTextContent(t.firstLoss);
    rerender(<SurvivalResult support={{ ...support, result: record.result }} />);
    expect(screen.queryByTestId("survival-previous-best")).toBeNull();
  });

  it.each(["en", "pt-BR", "es"] as const)("reviews a ranked result without replacing the session (%s)", async (language) => {
    const t = TRANSLATIONS[language].support;
    useGameStore.setState({ language });
    vi.spyOn(api, "supportRecords").mockResolvedValue([record]);
    const before = useGameStore.getState().telemetry;
    render(<SupportHistoryModal />);
    const review = await screen.findByRole("button", { expanded: false });
    expect(review).toHaveTextContent(t.history.position(1));
    expect(review).toHaveTextContent(t.history.seed(909));
    expect(review).toHaveTextContent(t.time.points(580));
    expect(review).toHaveTextContent("ta-1");
    expect(review).not.toHaveTextContent("Invalid Date");
    fireEvent.click(review);
    expect(screen.getByTestId("result-objectives")).toHaveTextContent(t.result.met);
    expect(screen.getByTestId("support-indicators")).toBeVisible();
    fireEvent.click(review);
    expect(screen.queryByTestId("result-objectives")).toBeNull();
    expect(useGameStore.getState().telemetry).toBe(before);
  });

  it("shows the official daily score and distinguishes a base victory from the missed extra goal", async () => {
    const t = TRANSLATIONS.en.support;
    vi.spyOn(api, "supportRecords").mockResolvedValue([{
      ...record, variant: "daily_challenge", position: null,
      daily: { date: "2026-01-04", kind: "official", points: 400, status: "defeat", extra_met: false },
    }]);
    render(<SupportHistoryModal />);
    const review = await screen.findByRole("button", { expanded: false });
    expect(review).toHaveTextContent(t.daily.officialLabel);
    expect(review).toHaveTextContent(t.result.defeat);
    expect(review).toHaveTextContent(t.daily.points(400));
    expect(review).not.toHaveTextContent(t.time.points(580));
    fireEvent.click(review);
    expect(screen.getByTestId("support-history")).toHaveTextContent(t.daily.baseWon);
    expect(screen.getByTestId("support-history")).toHaveTextContent(t.daily.extraMissed);
  });
});
