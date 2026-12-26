import { describe, expect, it } from "vitest";
import { supportEn } from "../../i18n/supportStrings";
import { supportPt } from "../../i18n/locales/pt-BR/support";
import { supportEs } from "../../i18n/locales/es/support";
import type { SupportAgent, SupportState, SupportTicket } from "../../types/support";
import { pauseReasons } from "../../hooks/useSimulationHolds";
import { sceneHour } from "../../utils/officeClock";
import { isStaleSupport } from "../../utils/supportCommands";
import { replayOptions } from "../../utils/supportLaunch";
import { supportPowerOutage, supportReceptionVisitors } from "../office/supportEvents";
import { MORNING_ARRIVAL_TICK, supportCrisis, supportCrisisService, supportDuty, supportEngineerInputs, supportEngineerView, supportSeatNode } from "../office/supportRoster";
import { clockAt, deadlineState, formatClock, goalText, objectiveText, staffSummary } from "./supportFormat";
import { sortTickets, timeState } from "./TimePanels";

function ticket(over: Partial<SupportTicket> = {}): SupportTicket {
  return {
    ticket_id: "T-001", report_id: "printer_stopped", requester: { id: "R-001", name: "Ana", sector: "hr" }, channel: "phone",
    category_declared: null, priority_declared: null, impact: "P4", impact_known: true, created_tick: 0,
    response_due_tick: 8, resolution_due_tick: 48, first_response_tick: null, resolved_tick: null, closed_tick: null,
    status: "new", prev_status: null, agent_id: null, last_agent_id: null, incident_id: null, min_tier: "N1", escalations: [],
    transfers: 0, bad_escalations: 0, attempts: 0, refusals: 0, confirmations: 0, work_ticks: 0, asked: [], answers: [],
    updates: [], pending_question: null, solution_task_id: null, last_solution_id: null, response_violated: false,
    resolution_violated: false, csat: null, history: [], solutions: [], allowed_actions: [], breach_risk: 8, hints: {}, task: null,
    ...over,
  };
}

function agent(over: Partial<SupportAgent> = {}): SupportAgent {
  return {
    agent_id: "A-01", name: "Rafa Lima", tier: "N1", role: "agent", specialties: [], work_mode: "onsite", shift_state: "on_shift",
    energy: 100, ticket_id: null, worked_ticks: 0, seat: 0, busy_reason: null, task: null, tired: false, ...over,
  };
}

function support(over: Partial<SupportState> = {}): SupportState {
  const ratio = { value: null, numerator: 0, denominator: 0 };
  return {
    run_id: "r1", mode_id: "help_desk", variant: "standalone", rules_version: "1.0.0", difficulty: "standard", seed: 101,
    mission_id: null, challenge_id: null, revision: 3, tick: 10, end_tick: 96, shift_index: 1, shift_tick: 10,
    clock_minute: 530, start_minute: 480, phase: "running", tickets: [ticket()], queue_order: ["T-001"], agents: [agent()],
    metrics: {
      tick: 10, tickets_total: 1, closed: 0, sla: ratio, csat: ratio, tme_minutes: ratio, tma_minutes: ratio,
      lead_time_minutes: ratio, fcr: ratio, reopen_rate: ratio, refusals_total: 0,
      backlog: { open: 1, overdue: 0, oldest_ticket_id: "T-001", by_priority: { P1: 0, P2: 0, P3: 0, P4: 1 } },
    },
    objectives: [], events: [], allowed_actions: [], questions: [], mode_state: {}, result: null, ...over,
  };
}

