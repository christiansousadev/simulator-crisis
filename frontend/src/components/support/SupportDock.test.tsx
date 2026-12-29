import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { DeckEvent, SupportAgent, SupportState, SupportTicket } from "../../types/support";
import * as commands from "../../utils/supportCommands";
import EventBanner from "./EventBanner";
import SupportDock from "./SupportDock";
import * as scene from "./supportScene";

const t = TRANSLATIONS.en.support;
const byId = screen.getByTestId;
const click = (id: string) => fireEvent.click(byId(id));
const tab = (name: string) => click("support-tab-" + name);
const initial = useGameStore.getState();
const initialUi = useSupportStore.getState();

function ticket(id: string, patch: Partial<SupportTicket> = {}): SupportTicket {
  return {
    ticket_id: id, report_id: "printer_stopped", requester: { id: "R-" + id, name: "Ana", sector: "hr" }, channel: "phone",
    category_declared: null, priority_declared: null, impact: "P4", impact_known: true, created_tick: 6,
    response_due_tick: 14, resolution_due_tick: 54, first_response_tick: null, resolved_tick: null, closed_tick: null,
    status: "new", prev_status: null, agent_id: null, last_agent_id: null, incident_id: null, min_tier: "N1",
    escalations: [], transfers: 0, bad_escalations: 0, attempts: 0, refusals: 0, confirmations: 0, work_ticks: 0,
    asked: [], answers: [], updates: [], pending_question: null, solution_task_id: null, last_solution_id: null,
    response_violated: false, resolution_violated: false, csat: null, history: [], solutions: [], allowed_actions: [],
    breach_risk: 4, hints: {}, task: null, ...patch,
  };
}

const rafa: SupportAgent = {
  agent_id: "A1", name: "Rafa", tier: "N1", role: "agent", specialties: [], work_mode: "onsite", shift_state: "on_shift",
  energy: 40, ticket_id: null, worked_ticks: 6, seat: 0, busy_reason: null, task: null, tired: false,
};

function shift(tickets: SupportTicket[] = [], patch: Partial<SupportState> = {}): SupportState {
  const empty = { value: null, numerator: 0, denominator: 0 };
  const open = tickets.filter((ticket) => ticket.status !== "closed");
  const by_priority = { P1: 0, P2: 0, P3: 0, P4: 0 };
  for (const tk of open) by_priority[tk.priority_declared ?? tk.impact ?? "P4"]++;
  return {
    run_id: "desk-1", mode_id: "help_desk", variant: "standalone", rules_version: "1.0.0", difficulty: "standard",
    seed: 101, mission_id: null, challenge_id: null, revision: 11, tick: 10, end_tick: 96, shift_index: 1,
    shift_tick: 10, clock_minute: 530, start_minute: 480, phase: "running", tickets,
    queue_order: tickets.map((tk) => tk.ticket_id), agents: [rafa],
    metrics: {
      tick: 10, tickets_total: tickets.length, closed: tickets.length - open.length,
      sla: empty, csat: empty, tme_minutes: empty, tma_minutes: empty, lead_time_minutes: empty, fcr: empty,
      reopen_rate: empty, refusals_total: 0, backlog: {
        open: open.length, overdue: open.filter((tk) => (tk.breach_risk ?? 0) < 0).length,
        oldest_ticket_id: open[0]?.ticket_id ?? null, by_priority,
      },
    },
    objectives: [], events: [], allowed_actions: [], questions: [], mode_state: {}, result: null, ...patch,
  };
}

function telemetry(support: SupportState) {
  act(() => useGameStore.setState({ telemetry: { ...initial.telemetry, support } }));
}

beforeEach(() => {
  useGameStore.setState({ language: "en", connected: true });
  vi.spyOn(commands, "sendSupportCommand").mockResolvedValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  act(() => {
    useGameStore.setState(initial);
    useSupportStore.setState(initialUi);
  });
});

