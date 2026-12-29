"""M10 survival reference operator (valid commands only, public data only).

Common tickets are handled like the M01 reference player, crisis reports like the M08 coordinator;
at 05:00-equivalent (local 84) the operator writes the hand-off, pages the night specialist when an
outage needs a procedure, calls the reserve when the queue fills up and continues after each
summary. ``retire_after`` retires at that summary when allowed; ``reserve_at`` is the open-ticket
count that triggers a reserve call (None never calls).
"""

from typing import Optional

from crisis_bot import play_crisis_tick
from support_bot import play_tick, send

from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.survival import RESERVE_ID, SurvivalMode
from app.engine.support.run import SupportRun


def _only(run: SupportRun, keep, fn) -> None:
    saved = run.data["tickets"]
    run.data["tickets"] = [t for t in saved if keep(t)]
    try:
        fn()
    finally:
        run.data["tickets"] = saved


def handoff_entries(run: SupportRun):
    mode: SurvivalMode = run.mode
    team = mode.next_team(run)
    low, high = mode.follow_window(run)
    entries = []
    for t in run.data["tickets"]:
        if t["status"] == "closed":
            continue
        need = mode.required_owner_tier(t)
        owner = min((a for a in team if TIER_RANK[a["tier"]] >= TIER_RANK[need]), key=lambda a: TIER_RANK[a["tier"]])
        action = "confirm_resolution" if t["status"] == "resolved" else "continue_diagnosis"
        follow = low if not (low <= t["resolution_due_tick"] <= high) else min(low, t["resolution_due_tick"])
        entries.append({"ticket_id": t["ticket_id"], "next_owner_id": owner["agent_id"], "next_action_id": action,
                        "follow_up_tick": follow})
    return entries


def play_survival_tick(run: SupportRun, *, retire_after: Optional[int] = None, reserve_at: Optional[int] = 8,
                       handoff: bool = True, idle_common: bool = False, reserve_ticks=(), hold=None) -> None:
    """``reserve_ticks`` calls the reserve at those ticks; ``hold`` = (report ids, from tick, until tick) leaves
    tickets with those reports created from ``from`` untouched until ``until`` (a pending item to hand over)."""
    mode: SurvivalMode = run.mode
    state = run.mode_state
    if state["phase"] == "summary":
        done = state["counters"]["shifts_complete"]
        if retire_after is not None and done >= retire_after and not mode.retire_blockers(run):
            send(run, "survival_retire", shift_index=done)
            return
        send(run, "survival_continue", shift_index=state["shift"] + 1)
        return
    crisis = mode.is_crisis
    def held(t) -> bool:
        return hold is not None and t["report_id"] in hold[0] and t["created_tick"] >= hold[1] and run.tick < hold[2]

    if not idle_common:
        _only(run, lambda t: not crisis(t) and not held(t), lambda: play_tick(run, breaks=False))
    if run.tick in reserve_ticks and state["reserve"]["status"] == "available" and state["tokens"]:
        send(run, "survival_call_reserve", agent_id=RESERVE_ID)
    _only(run, crisis, lambda: play_crisis_tick(run))
    spec = state["specialist"]
    if spec and spec["status"] == "on_call" and spec["pages_left"] > 0:
        needs = any(i["status"] == "open" for i in state["investigations"]) or any(
            t["status"] == "triaged" and t["min_tier"] == "N3" for t in run.data["tickets"])
        if needs:
            send(run, "page_specialist", reason_id="critical_incident")
    open_count = sum(1 for t in run.data["tickets"] if t["status"] != "closed")
    if reserve_at is not None and open_count >= reserve_at and state["reserve"]["status"] == "available" and state["tokens"]:
        send(run, "survival_call_reserve", agent_id=RESERVE_ID)
    if handoff and state["handoff"]["open"] and (not state["handoff"]["entries"] or not mode.handoff_status(run)["complete"]):
        entries = handoff_entries(run)
        if entries:
            send(run, "handoff_shift", entries=entries)


def strategy(**kwargs):
    return lambda run: play_survival_tick(run, **kwargs)


def play_shifts(run: SupportRun, shifts: int, play=None, *, max_ticks: int = 10_000_000) -> SupportRun:
    """Play until ``shifts`` summaries were reached (or the run ends)."""
    play = play or strategy()
    while not run.finished and run.tick < max_ticks:
        if run.mode_state["phase"] == "summary" and run.mode_state["counters"]["shifts_complete"] >= shifts:
            break
        play(run)
        if run.mode_state["phase"] == "active":
            run.advance()
    return run
