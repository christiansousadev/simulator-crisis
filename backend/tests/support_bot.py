"""Deterministic player strategies used by the support-game tests (valid commands only).

The bot only uses what a player sees: the report text, the answer to the question it asked and
the solution list of the category it chose. It never reads ``case_id`` or the correct solution.
"""

import itertools
from typing import Dict, Optional

from app.engine.support.run import SupportError, SupportRun

# what a reasonable player asks after reading each report
QUESTION_FOR_REPORT = {
    "printer_stopped": "workaround", "cannot_sell": "scope", "forgot_password": "identity",
    "computer_frozen": "other_device", "erp_denied": "recent_change", "finance_offline": "scope",
    "stores_down": "scope", "network_down": "scope",
}
CATEGORY_FOR_REPORT = {
    "printer_stopped": "printing", "cannot_sell": "sales", "forgot_password": "access",
    "computer_frozen": "workstation", "erp_denied": "erp", "finance_offline": "network",
    "stores_down": "sales", "network_down": "network",
}
# the solution a player infers from the answer text
SOLUTION_FOR_ANSWER = {
    "another_printer_available": "redirect_print_queue", "only_sales_station_locked": "recover_terminal_session",
    "identity_validated": "access_recovery", "only_this_device_slow": "end_stuck_task",
    "permission_approved_not_applied": "sync_erp_profile", "only_finance_isolated": "sector_contingency",
    "all_stores_payments_down": "sales_continuity", "no_route_all_areas": "activate_backup_link",
}
PRIORITY_GUESS = {"printer_stopped": "P4", "forgot_password": "P4", "computer_frozen": "P3", "erp_denied": "P3",
                  "cannot_sell": "P2", "finance_offline": "P2", "stores_down": "P1", "network_down": "P1"}
TIER_RANK = {"N1": 1, "N2": 2, "N3": 3}

_ids = itertools.count(1)


def send(run: SupportRun, action: str, **payload) -> Optional[Dict]:
    try:
        return run.command(command_id=f"00000000-0000-0000-0000-{next(_ids):012d}", run_id=run.run_id,
                           expected_revision=run.revision, action=action, payload=payload)
    except SupportError:
        return None


def answered_solution(ticket) -> Optional[str]:
    for answer in ticket["answers"]:
        if answer["answer_id"] in SOLUTION_FOR_ANSWER:
            return SOLUTION_FOR_ANSWER[answer["answer_id"]]
    return None


def play_tick(run: SupportRun, *, breaks: bool = True) -> None:
    """Every decision a careful coordinator takes at the current tick."""
    order = run.queue_order()
    tickets = {t["ticket_id"]: t for t in run.data["tickets"]}
    for tid in order:
        t = tickets[tid]
        report = t["report_id"]
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id=CATEGORY_FOR_REPORT[report],
                 priority=PRIORITY_GUESS[report])
        if t["status"] in ("new", "triaged") and not t["asked"] and t["pending_question"] is None:
            send(run, "ask_user", ticket_id=tid, question_id=QUESTION_FOR_REPORT[report])
    for tid in order:
        t = tickets[tid]
        if t["status"] != "triaged":
            continue
        solution = answered_solution(t)
        if solution is None:
            continue
        from app.engine.support.cases import SOLUTIONS
        need = max(TIER_RANK[SOLUTIONS[solution].min_tier], TIER_RANK[t["min_tier"]])
        free = [a for a in run.data["agents"] if run.agent_busy_reason(a) is None and TIER_RANK[a["tier"]] >= need]
        if not free:
            continue
        agent = min(free, key=lambda a: (TIER_RANK[a["tier"]], -a["energy"], a["agent_id"]))
        if send(run, "assign_ticket", ticket_id=tid, agent_id=agent["agent_id"]):
            send(run, "start_work", ticket_id=tid)
            send(run, "apply_solution", ticket_id=tid, solution_id=solution)
    if breaks:
        for agent in run.data["agents"]:
            if agent["energy"] < 60 and run.agent_busy_reason(agent) is None:
                waiting = [t for t in run.data["tickets"] if t["status"] in ("new", "triaged")]
                if not waiting:
                    send(run, "schedule_break", agent_id=agent["agent_id"])


def play_full(run: SupportRun, strategy=play_tick) -> SupportRun:
    while not run.finished:
        strategy(run)
        run.advance()
    return run


