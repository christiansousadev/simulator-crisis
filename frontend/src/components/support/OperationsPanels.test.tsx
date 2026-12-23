import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type {
  DeckEvent, IspModeState, IspOutage, ManagementContract, ManagementModeState, ManagementOffer,
  SupportAgent, SupportResult, SupportState, SupportTicket, SurvivalModeState, SurvivalSummaryRow,
} from "../../types/support";
import * as commands from "../../utils/supportCommands";
import * as launches from "../../utils/supportLaunch";
import EventBanner from "./EventBanner";
import { IspBriefing, IspDockPanel, IspResult, IspTicketSection } from "./IspPanels";
import {
  ManagementBriefing, ManagementDockPanel, ManagementResult, ManagementStatus,
  ManagementSummary, ManagementTicketFacts,
} from "./ManagementPanels";
import { SurvivalBriefing, SurvivalDockPanel, SurvivalResult, SurvivalStatus, SurvivalSummary } from "./SurvivalPanels";

const byId = screen.getByTestId;
const click = (id: string) => fireEvent.click(byId(id));
const choose = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const t = TRANSLATIONS.en.support;
const initialGame = useGameStore.getState();
const initialSupport = useSupportStore.getState();

beforeEach(() => {
  vi.spyOn(commands, "sendSupportCommand").mockResolvedValue(true);
  vi.spyOn(launches, "beginSupportShift").mockResolvedValue(undefined);
  useGameStore.setState({ connected: true, language: "en", openPauseMenu: vi.fn() });
  useSupportStore.setState({ sending: 0, briefingRunId: null, selectedTicketId: null });
});

afterEach(() => {
  vi.restoreAllMocks();
  useGameStore.setState(initialGame);
  useSupportStore.setState(initialSupport);
});

function publish(support: SupportState | null, connected = true) {
  act(() => useGameStore.setState((s) => ({ connected, telemetry: { ...s.telemetry, support } })));
}

function agent(id: string, tier: SupportAgent["tier"], props: Partial<SupportAgent> = {}): SupportAgent {
  return {
    agent_id: id, tier, name: id, role: "staff", wage: 9000, specialties: [], shift_state: "on_shift",
    work_mode: "onsite", energy: 95, worked_ticks: 0, ticket_id: null, task: null, seat: 0,
    tired: false, busy_reason: null, ...props,
  };
}

function ticket(id: string, props: Partial<SupportTicket> = {}) {
  return { ticket_id: id, status: "new", min_tier: "N1", allowed_actions: [], ...props } as SupportTicket;
}

function run(mode_id: string, state: object, props: Partial<SupportState> = {}) {
  return {
    mode_id, run_id: "run-1", start_minute: 480, tick: 0, shift_tick: 0, phase: "running",
    agents: [], tickets: [], result: null, mode_state: { ...state }, ...props,
  } as SupportState;
}

function finished(outcome: SupportResult["outcome"], summary: SupportResult["summary"] = {}): Partial<SupportState> {
  return { phase: "finished", result: { outcome, summary } as SupportResult };
}

const management: ManagementModeState = {
  shift: 1, month_shifts: 20, phase: "active", origin: 0, balance: 2400000, budget: 2400000, payroll: 70000,
  ledger: [], morale: 75, dispatch_policy: "manual", policies: ["manual", "deadline", "severity"],
  prevention: {}, avoided: 0, hires: [], relief_used: false, shift_reports: [], max_staff: 6,
  projection: { remaining_shifts: 20, final_balance: 1000000, future_payroll: 1400000 },
  prices: { hire: { N1: 60000, N2: 90000, N3: 120000 }, train: 50000, relief: { N1: 18000, N2: 30000 }, prevention: 100000 },
  next_shift_events: [], end_reason: null, result_parts: null,
};

const market: ManagementContract = {
  contract_id: "C-02", client_id: "market", monthly: 400000, daily: 20000, sla: 80, status: "at_risk",
  streak: 1, reason: ["sla"], credit_used: false, start_shift: 1, ended_shift: null, billed: 80000,
};
const clinic: ManagementOffer = {
  client_id: "clinic", offer_id: "offer-clinic", users: 80, volume: 3, sla: 85,
  monthly: 800000, daily: 40000, fee: 80000, starts: 2, missing: [],
};
const company: ManagementModeState = {
  ...management, balance: 1400000, month: 1, month_shifts: 40, reputation: 70, monthly: 550000,
  contracts: [{ ...market, status: "active", reason: null, streak: 0 },
    { ...market, client_id: "accounting", contract_id: "C-01", status: "active", monthly: 150000, daily: 7500, reason: null, streak: 0 }],
  offers: [clinic, { ...clinic, client_id: "college", offer_id: "offer-college", missing: ["reputation", "staff"] }],
};
const threat: DeckEvent = {
  event_id: "E-1", code: "client_threatens_cancel", client_id: "market", contract_id: "C-02", credit_cents: 20000,
  target_shift: 5, warning_tick: 384, start_tick: 384, deadline_tick: 384, status: "open", options: ["prioritize", "offer_credit"],
  default_option: "prioritize", choice: null, auto: false, effect: null,
};

