import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLanguage } from "../../i18n/loadLanguage";
import { useGameStore } from "../../store/useGameStore";
import { FAKE_TIMERS_WITH_CLOCK } from "../../test/advanceWorld";
import type { ManagementContract, SupportState } from "../../types/support";
import { ManagementSummary } from "../support/ManagementPanels";
import { BoardroomContact, ContractVisit } from "./ContractScene";
import { RECEPTION_ORIGIN } from "./officeGeometry";

const initial = useGameStore.getState();
const clinic: ManagementContract = {
  contract_id: "C-03", client_id: "clinic", monthly: 800_000, daily: 40_000, sla: 85, status: "pending",
  streak: 0, reason: null, credit_used: false, start_shift: 2, ended_shift: null, billed: 0,
};
const market: ManagementContract = {
  ...clinic, contract_id: "C-02", client_id: "market", monthly: 400_000, daily: 20_000, sla: 80,
  status: "at_risk", streak: 1, reason: ["sla"], start_shift: 1,
};
const lost: ManagementContract = { ...market, status: "cancelled", ended_shift: 5, streak: 2 };

function frame(contracts: ManagementContract[], shift = 1, phase = "active", extras: Partial<SupportState> = {}) {
  const support = {
    run_id: "company", mode_id: "managed_services", phase: "running", shift_tick: 0, tick: 0,
    events: [{ seq: 1, tick: 0, kind: "contract_signed", data: { contract: clinic.contract_id } }],
    mode_state: {
      shift, phase, contracts, next_shift_events: [], balance: 100_000, projection: { final_balance: 0, remaining_shifts: 1 },
      shift_reports: [{
        shift, morale_before: 70, morale: 68, changes: [],
        reviews: [{ contract_id: "C-02", client_id: "market", sla: 0, csat: null, verdict: "bad", reasons: ["sla"] }],
      }],
    },
    ...extras,
  } as SupportState;
  useGameStore.setState({ telemetry: { ...initial.telemetry, support } });
}

function Office() {
  return (
    <svg>
      <ContractVisit originX={RECEPTION_ORIGIN.x} originY={RECEPTION_ORIGIN.y} />
      <BoardroomContact x={4.4} y={10.6} />
    </svg>
  );
}

describe("M07 contract scenes", () => {
  beforeEach(() => {
    vi.useFakeTimers(FAKE_TIMERS_WITH_CLOCK);
    useGameStore.setState({ language: "en", reducedMotionPref: "off" });
  });
  afterEach(() => {
    cleanup();
    useGameStore.setState(initial, true);
    vi.useRealTimers();
  });

  it("plays one visit for a confirmed contract, keeping the same visitor across telemetry updates", () => {
    frame([]);
    const { getByTestId, queryByTestId } = render(<Office />);
    expect(queryByTestId("contract-visit")).toBeNull();
    act(() => frame([clinic]));
    const visit = getByTestId("contract-visit");
    expect(visit).toHaveAttribute("data-client", "clinic");
    expect(visit).toHaveTextContent("Medical clinic");
    expect(visit).toHaveTextContent("starts on day 2");
    act(() => vi.advanceTimersByTime(180));
    expect(visit).toHaveAttribute("data-step", "approach");
    const actor = visit.querySelector("[data-actor='contract-visitor']");
    expect(Number(actor?.getAttribute("data-travel-ms"))).toBeGreaterThan(0);
    act(() => vi.advanceTimersByTime(1400));
    expect(visit).toHaveAttribute("data-step", "greet");
    act(() => frame([clinic], 1, "active", { tick: 2, events: [] }));
    act(() => vi.advanceTimersByTime(800));
    expect(visit).toHaveAttribute("data-step", "sign");
    expect(visit.querySelector(".ol-contract-ink")).toBeTruthy();
    expect(actor).toHaveAttribute("data-task", "contract-sign");
    act(() => vi.advanceTimersByTime(1350));
    expect(visit).toHaveAttribute("data-step", "thanks");
    act(() => vi.advanceTimersByTime(800));
    expect(visit).toHaveAttribute("data-step", "exit");
    act(() => vi.advanceTimersByTime(1600));
    expect(queryByTestId("contract-visit")).toBeNull();
    act(() => frame([clinic], 1, "active", { tick: 3 }));
    expect(queryByTestId("contract-visit")).toBeNull();
  });

  it("keeps a static signed document with reduced motion until the client is active", async () => {
    await loadLanguage("pt-BR");
    useGameStore.setState({ language: "pt-BR", reducedMotionPref: "on" });
    frame([clinic]);
    const { getByTestId, queryByTestId } = render(<Office />);
    const visit = getByTestId("contract-visit");
    expect(visit).toHaveAttribute("data-step", "signed");
    expect(visit).toHaveTextContent("Clínica médica");
    expect(visit.querySelector("[data-actor='contract-visitor']")).toHaveAttribute("data-travel-ms", "0");
    expect(visit.querySelector(".ol-contract-ink")).toBeNull();
    act(() => vi.advanceTimersByTime(6000));
    expect(visit).toBeInTheDocument();
    act(() => frame([{ ...clinic, status: "active" }], 2));
    expect(queryByTestId("contract-visit")).toBeNull();
  });

  it("does not replay a stale signature or show contracts outside a live company", () => {
    frame([clinic], 1, "active", { tick: 37 });
    const { queryByTestId } = render(<Office />);
    expect(queryByTestId("contract-visit")).toBeNull();
    act(() => frame([clinic, market], 4, "summary", { mode_id: "it_management" }));
    expect(queryByTestId("contract-call")).toBeNull();
    act(() => frame([lost], 5, "summary", { phase: "finished" }));
    expect(queryByTestId("contract-call")).toBeNull();
  });

  it("shows the risk and the actual monthly loss in the review, with a call surviving the summary", () => {
    frame([market], 4, "summary");
    const { getByTestId, queryByTestId } = render(<><Office /><ManagementSummary /></>);
    expect(getByTestId("contract-call")).toHaveAttribute("data-status", "at_risk");
    expect(getByTestId("review-contract-market")).toHaveTextContent("At risk");
    act(() => frame([lost], 5, "summary"));
    expect(getByTestId("contract-call")).toHaveAttribute("data-client", "market");
    expect(getByTestId("contract-call")).toHaveAttribute("data-status", "cancelled");
    expect(getByTestId("review-contract-market")).toHaveTextContent("Cancelled · −R$ 4,000.00/month");
    act(() => frame([lost], 6, "active", { shift_tick: 1 }));
    expect(getByTestId("contract-call")).toHaveTextContent("Supermarket");
    act(() => frame([lost], 6, "active", { shift_tick: 4 }));
    expect(queryByTestId("contract-call")).toBeNull();
  });
});
