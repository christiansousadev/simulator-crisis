import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { TRANSLATIONS } from "../../i18n/translations";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CareerReceipt, CareerView, SupportState, SupportTicket, TimeModeState } from "../../types/support";
import * as sound from "../../utils/sound";
import { officeLife } from "../office/behaviour/officeLife";
import { CareerPromotionOverlay, CareerReceiptCard, useCareerReceiptSync } from "./CareerReceipt";
import { TimeBriefing, TimeDockPanel, TimeScoreCard, TimeStrip, TimeTicketFacts } from "./TimePanels";

vi.mock("../../hooks/useReducedMotion", () => ({ useReducedMotion: vi.fn(() => false) }));

const initial = useGameStore.getState().telemetry;
const t = TRANSLATIONS.en;
const receipt: CareerReceipt = {
  run_id: "promotion-run", mode_id: "help_desk", mission_id: "first_shift", difficulty: "intern",
  outcome: "victory", xp_before: 0, xp_awarded: 100, xp_after: 100, promoted: true,
  rank_before: "intern", rank_after: "analyst_n1", rewards: ["training"],
  conditions: [], acknowledged: false, reason: null, rules_version: "1.0.0", recorded_at: null,
};

function live(support: SupportState) {
  act(() => useGameStore.setState({ telemetry: { ...initial, support } }));
}

beforeEach(() => {
  useGameStore.setState({ language: "en" });
  useSupportStore.setState({ careerReceipt: null, careerOpen: false });
  vi.mocked(useReducedMotion).mockReturnValue(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  useGameStore.setState({ telemetry: initial });
  useSupportStore.setState({ careerReceipt: null, careerOpen: false });
});

describe("career receipts", () => {
  it("explains a missed target and shows the measured value without awarding a promotion", () => {
    const { rerender } = render(<CareerReceiptCard receipt={{
      ...receipt, promoted: false, rank_after: "intern", reason: "condition_missing",
      conditions: [
        { requirement_id: "sla", measure: "sla", minimum: 80, value: 75, victory: false, met: false },
        { requirement_id: "win", measure: null, minimum: 1, value: null, victory: true, met: true },
      ],
    }} />);
    const details = screen.getByTestId("career-receipt-conditions");
    expect(details).toHaveTextContent("75");
    expect(details).toHaveTextContent("80");
    expect(details).toHaveTextContent(t.career.receipt.conditionMissed);
    expect(details).toHaveTextContent(t.career.receipt.conditionMet);
    expect(screen.getByTestId("career-receipt-reason")).toHaveTextContent(t.career.receipt.reason.condition_missing);
    rerender(<CareerReceiptCard receipt={receipt} />);
    expect(screen.getByTestId("career-receipt")).toHaveAttribute("data-promoted", "true");
    expect(screen.getByTestId("career-receipt-xp")).toHaveTextContent("100");
    expect(screen.queryByTestId("career-receipt-reason")).toBeNull();
  });

  it.each([true, false])("recovers a pending promotion once, reduced motion %s", async (reduced) => {
    vi.mocked(useReducedMotion).mockReturnValue(reduced);
    vi.spyOn(api, "getCareer").mockResolvedValue({ pending_receipt: receipt } as CareerView);
    const ack = vi.spyOn(api, "ackCareerReceipt").mockResolvedValue({ ok: true });
    const celebrate = vi.spyOn(officeLife, "celebratePromotion").mockImplementation(() => undefined);
    const { rerender } = render(<CareerPromotionOverlay />);
    const overlay = await screen.findByTestId("career-promotion");
    expect(within(overlay).getByRole("status")).toHaveTextContent(t.career.ranks.analyst_n1.title);
    expect(overlay.hasAttribute("data-reduced")).toBe(reduced);
    rerender(<CareerPromotionOverlay />);
    expect(celebrate).toHaveBeenCalledTimes(reduced ? 0 : 1);
    fireEvent.click(screen.getByTestId(reduced ? "career-promotion-open" : "career-promotion-continue"));
    expect(ack).toHaveBeenCalledWith(receipt.run_id);
    expect(useSupportStore.getState().careerOpen).toBe(reduced);
    expect(useSupportStore.getState().careerReceipt?.acknowledged).toBe(true);
    await waitFor(() => expect(screen.queryByTestId("career-promotion")).toBeNull());
  });

  it("retries a failed read and ignores another run's pending promotion", async () => {
    vi.useFakeTimers();
    const other = { ...receipt, run_id: "other" };
    const get = vi.spyOn(api, "getCareer")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ pending_receipt: other } as CareerView)
      .mockResolvedValueOnce({ pending_receipt: other, history: { items: [other, receipt] } } as CareerView);
    const game = { variant: "career", run_id: receipt.run_id } as SupportState;
    live(game);
    renderHook(() => useCareerReceiptSync());
    expect(get).not.toHaveBeenCalled();
    live({ ...game, result: { outcome: "victory" } } as SupportState);
    await act(async () => { await vi.advanceTimersByTimeAsync(1200); });
    expect(useSupportStore.getState().careerReceipt).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(800); });
    expect(get).toHaveBeenCalledTimes(3);
    expect(useSupportStore.getState().careerReceipt?.run_id).toBe(receipt.run_id);
  });
});