describe("IT management and contract decisions", () => {
  it("uses BRL cents and keeps training, staffing, prevention and dispatch commands separate", () => {
    const support = run("it_management", management, { agents: [agent("A", "N1"), agent("B", "N3")], shift_tick: 84 });
    publish(support);
    render(<><ManagementBriefing support={support} /><ManagementStatus /><ManagementDockPanel support={support} /></>);
    expect(byId("management-briefing")).toHaveTextContent("24,000.00");
    expect(byId("management-money")).toHaveTextContent("14,000.00");
    expect(byId("management-projection")).toHaveTextContent("10,000.00");
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "75");
    expect(screen.queryByTestId("management-train-B")).toBeNull();
    click("management-train-A");
    click("management-hire-N3");
    click("management-relief-N2");
    fireEvent.click(screen.getByRole("button", { name: /Printers/ }));
    choose(byId("management-policy"), "deadline");
    expect(vi.mocked(commands.sendSupportCommand).mock.calls).toEqual([
      ["train_technician", { agent_id: "A" }], ["hire_technician", { level: "N3" }],
      ["book_relief", { level: "N2" }], ["fund_prevention", { category: "printer" }],
      ["set_dispatch_policy", { policy: "deadline" }],
    ]);
  });

  it("counts pending hires against the cap and blocks repeat spending and late training", () => {
    const staff = [agent("A", "N1"), agent("B", "N2", { absent: true }), agent("C", "N2", { promoted: true }),
      agent("D", "N1", { training_end: 96 }), agent("R", "N2", { role: "relief" }), agent("old", "N1", { off: true, role: "relief" })];
    const state = { ...management, hires: [{ level: "N2", shift: 1 }], max_staff: 5, relief_used: true,
      prevention: { printer: { from_shift: 2 } }, avoided: 1 };
    render(<ManagementDockPanel support={run("it_management", state, { agents: staff, shift_tick: 85 })} />);
    expect(byId("management-train-A")).toBeDisabled();
    expect(byId("management-person-B")).toHaveTextContent(t.management.absent);
    expect(byId("management-person-C")).toHaveTextContent(t.management.promoted);
    expect(byId("management-person-D")).toHaveTextContent("16:00");
    expect(byId("management-person-R")).toHaveTextContent(t.management.relief);
    expect(screen.queryByTestId("management-person-old")).toBeNull();
    expect(byId("management-hire-N1")).toBeDisabled();
    expect(byId("management-relief-N1")).toBeDisabled();
    expect(screen.getByRole("button", { name: /Printers/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /ERP/ })).toBeEnabled();
    expect(byId("management-prevention")).toHaveTextContent(t.management.avoided(1));
  });

  it("enforces cash, connection, end of month and busy staff constraints", () => {
    const panel = (patch: Partial<ManagementModeState>, props: Partial<SupportState> = {}) =>
      <ManagementDockPanel support={run("it_management", { ...management, ...patch }, { agents: [agent("A", "N2")], ...props })} />;
    const { rerender } = render(panel({ balance: 18000 }));
    expect(byId("management-train-A")).toBeDisabled();
    expect(byId("management-hire-N1")).toBeDisabled();
    expect(byId("management-relief-N1")).toBeEnabled();
    expect(byId("management-relief-N2")).toBeDisabled();
    expect(screen.getByRole("button", { name: /ERP/ })).toBeDisabled();
    rerender(panel({ shift: 20 }, { agents: [agent("A", "N2", { busy_reason: "assigned" })] }));
    expect(byId("management-train-A")).toBeDisabled();
    expect(byId("management-hire-N1")).toBeDisabled();
    expect(screen.getByRole("button", { name: /ERP/ })).toBeDisabled();
    for (const connected of [false, true]) {
      publish(null, connected);
      rerender(panel({}, connected ? finished("defeat") : {}));
      for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
      expect(byId("management-policy")).toBeDisabled();
    }
  });

  it("previews a fee, permits cancellation, and invalidates an offer on day or run change", () => {
    const support = run("managed_services", company);
    publish(support);
    const { rerender } = render(<><ManagementStatus /><ManagementBriefing support={support} /><ManagementDockPanel support={support} /></>);
    expect(byId("management-status")).toHaveTextContent("5,500.00");
    expect(screen.getAllByRole("meter")).toHaveLength(2);
    expect(byId("sign-college")).toBeDisabled();
    expect(byId("offer-college")).toHaveTextContent("reputation too low");
    expect(screen.queryByTestId("management-prevention")).toBeNull();
    click("sign-clinic");
    expect(byId("offer-terms")).toHaveTextContent("80 users");
    expect(screen.getByRole("dialog")).toHaveTextContent("13,200.00");
    click("cancel-offer");
    expect(commands.sendSupportCommand).not.toHaveBeenCalled();
    click("sign-clinic");
    rerender(<><ManagementStatus /><ManagementBriefing support={support} /><ManagementDockPanel support={run("managed_services", { ...company, shift: 2 })} /></>);
    expect(screen.queryByTestId("confirm-offer")).toBeNull();
    click("sign-clinic");
    rerender(<><ManagementStatus /><ManagementBriefing support={support} /><ManagementDockPanel support={{ ...support, run_id: "next" }} /></>);
    expect(screen.queryByTestId("confirm-offer")).toBeNull();
    click("sign-clinic");
    click("confirm-offer");
    expect(commands.sendSupportCommand).toHaveBeenCalledExactlyOnceWith("sign_contract", { client_id: "clinic", offer_id: "offer-clinic" });
  });

  it("signs from the day summary, where the server still accepts signatures", () => {
    publish(run("managed_services", { ...company, phase: "summary" }));
    render(<ManagementSummary />);
    click("sign-clinic");
    expect(byId("offer-terms")).toHaveTextContent("80 users");
    click("confirm-offer");
    expect(commands.sendSupportCommand).toHaveBeenCalledExactlyOnceWith("sign_contract", { client_id: "clinic", offer_id: "offer-clinic" });
  });

  it("keeps the newest entries first and filters out other clients and shared payroll", () => {
    const ledger = [
      { key: "p", kind: "payroll", tick: 96, cents: -70000, balance: 1330000 },
      { key: "r", kind: "revenue", tick: 96, client: "accounting", cents: 7500, balance: 1337500 },
      { key: "s", kind: "revenue", tick: 96, client: "market", cents: 20000, balance: 1357500 },
    ];
    render(<ManagementDockPanel support={run("managed_services", { ...company, ledger })} />);
    const entries = within(byId("management-ledger"));
    expect(entries.getAllByRole("listitem")[0]).toHaveTextContent("Supermarket");
    expect(byId("management-ledger")).toHaveTextContent("−R$ 700.00");
    choose(screen.getByLabelText(t.management.portfolioTitle), "accounting");
    expect(entries.getAllByRole("listitem")).toHaveLength(1);
    expect(byId("management-ledger")).toHaveTextContent("+R$ 75.00");
    expect(ledger[0].key).toBe("p");
  });

  it("keeps a credit distinct from a priority call, and shows the actual lost fee on cancellation", () => {
    const review = (contract: ManagementContract, events: DeckEvent[]) => {
      const shift = contract.ended_shift ?? 4;
      const shift_reports = [{
        shift, morale_before: 81, morale: 83, changes: [{ reason: "rested_team", points: 2 }], revenue: 167500,
        reviews: [
          { ...contract, sla: 0, verdict: "bad", reasons: ["sla"] },
          { contract_id: "C-01", client_id: "accounting", sla: 100, verdict: "good", reasons: [] },
          { contract_id: "C-03", client_id: "clinic", sla: null, verdict: "neutral", reasons: [] },
        ],
      }];
      publish(run("managed_services", { ...company, phase: "summary", shift, contracts: [contract], shift_reports, events }, { tick: shift * 96 }));
    };
    review(market, [threat]);
    render(<><EventBanner /><ManagementSummary /></>);
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
    expect(byId("review-contract-market")).toHaveTextContent("SLA 0%");
    expect(byId("review-contract-accounting")).toHaveTextContent("SLA 100%");
    expect(byId("review-contract-clinic")).not.toHaveTextContent("SLA");
    expect(byId("event-option-offer_credit")).toHaveTextContent("200.00");
    click("event-option-prioritize");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("respond_event", { event_id: "E-1", option_id: "prioritize" });
    review(market, [{ ...threat, status: "resolved", choice: "prioritize" }]);
    expect(screen.queryByTestId("credit-market")).toBeNull();
    expect(byId("contract-market")).toHaveTextContent(t.deck.option.prioritize);
    review(market, []);
    click("credit-market");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("offer_service_credit", { contract_id: "C-02" });
    review({ ...market, credit_used: true, streak: 0 }, []);
    expect(byId("contract-market")).toHaveTextContent(t.management.creditUsed);
    expect(byId("review-contract-market")).toHaveAttribute("data-status", "at_risk");
    expect(screen.queryByTestId("credit-market")).toBeNull();
    review({ ...market, status: "cancelled", ended_shift: 5 }, []);
    expect(byId("review-contract-market")).toHaveTextContent("−R$ 4,000.00/month");
    expect(byId("contract-market")).toHaveAttribute("data-status", "cancelled");
  });

  it("holds the clock after a rejected continuation and announces each next-day event once", async () => {
    const shift_reports = [{ shift: 5, morale_before: 80, morale: 80, changes: [], announce: "n2_absence" }];
    publish(run("it_management", { ...management, shift: 5, phase: "summary", shift_reports, next_shift_events: ["n2_absence", "onboarding"] }));
    render(<ManagementSummary />);
    expect(screen.getByRole("status")).toHaveTextContent(t.management.announce.n2_absence);
    expect(screen.queryByText(t.management.nextEvents.n2_absence)).toBeNull();
    expect(byId("management-summary")).toHaveTextContent(t.management.nextEvents.onboarding);
    fireEvent.click(screen.getByRole("button", { name: t.management.saved }));
    expect(useGameStore.getState().openPauseMenu).toHaveBeenCalledOnce();
    vi.mocked(commands.sendSupportCommand).mockResolvedValueOnce(false);
    await act(async () => { click("management-continue"); });
    expect(launches.beginSupportShift).not.toHaveBeenCalled();
    await act(async () => { click("management-continue"); });
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("it_continue", { shift_index: 6 });
    expect(launches.beginSupportShift).toHaveBeenCalledOnce();
  });

  it("distinguishes the company profit from cash and translates operational delay causes", () => {
    const result_parts = { balance: 14025000, revenue: 18060000, profit: 12625000, expenses: { payroll: 3325000 },
      cancelled: [{ ...market, monthly_lost: 400000 }], months: [{ month: 1, balance: 2425000 }, { month: 2, balance: 14025000 }] };
    const { rerender } = render(<ManagementResult support={run("managed_services", {
      ...company, result_parts, end_reason: "campaign_closed",
    }, finished("victory"))} />);
    for (const value of ["140,250.00", "126,250.00", "180,600.00", "33,250.00", "4,000.00/month", "24,250.00"]) {
      expect(byId("management-result")).toHaveTextContent(value);
    }
    const failure = { ...management, balance: -100, morale: 32, end_reason: "bankrupt", result_parts: {
      balance: -100, spent: { training: 50000 }, avoided: 2, delays: [{ reason: "erp_p1", count: 1 }, { reason: "onboarding", count: 2 }],
    } };
    publish(run("it_management", failure, finished("defeat")));
    rerender(<><ManagementStatus /><ManagementResult support={run("it_management", failure, finished("defeat"))} /></>);
    expect(byId("management-status")).toHaveAttribute("data-balance", "-100");
    expect(byId("management-result")).toHaveTextContent(t.management.endReason.bankrupt);
    expect(byId("management-result")).toHaveTextContent(t.management.erpP1);
    expect(byId("management-result")).toHaveTextContent(t.management.onboarding);
    expect(byId("management-result")).toHaveTextContent(t.management.avoided(2));
  });

  it("labels the client and dispatch constraints only on relevant tickets", () => {
    const { rerender, container } = render(<ManagementTicketFacts ticket={ticket("A")} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ManagementTicketFacts ticket={ticket("B", { client_id: "clinic", shared: true })} />);
    expect(byId("management-ticket-facts")).toHaveTextContent(t.management.client.clinic);
    expect(byId("management-ticket-facts")).toHaveTextContent(t.management.sharedErp);
    rerender(<ManagementTicketFacts ticket={ticket("C", { sector_move: true, onboarding: true, erp_p1: true })} />);
    for (const fact of [t.management.sectorMove, t.management.onboarding, t.management.erpP1]) expect(screen.getByText(fact)).toBeInTheDocument();
  });
});