describe("support formatting", () => {
  it("formats the five-minute shift clock", () => {
    expect(formatClock(480)).toBe("08:00");
    expect(formatClock(1445)).toBe("00:05");
    expect(clockAt(support(), 96)).toBe("16:00");
  });

  it("classifies deadlines from the server risk", () => {
    expect(deadlineState(ticket({ breach_risk: 8 }))).toBe("ok");
    expect(deadlineState(ticket({ breach_risk: 2 }))).toBe("soon");
    expect(deadlineState(ticket({ breach_risk: -1 }))).toBe("late");
    expect(deadlineState(ticket({ status: "closed" }))).toBe("done");
  });

  it("shows goals, samples and staff", () => {
    expect(objectiveText({ id: "sla", target: 80, value: null, met: false }, supportEn)).toBe("SLA No sample / 80%");
    expect(objectiveText({ id: "closed", target: 11, value: 4, met: false }, supportPt)).toBe("Fechados 4/11");
    expect(goalText({ id: "no_open_p1", target: 0, value: 0, met: true }, supportEs)).toBe("Ningún P1 abierto");
    expect(staffSummary(["N1", "N1", "N2", "N3"])).toBe("2 N1 · 1 N2 · 1 N3");
  });
});

describe("support client contract", () => {
  it("replays daily and career attempts in their own variant and preserves event settings in free play", () => {
    const daily = support({ variant: "daily_challenge", challenge_id: "daily-1" });
    expect(replayOptions(daily, "Start")).toEqual({
      modeId: "help_desk", difficulty: "standard", label: "Start", replaceRunId: "r1", challengeId: "daily-1",
    });
    const career = support({ variant: "career", mission_id: "agent" });
    expect(replayOptions(career, "Start")).toEqual({
      modeId: "help_desk", difficulty: "standard", label: "Start", replaceRunId: "r1", missionId: "agent",
    });
    expect(replayOptions(support({ events_enabled: true }), "Start")).toMatchObject({ events: true, seed: 101 });
  });

  it("drops frames older than the screen", () => {
    const now = support({ revision: 5, tick: 12 });
    expect(isStaleSupport(now, support({ revision: 4, tick: 13 }))).toBe(true);
    expect(isStaleSupport(now, support({ revision: 5, tick: 11 }))).toBe(true);
    expect(isStaleSupport(now, support({ revision: 5, tick: 12 }))).toBe(false);
    expect(isStaleSupport(now, support({ run_id: "other", revision: 1, tick: 0 }))).toBe(false);
  });

  it("pauses under the catalog and the shift briefing", () => {
    expect(
      pauseReasons({ titleScreenVisible: false, pauseMenuOpen: false, scenarioBriefingOpen: false, supportBriefingOpen: true, catalogOpen: true })
    ).toEqual(["support-briefing", "catalog"]);
  });

  it("lights the office with the support clock", () => {
    expect(sceneHour({ tick: 23, support: { clock_minute: 575 } })).toBeCloseTo(9.583, 2);
    expect(sceneHour({ tick: 2 })).toBe(10);
  });
});

describe("physical signs of support events (B04)", () => {
  it("dims the office during the outage and uses the current tick and actual backup task to restore it", () => {
    const outage = { code: "power_outage", status: "open" };
    expect(supportPowerOutage(support({ mode_state: { events: [{ ...outage, status: "warned" }] } }))).toBe(false);
    expect(supportPowerOutage(support({ mode_state: { events: [outage] } }))).toBe(true);
    expect(supportPowerOutage(support({ mode_state: { blocked_until: 11 } }))).toBe(true);
    expect(supportPowerOutage(support({ mode_state: { blocked_until: 10 } }))).toBe(false);
    const backup = agent({ task: { task_id: "power", kind: "backup_power", start_tick: 9, end_tick: 11 } });
    expect(supportPowerOutage(support({ agents: [backup] }))).toBe(true);
    expect(supportPowerOutage(support({ mode_id: "isp_support", agents: [backup] }))).toBe(false);
    expect(supportPowerOutage(null)).toBe(false);
  });

  it("fills only the two lounge chairs, keeping the second person in place when the first confirms", () => {
    const hires = { event_id: "E-01", code: "new_hires", status: "open" };
    expect(supportReceptionVisitors(support({ mode_state: { events: [hires] } }))).toHaveLength(2);
    const mode_state = { events: [{ ...hires, status: "resolved", effect: { tickets: ["T-001", "T-002"] } }] };
    const tickets = [ticket({ status: "closed" }), ticket({ ticket_id: "T-002" })];
    expect(supportReceptionVisitors(support({ mode_state, tickets }))).toEqual([
      { name: "Ana", key: "E-01:1", code: "new_hires", seat: 1 },
    ]);
    expect(supportReceptionVisitors(support({ mode_state, tickets: [ticket({ status: "closed" })] }))).toEqual([]);
    expect(supportReceptionVisitors(null)).toEqual([]);
  });
});