describe("support dock", () => {
  it.each([
    ["help_desk", ["investigations"]], ["technical_investigation", ["investigations"]], ["field_support", ["field"]],
    ["night_shift", ["night", "field", "investigations"]], ["it_management", ["field", "investigations", "management"]],
    ["managed_services", ["investigations", "management"]], ["isp_support", ["network"]], ["crisis_room", ["investigations"]],
    ["time_attack", ["clock"]], ["survival", ["investigations", "operation"]],
  ] as const)("offers only the tools for %s", (mode_id, tools) => {
    telemetry(shift([], { mode_id }));
    render(<SupportDock />);
    expect(screen.getAllByRole("tab").map((el) => el.id)).toEqual(
      ["queue", "team", ...tools, "indicators", "log"].map((id) => "support-tab-" + id)
    );
    expect(byId("support-queue")).toHaveTextContent(t.hud.emptyQueue);
  });

  it("preserves server order, applies declared priority first and toggles the selected ticket", () => {
    const late = ticket("T1", { priority_declared: "P2", breach_risk: -1, response_due_tick: 9 });
    const soon = ticket("T2", { impact: "P2", breach_risk: 2, response_due_tick: 12, status: "assigned", agent_id: "A1" });
    const unknown = ticket("T3", { breach_risk: null, impact: null, impact_known: false, report_id: "new_report",
      requester: { id: "R3", name: "Jo", sector: "Purchasing" } });
    const closed = ticket("T4", { status: "closed", closed_tick: 9, csat: 95 });
    render(<SupportDock />);
    expect(screen.queryByTestId("support-dock")).toBeNull();
    telemetry(shift([soon, late, closed, unknown], { queue_order: ["T1", "T2", "T3", "T4"] }));
    const rows = () => within(byId("support-queue")).queryAllByRole("button").map((row) => row.dataset.testid);
    expect(rows()).toEqual(["ticket-T1", "ticket-T2", "ticket-T3", "ticket-T4"]);
    expect(byId("ticket-T1")).toHaveTextContent(t.ticket.overdueBy(1));
    expect(byId("ticket-T2")).toHaveAttribute("data-urgency", "soon");
    expect(byId("ticket-T2")).toHaveTextContent("Rafa");
    expect(byId("ticket-T3")).toHaveTextContent("new_report");
    expect(byId("ticket-T3")).toHaveTextContent("Purchasing");
    expect(byId("ticket-T4")).toHaveTextContent(t.ticket.closedWith(95));
    click("ticket-T1");
    expect(byId("ticket-T1")).toHaveAttribute("aria-pressed", "true");
    click("ticket-T1");
    expect(useSupportStore.getState().selectedTicketId).toBeNull();
    const filter = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    filter(t.hud.filterOverdue);
    expect(rows()).toEqual(["ticket-T1"]);
    filter(t.hud.filterUnassigned);
    expect(rows()).toEqual(["ticket-T1", "ticket-T3"]);
    filter(t.hud.filterAll);
    fireEvent.change(byId("queue-priority"), { target: { value: "P2" } });
    expect(rows()).toEqual(["ticket-T1", "ticket-T2"]);
    fireEvent.change(byId("queue-priority"), { target: { value: "P1" } });
    expect(byId("support-queue")).toHaveTextContent(t.hud.emptyQueue);
  });

  it("stages a new wave once and keeps selection when sorting by handling time", () => {
    const first = ticket("T1", { estimate_ticks: 6 });
    const next = [ticket("T2", { estimate_ticks: 2 }), ticket("T3", { estimate_ticks: 1 })];
    const mode_id = "time_attack";
    telemetry(shift([first], { mode_id }));
    render(<SupportDock />);
    click("ticket-T1");
    telemetry(shift([first, ...next], { mode_id, revision: 12 }));
    expect(byId("ticket-T1")).not.toHaveClass("is-new");
    expect(byId("ticket-T2")).toHaveClass("is-new");
    expect(byId("ticket-T3").style.getPropertyValue("--arrive-delay")).toBe("90ms");
    fireEvent.change(byId("queue-sort"), { target: { value: "service" } });
    expect(within(byId("support-queue")).getAllByRole("button")[0]).toBe(byId("ticket-T3"));
    expect(byId("ticket-T1")).toHaveAttribute("aria-pressed", "true");
    expect(byId("ticket-T2")).not.toHaveClass("is-new");
  });

  it("clears the client filter when starting another company", () => {
    const tickets = [ticket("T1", { client_id: "market" }), ticket("T2", { client_id: "clinic" })];
    const company = shift(tickets, { mode_id: "managed_services", mode_state: { contracts: [{ client_id: "market" }, { client_id: "clinic" }] } });
    telemetry(company);
    render(<SupportDock />);
    fireEvent.change(screen.getByRole("combobox", { name: t.management.portfolioTitle }), { target: { value: "market" } });
    expect(byId("ticket-T1")).toBeVisible();
    expect(screen.queryByTestId("ticket-T2")).toBeNull();
    telemetry({ ...company, run_id: "desk-2" });
    expect(byId("ticket-T2")).toBeVisible();
  });

  it("limits breaks to idle staff and filters by both current and last owner", () => {
    const focus = vi.spyOn(scene, "focusSupportAgent").mockImplementation(() => undefined);
    const busy = { ...rafa, agent_id: "A2", name: "Bia", busy_reason: "work", energy: 15, tired: true,
      ticket_id: "T1", task: { task_id: "work", kind: "work", start_tick: 9, end_tick: 12 } };
    const desk = shift([ticket("T1", { agent_id: "A2", status: "in_progress" }), ticket("T2", { last_agent_id: "A2" }), ticket("T3")],
      { agents: [rafa, busy, { ...rafa, agent_id: "A3", name: "Leo", energy: 100 }] });
    telemetry(desk);
    render(<SupportDock />);
    tab("team");
    const card = within(byId("agent-A2"));
    expect(card.getByRole("meter")).toHaveAttribute("aria-valuenow", "15");
    expect(card.getByText(t.agent.tired)).toBeVisible();
    expect(byId("agent-A2")).toHaveTextContent(t.ticket.ticks(2));
    expect(byId("break-A2")).toBeDisabled();
    expect(byId("break-A3")).toBeDisabled();
    click("break-A1");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("schedule_break", { agent_id: "A1" });
    fireEvent.click(card.getByRole("button", { name: t.hud.followAgent }));
    expect(focus).toHaveBeenCalledWith("A2");
    fireEvent.click(card.getByRole("button", { name: /Bia/ }));
    tab("queue");
    expect(byId("ticket-T1")).toBeVisible();
    expect(byId("ticket-T2")).toBeVisible();
    expect(screen.queryByTestId("ticket-T3")).toBeNull();
    tab("team");
    fireEvent.click(within(byId("agent-A2")).getByRole("button", { name: /Bia/ }));
    expect(useSupportStore.getState().filter).toBe("all");
    telemetry({ ...desk, phase: "finished" });
    expect(byId("break-A1")).toBeDisabled();
  });

  it("reopens on a selected tab, distinguishes missing samples from zero and shows the latest log first", () => {
    const empty = shift();
    telemetry(empty);
    render(<SupportDock />);
    fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.common.collapseDock }));
    expect(screen.queryByRole("tabpanel")).toBeNull();
    expect(screen.getByRole("button", { name: TRANSLATIONS.en.common.expandDock })).toHaveAttribute("aria-expanded", "false");
    tab("indicators");
    const panel = within(byId("support-indicators"));
    expect(panel.getAllByText(t.metrics.noSample)).toHaveLength(7);
    const zero = { value: 0, numerator: 0, denominator: 1 };
    const full = { value: 100, numerator: 1, denominator: 1 };
    const minutes = { value: 5, numerator: 5, denominator: 1 };
    telemetry({ ...empty, metrics: { ...empty.metrics, tickets_total: 1, closed: 1, sla: full, csat: { ...full, numerator: 100 },
      tme_minutes: zero, tma_minutes: minutes, lead_time_minutes: minutes, fcr: full, reopen_rate: zero },
      events: [{ seq: 1, tick: 3, kind: "ticket_assigned", ticket_id: "T1", agent_id: "A1" }, { seq: 2, tick: 8, kind: "new_event" }] });
    expect(panel.queryByText(t.metrics.noSample)).toBeNull();
    expect(panel.getByText(t.metrics.minutes("0.0"))).toBeVisible();
    expect(panel.getByText("0.0%")).toBeVisible();
    expect(panel.getAllByText("100.0%")).toHaveLength(2);
    tab("log");
    const log = within(byId("support-log")).getAllByRole("listitem");
    expect(log[0]).toHaveTextContent("08:40");
    expect(log[0]).toHaveTextContent("new_event");
    expect(log[1]).toHaveTextContent(t.events.ticket_assigned({ ticket: "T1", agent: "Rafa" }));
  });

  it("separates orders on the way, reserved stock and parts that can still be ordered", () => {
    const mode_state = {
      parts: ["cartridge", "video_cable", "network_cable"], visits: [], orders: [{ part_id: "cartridge", due_tick: 14 }],
      stock: { cartridge: { free: 0, reserved: 0, capacity: 1 }, video_cable: { free: 0, reserved: 1, capacity: 1 },
        network_cable: { free: 0, reserved: 0, capacity: 1 } },
    };
    telemetry(shift([], { mode_id: "field_support", mode_state }));
    render(<SupportDock />);
    tab("field");
    expect(screen.queryByTestId("order-cartridge")).toBeNull();
    expect(byId("support-field")).toHaveTextContent(t.field.ordered("09:10"));
    expect(byId("order-video_cable")).toBeDisabled();
    click("order-network_cable");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("order_part", { part_id: "network_cable" });
    act(() => useGameStore.setState({ connected: false }));
    expect(byId("order-network_cable")).toBeDisabled();
  });

  it("uses the investigation panel for technical modes", () => {
    telemetry(shift([], { mode_id: "technical_investigation", mode_state: { suggestions: [], investigations: [] } }));
    render(<SupportDock />);
    tab("investigations");
    expect(byId("support-investigations")).toHaveTextContent(t.investigation.noIncidents);
  });
});