const transit: IspOutage = {
  incident_id: "C", segment: "transit", signal: "transit_down", declared_tick: 43, status: "open",
  links: [], updates: [], restored_tick: null, mission_id: null, recovery: null, areas: ["C", "N", "S"],
};
const north: IspOutage = { ...transit, incident_id: "A", segment: "north_pop", signal: "optical_loss", declared_tick: 13, areas: ["N"], links: ["T-003"] };
const south: IspOutage = { ...transit, incident_id: "D", segment: "south_pop", signal: "power_lost", areas: ["S"] };
const reading = { reading_id: "R-1", segment: "north_pop", tick: 13, signal: "optical_loss", agent_id: "B" };
const network: IspModeState = {
  areas: { center: 300, north: 200, south: 100 }, segments: [
    { segment_id: "north_pop", areas: ["N"], last_reading: reading },
    { segment_id: "south_pop", areas: ["S"], last_reading: null },
    { segment_id: "center_pop", areas: ["C"], last_reading: { ...reading, signal: "normal", segment: "center_pop" } },
  ],
  readings: [reading], outages: [], missions: [], crew: { crew_id: "F", status: "base", mission_id: null, mission: null },
  balance: 150000, budget: 150000, prices: { failover: 60000, failover_ticks: 2, provider_ticks: 8 },
  impact: 2000, max_impact: 30000, availability: 99.31, offline_now: 200,
  offline_by_area: { center: 0, north: 200, south: 0 }, impact_log: [{ tick: 13, offline: 200 }],
};
const analysts = [agent("A", "N1"), agent("B", "N2"), agent("C", "N3")];
function isp(patch: Partial<IspModeState> = {}, props: Partial<SupportState> = {}) {
  return run("isp_support", { ...network, ...patch }, { tick: 13, agents: analysts, ...props });
}