describe("support team in the office (B03)", () => {
  it("maps confirmed work to visible duties", () => {
    const s = support();
    expect(supportDuty(s, agent())).toBeUndefined();
    const held = support({ tickets: [ticket({ status: "assigned", agent_id: "A-01" })] });
    expect(supportDuty(held, agent({ ticket_id: "T-001" }))?.activity).toBe("phone");
    const working = support({ tickets: [ticket({ status: "in_progress", agent_id: "A-01" })] });
    expect(supportDuty(working, agent({ ticket_id: "T-001" }))?.activity).toBe("listen");
    const fixing = agent({ ticket_id: "T-001", task: { task_id: "K-1", kind: "solution", start_tick: 9, end_tick: 12 } });
    expect(supportDuty(working, fixing)).toMatchObject({ typing: true, key: "fix:K-1" });
    const relief = support({ events: [{ seq: 9, tick: 10, kind: "confirmation_accepted", agent_id: "A-01" }] });
    expect(supportDuty(relief, agent())?.activity).toBe("relieved");
    const brk = agent({ task: { task_id: "K-2", kind: "break", start_tick: 9, end_tick: 12 }, busy_reason: "break" });
    expect(supportDuty(s, brk)?.breakCoffee).toBe(true);
  });

  it("seats each agent once and sends breaks to the coffee corner", () => {
    const s = support({
      agents: [agent(), agent({ agent_id: "A-02", seat: 1, task: { task_id: "K-3", kind: "break", start_tick: 1, end_tick: 4 } })],
    });
    const inputs = supportEngineerInputs(s);
    expect(inputs.map((i) => i.id)).toEqual(["A-01", "A-02"]);
    expect(inputs[0].baseline.nodeId).toBe(supportSeatNode({ seat: 0 }));
    expect(inputs[1].baseline.place).toBe("lounge");
    expect(inputs[1].onCall).toBe("resting");
    expect(supportEngineerView(s, "A-01")).toBe(supportEngineerView(s, "A-01"));
  });

  it("a technician on sick leave leaves through the entrance and stops working", () => {
    const s = support({ agents: [agent({ shift_state: "off", ticket_id: null })] });
    const [input] = supportEngineerInputs(s);
    expect(input.baseline.nodeId).toBe("entrance");
    expect(input.onCall).toBe("resting");
    expect(input.duty).toBeUndefined();
    expect(input.alarm).toBe(false);
  });

  it("every event card, option and investigation key is translated in the three languages", () => {
    for (const lang of [supportPt, supportEs]) {
      expect(Object.keys(lang.deck.card).sort()).toEqual(Object.keys(supportEn.deck.card).sort());
      expect(Object.keys(lang.deck.option).sort()).toEqual(Object.keys(supportEn.deck.option).sort());
      expect(Object.keys(lang.investigation.signal).sort()).toEqual(Object.keys(supportEn.investigation.signal).sort());
      expect(Object.keys(lang.investigation.context).sort()).toEqual(Object.keys(supportEn.investigation.context).sort());
      expect(Object.keys(lang.investigation.contradiction).sort()).toEqual(Object.keys(supportEn.investigation.contradiction).sort());
    }
  });

  it("only visible impacts raise the crowd's urgency", () => {
    const s = support({
      tickets: [ticket({ impact: "P1", status: "triaged" }), ticket({ ticket_id: "T-002", impact: null, impact_known: false })],
    });
    expect(supportCrisis(s)).toMatchObject({ p1: 1, redAlert: true });
  });
});

