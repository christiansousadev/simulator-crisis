import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CrisisIncident, SupportAgent, SupportResult, SupportState, SupportTicket } from "../../types/support";
import * as commands from "../../utils/supportCommands";
import { officeLife } from "../office/behaviour/officeLife";
import { CrisisAnnouncer, CrisisBriefing, CrisisDebrief, CrisisHeader } from "./CrisisPanels";
import { InvestigationDockPanel, InvestigationTicketSection } from "./InvestigationPanels";

const t = TRANSLATIONS.en.support;
const byId = screen.getByTestId;
const ticket = {
  ticket_id: "T-001", wave: 0, agent_id: "A", incident_id: null, allowed_actions: ["link_incident"],
  clue_refs: ["CLUE-T-001-other_device"], answers: [{ question_id: "other_device", answer_id: "finance_offline", tick: 3 }],
} as SupportTicket;
const analyst = { agent_id: "A", name: "Ana", tier: "N2", lead_enabled: true } as SupportAgent;
const expert = { agent_id: "C", name: "Cora", tier: "N3", busy_reason: null } as SupportAgent;
const outage: CrisisIncident = {
  incident_id: "I-1", service: "srv-auth", signal: "login_failures_after_change", status: "open", wave: 0,
  origin: "reports", opened_tick: 4, recovered_tick: null, links: ["T-001"], evidence: ["O1"], hypothesis: null,
  runbook_attempts: [], runbook_task_id: null, lead_agent_id: null, lead: null, lead_history: [], ack_tick: null,
  stages: {}, stage_ready: "investigating", first_update_due: 7, restore_due: 20,
  next_due: { kind: "first_update", tick: 7 }, healthy: 0, mitigation_tick: null, fixed_tick: null, relapses: 0, penalties: [],
};
const restored: CrisisIncident = { ...outage, status: "recovered", stages: { investigating: 7, recovered: 19 }, recovered_tick: 19 };

function session(mode = "crisis_room", state: Record<string, unknown> = {}, changes: Partial<SupportState> = {}): SupportState {
  return {
    mode_id: mode, start_minute: 480, phase: "running", tick: 6, events: [], tickets: [ticket], agents: [analyst, expert],
    mode_state: {
      confidence: 80, min_confidence: 50, losses: [], leads: ["A"], incidents_started: 1, incidents_total: 2,
      stages: ["investigating", "identified", "mitigating"], investigations: [outage],
      observations: [{ obs_id: "O1", source: "metrics", signal: "auth_errors_spike", tick: 5, lines: ["HTTP 401"] }],
      waves: [{ index: 0, tick: 4, incident_id: "I-1" }], suggestions: [], causes: ["database_lock", "auth_config_regression"],
      runbooks: ["restart_service", "restore_previous_config"], sources: ["metrics", "logs"], ...state,
    }, ...changes,
  } as SupportState;
}

beforeEach(() => {
  useGameStore.setState({ connected: true, language: "en", reducedMotionPref: "off" });
  useSupportStore.setState({ selectedTicketId: null, sending: 0 });
  vi.spyOn(commands, "sendSupportCommand").mockResolvedValue(true);
});

afterEach(() => vi.restoreAllMocks());