describe("internet provider operations", () => {
  it("only offers abnormal readings as evidence and reselects a free analyst", () => {
    const { rerender } = render(<><IspBriefing support={isp()} /><IspDockPanel support={isp()} /></>);
    expect(byId("isp-briefing")).toHaveTextContent(t.isp.briefing(30000));
    expect(byId("isp-outages")).toHaveTextContent(t.isp.noOutages);
    expect(byId("segment-north_pop")).toHaveTextContent("09:05");
    expect(byId("segment-south_pop")).toHaveAttribute("data-signal", "unknown");
    expect(screen.queryByTestId("declare-center_pop")).toBeNull();
    expect(screen.queryByTestId("declare-south_pop")).toBeNull();
    expect(within(byId("isp-analyst")).getAllByRole("option")).toHaveLength(2);
    choose(byId("isp-analyst"), "C");
    click("inspect-south_pop");
    click("declare-north_pop");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("inspect_segment", { segment_id: "south_pop", agent_id: "C" });
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("declare_outage", { segment_id: "north_pop", evidence_id: "R-1" });
    rerender(<><IspBriefing support={isp()} /><IspDockPanel support={isp({ outages: [north] }, {
      agents: [analysts[1], { ...analysts[2], busy_reason: "assigned" }],
    })} /></>);
    expect(byId("isp-analyst")).toHaveValue("B");
    expect(screen.queryByTestId("declare-north_pop")).toBeNull();
    rerender(<IspDockPanel support={isp({}, { agents: [analysts[0]] })} />);
    expect(byId("inspect-south_pop")).toBeDisabled();
  });

  it("links only open outages affecting the subscriber, then permits an explicit unlink", () => {
    const support = isp({ outages: [north, south, { ...transit, status: "restored" }] });
    const request = ticket("T-009", { subscriber: "N005", area: "north", allowed_actions: ["link_incident"] });
    const { rerender } = render(<IspTicketSection support={support} ticket={request} disabled={false} />);
    expect(byId("ticket-isp")).toHaveTextContent("N005");
    expect(screen.queryByTestId("isp-link-C")).toBeNull();
    expect(screen.queryByTestId("isp-link-D")).toBeNull();
    click("isp-link-A");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("link_incident", { ticket_id: "T-009", incident_id: "A" });
    rerender(<IspTicketSection support={support} ticket={{ ...request, incident_id: "A", waiting_other_fault: true, allowed_actions: ["unlink_incident"] }} disabled={false} />);
    expect(byId("ticket-isp")).toHaveTextContent(t.isp.waiting);
    fireEvent.click(screen.getByRole("button", { name: t.investigation.unlink }));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("unlink_incident", { ticket_id: "T-009" });
    rerender(<IspTicketSection support={support} ticket={ticket("local")} disabled={false} />);
    expect(screen.queryByTestId("ticket-isp")).toBeNull();
  });

  it("routes a linked report, charges different repairs and avoids sending a busy crew twice", () => {
    const { rerender } = render(<IspDockPanel support={isp({ outages: [north, south] })} />);
    fireEvent.click(screen.getByText("T-003"));
    expect(useSupportStore.getState().selectedTicketId).toBe("T-003");
    expect(screen.queryByTestId("inform-D")).toBeNull();
    expect(byId("repair-A")).toHaveTextContent("300.00");
    expect(byId("repair-D")).toHaveTextContent("400.00");
    click("inform-A");
    click("repair-A");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("publish_update", { incident_id: "A", template_id: "investigating" });
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("dispatch_repair", { incident_id: "A", crew_id: "F" });
    rerender(<IspDockPanel support={isp({ outages: [{ ...north, mission_id: "M" }, south], impact: 20000, balance: 120000,
      crew: { status: "mission", mission_id: "M", crew_id: "F", mission: { mission_id: "M", incident_id: "A",
        segment: "north_pop", arrive_tick: 15, repair_end: 18, back_tick: 20, phase: "outbound" } } })} />);
    expect(screen.queryByTestId("repair-A")).toBeNull();
    expect(byId("repair-D")).toBeDisabled();
    expect(byId("isp-crew")).toHaveTextContent("arrives 09:15 · back 09:40");
    expect(byId("isp-balance")).toHaveTextContent("1,200.00");
  });

  it("allows free provider recovery when cash is short but both methods require an available N3", () => {
    const options = (balance: number, props: Partial<SupportState> = {}) =>
      <IspDockPanel support={isp({ outages: [transit], balance, impact: 27000 }, props)} />;
    const { rerender } = render(options(59999));
    expect(byId("failover-C")).toBeDisabled();
    expect(byId("provider-C")).toHaveTextContent("40 min");
    click("provider-C");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("request_recovery", { incident_id: "C", method: "provider", agent_id: "C" });
    rerender(options(60000));
    expect(byId("failover-C")).toHaveTextContent("10 min");
    click("failover-C");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("request_recovery", { incident_id: "C", method: "failover", agent_id: "C" });
    for (const props of [{ agents: [analysts[1]] }, finished("defeat")]) {
      rerender(options(60000, props));
      expect(byId("failover-C")).toBeDisabled();
      expect(byId("provider-C")).toBeDisabled();
    }
    rerender(<IspDockPanel support={isp({ outages: [{ ...transit, recovery: "provider" }, { ...north, status: "restored" }] })} />);
    expect(screen.queryByTestId("provider-C")).toBeNull();
    expect(screen.queryByTestId("inform-A")).toBeNull();
    expect(byId("outage-A")).toHaveTextContent("Restored");
  });

  it("reports subscriber minutes, availability and unresolved subscribers from the final summary", () => {
    const summary = { faults: [{ event: "A", minutes: 30 }], availability: 93.74, spent: 90000, still_offline: 0 };
    const { rerender } = render(<IspResult support={isp({ impact: 18020 }, finished("victory", summary))} />);
    for (const value of ["18,020 / 30,000", "93.74%", "900.00", "A: 30 min"]) expect(byId("isp-result")).toHaveTextContent(value);
    rerender(<IspResult support={isp({}, finished("abandoned", { faults: [] }))} />);
    expect(byId("isp-result")).toHaveTextContent("100.00%");
  });
});