describe("support copy covers every server id", () => {
  it("localizes busy reasons and handover messages for the three locales", () => {
    for (const t of [supportEn, supportPt, supportEs]) {
      for (const reason of ["visit", "collect", "hypothesis_review", "runbook", "backup_power", "batch_watch", "onboarding"]) {
        expect(t.agent.busy[reason]).toBeTruthy();
      }
      expect(t.historyKind.handed_over({ agent_name: "Rafa" })).toContain("Rafa");
      expect(t.historyKind.waiting_other_fault({})).toBeTruthy();
    }
  });
  // mirrors backend/app/engine/support/cases.py (reports, answers, solutions) and run.py events
  const REPORTS = ["printer_stopped", "cannot_sell", "forgot_password", "computer_frozen", "erp_denied", "finance_offline", "stores_down", "network_down"];
  const SOLUTIONS = [
    "redirect_print_queue", "replace_toner", "access_recovery", "unlock_account", "end_stuck_task", "reimage_workstation",
    "recover_terminal_session", "reinstall_pos_app", "sales_continuity", "sync_erp_profile", "clear_erp_cache", "sector_contingency",
    "activate_backup_link",
  ];
  const EVENTS = [
    "ticket_arrived", "ticket_triaged", "update_published", "question_asked", "answer_received", "ticket_assigned", "work_started",
    "escalated", "solution_started", "solution_finished", "confirmation_accepted", "confirmation_refused", "violation_response",
    "violation_resolution", "break_started", "break_finished", "run_finished",
  ];
  const QUESTIONS = ["scope", "workaround", "other_device", "recent_change", "identity", "error_message"];
  for (const [name, copy] of [["en", supportEn], ["pt-BR", supportPt], ["es", supportEs]] as const) {
    it(`${name} has every report, solution, event and question`, () => {
      for (const id of REPORTS) expect(copy.report[id]?.("X")).toContain("X");
      for (const id of SOLUTIONS) expect(copy.solution[id]).toBeTruthy();
      for (const id of EVENTS) expect(copy.events[id]?.({ ticket: "T-1", agent: "A" })).toBeTruthy();
      for (const id of QUESTIONS) expect(copy.question[id]).toBeTruthy();
      expect(Object.keys(copy.answer).sort()).toEqual(Object.keys(supportEn.answer).sort());
    });
  }
});