describe("investigation workflow", () => {
  it("hides unrelated tickets and shows correlation suggestions before any incident opens", () => {
    const desk = session("help_desk");
    const { container, rerender } = render(<>
      <InvestigationDockPanel support={desk} />
      <InvestigationTicketSection ticket={{ ...ticket, wave: undefined }} support={session("night_shift")} disabled={false} />
      <CrisisBriefing support={desk} /><CrisisHeader support={desk} /><CrisisDebrief support={desk} />
    </>);
    expect(container).toBeEmptyDOMElement();
    rerender(<InvestigationDockPanel support={session("technical_investigation", {
      investigations: [], suggestions: [{ tickets: ["T-001", "T-002"] }],
    })} />);
    expect(screen.getByRole("status")).toHaveTextContent(t.investigation.suggestion(2));
    expect(byId("support-investigations")).toHaveTextContent(t.investigation.noIncidents);
  });

  it("uses the wave outside crisis mode and a specific outage when several services fail", () => {
    const support = session("technical_investigation");
    const { rerender } = render(<InvestigationTicketSection ticket={ticket} support={support} disabled={false} />);
    fireEvent.click(byId("link-incident"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("link_incident", { ticket_id: "T-001", incident_id: "I-1" });
    rerender(<InvestigationTicketSection ticket={ticket} support={session("survival", {
      investigations: [outage, { ...outage, incident_id: "I-2", service: "srv-payment" }],
    })} disabled={false} />);
    expect(byId("link-I-2")).toHaveTextContent("Payments");
    fireEvent.click(byId("link-I-2"));
    expect(commands.sendSupportCommand).toHaveBeenLastCalledWith("link_incident", { ticket_id: "T-001", incident_id: "I-2" });
    const linked: SupportTicket = { ...ticket, incident_id: "I-2", allowed_actions: ["unlink_incident", "collect_evidence"] };
    rerender(<InvestigationTicketSection ticket={linked} support={session()} disabled={false} />);
    expect(byId("ticket-investigation")).toHaveTextContent("Ana");
    fireEvent.click(byId("collect-logs"));
    expect(commands.sendSupportCommand).toHaveBeenLastCalledWith("collect_evidence", { ticket_id: "T-001", source_id: "logs" });
    fireEvent.click(byId("unlink-incident"));
    expect(commands.sendSupportCommand).toHaveBeenLastCalledWith("unlink_incident", { ticket_id: "T-001" });
    rerender(<InvestigationTicketSection ticket={linked} support={support} disabled />);
    expect(byId("collect-metrics")).toBeDisabled();
  });

  it("keeps selected evidence after a rejected command and clears it only after confirmation", async () => {
    vi.mocked(commands.sendSupportCommand).mockResolvedValueOnce(false);
    render(<InvestigationDockPanel support={session("technical_investigation")} />);
    fireEvent.click(screen.getByRole("button", { name: "T-001" }));
    expect(useSupportStore.getState().selectedTicketId).toBe("T-001");
    expect(byId("observation-O1")).toHaveTextContent("08:25");
    const submit = byId("hypothesis-submit");
    const clue = byId("pick-CLUE-T-001-other_device");
    expect(submit).toBeDisabled();
    fireEvent.click(clue);
    fireEvent.click(clue);
    expect(submit).toBeDisabled();
    fireEvent.click(clue);
    fireEvent.click(byId("pick-O1"));
    fireEvent.change(byId("hypothesis-cause"), { target: { value: "auth_config_regression" } });
    await act(async () => { fireEvent.click(submit); });
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("submit_hypothesis", {
      incident_id: "I-1", cause_id: "auth_config_regression", evidence_ids: ["CLUE-T-001-other_device", "O1"],
    });
    expect(clue).toBeChecked();
    fireEvent.click(submit);
    await waitFor(() => expect(submit).toBeDisabled());
    expect(clue).not.toBeChecked();
  });

  it("only applies a supported fix with an available N3 or one assigned to a linked report", () => {
    const hypothesis = { cause_id: "auth_config_regression", status: "sustained", tick: 6, evidence_ids: ["O1"] };
    const inv = { ...outage, hypothesis, runbook_attempts: [{ runbook_id: "restart_service", ok: false }] };
    const panel = (assigned: string, running = false) => <InvestigationDockPanel support={session("academy_diagnosis", {
      investigations: [{ ...inv, runbook_task_id: running ? "task1" : null }],
    }, { agents: [{ ...expert, busy_reason: "assigned", ticket_id: assigned }] })} />;
    const { rerender } = render(panel("T-002"));
    expect(byId("runbook-apply")).toBeDisabled();
    expect(screen.queryByTestId("hypothesis-submit")).toBeNull();
    rerender(panel("T-001"));
    fireEvent.change(byId("runbook-select"), { target: { value: "restore_previous_config" } });
    fireEvent.click(byId("runbook-apply"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("apply_runbook", {
      incident_id: "I-1", agent_id: "C", runbook_id: "restore_previous_config",
    });
    rerender(panel("T-001", true));
    expect(screen.queryByTestId("runbook-apply")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(t.investigation.runbookRunning("08:30"));
    rerender(<InvestigationDockPanel support={session("night_shift", {
      investigations: [{ ...inv, hypothesis: { ...hypothesis, status: "contradicted" }, links: [], evidence: [] }],
    })} />);
    expect(byId("hypothesis-submit")).toBeDisabled();
    expect(byId("investigation-I-1")).toHaveTextContent(t.investigation.noEvidence);
  });
});

describe("crisis coordination", () => {
  it.each([[80, "ok"], [50, "warn"], [49, "crit"]] as const)("distinguishes confidence %i at the minimum boundary", (confidence, tone) => {
    const support = session("crisis_room", { confidence });
    render(<CrisisBriefing support={support} />);
    const meter = screen.getByRole("meter");
    expect(meter).toHaveAttribute("aria-valuenow", String(confidence));
    expect(meter.firstElementChild).toHaveClass("bg-" + tone + "-400");
  });

  it("prefers the free lead, respects a manual choice, and only publishes facts the server cleared", () => {
    const busy = { ...analyst, agent_id: "B", name: "Bia", leading: "I-2" };
    const { rerender } = render(<InvestigationDockPanel support={session("crisis_room", {}, { agents: [busy, analyst] })} />);
    expect(byId("crisis-lead-select-I-1")).toHaveValue("A");
    expect(byId("crisis-next-I-1")).toHaveTextContent("08:35");
    fireEvent.change(byId("crisis-lead-select-I-1"), { target: { value: "B" } });
    fireEvent.click(byId("crisis-assign-I-1"));
    expect(commands.sendSupportCommand).toHaveBeenCalledWith("crisis_assign_lead", { incident_id: "I-1", agent_id: "B" });
    fireEvent.click(byId("crisis-publish-I-1"));
    expect(commands.sendSupportCommand).toHaveBeenLastCalledWith("publish_update", { incident_id: "I-1", template_id: "investigating" });
    const pending = { ...outage, lead: "B", stage_ready: null, stages: { investigating: 8 }, next_due: null };
    rerender(<InvestigationDockPanel support={session("crisis_room", {
      investigations: [pending], losses: [{ tick: 8, kind: "first_update", incident_id: "I-1", points: 10 }],
    }, { agents: [busy, analyst] })} />);
    expect(byId("crisis-lead-I-1")).toHaveTextContent("Bia");
    expect(byId("crisis-lead-select-I-1")).toHaveValue("A");
    expect(byId("stage-I-1-investigating")).toHaveTextContent("08:40");
    expect(byId("crisis-losses")).toHaveTextContent("−10");
    expect(byId("crisis-not-ready-I-1")).toBeVisible();
    expect(screen.queryByTestId("crisis-publish-I-1")).toBeNull();
  });

  it("blocks duplicate actions during recovery and removes the lead form once restored", () => {
    useSupportStore.setState({ sending: 1 });
    const { rerender } = render(<InvestigationDockPanel support={session("survival", {
      investigations: [{ ...outage, status: "stabilizing", healthy: 1, relapses: 2 }],
    })} />);
    expect(screen.queryByTestId("crisis-header")).toBeNull();
    expect(byId("crisis-assign-I-1")).toBeDisabled();
    expect(byId("crisis-next-I-1")).toHaveTextContent(t.crisis.relapsed(2));
    expect(screen.queryByTestId("hypothesis-submit")).toBeNull();
    rerender(<InvestigationDockPanel support={session("survival", { investigations: [restored] })} />);
    expect(screen.queryByTestId("crisis-assign-I-1")).toBeNull();
    expect(byId("stage-I-1-recovered")).toHaveTextContent("09:35");
  });

  it.each(["on", "off"] as const)("announces new recoveries and respects reduced motion %s", (reducedMotionPref) => {
    const walk = vi.spyOn(officeLife, "briefTeam").mockImplementation(() => {});
    const update = (info: SupportState | null) => act(() => {
      useGameStore.setState((s) => ({ reducedMotionPref, telemetry: { ...s.telemetry, support: info } }));
    });
    update(null);
    const { container } = render(<CrisisAnnouncer />);
    expect(container).toBeEmptyDOMElement();
    const assigned = { kind: "lead_assigned", tick: 4, seq: 1, agent_id: "A" };
    update(session("crisis_room", {}, { events: [assigned] }));
    expect(walk).not.toHaveBeenCalled();
    const snapshot = session("crisis_room", { investigations: [restored] }, { events: [assigned, { ...assigned, seq: 2 }] });
    update(snapshot);
    update({ ...snapshot });
    expect(container.querySelector("[aria-live=polite]")).toHaveTextContent("Authentication restored");
    expect(walk).toHaveBeenCalledTimes(reducedMotionPref === "on" ? 0 : 1);
  });

  it("separates score components and shows both restored and unresolved outages", () => {
    const score = { restored_on_time: 1, first_updates_on_time: 1, closed_in_sla: 2, confidence: 70, total: 220 };
    const row = { ...restored, opened: 4, restored: 19 };
    const ratio = { numerator: 0, denominator: 0, value: null };
    const result: SupportResult = {
      outcome: "defeat", finished_tick: 96, objectives: [], insights: [], decisions: 12, score: score.total,
      metrics: {
        tick: 96, tickets_total: 3, closed: 2, sla: { numerator: 2, denominator: 2, value: 100 }, csat: ratio,
        tme_minutes: ratio, tma_minutes: ratio, lead_time_minutes: ratio, fcr: ratio, reopen_rate: ratio, refusals_total: 0,
        backlog: { open: 1, overdue: 1, oldest_ticket_id: "T-003", by_priority: { P1: 1, P2: 0, P3: 0, P4: 0 } },
      },
      summary: { timeline: [row, { ...row, incident_id: "I-2", restored: null, relapses: 1, penalties: [{ points: 10 }] }] },
    };
    render(<CrisisDebrief support={session("crisis_room", { score }, { phase: "finished", result })} />);
    expect(byId("crisis-debrief")).toHaveAttribute("data-total", "220");
    expect([...byId("crisis-debrief").querySelectorAll("dd")].map((e) => e.textContent)).toEqual(["100", "30", "20", "70", "220"]);
    const rows = within(byId("crisis-timeline")).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("09:35");
    expect(rows[1]).toHaveTextContent("−10");
  });
});