const score = { service: 800, penalty: 0, time_bonus: 40, total: 840, closed_on_time: 8, closed_late: 0, reopenings: 0 };
function clock(tick: number, extra: Partial<TimeModeState> = {}): SupportState {
  const waves = [0, 10, 20, 30].map((at, index) => ({ index, count: 2, tick: at, released: at <= tick, tickets: [] }));
  return {
    mode_id: "time_attack", run_id: "timer", start_minute: 480, end_tick: 48, tick, seed: 909,
    phase: extra.score ? "finished" : "active", result: extra.score ? { outcome: "victory" } : null,
    mode_state: { waves, next_wave: waves.find(w => !w.released) ?? null, final_minutes: tick >= 42,
      ticks_left: 48 - tick, open_p1: [], released: waves.filter(w => w.released).length * 2, total: 8, ...extra },
  } as unknown as SupportState;
}

describe("time attack score and announcements", () => {
  const tt = t.support.time;
  it("announces a wave and the start of the final minutes once, then hides the warning", () => {
    const tick = vi.spyOn(sound, "playCountdownTickSound").mockImplementation(() => undefined);
    live(clock(0));
    const { container } = render(<TimeStrip />);
    const announcement = container.querySelector('[aria-live="polite"]');
    expect(announcement).toBeEmptyDOMElement();
    live(clock(10));
    expect(announcement).toHaveTextContent(tt.announceWave(2, 2));
    live(clock(42, { open_p1: ["T-007"] }));
    expect(announcement).toHaveTextContent(tt.announceFinal(30, 1));
    live(clock(43));
    expect(screen.getByTestId("time-final")).toHaveTextContent(tt.finalMinutes(25, 0));
    expect(tick).toHaveBeenCalledTimes(1);
    live(clock(44, { score }));
    expect(screen.queryByTestId("time-final")).toBeNull();
  });

  it("keeps an estimate separate from the official early finish and the time limit", () => {
    const start = clock(0, { estimate: { ...score, time_bonus: 0, total: 800 }, open_p1: ["T-001"] });
    const { rerender } = render(<><TimeBriefing support={start} /><TimeDockPanel support={start} /><TimeScoreCard support={start} /></>);
    expect(screen.getByTestId("time-briefing")).toHaveTextContent(tt.bonusRule);
    expect(screen.getByTestId("time-next")).toHaveTextContent("08:50");
    expect(screen.getByTestId("time-wave-1")).toHaveAttribute("data-released", "false");
    expect(screen.getByTestId("time-estimate")).toHaveTextContent(tt.estimateNote);
    expect(screen.queryByTestId("time-score")).toBeNull();
    const early = clock(44, { score, end_reason: "all_closed", final_tick: 44 });
    rerender(<><TimeDockPanel support={early} /><TimeScoreCard support={early} /></>);
    expect(screen.getByTestId("time-next")).toHaveTextContent(tt.allReleased);
    expect(screen.getByTestId("time-estimate")).not.toHaveTextContent(tt.estimateNote);
    expect(screen.getByTestId("time-score")).toHaveTextContent("11:40");
    expect(screen.getByTestId("time-score")).toHaveAttribute("data-total", "840");
    const timeout = clock(48, { score: { ...score, time_bonus: 0, total: 800 } });
    rerender(<TimeScoreCard support={timeout} />);
    expect(screen.getByTestId("time-score")).toHaveAttribute("data-reason", "time_up");
    expect(screen.getByTestId("time-score")).toHaveTextContent(tt.noBonus);
  });

  it("does not reveal unknown estimates or hide a legitimate zero score", () => {
    const ticket = { hints: {} } as SupportTicket;
    const { rerender } = render(<TimeTicketFacts ticket={ticket} />);
    expect(screen.queryByTestId("time-ticket-facts")).toBeNull();
    rerender(<TimeTicketFacts ticket={{ ...ticket, estimate_ticks: 3, points: 0, hints: { suggested_tier: "N2" } }} />);
    const facts = screen.getByTestId("time-ticket-facts");
    expect(facts).toHaveTextContent(tt.estimate(15));
    expect(facts).toHaveTextContent(tt.suggestedTier("N2"));
    expect(facts).toHaveTextContent(tt.points(0));
  });
});