describe("help desk groups", () => {
  const linked = [ticket("T1", { incident_id: "I1" }), ticket("T2", { incident_id: "I1", report_id: "unknown_report" })];
  const free = ticket("T3");
  const done = ticket("T4", { status: "closed", incident_id: "I1" });

  it("suggests related reports and sends explicit create, link and unlink decisions", () => {
    telemetry(shift([...linked, free, done], { mode_state: { suggestions: [{ key: "printer", tickets: ["T1", "T3"] }] } }));
    render(<SupportDock />);
    tab("investigations");
    expect(screen.getByRole("tabpanel")).toHaveTextContent(t.investigation.suggestion(2) + " T1, T3");
    expect(screen.queryByTestId("recipient-T4")).toBeNull();
    expect(byId("recipient-T2")).toHaveAccessibleName("T2 · Ana");
    click("open-group-T3");
    click("group-T3-I1");
    fireEvent.click(screen.getAllByRole("button", { name: t.investigation.unlink })[1]);
    expect(vi.mocked(commands.sendSupportCommand).mock.calls).toEqual([
      ["open_investigation", { ticket_id: "T3" }],
      ["link_incident", { ticket_id: "T3", incident_id: "I1" }],
      ["unlink_incident", { ticket_id: "T2" }],
    ]);
    telemetry(shift([...linked, free], { phase: "finished" }));
    expect(byId("recipient-T1")).toBeDisabled();
    expect(byId("open-group-T3")).toBeDisabled();
    expect(byId("group-T3-I1")).toBeDisabled();
    telemetry(shift([done]));
    expect(screen.getByRole("tabpanel")).toHaveTextContent(t.hud.emptyQueue);
  });

  it("keeps recipients after a refusal and drops resolved tickets before retrying", async () => {
    vi.mocked(commands.sendSupportCommand).mockResolvedValueOnce(false);
    telemetry(shift(linked));
    render(<SupportDock />);
    tab("investigations");
    expect(byId("publish-I1")).toBeDisabled();
    click("recipient-T2");
    click("recipient-T2");
    expect(byId("publish-I1")).toBeDisabled();
    click("recipient-T1");
    click("recipient-T2");
    await act(async () => { click("publish-I1"); });
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("publish_group", {
      incident_id: "I1", ticket_ids: ["T1", "T2"], template_id: "investigating",
    });
    expect(byId("recipient-T1")).toBeChecked();
    telemetry(shift([linked[0], { ...linked[1], status: "resolved" }]));
    expect(screen.queryByTestId("recipient-T2")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: t.investigation.contactGroup }), { target: { value: "acknowledge" } });
    click("publish-I1");
    await waitFor(() => expect(byId("publish-I1")).toBeDisabled());
    expect(commands.sendSupportCommand).toHaveBeenLastCalledWith("publish_group", {
      incident_id: "I1", ticket_ids: ["T1"], template_id: "acknowledge",
    });
    expect(byId("recipient-T1")).not.toBeChecked();
  });
});