def play_desk_limited_fcr(keep: int):
    """Help desk strategy that still wins but escalates every N1/N2 ticket after the first ``keep``
    tickets, so only those can close on first contact (M11 career acceptance)."""
    from app.engine.support.cases import ESCALATION_REASONS

    def strategy(run: SupportRun) -> None:
        for t in run.data["tickets"]:
            number = int(t["ticket_id"].split("-")[1])
            if number > keep and t["status"] == "triaged" and not t["escalations"] and t["min_tier"] != "N3":
                send(run, "escalate_ticket", ticket_id=t["ticket_id"],
                     target_tier="N3" if t["min_tier"] == "N2" else "N2", reason_id=ESCALATION_REASONS[0])
        play_tick(run)

    return strategy


# ---------------------------------------------------------------- M03 field support
PART_FOR_CLUE = {
    "printer_cartridge_empty": "cartridge", "monitor_no_signal_cable": "video_cable",
    "reader_beeps_intermittently": "spare_reader", "rack_port_link_flapping": "network_cable",
}
FIELD_CATEGORY = {"reception_counter_down": "printing", "workstation_dark": "workstation", "rack_link_unstable": "network"}
FIELD_PRIORITY = {"reception_counter_down": "P3", "workstation_dark": "P3", "rack_link_unstable": "P2"}


def play_field_tick(run: SupportRun, reserve_n2: bool = True) -> None:
    """A careful dispatcher: ask what is happening, take the right part, send the right level."""
    state = run.mode_state
    for part, stock in state["stock"].items():
        if stock["free"] + stock["reserved"] < stock["capacity"]:
            send(run, "order_part", part_id=part)
    for tid in run.queue_order():
        t = run.ticket(tid)
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id=FIELD_CATEGORY[t["report_id"]],
                 priority=FIELD_PRIORITY[t["report_id"]])
        single = len(run.mode.public_ticket_extra(run, t)["compatible_parts"]) == 1
        if t["status"] in ("new", "triaged") and not single and "error_message" not in t["asked"]                 and t["pending_question"] is None:
            send(run, "ask_user", ticket_id=tid, question_id="error_message")
        if single and t["first_response_tick"] is None:
            send(run, "publish_update", ticket_id=tid, template_id="acknowledge")
    for tid in run.queue_order():
        t = run.ticket(tid)
        if t["status"] != "triaged":
            continue
        part = next((PART_FOR_CLUE[a["answer_id"]] for a in t["answers"] if a["answer_id"] in PART_FOR_CLUE), None)
        compatible = run.mode.public_ticket_extra(run, t)["compatible_parts"]
        if part is None and len(compatible) == 1:
            part = compatible[0]  # a rack only takes a network cable: no need to wait for the answer
        if part is None or state["stock"][part]["free"] < 1:
            continue
        need = 2 if t["report_id"] == "rack_link_unstable" else 1
        # keep the only N2 at base for racks (P2, 12-tick deadline, N2 only)
        free = [a for a in run.data["agents"] if run.agent_busy_reason(a) is None and TIER_RANK[a["tier"]] >= need
                and (need == 2 or a["tier"] == "N1" or not reserve_n2)]
        if not free:
            continue
        agent = min(free, key=lambda a: (TIER_RANK[a["tier"]], a["agent_id"]))
        # the panel shows when a destination is still taken by another visit
        if run.mode.public_ticket_extra(run, t)["destination_busy_until"] is not None:
            continue
        if send(run, "assign_ticket", ticket_id=tid, agent_id=agent["agent_id"]):
            send(run, "dispatch_visit", ticket_id=tid, agent_id=agent["agent_id"], part_id=part)


# ---------------------------------------------------------------- M02 technical investigation
SIGNAL_CAUSE = {
    "auth_config_changed_before_failures": "auth_config_regression", "auth_errors_spike": "auth_config_regression",
    "auth_rejects_new_config_tokens": "auth_config_regression",
    "payment_queue_grows_with_traffic": "payment_capacity", "payment_workers_saturated": "payment_capacity",
    "payment_version_stable_no_change": "payment_capacity",
    "gateway_waits_concentrated_on_search": "search_dependency_slow", "search_timeouts_from_gateway": "search_dependency_slow",
    "no_change_on_search": "search_dependency_slow",
}
SIGNAL_CAUSE.update({"no_change_on_database": "database_lock", "database_lock_waits_grow": "database_lock",
                     "database_lock_timeouts": "database_lock"})
CAUSE_RUNBOOK = {"auth_config_regression": "restore_previous_config", "payment_capacity": "scale_replicas",
                 "search_dependency_slow": "isolate_search", "database_lock": "failover_database"}