const score = { shifts_complete: 2, closed_in_sla: 29, crises_on_time: 2, stability: 98, reopenings: 0, total: 1488 };
const handoff: SurvivalModeState["handoff"] = {
  open: false, opens_tick: 84, versions: 0, saved_tick: null, window: [96, 108], actions: [],
  next_team: [{ owner_id: "B", name: "Bia", tier: "N2" }, { owner_id: "A", name: "Rafa", tier: "N1" },
    { owner_id: "C", name: "Lia", tier: "N3" }],
  required: [], missing: [], stale: [], complete: false,
};
const shift: SurvivalSummaryRow = {
  shift: 2, kind: "evening", tick: 192, stability: 98, bonus: 5, token_refill: 1, tokens: 2,
  sla_delays: 0, open: ["T-003"], open_p1: [], handoff_complete: true, next_wave_tick: 196, next_kind: "night",
};

function survival(patch: Partial<SurvivalModeState> = {}, props: Partial<SupportState> = {}) {
  const state: Partial<SurvivalModeState> = {
    kind: "day", shift: 1, day: 1, phase: "active", stability: 90, tokens: 1, max_tokens: 3,
    reserve: { status: "available", arrival_tick: null, accept_until: null }, reserve_id: "R",
    queue: { open: 4, limit: 16 }, handoff, debits: [], specialist: null, next_wave_tick: 24,
    wave_size: 3, summaries: [], retire_blockers: [], counters: { shifts_complete: 0 }, ...patch,
  };
  return run("survival", state, props);
}

