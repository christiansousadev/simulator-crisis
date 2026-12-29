"""M05 IT management reference coordinator (valid commands only, public data only).

Desk tickets like the M01 player, visits like the M03 dispatcher, the shift-12 ERP failure through the
M02 cycle (with the update to the directors first), a relief N2 on the day the N2 is away, and
``it_continue`` at each summary. ``spend`` adds optional decisions (train, hire, prevention).
"""

from typing import Iterable

from support_bot import CAUSE_RUNBOOK, SIGNAL_CAUSE, play_field_tick, play_investigation_tick, play_tick, send

from app.engine.support.run import SupportRun


def _only(run: SupportRun, keep, fn) -> None:
    saved = run.data["tickets"]
    run.data["tickets"] = [t for t in saved if keep(t)]
    try:
        fn()
    finally:
        run.data["tickets"] = saved


def _erp_p1(run: SupportRun) -> None:
    mode = run.mode
    for t in [t for t in run.data["tickets"] if "erp_p1" in t["tags"] and t["status"] != "closed"]:
        tid = t["ticket_id"]
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id="access", priority="P1")
        if "investigating" not in t["updates"]:
            send(run, "publish_update", ticket_id=tid, template_id="investigating")
        if "other_device" not in t["asked"] and t["pending_question"] is None and t["status"] in ("new", "triaged"):
            send(run, "ask_user", ticket_id=tid, question_id="other_device")
        wave = run.mode_state["waves"][mode.inv.wave_of(t)]
        if not t.get("incident_id") and wave["incident_id"] and t["status"] != "resolved":
            send(run, "link_incident", ticket_id=tid, incident_id=wave["incident_id"])
        inv = next((i for i in run.mode_state["investigations"] if i["incident_id"] == wave["incident_id"]), None)
        if inv is None or inv["status"] == "recovered":
            continue
        if not inv["evidence"]:
            if t["status"] == "triaged":
                analyst = next((a for a in run.data["agents"] if a["tier"] in ("N2", "N3") and run.agent_busy_reason(a) is None), None)
                if analyst and send(run, "assign_ticket", ticket_id=tid, agent_id=analyst["agent_id"]):
                    send(run, "start_work", ticket_id=tid)
            if t["status"] in ("assigned", "in_progress") and run.agent_task(t["agent_id"]) is None:
                send(run, "collect_evidence", ticket_id=tid, source_id="metrics")
            continue
        obs = run.mode_state["observations"][inv["evidence"][0]]
        if not inv["hypothesis"] or inv["hypothesis"]["status"] != "sustained":
            clue = next((f"CLUE-{tid}-{a['question_id']}" for a in t["answers"]), None)
            if clue:
                send(run, "submit_hypothesis", incident_id=inv["incident_id"], cause_id=SIGNAL_CAUSE[obs["signal"]],
                     evidence_ids=[clue, obs["obs_id"]])
            continue
        if inv["runbook_task_id"] is None:
            n3 = [a for a in run.data["agents"] if a["tier"] == "N3" and (run.agent_busy_reason(a) is None or (
                run.agent_busy_reason(a) == "assigned" and a["ticket_id"] == tid))]
            if n3:
                send(run, "apply_runbook", incident_id=inv["incident_id"], agent_id=n3[0]["agent_id"],
                     runbook_id=CAUSE_RUNBOOK[inv["hypothesis"]["cause_id"]])


def play_management_tick(run: SupportRun, *, relief: bool = True, spend: Iterable = (), skip_reports=()) -> None:
    state = run.mode_state
    mode = run.mode
    if state["phase"] == "summary":
        send(run, "it_continue", shift_index=state["shift"] + 1)
        return
    local = mode.local_tick(run)
    for when, action, payload in spend:
        if when == run.tick:
            send(run, action, **payload)
    if relief and local <= 1 and any(a.get("shift_state") == "absent" for a in run.data["agents"]) and state["relief"] is None:
        send(run, "book_relief", level="N2")
    skip = set(skip_reports)
    _only(run, lambda t: mode.is_field(t) and t["report_id"] not in skip, lambda: play_field_tick(run))
    _only(run, lambda t: not mode.is_field(t) and not mode.is_wave(t) and t["report_id"] not in skip,
          lambda: play_tick(run, breaks=True))
    if state["waves"]:
        investigate = _erp_p1 if mode.month_events else play_investigation_tick
        _only(run, mode.is_wave, lambda: investigate(run))


def strategy(**kwargs):
    return lambda run: play_management_tick(run, **kwargs)


def play_month(run: SupportRun, play=None, *, until_shift: int = 20) -> SupportRun:
    play = play or strategy()
    while not run.finished:
        if run.mode_state["phase"] == "summary" and run.mode_state["shift"] >= until_shift:
            break
        play(run)
        if run.mode_state["phase"] == "active":
            run.advance()
    return run


# ---------------------------------------------------------------- M07 managed services
def play_company_tick(run: SupportRun, *, grow: bool = True, hire_for=("clinic", "college", "industry", "hospitals"),
                      credit: bool = True, skip_clients=(), max_staff_hires: int = 2) -> None:
    """Grow the portfolio when an offer is eligible, hire the staff a wanted client requires, offer a credit to
    a contract at risk, then run the desk like the M05 coordinator. ``skip_clients`` ignores their tickets."""
    state = run.mode_state
    mode = run.mode
    if state["phase"] == "summary":
        if credit:
            for c in state["contracts"]:
                if c["status"] == "at_risk" and not c["credit_used"] and state["balance"] > c["monthly"] // 20:
                    send(run, "offer_service_credit", contract_id=c["contract_id"])
        if grow and state["shift"] < 38:
            offers = mode.offers(run)
            ready = [o for o in offers if not o["missing"]]
            if ready and state["balance"] - ready[0]["fee"] > 300_000:
                send(run, "sign_contract", client_id=ready[0]["client_id"], offer_id=ready[0]["offer_id"])
            else:
                wanted = next((o for o in offers if o["missing"] == ["staff"] and o["client_id"] in hire_for), None)
                hires = len(state["hires"])
                if wanted and hires < max_staff_hires and state["balance"] > 900_000:
                    send(run, "hire_technician", level="N2")
    skip = set(skip_clients)
    # Opening a shift emits the tick-zero arrivals into the real queue. Filtering
    # during it_continue would silently discard those arrivals on list restoration.
    if skip and state["phase"] == "active":
        saved = run.data["tickets"]
        run.data["tickets"] = [t for t in saved if mode.public_ticket_extra(run, t).get("client_id") not in skip]
        try:
            play_management_tick(run, relief=False)
        finally:
            run.data["tickets"] = saved
    else:
        play_management_tick(run, relief=False)


def company_strategy(**kwargs):
    return lambda run: play_company_tick(run, **kwargs)