INV_CATEGORY = {"session_dropped": "access", "payments_slow": "sales", "search_hangs": "network",
                # B05 academy, database lesson
                "erp_slow": "erp", "orders_missing": "sales", "payroll_unavailable": "erp", "reports_empty": "erp",
                "sales_app_stopped": "sales"}
# answers that say "only me / only here": a local look-alike, never linked to the shared cause
LOCAL_ANSWERS = {"works_on_other_station", "colleague_login_works"}


def play_investigation_tick(run: SupportRun) -> None:
    """An analyst who compares on another station, links the shared reports, reads one technical
    source, states the cause the signal points to and has the N3 run the matching procedure."""
    view = run.mode.public_state(run)
    invs = {i["incident_id"]: i for i in view["investigations"]}
    agents = {a["agent_id"]: a for a in run.data["agents"]}
    free = lambda tier: [a for a in run.data["agents"] if a["tier"] == tier and run.agent_busy_reason(a) is None]  # noqa: E731
    for tid in run.queue_order():
        t = run.ticket(tid)
        if t["status"] == "closed":
            continue
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id=INV_CATEGORY[t["report_id"]], priority="P2")
        if "other_device" not in t["asked"] and t["pending_question"] is None and t["status"] in ("new", "triaged"):
            send(run, "ask_user", ticket_id=tid, question_id="other_device")
            continue
        answers = {a["answer_id"] for a in t["answers"]}
        local = bool(answers & LOCAL_ANSWERS)
        wave_inv = next(w["incident_id"] for w in view["waves"] if w["index"] == run.mode.wave_of(t))
        if not answers:
            continue
        if local:
            if t["status"] == "triaged" and t["category_declared"] != "erp":
                send(run, "triage_ticket", ticket_id=tid, category_id="erp", priority="P3")
            if t["status"] == "triaged" and free("N2"):
                if send(run, "assign_ticket", ticket_id=tid, agent_id=free("N2")[0]["agent_id"]):
                    send(run, "start_work", ticket_id=tid)
            if t["status"] == "in_progress" and t["solution_task_id"] is None and agents[t["agent_id"]]["tier"] == "N2":
                send(run, "apply_solution", ticket_id=tid, solution_id="sync_erp_profile")
            continue
        if not t.get("incident_id") and t["status"] not in ("resolved",):
            send(run, "link_incident", ticket_id=tid, incident_id=wave_inv)
    for inv_id, inv in invs.items():
        if inv["status"] == "recovered" or not inv["links"]:
            continue
        observations = [o for o in view["observations"] if o["obs_id"] in inv["evidence"]]
        if not observations:
            holder = next((run.ticket(t) for t in inv["links"] if run.ticket(t)["agent_id"]
                           and agents[run.ticket(t)["agent_id"]]["tier"] in ("N2", "N3")), None)
            analysts = free("N2") or free("N3")  # either level can read a source
            if holder is None and analysts:
                target = next((run.ticket(t) for t in inv["links"] if run.ticket(t)["status"] == "triaged"), None)
                if target and send(run, "assign_ticket", ticket_id=target["ticket_id"], agent_id=analysts[0]["agent_id"]):
                    send(run, "start_work", ticket_id=target["ticket_id"])
                    send(run, "collect_evidence", ticket_id=target["ticket_id"], source_id="metrics")
            elif holder is not None and run.agent_task(holder["agent_id"]) is None:
                send(run, "collect_evidence", ticket_id=holder["ticket_id"], source_id="metrics")
            continue
        hyp = inv["hypothesis"]
        if hyp is None or hyp["status"] != "sustained":
            clue = next((f"CLUE-{t}-{a['question_id']}" for t in inv["links"] for a in run.ticket(t)["answers"]), None)
            if not clue or not send(run, "submit_hypothesis", incident_id=inv_id,
                                    cause_id=SIGNAL_CAUSE[observations[0]["signal"]],
                                    evidence_ids=[clue, observations[0]["obs_id"]]):
                continue
            hyp = run.mode.public_state(run)["investigations"][int(inv_id[4:]) - 1]["hypothesis"]
            if hyp["status"] != "sustained":
                continue
        n3 = [a for a in run.data["agents"] if a["tier"] == "N3" and (run.agent_busy_reason(a) is None or (
            run.agent_busy_reason(a) == "assigned" and a["ticket_id"] in inv["links"]))]
        if inv["runbook_task_id"] is None and n3:
            send(run, "apply_runbook", incident_id=inv_id, agent_id=n3[0]["agent_id"],
                 runbook_id=CAUSE_RUNBOOK[hyp["cause_id"]])