describe("survival shifts", () => {
  it("shows the last token, prevents a repeat call and reports the exclusive end of reserve coverage", () => {
    const support = survival();
    publish(support);
    const { rerender } = render(<><SurvivalBriefing support={support} /><SurvivalStatus /><SurvivalDockPanel support={support} /></>);
    expect(byId("survival-status")).toHaveTextContent("●○○");
    expect(byId("survival-queue")).toHaveAccessibleName(t.survival.queueAria(4, 16));
    expect(byId("survival-panel")).toHaveTextContent(t.survival.nextWave("10:00", 3));
    expect(byId("survival-handoff")).toHaveTextContent("15:00");
    click("survival-call-reserve");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("survival_call_reserve", { agent_id: "R" });
    rerender(<SurvivalDockPanel support={survival({ reserve: { status: "en_route", arrival_tick: 19, accept_until: null } })} />);
    expect(byId("survival-reserve")).toHaveTextContent("09:35");
    expect(screen.queryByTestId("survival-call-reserve")).toBeNull();
    rerender(<SurvivalDockPanel support={survival({ reserve: { status: "active", arrival_tick: 19, accept_until: 30 } })} />);
    expect(byId("survival-reserve")).toHaveTextContent("10:35");
    rerender(<SurvivalDockPanel support={survival({ tokens: 0, next_wave_tick: null })} />);
    expect(byId("survival-call-reserve")).toHaveTextContent(t.survival.noTokens);
    expect(byId("survival-call-reserve")).toBeDisabled();
    rerender(<SurvivalDockPanel support={survival({ phase: "summary" })} />);
    expect(byId("survival-call-reserve")).toBeDisabled();
  });

  it("pages an on-call specialist once and keeps only the latest six stability changes", () => {
    const specialist = { agent_id: "S", status: "on_call", wait: 3, pages_left: 1,
      arrival_tick: null, coverage_end: null } as const;
    const debits = [
      ...Array.from({ length: 5 }, (_, i) => ({ tick: i, key: "d" + i, reason: "sla", ticket_id: "T-" + i, points: 2 })),
      { tick: 5, key: "d5", reason: "first_update", incident_id: "INC-2", points: 3 },
      { tick: 6, key: "d6", reason: "handoff", points: 5 },
    ];
    const { rerender } = render(<SurvivalDockPanel support={survival({ kind: "night", specialist, debits })} />);
    expect(within(byId("survival-debits")).getAllByRole("listitem")).toHaveLength(6);
    expect(byId("survival-debits")).toHaveTextContent("INC-2");
    expect(byId("survival-debits")).not.toHaveTextContent("T-0");
    click("survival-page");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("page_specialist", { reason_id: "critical_incident" });
    rerender(<SurvivalDockPanel support={survival({ specialist: { ...specialist, pages_left: 0 } })} />);
    expect(byId("survival-page")).toBeDisabled();
    rerender(<SurvivalDockPanel support={survival({ specialist: { ...specialist, status: "paged" } })} />);
    expect(screen.queryByTestId("survival-page")).toBeNull();
  });

  it("keeps edits on refresh and sends absolute ticks only for pending tickets", () => {
    const tickets = [
      ticket("A", { handoff_min_tier: "N2", resolution_due_tick: 105 }),
      ticket("B", { status: "resolved", resolution_due_tick: 89 }),
      ticket("C", { status: "closed" }),
    ];
    const panel = (items: SupportTicket[]) => <SurvivalDockPanel support={survival({
      handoff: { ...handoff, open: true, stale: ["A"], missing: ["B"] },
    }, { tickets: items, tick: 84 })} />;
    const { rerender } = render(panel(tickets));
    expect(screen.getByRole("status")).toHaveTextContent(t.survival.handoffMissing(2));
    const [owner, action, follow, secondOwner, secondAction] = screen.getAllByRole("combobox");
    expect(owner).toHaveValue("B");
    expect(secondOwner).toHaveValue("A");
    expect(secondAction).toHaveValue("confirm_resolution");
    expect(within(follow).getAllByRole("option")).toHaveLength(13);
    choose(owner, "C");
    choose(action, "contact_requester");
    choose(follow, "102");
    rerender(panel([...tickets]));
    click("survival-handoff-save");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("handoff_shift", { entries: [
      { ticket_id: "A", next_owner_id: "C", next_action_id: "contact_requester", follow_up_tick: 102 },
      { ticket_id: "B", next_owner_id: "A", next_action_id: "confirm_resolution", follow_up_tick: 96 },
    ] });
    rerender(<SurvivalDockPanel support={survival({ handoff: { ...handoff, open: true, complete: true } })} />);
    expect(byId("survival-handoff")).toHaveTextContent(t.survival.nothingPending);
    expect(byId("survival-handoff-save")).toBeDisabled();
  });

  it("keeps a blocked shift paused and resumes only after acknowledgement", async () => {
    const summary = survival({ phase: "summary", shift: 2, retire_blockers: ["open_p1", "active_crisis"],
      counters: { shifts_complete: 2 }, summaries: [{ ...shift, bonus: 0, token_refill: 0, sla_delays: 1 }],
      stability: 45, queue: { open: 12, limit: 16 } });
    publish(summary);
    render(<><SurvivalStatus /><SurvivalSummary /></>);
    expect(byId("survival-blockers")).toHaveTextContent(t.survival.blockers.open_p1);
    expect(byId("survival-blockers")).toHaveTextContent(t.survival.blockers.active_crisis);
    expect(byId("survival-retire")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: t.survival.save }));
    expect(useGameStore.getState().openPauseMenu).toHaveBeenCalledOnce();
    vi.mocked(commands.sendSupportCommand).mockResolvedValueOnce(false);
    await act(async () => { click("survival-continue"); });
    expect(launches.beginSupportShift).not.toHaveBeenCalled();
    await act(async () => { click("survival-continue"); });
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("survival_continue", { shift_index: 3 });
    expect(launches.beginSupportShift).toHaveBeenCalledOnce();
    publish(summary, false);
    expect(byId("survival-continue")).toBeDisabled();
  });

  it("retires with the completed shift count and shows the four score components without a loss comparison", () => {
    publish(survival({ phase: "summary", shift: 2, counters: { shifts_complete: 2 }, estimate: score, summaries: [shift] }));
    const { rerender } = render(<SurvivalSummary />);
    expect(byId("survival-summary")).toHaveTextContent(t.survival.summaryRefill(2));
    expect(byId("survival-summary")).toHaveTextContent("00:00");
    expect(byId("survival-record")).toHaveTextContent(t.survival.recordAtStake(1488, 2));
    click("survival-retire");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("survival_retire", { shift_index: 2 });
    expect(launches.beginSupportShift).not.toHaveBeenCalled();
    rerender(<SurvivalResult support={survival({ score, end_reason: "retired" }, finished("victory", { previous_best: null }))} />);
    expect(byId("survival-result")).toHaveAttribute("data-total", "1488");
    for (const n of [1000, 290, 100, 98]) expect(screen.getByText(String(n))).toBeInTheDocument();
    expect(screen.queryByTestId("survival-previous-best")).toBeNull();
  });

  it("distinguishes a queue collapse from zero stability, including first and previous losses", () => {
    const previous = { shifts_complete: 1, total: 712, reopenings: 2 };
    const loss = survival({ score, end_reason: "queue", stability: 15, queue: { open: 20, limit: 16 },
      collapse: { reason: "queue", open: 20, limit: 16, tick: 200 } }, finished("defeat", { previous_best: previous }));
    publish(loss);
    const { rerender } = render(<><SurvivalStatus /><SurvivalResult support={loss} /></>);
    expect(byId("survival-queue")).toHaveTextContent(t.survival.queue(20, 16));
    expect(byId("survival-collapse")).toHaveTextContent(t.survival.collapseQueue(20, 16));
    expect(byId("survival-previous-best")).toHaveTextContent(t.survival.previousBest(1, 712, 2));
    rerender(<SurvivalResult support={survival({ score: { ...score, stability: 0, total: 1390 }, end_reason: "stability",
      collapse: { reason: "stability", tick: 200 } }, finished("defeat", { previous_best: null }))} />);
    expect(byId("survival-collapse")).toHaveTextContent(t.survival.collapseStability);
    expect(byId("survival-previous-best")).toHaveTextContent(t.survival.firstLoss);
  });
});

