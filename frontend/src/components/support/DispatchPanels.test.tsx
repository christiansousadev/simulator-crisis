import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { FieldVisit, HandoffEntry, NightHandoff, NightSpecialist, SupportAgent, SupportState, SupportTicket } from "../../types/support";
import * as commands from "../../utils/supportCommands";
import { FieldDockPanel, FieldTicketSection } from "./FieldPanels";
import { HandoffReport, NightBriefing, NightDayBadge, NightDockPanel } from "./NightPanels";

const t = TRANSLATIONS.en.support;
const byId = screen.getByTestId;
const tech = { agent_id: "A", name: "Ana", tier: "N2", energy: 80 } as SupportAgent;
const ticket = {
  ticket_id: "T-001", status: "assigned", agent_id: "A", min_tier: "N1", allowed_actions: ["dispatch_visit"],
  destination: { location: "rack", service: "srv-auth", node: "rack-1" }, travel_ticks: 3,
  compatible_parts: ["network_cable", "video_cable"], hints: { recommended_part: "network_cable" },
} as SupportTicket;
const visit: FieldVisit = {
  visit_id: "V1", ticket_id: "T-001", agent_id: "A", part_id: "network_cable", destination: "rack-1", location: "rack",
  phase: "outbound", depart_tick: 1, arrive_tick: 4, inspect_end: 5, repair_end: 8, test_end: 9, return_end: 12,
  frees_at: 12, travel: 3, outcome: null, recalled: false,
};

function field(visits: FieldVisit[] = []): SupportState {
  const missing = { free: 0, reserved: 0, consumed: 1, capacity: 1 };
  const ratio = { numerator: 0, denominator: 0, value: null };
  return {
    mode_id: "field_support", phase: "running", start_minute: 480, tickets: [ticket], agents: [tech],
    run_id: "visit", variant: "standalone", rules_version: "1.0.0", difficulty: "standard", seed: 303,
    mission_id: null, challenge_id: null, revision: 1, tick: 1, shift_tick: 1, end_tick: 96, shift_index: 1, clock_minute: 485,
    events: [], objectives: [], allowed_actions: [], questions: [], queue_order: [ticket.ticket_id], result: null,
    metrics: {
      tick: 1, tickets_total: 1, closed: 0, sla: ratio, csat: ratio, tme_minutes: ratio, tma_minutes: ratio,
      lead_time_minutes: ratio, fcr: ratio, reopen_rate: ratio, refusals_total: 0,
      backlog: { open: 1, overdue: 0, oldest_ticket_id: ticket.ticket_id, by_priority: { P1: 0, P2: 1, P3: 0, P4: 0 } },
    },
    mode_state: {
      visits, parts: ["network_cable", "video_cable", "cartridge"], orders: [{ part_id: "cartridge", due_tick: 12 }],
      stock: { network_cable: { ...missing, reserved: 1, consumed: 0 }, video_cable: missing, cartridge: missing },
    },
  };
}

const onCall: NightSpecialist = {
  status: "on_call", pages_left: 1, wait: 3, paged_tick: null, arrival_tick: null, coverage_end: null, pages: [],
};
const handoff: NightHandoff = {
  open: true, opens_tick: 84, window: [96, 108], changed_since_last: [], versions: [], entries: {},
  actions: ["follow_up_vendor", "confirm_resolution", "continue_diagnosis", "retest"],
  next_shift: [{ owner_id: "N1", tier: "N1", name: "Leo" }, { owner_id: "N2", tier: "N2", name: "Lia" }],
  status: { required: [], missing: [], ok: [], stale: [], complete: true },
};

function night(shift: Partial<NightHandoff> = {}, specialist: Partial<NightSpecialist> = {}): SupportState {
  return {
    ...field(), mode_id: "night_shift", start_minute: 1320, agents: [tech, { ...tech, agent_id: "B", tier: "N3", name: "Bia", remote: true }],
    mode_state: {
      day: 2, specialist: { ...onCall, ...specialist }, page_reasons: ["investigation", "preventive_warning"],
      warning: { kind: "sales_instability", tick: 62 }, vendor_eta_tick: 102, handoff: { ...handoff, ...shift },
    },
  };
}

beforeEach(() => {
  useGameStore.setState({ connected: true, language: "en" });
  useSupportStore.setState({ selectedTicketId: null, sending: 0 });
  vi.spyOn(commands, "sendSupportCommand").mockResolvedValue(true);
});

afterEach(() => vi.restoreAllMocks());

