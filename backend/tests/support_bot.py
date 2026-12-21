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