describe("mode boundaries and unexpected events", () => {
  it("keeps operation controls and results out of an unrelated session", () => {
    const plain = run("help_desk", {});
    publish(plain);
    const { container } = render(<>
      <ManagementStatus /><ManagementBriefing support={plain} /><ManagementDockPanel support={plain} />
      <ManagementSummary /><ManagementResult support={plain} />
      <IspBriefing support={plain} /><IspDockPanel support={plain} /><IspResult support={plain} />
      <SurvivalBriefing support={plain} /><SurvivalDockPanel support={plain} /><SurvivalStatus />
      <SurvivalSummary /><SurvivalResult support={plain} />
    </>);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("disables unavailable routes and parts and expires an automatic choice after four ticks", () => {
    const event: DeckEvent = {
      event_id: "move", code: "office_move", ticket_ids: ["T-003", "T-004"], route_available: false,
      options: ["single_route", "separate_visits"], default_option: "separate_visits", warning_tick: 3, start_tick: 6,
      deadline_tick: 9, status: "warned", auto: false, choice: null, effect: null,
    };
    const show = (tick: number, patch: Partial<DeckEvent>) => publish(run("field_support", { events: [{ ...event, ...patch }] }, { tick }));
    show(3, {});
    render(<EventBanner />);
    expect(screen.getByRole("status")).toHaveTextContent("08:30");
    expect(screen.queryByRole("button")).toBeNull();
    show(6, { status: "open" });
    expect(screen.getByRole("alertdialog")).toHaveTextContent("08:45");
    expect(byId("event-option-single_route")).toBeDisabled();
    expect(byId("event-option-separate_visits")).toBeEnabled();
    show(6, { code: "equipment_end_of_life", status: "open", part: "video_cable", part_available: false,
      options: ["reserve_part", "schedule_visit"] });
    expect(byId("event-option-reserve_part")).toBeDisabled();
    expect(byId("event-banner")).toHaveTextContent(t.field.part.video_cable);
    const resolved = { status: "resolved", auto: true, choice: "separate_visits" } as const;
    show(13, resolved);
    expect(byId("event-banner")).toHaveTextContent(t.deck.automatic);
    show(14, resolved);
    expect(screen.queryByTestId("event-banner")).toBeNull();
  });
});