describe("night shift in the office (M04)", () => {
  const nextShift = [
    { owner_id: "D-01", name: "Lia Campos", tier: "N1" as const },
    { owner_id: "D-02", name: "Caio Freitas", tier: "N2" as const },
    { owner_id: "D-03", name: "Vera Lins", tier: "N3" as const },
  ];
  const night = (tick: number) =>
    support({
      mode_id: "night_shift", tick, start_minute: 1320, clock_minute: (1320 + 5 * tick) % 1440,
      agents: [agent(), agent({ agent_id: "A-02", tier: "N2", seat: 1 }),
        agent({ agent_id: "A-03", tier: "N3", seat: 2, remote: true, shift_state: "on_call", busy_reason: "on_call" })],
      mode_state: { handoff: { next_shift: nextShift } },
    });

  it("never walks the remote N3 into the office", () => {
    const ids = supportEngineerInputs(night(40)).map((e) => e.id);
    expect(ids).toEqual(["A-01", "A-02"]);
  });

  it("brings the morning team in at 05:30 to read the hand-off", () => {
    expect(supportEngineerInputs(night(MORNING_ARRIVAL_TICK - 1)).some((e) => e.id.startsWith("D-"))).toBe(false);
    const inputs = supportEngineerInputs(night(MORNING_ARRIVAL_TICK));
    const morning = inputs.filter((e) => e.id.startsWith("D-"));
    expect(morning.map((e) => e.id)).toEqual(["D-01", "D-02", "D-03"]);
    expect(morning.every((e) => e.duty?.key === "handoff-read" && e.fresh)).toBe(true);
    expect(new Set(inputs.map((e) => e.baseline.nodeId)).size).toBe(inputs.length);
    expect(supportEngineerView(night(MORNING_ARRIVAL_TICK), "D-02")?.name).toBe("Caio Freitas");
  });

  it("names every night key in the three languages", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      expect(copy.modes.night_shift.title).toBeTruthy();
      for (const k of ["critical_on_time", "pending_max", "handoff_valid"]) expect(copy.objectives[k]("0", "2")).toBeTruthy();
      for (const k of ["specialist_wait", "break_timing", "slow_diagnosis", "handoff_missing", "clean_night"]) {
        expect(copy.result.insight[k]?.(1, "T-001")).toBeTruthy();
      }
      for (const k of ["page_on_warning", "rest_before_peaks", "review_handoff"]) expect(copy.result.tryIt[k]).toBeTruthy();
      for (const k of ["specialist_paged", "specialist_online", "specialist_offline", "sales_warning", "handoff_opened",
        "handoff_saved", "handoff_incomplete", "date_changed"]) expect(copy.events[k]({ data: { version: 1 } })).toBeTruthy();
      for (const k of ["retest", "contact_requester", "continue_diagnosis", "confirm_resolution", "follow_up_vendor"]) {
        expect(copy.night.actions[k]).toBeTruthy();
      }
      for (const k of ["remote_no_break", "specialist_already_paged", "no_pages_left", "coverage_ended", "handoff_not_open",
        "duplicate_entry", "handoff_action_incompatible", "follow_up_before_vendor", "follow_up_after_deadline"]) {
        expect(copy.errors[k]).toBeTruthy();
      }
      expect(copy.agent.busy.on_call).toBeTruthy();
    }
  });
});

describe("against the clock (M09)", () => {
  const rows = [
    ticket({ ticket_id: "T-001", impact: "P4", estimate_ticks: 2, min_tier: "N1" }),
    ticket({ ticket_id: "T-002", impact: "P1", estimate_ticks: null, min_tier: "N1", hints: { suggested_tier: "N3" } }),
    ticket({ ticket_id: "T-003", impact: "P2", estimate_ticks: 3, min_tier: "N2", status: "closed" }),
    ticket({ ticket_id: "T-004", priority_declared: "P3", impact: "P3", estimate_ticks: 1, min_tier: "N2" }),
  ];
  const ids = (list: SupportTicket[]) => list.map((t) => t.ticket_id);

  it("keeps the server order by deadline risk and sorts the other three ways with closed items last", () => {
    expect(ids(sortTickets(rows, "risk"))).toEqual(["T-001", "T-002", "T-003", "T-004"]);
    expect(ids(sortTickets(rows, "service"))).toEqual(["T-004", "T-001", "T-002", "T-003"]);
    expect(ids(sortTickets(rows, "tier"))).toEqual(["T-001", "T-004", "T-002", "T-003"]);
    expect(ids(sortTickets(rows, "priority"))).toEqual(["T-002", "T-004", "T-001", "T-003"]);
  });

  it("reads the mode state only for the time attack", () => {
    expect(timeState(support())).toBeNull();
    expect(timeState(support({ mode_id: "time_attack", mode_state: { ticks_left: 6 } }))?.ticks_left).toBe(6);
  });

  it("names every time attack key in the three languages", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      expect(copy.modes.time_attack.title).toBeTruthy();
      for (const k of ["no_time_bonus", "high_score_defeat"]) expect(copy.result.insight[k]?.(2, "T-001")).toBeTruthy();
      for (const k of ["close_everything", "meet_goals_first"]) expect(copy.result.tryIt[k]).toBeTruthy();
      expect(copy.result.effect.score).toBeTruthy();
      expect(copy.events.wave_released({ data: { wave: 1 } })).toContain("2");
      expect(copy.events.final_minutes({})).toBeTruthy();
      expect(copy.difficultyFacts.perWave(3)).toContain("3");
      expect(copy.time.endReason.all_closed("11:30")).toContain("11:30");
      expect(Object.keys(copy.time.sorts).sort()).toEqual(["priority", "risk", "service", "tier"]);
      expect(copy.time.finalMinutes(30, 1)).toContain("30");
    }
  });
});