it("keeps field and night actions out of a desk session", () => {
  const desk = { ...field(), mode_id: "help_desk" };
  const { container } = render(<>
    <FieldDockPanel support={desk} /><FieldTicketSection ticket={ticket} support={desk} disabled={false} />
    <NightBriefing support={desk} /><NightDayBadge support={desk} /><NightDockPanel support={desk} /><HandoffReport support={desk} />
  </>);
  expect(container).toBeEmptyDOMElement();
});

describe("field service", () => {
  it("uses a reserved part once even when there is no free stock", () => {
    const support = field();
    const { rerender } = render(<FieldTicketSection support={support} ticket={{ ...ticket, reserved_part: "network_cable" }} disabled={false} />);
    expect(byId("ticket-field")).toHaveTextContent("Server rack · Identity");
    expect(byId("dispatch-network_cable")).toHaveTextContent(t.field.recommended);
    expect(byId("dispatch-video_cable")).toBeDisabled();
    fireEvent.click(byId("dispatch-network_cable"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("dispatch_visit", {
      ticket_id: "T-001", agent_id: "A", part_id: "network_cable",
    });
    rerender(<FieldTicketSection ticket={ticket} support={support} disabled={false} />);
    expect(byId("dispatch-network_cable")).toBeDisabled();
  });

  it("shows scheduling and assignment separately from a trip already underway", () => {
    const scheduled: SupportTicket = {
      ...ticket, destination: { location: "station", service: null, node: "desk" }, status: "triaged",
      scheduled_visit_tick: 8, destination_busy_until: 5, allowed_actions: [], agent_id: null,
    };
    const { rerender } = render(<FieldTicketSection ticket={scheduled} support={field()} disabled={false} />);
    expect(byId("ticket-field")).toHaveTextContent(t.field.assignFirst);
    expect(byId("ticket-field")).toHaveTextContent("08:25");
    expect(byId("ticket-field")).toHaveTextContent("08:40");
    expect(screen.queryByTestId("recall-visit")).toBeNull();
    rerender(<FieldTicketSection ticket={{ ...ticket, visit_id: "V1", allowed_actions: ["recall_visit"] }}
      support={field([visit])} disabled={false} />);
    expect(byId("ticket-visit")).toHaveTextContent("08:20");
    fireEvent.click(byId("recall-visit"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("recall_visit", { visit_id: "V1" });
  });

  it("counts reservations and pending orders against capacity and forbids offline orders", () => {
    const { rerender } = render(<FieldDockPanel support={field()} />);
    expect(byId("support-field")).toHaveTextContent(t.field.noVisits);
    expect(byId("order-network_cable")).toBeDisabled();
    expect(screen.queryByTestId("order-cartridge")).toBeNull();
    expect(byId("support-field")).toHaveTextContent("09:00");
    fireEvent.click(byId("order-video_cable"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("order_part", { part_id: "video_cable" });
    act(() => useGameStore.setState({ connected: false }));
    expect(byId("order-video_cable")).toBeDisabled();
    act(() => useGameStore.setState({ connected: true }));
    rerender(<FieldDockPanel support={{ ...field(), phase: "finished" }} />);
    expect(byId("order-video_cable")).toBeDisabled();
  });

  it("reports each travel phase and opens the ticket belonging to the selected trip", () => {
    const stages = ["outbound", "inspect", "repair", "test", "return", "done"] as const;
    const trips = stages.map((phase, i): FieldVisit => ({
      ...visit, phase, visit_id: "V" + i, ticket_id: "T-" + i,
      outcome: phase === "done" ? "fixed" : phase === "return" ? "wrong_part" : null,
    }));
    render(<FieldDockPanel support={field(trips)} />);
    const trip = (index: number) => screen.getByRole("button", { name: new RegExp("T-" + index) });
    expect(trip(0)).toHaveTextContent("08:20");
    expect(trip(1)).toHaveTextContent(t.field.phase.inspect);
    expect(trip(2)).toHaveTextContent("08:40");
    expect(trip(3)).toHaveTextContent("08:45");
    expect(trip(4)).toHaveTextContent(t.field.outcome.wrong_part);
    expect(trip(4)).toHaveTextContent("09:00");
    expect(trip(5)).toHaveTextContent(t.field.outcome.fixed);
    fireEvent.click(trip(2));
    expect(useSupportStore.getState().selectedTicketId).toBe("T-2");
  });
});

describe("night shift", () => {
  it("shows the inherited ticket, distinguishes the remote specialist and keeps hand-off closed until 05:00", () => {
    const support = night({ open: false });
    support.tickets = [{ ...ticket, night_kind: "inherited", report_id: "forgot_password",
      requester: { id: "r", name: "Luna", sector: "finance" }, resolution_due_tick: 30 }];
    render(<><NightBriefing support={support} /><NightDayBadge support={support} /><NightDockPanel support={support} /></>);
    expect(byId("night-briefing")).toHaveTextContent("T-001");
    expect(byId("night-briefing")).toHaveTextContent("00:30");
    expect(byId("night-briefing")).toHaveTextContent(t.night.specialistStatus.on_call);
    expect(byId("night-day")).toHaveTextContent(t.night.day(2));
    expect(byId("night-handoff")).toHaveTextContent("05:00");
    expect(screen.queryByTestId("handoff-save")).toBeNull();
  });

  it("pages a specialist on the sales warning and tracks the response and coverage windows", () => {
    const { rerender } = render(<NightDockPanel support={night()} />);
    expect(byId("night-warning")).toHaveTextContent("03:10");
    expect(byId("handoff-save")).toBeDisabled();
    fireEvent.change(byId("page-reason"), { target: { value: "preventive_warning" } });
    fireEvent.click(byId("page-specialist"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("page_specialist", { reason_id: "preventive_warning" });
    const page = { tick: 62, reason_id: "preventive_warning", arrival_tick: 65 };
    rerender(<NightDockPanel support={night({}, { status: "paged", arrival_tick: 65, pages: [page] })} />);
    expect(byId("night-specialist")).toHaveTextContent("03:25");
    expect(screen.queryByTestId("page-specialist")).toBeNull();
    rerender(<NightDockPanel support={night({}, { status: "covering", coverage_end: 77 })} />);
    expect(byId("night-specialist")).toHaveTextContent("04:25");
    rerender(<NightDockPanel support={night({}, { pages_left: 0 })} />);
    expect(byId("page-specialist")).toBeDisabled();
  });

  it("keeps the saved owner, identifies stale entries and sends one follow-up per pending ticket", () => {
    const saved = { ticket_id: "T-001", next_owner_id: "N2", next_action_id: "continue_diagnosis", follow_up_tick: 96 };
    const support = night({
      entries: { "T-001": saved }, changed_since_last: ["T-001"], versions: [{ version: 2, tick: 85, tickets: ["T-001"] }],
      status: { required: ["T-001", "T-002", "T-003"], ok: ["T-003"], stale: ["T-001"], missing: ["T-002"], complete: false },
    });
    support.tickets = [ticket, { ...ticket, ticket_id: "T-002", status: "waiting_external", external_eta: 103 },
      { ...ticket, ticket_id: "T-003", status: "resolved", handoff_min_tier: "N2" }];
    render(<NightDockPanel support={support} />);
    expect(byId("handoff-status")).toHaveTextContent(t.night.saved(2, "05:05"));
    expect(byId("handoff-T-001")).toHaveTextContent(t.night.changed);
    expect(byId("handoff-owner-T-001")).toHaveValue("N2");
    expect(byId("handoff-T-002")).toHaveAttribute("data-state", "missing");
    expect(within(byId("handoff-action-T-002")).getAllByRole("option")).toHaveLength(1);
    expect(byId("handoff-T-003")).toHaveAttribute("data-state", "ok");
    fireEvent.click(screen.getByRole("button", { name: "T-001" }));
    expect(useSupportStore.getState().selectedTicketId).toBe("T-001");
    fireEvent.change(byId("handoff-owner-T-001"), { target: { value: "N1" } });
    fireEvent.change(byId("handoff-action-T-001"), { target: { value: "retest" } });
    fireEvent.change(byId("handoff-follow-T-001"), { target: { value: "97" } });
    fireEvent.click(byId("handoff-save"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("handoff_shift", { entries: [
      { ...saved, next_owner_id: "N1", next_action_id: "retest", follow_up_tick: 97 },
      { ticket_id: "T-002", next_owner_id: "N1", next_action_id: "follow_up_vendor", follow_up_tick: 103 },
      { ticket_id: "T-003", next_owner_id: "N2", next_action_id: "confirm_resolution", follow_up_tick: 96 },
    ] });
  });

  it("renders the final report with the morning owner and handles an empty report", () => {
    const support = night();
    const report = (rows: HandoffEntry[]) => <HandoffReport support={{ ...support, phase: "finished", tick: 96,
      result: {
        outcome: "victory", finished_tick: 96, objectives: [], metrics: { ...support.metrics, tick: 96 },
        insights: [], decisions: 4, summary: { handoff: { complete: true, report: rows } },
      },
    }} />;
    const { rerender } = render(report([]));
    expect(byId("handoff-report")).toHaveTextContent(t.night.reportEmpty);
    rerender(report([{ ticket_id: "T-001", next_owner_id: "N2", next_action_id: "retest", follow_up_tick: 98 }]));
    expect(byId("handoff-report")).toHaveTextContent("Lia");
    expect(byId("handoff-report")).toHaveTextContent("06:10");
  });
});