describe("unexpected events", () => {
  const power: DeckEvent = {
    event_id: "E1", code: "power_outage", warning_tick: 7, start_tick: 10, deadline_tick: 12,
    options: ["switch_backup", "wait_power"], default_option: "wait_power", status: "open",
    choice: null, auto: false, effect: null,
  };

  it("announces the warning, gates decisions and retires an automatic result after four ticks", () => {
    const update = (tick: number, patch: Partial<DeckEvent>) => telemetry(shift([], {
      tick, mode_state: { events: [{ ...power, ...patch }] },
    }));
    render(<EventBanner />);
    expect(screen.queryByTestId("event-banner")).toBeNull();
    update(7, { status: "warned" });
    expect(screen.getByRole("status")).toHaveTextContent(t.deck.warning("08:50"));
    expect(screen.queryByRole("button")).toBeNull();
    update(10, {});
    expect(screen.getByRole("alertdialog")).toHaveTextContent(t.deck.decideBy("09:00"));
    const backup = byId("event-option-switch_backup");
    act(() => useGameStore.setState({ connected: false }));
    expect(backup).toBeDisabled();
    act(() => {
      useSupportStore.getState().beginSend();
      useGameStore.setState({ connected: true });
    });
    expect(backup).toBeDisabled();
    act(() => useSupportStore.getState().endSend());
    fireEvent.click(backup);
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("respond_event", { event_id: "E1", option_id: "switch_backup" });
    const resolved = { status: "resolved", auto: true, choice: "wait_power" } as const;
    update(16, resolved);
    expect(screen.getByRole("status")).toHaveTextContent(t.deck.automatic);
    expect(screen.getByRole("status")).toHaveTextContent(t.deck.resolved(t.deck.option.wait_power));
    expect(screen.queryByRole("button")).toBeNull();
    update(17, resolved);
    expect(screen.queryByTestId("event-banner")).toBeNull();
  });

  it("respects route and part availability and keeps separate visits selectable", () => {
    const move = { ...power, code: "office_move", ticket_ids: ["T1", "T2"], route_available: false,
      options: ["single_route", "separate_visits"], default_option: "separate_visits" };
    const part = { ...power, event_id: "E2", code: "equipment_end_of_life", part: "video_cable", part_available: false,
      options: ["reserve_part", "schedule_visit"], default_option: "schedule_visit" };
    telemetry(shift([], { mode_id: "field_support", mode_state: { events: [move, part] } }));
    render(<EventBanner />);
    expect(byId("event-banner")).toHaveTextContent("T1, T2");
    expect(byId("event-banner")).toHaveTextContent(t.field.part.video_cable);
    expect(byId("event-option-single_route")).toBeDisabled();
    expect(byId("event-option-reserve_part")).toBeDisabled();
    expect(byId("event-option-reserve_part")).toHaveTextContent(t.deck.unavailable);
    expect(byId("event-option-separate_visits")).toBeEnabled();
    telemetry(shift([], { mode_id: "field_support", mode_state: { events: [
      { ...move, route_available: true }, { ...part, part_available: true },
    ] } }));
    expect(byId("event-option-single_route")).toBeEnabled();
    expect(byId("event-option-reserve_part")).toBeEnabled();
  });

  it.each(["en", "pt-BR", "es"] as const)("keeps the priced credit inside the day summary in %s", (language) => {
    const strings = TRANSLATIONS[language].support;
    useGameStore.setState({ language });
    const offer = { ...power, code: "client_threatens_cancel", client_id: "market", credit_cents: 14500,
      options: ["offer_credit", "prioritize"], default_option: "prioritize" };
    const company = shift([], { mode_id: "managed_services", mode_state: { phase: "summary", events: [offer] } });
    telemetry(company);
    render(<><EventBanner /><section role="dialog"><EventBanner inSummary /></section></>);
    const dialog = within(screen.getByRole("dialog"));
    expect(screen.getAllByTestId("event-banner")).toHaveLength(1);
    expect(dialog.getByRole("alertdialog")).toHaveTextContent(strings.deck.beforeNextDay);
    expect(dialog.getByRole("alertdialog")).toHaveTextContent(strings.management.client.market);
    expect(dialog.getByTestId("event-option-offer_credit").textContent).toBe(strings.management.credit(14500));
    click("event-option-offer_credit");
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("respond_event", { event_id: "E1", option_id: "offer_credit" });
    telemetry({ ...company, phase: "finished" });
    expect(screen.queryByTestId("event-banner")).toBeNull();
  });
});