describe("crisis room (M08)", () => {
  const crisis = (statuses: string[]) =>
    support({
      mode_id: "crisis_room",
      mode_state: { investigations: statuses.map((status, i) => ({ incident_id: `INV-0${i + 1}`, status, service: ["srv-auth", "srv-payment"][i] })) },
    });

  it("eases the office alert as outages are fixed and then restored", () => {
    expect(supportCrisis(crisis(["open", "open"]))).toMatchObject({ p1: 2, redAlert: true });
    expect(supportCrisis(crisis(["stabilizing", "open"]))).toMatchObject({ p1: 1, p2: 1, redAlert: true });
    expect(supportCrisis(crisis(["stabilizing", "recovered"]))).toMatchObject({ p1: 0, p2: 1, redAlert: false });
    expect(supportCrisis(crisis(["recovered", "recovered"]))).toMatchObject({ p1: 0, p2: 0, redAlert: false });
  });

  it("points the office at the rack of an outage still down", () => {
    expect(supportCrisisService(crisis(["recovered", "open"]))).toBe("srv-payment");
    expect(supportCrisisService(crisis(["stabilizing", "recovered"]))).toBeNull();
  });

  it("names every crisis key in the three languages", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      expect(copy.modes.crisis_room.title).toBeTruthy();
      for (const k of ["services_restored", "all_closed", "updates_published", "confidence"]) expect(copy.objectives[k]("1", "2")).toBeTruthy();
      for (const k of ["missing_updates", "late_first_update", "late_restore", "wrong_links", "relapses", "clean_crisis"]) {
        expect(copy.result.insight[k]?.(1, "INV-01")).toBeTruthy();
      }
      for (const k of ["publish_each_stage", "lead_then_link_then_publish", "split_the_team", "compare_symptoms", "watch_stability"]) {
        expect(copy.result.tryIt[k]).toBeTruthy();
      }
      for (const k of ["incident_acknowledged", "lead_assigned", "status_published", "service_stabilizing", "service_relapsed",
        "service_restored", "confidence_lost"]) expect(copy.events[k]({ data: { incident: "INV-01", stage: "x", points: 10 } })).toBeTruthy();
      for (const k of ["not_a_lead", "already_lead", "lead_busy", "stage_already_published", "stage_out_of_order", "stage_not_supported",
        "incident_stabilizing"]) expect(copy.errors[k]).toBeTruthy();
      for (const r of ["login_failing", "payments_unconfirmed", "portal_intermittent", "notices_not_arriving"]) expect(copy.report[r]("X")).toContain("X");
      for (const a of ["login_fails_for_everyone_since_change", "payments_pending_in_every_store", "portal_drops_for_partners_too",
        "notices_accepted_never_sent"]) expect(copy.answer[a]).toBeTruthy();
      for (const sector of ["customer_service", "directors", "store", "cashier", "billing", "audit", "partners", "purchasing", "support",
        "deliveries", "commercial", "management"]) expect(copy.sector[sector]).toBeTruthy();
      for (const sig of ["no_change_on_notify", "notify_queue_grows_no_sends", "notify_accepted_never_dispatched"]) {
        expect(copy.investigation.signal[sig]).toBeTruthy();
      }
      expect(copy.investigation.causeName.notify_processing_stalled).toBeTruthy();
      expect(copy.investigation.contradiction.notify_queue_draining).toBeTruthy();
      for (const svc of ["srv-auth", "srv-payment", "srv-api-gw", "srv-notify"]) expect(copy.crisis.service[svc]).toBeTruthy();
      expect(Object.keys(copy.crisis).sort()).toEqual(Object.keys(supportEn.crisis).sort());
    }
  });
});

describe("survival (M10)", () => {
  const people = [
    agent({ agent_id: "A-01", team: "day", off: true, shift_state: "off" }),
    agent({ agent_id: "A-06", team: "evening", off: false, seat: 0 }),
    agent({ agent_id: "A-11", team: "night", off: true, shift_state: "off" }),
    agent({ agent_id: "A-14", team: "reserve", off: true, shift_state: "reserve", seat: 5 }),
  ];
  const at = (phase: string, local: number) =>
    support({ mode_id: "survival", agents: people, mode_state: { phase, local_tick: local, summaries: [{ kind: "day" }] } });

  it("keeps the outgoing team walking out during the summary and the first ticks, then only the team on duty", () => {
    expect(supportEngineerInputs(at("summary", 0)).map((e) => e.id)).toEqual(["A-01", "A-06"]);
    const leaving = supportEngineerInputs(at("summary", 0)).find((e) => e.id === "A-01")!;
    expect(leaving.onCall).toBe("resting");
    const arriving = supportEngineerInputs(at("summary", 0)).find((e) => e.id === "A-06")!;
    expect(arriving.fresh).toBe(true);
    expect(arriving.duty?.key).toBe("handoff-read");
    expect(supportEngineerInputs(at("active", 5)).map((e) => e.id)).toEqual(["A-06"]);
  });

  it("names every survival key in the three languages", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      expect(copy.modes.survival.title).toBeTruthy();
      for (const k of ["stability", "queue_limit", "shifts_complete"]) expect(copy.objectives[k]("1", "2")).toBeTruthy();
      for (const k of ["queue_collapse", "stability_collapse", "debit_sla", "debit_first_update", "debit_late_restore",
        "debit_saturation", "debit_handoff", "clean_survival"]) expect(copy.result.insight[k]?.(2, "T-001")).toBeTruthy();
      for (const k of ["call_reserve_early", "protect_deadlines", "read_the_debits", "go_further"]) expect(copy.result.tryIt[k]).toBeTruthy();
      for (const k of ["shift_started", "stability_changed", "crisis_saturated", "crisis_warning", "reserve_called", "reserve_arrived",
        "reserve_left", "work_handed_over", "task_suspended", "task_resumed", "shift_summary"]) expect(copy.events[k]({ data: { shift: 1 } })).toBeTruthy();
      for (const k of ["shift_summary_open", "not_the_reserve", "reserve_busy", "no_tokens", "not_at_summary", "retire_blocked",
        "shift_in_progress", "wrong_shift", "not_night_shift", "crisis_needs_recovery"]) expect(copy.errors[k]).toBeTruthy();
      for (const k of ["off", "reserve", "en_route", "reserve_ended"]) expect(copy.agent.busy[k]).toBeTruthy();
      expect(Object.keys(copy.survival).sort()).toEqual(Object.keys(supportEn.survival).sort());
      expect(copy.result.effect.stability).toBeTruthy();
      expect(copy.result.effect.stability_watch).toBeTruthy();
    }
  });
});

describe("management, company and provider copy (M05, M07, M06)", () => {
  it("names every new key in the three languages", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      for (const mode of ["it_management", "managed_services", "isp_support"]) expect(copy.modes[mode].title).toBeTruthy();
      for (const k of ["morale", "reserve", "no_open_p1_p2", "closed_share", "active_clients", "monthly_revenue", "profit",
        "contracts_healthy", "client_sla", "impact", "segments_ok"]) expect(copy.objectives[k]("1", "2")).toBeTruthy();
      for (const k of ["bankrupt", "morale_zero", "delay_reason", "clean_month", "contract_lost", "clean_campaign", "impact_over",
        "provider_wait", "local_fault_refused", "clean_network", "goal_profit", "goal_client_sla"]) {
        expect(copy.result.insight[k]?.(2, "X")).toBeTruthy();
      }
      for (const k of ["watch_projection", "rest_the_team", "plan_the_month", "staff_for_peaks", "grow_with_capacity",
        "use_service_credit", "declare_and_repair_early", "consider_failover", "ask_what_the_device_shows"]) expect(copy.result.tryIt[k]).toBeTruthy();
      for (const k of ["insufficient_funds", "no_vacancy", "relief_already_booked", "directors_update_required", "offer_requirements",
        "credit_already_used", "reading_outdated", "crew_busy", "mission_already_sent"]) expect(copy.errors[k]).toBeTruthy();
      for (const k of ["contract_signed", "contract_at_risk", "contract_cancelled", "technician_promoted", "outage_declared",
        "segment_restored", "repair_dispatched"]) expect(copy.events[k]({ data: { contract: "C-01", tier: "N2", incident: "OUT-01", segment: "x" } })).toBeTruthy();
      for (const r of ["wifi_unstable", "registration_pending", "invoice_doubt", "no_internet"]) expect(copy.report[r]("N001")).toContain("N001");
      for (const sol of ["guide_wifi", "guide_power_check", "fix_registration", "explain_invoice"]) expect(copy.solution[sol]).toBeTruthy();
      expect(Object.keys(copy.management).sort()).toEqual(Object.keys(supportEn.management).sort());
      expect(Object.keys(copy.isp).sort()).toEqual(Object.keys(supportEn.isp).sort());
      expect(copy.management.brl(123456)).toContain("1");
    }
  });
});

describe("daily challenge copy (M12)", () => {
  it("names every daily key and error in the three languages", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      expect(Object.keys(copy.daily).sort()).toEqual(Object.keys(supportEn.daily).sort());
      for (const code of ["queue_control", "decisive_clue", "right_visit", "service_sprint"]) {
        expect(copy.daily.mission[code]).toBeTruthy();
        expect(copy.daily.extra[code]).toBeTruthy();
      }
      for (const k of ["challenge_not_current", "challenge_mismatch", "daily_no_slots"]) expect(copy.errors[k]).toBeTruthy();
      expect(copy.daily.breakdown(11, 2, 1)).toContain("11");
    }
  });
});

describe("support academy copy (B05)", () => {
  it("names the three lessons, their reports, signals and results in every language", () => {
    for (const copy of [supportEn, supportPt, supportEs]) {
      expect(copy.groups.academy).toBeTruthy();
      for (const mode of ["academy_triage", "academy_diagnosis", "academy_visit"]) expect(copy.modes[mode]?.title).toBeTruthy();
      for (const r of ["erp_slow", "orders_missing", "payroll_unavailable", "reports_empty", "sales_app_stopped"]) expect(copy.report[r]?.("Ana")).toContain("Ana");
      for (const a of ["colleague_login_works", "whole_team_slow", "reports_empty_since_nine"]) expect(copy.answer[a]).toBeTruthy();
      for (const sig of ["no_change_on_database", "database_lock_waits_grow", "database_lock_timeouts"]) expect(copy.investigation.signal[sig]).toBeTruthy();
      expect(copy.objectives.triage_correct("3", "4")).toContain("3");
      for (const i of ["triage_mismatch", "lesson_refused", "lesson_lookalike", "lesson_clean"]) expect(copy.result.insight[i]?.(1, "T-001")).toBeTruthy();
    }
  });
});

it("renders overdue counts in the dock and the final report", () => {
  for (const t of [supportPt, supportEs]) {
    expect([0, 1, 2].map(t.metrics.overdue)).toEqual(["0 vencidos", "1 vencido", "2 vencidos"]);
  }
  expect(supportEn.metrics.overdue(1)).toBe("1 overdue");
});

describe("time left in the shift", () => {
  it("counts one working day in the multi-day games and the whole game otherwise", async () => {
    const { remainingMinutes } = await import("./supportFormat");
    const day = { tick: 486, end_tick: 1920, shift_tick: 6, shift_length: 96 } as unknown as SupportState;
    expect(remainingMinutes(day)).toBe(450);
    const single = { tick: 10, end_tick: 96, shift_tick: 10 } as unknown as SupportState;
    expect(remainingMinutes(single)).toBe(430);
  });
});
