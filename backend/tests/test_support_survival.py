"""M10 - Survival acceptance (reference seed 1010)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine.support.commands import validate_payload
from app.engine.support.modes.survival import RESERVE_ID
from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from survival_bot import play_shifts, strategy  # noqa: E402

SEED = 1010


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("survival", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def play_until(run, tick, play=None):
    play = play or strategy()
    while run.tick < tick and not run.finished:
        play(run)
        if run.mode_state["phase"] == "active":
            run.advance()


def idle(run):
    if run.mode_state["phase"] == "summary":
        cmd(run, "survival_continue", shift_index=run.mode_state["shift"] + 1)


def restore(run) -> SupportRun:
    return SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))


def open_count(run):
    return sum(1 for t in run.data["tickets"] if t["status"] != "closed")


# ---------------------------------------------------------------- generation


def test_opens_at_08_on_day_one_with_the_day_team_and_two_tokens():
    run = new_run()
    view = run.public_view()
    state = view["mode_state"]
    assert view["clock_minute"] == 8 * 60 and state["day"] == 1 and state["shift"] == 1 and state["kind"] == "day"
    assert state["stability"] == 100 and state["tokens"] == 2 and state["queue"] == {"open": 3, "limit": 20}
    on = sorted(a["agent_id"] for a in run.data["agents"] if a["shift_state"] == "on_shift")
    assert on == ["A-01", "A-02", "A-03", "A-04", "A-05"]
    assert "case_id" not in json.dumps(view)


def test_handoff_clock_matches_each_shift_including_midnight_after_restore():
    run = new_run()
    for origin, hour in ((0, 15), (96, 23), (192, 7)):
        play_until(run, origin + 83)
        run = restore(run)
        view = run.public_view()
        state = view["mode_state"]
        assert state["origin"] == origin and state["handoff"]["opens_tick"] == origin + 84
        assert not state["handoff"]["open"]
        assert view["shift_length"] == 96 and view["shift_tick"] == 83
        play_until(run, origin + 84)
        view = run.public_view()
        assert view["mode_state"]["handoff"]["open"] and view["clock_minute"] == hour * 60


def test_third_standard_shift_has_sixteen_common_cases_and_two_crises():
    run = new_run()
    play_shifts(run, 2)
    cmd(run, "survival_continue", shift_index=3)
    assert run.mode_state["shift"] == 3 and run.mode_state["origin"] == 192
    play_until(run, 192 + 73)
    shift3 = [t for t in run.data["tickets"] if "shift:3" in t["tags"]]
    common = [t for t in shift3 if not run.mode.is_crisis(t)]
    crisis = [t for t in shift3 if run.mode.is_crisis(t)]
    assert len(common) == 16 and len(crisis) == 6
    assert sorted(t["priority_effective"] for t in crisis) == ["P1", "P1", "P2", "P2", "P3", "P3"]


def test_a_fifth_crisis_with_every_service_busy_costs_10_once_and_is_not_created():
    run = new_run()
    play_until(run, 1, idle)
    for _ in range(4):
        run.mode._crisis_entry(run)
        run._emit_arrivals(run.tick)
    busy = {i["service"] for i in run.mode_state["investigations"]}
    assert busy == {"srv-auth", "srv-payment", "srv-api-gw", "srv-notify"}
    before = run.mode_state["stability"]
    run.mode._crisis_entry(run)
    run.mode._crisis_entry(run)
    assert run.mode_state["stability"] == before - 10
    assert len(run.mode_state["investigations"]) == 4 and len(run.mode_state["waves"]) == 4


# ---------------------------------------------------------------- reserve and boundary


@pytest.mark.parametrize("number, incident", [(10_000, 1_000), (3_000_000, 200_000)])
def test_late_survival_ids_remain_valid_in_the_api(number, incident):
    run = new_run()
    run.data["seq"]["ticket"] = number - 1
    run.mode_state["inv_seq"] = incident - 1
    run.mode._crisis_entry(run)
    run._emit_arrivals(run.tick)
    tid = f"T-{number}"
    inv = f"INV-{incident}"
    for action, payload in (
        ("triage_ticket", {"ticket_id": tid, "category_id": "access", "priority": "P1"}),
        ("link_incident", {"ticket_id": tid, "incident_id": inv}),
        ("crisis_assign_lead", {"incident_id": inv, "agent_id": "A-03"}),
        ("publish_update", {"incident_id": inv, "template_id": "investigating"}),
    ):
        cmd(run, action, **validate_payload(run.mode, action, payload))
    assert run.ticket(tid)["incident_id"] == inv
    for ticket_id, incident_id in (("T-12345678", inv), (tid, "INV-1234567"), ("T-12", inv)):
        with pytest.raises(ValidationError):
            validate_payload(run.mode, "link_incident", {"ticket_id": ticket_id, "incident_id": incident_id})


def test_night_handoff_holds_the_solution_until_a_qualified_technician_arrives():
    run = new_run()
    play_until(run, 187)
    run.add_arrival(188, "sales_outage", tags=["shift:2"])
    play_until(run, 190, idle)
    ticket = next(t for t in run.data["tickets"] if t["created_tick"] == 188)
    tid = ticket["ticket_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="sales", priority="P1")
    cmd(run, "assign_ticket", ticket_id=tid, agent_id="A-10")
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "apply_solution", ticket_id=tid, solution_id="sales_continuity")
    play_until(run, 192, idle)
    run = restore(run)
    cmd(run, "survival_continue", shift_index=3)
    assert run.agent("A-10")["ticket_id"] is None
    assert run.mode_state["suspended"][0]["remaining"] == 1
    with pytest.raises(SupportError):
        cmd(run, "apply_solution", ticket_id=tid, solution_id="sales_continuity")
    cmd(run, "page_specialist", reason_id="critical_incident")
    play_until(run, 196, idle)
    assert run.ticket(tid)["last_agent_id"] == "A-13"
    assert run.ticket(tid)["confirmations"] == 1 and run.ticket(tid)["closed_tick"] == 196
    assert run.ticket(tid)["work_ticks"] == 3


def test_the_last_token_called_from_two_tabs_brings_one_reserve():
    run = new_run("chaos")
    play_until(run, 5, idle)
    revision = run.revision
    first = run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=revision,
                        action="survival_call_reserve", payload={"agent_id": RESERVE_ID})
    assert first["revision"] == revision + 1
    with pytest.raises(SupportError) as stale:
        run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=revision,
                    action="survival_call_reserve", payload={"agent_id": RESERVE_ID})
    assert stale.value.code == "stale_revision"
    with pytest.raises(SupportError) as again:
        cmd(run, "survival_call_reserve", agent_id=RESERVE_ID)
    assert again.value.code in ("reserve_busy", "no_tokens")
    assert run.mode_state["tokens"] == 0
    play_until(run, 6, idle)
    assert run.agent(RESERVE_ID)["shift_state"] == "on_shift"


def test_a_task_started_at_94_is_handed_over_ends_at_98_and_confirms_at_99():
    run = new_run()
    play_until(run, 89)
    cmd(run, "survival_call_reserve", agent_id=RESERVE_ID)
    run.add_arrival(92, "finance_network", tags=["shift:1", "fixture"])
    play_until(run, 94, idle)
    ticket = next(t for t in run.data["tickets"] if "fixture" in t["tags"])
    assert ticket["priority_effective"] == "P2" and ticket["resolution_due_tick"] == 104
    tid = ticket["ticket_id"]
    n2 = next(a for a in run.mode.team(run) if a["tier"] == "N2" and run.agent_busy_reason(a) is None)
    cmd(run, "triage_ticket", ticket_id=tid, category_id="network", priority="P2")
    cmd(run, "assign_ticket", ticket_id=tid, agent_id=n2["agent_id"])
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "apply_solution", ticket_id=tid, solution_id="sector_contingency")
    play_until(run, 96, idle)
    assert run.mode_state["phase"] == "summary"
    cmd(run, "survival_continue", shift_index=2)
    holder = run.agent(ticket["agent_id"])
    assert holder["team"] == "evening" and run.agent_task(holder["agent_id"])["end_tick"] == 98
    play_until(run, 99, idle)
    assert ticket["resolved_tick"] == 98 and ticket["closed_tick"] == 99
    # the reserve that arrived at 90 still takes an assignment at 101, not at 102
    play_until(run, 101, idle)
    assert run.mode_state["reserve"]["accept_until"] == 101
    free = next((t for t in run.data["tickets"] if t["status"] == "new"), None)
    if free is not None:
        cmd(run, "triage_ticket", ticket_id=free["ticket_id"], category_id="printing", priority="P4")
        cmd(run, "assign_ticket", ticket_id=free["ticket_id"], agent_id=RESERVE_ID)
        assert free["agent_id"] == RESERVE_ID


def test_queue_limit_equal_keeps_playing_and_one_more_collapses():
    run = new_run()
    play_until(run, 30, idle)
    gap = 20 - open_count(run)
    assert gap > 0
    for _ in range(gap):
        run.add_arrival(31, "print_queue", tags=["shift:1"])
    play_until(run, 31, idle)
    assert open_count(run) == 20 and not run.finished
    run.add_arrival(32, "print_queue", tags=["shift:1"])
    play_until(run, 32, idle)
    assert run.finished and run.data["result"]["outcome"] == "defeat"
    assert run.data["result"]["summary"]["collapse"] == {"reason": "queue", "tick": 32, "open": 21, "limit": 20}
    assert run.data["result"]["summary"]["score"]["shifts_complete"] == 0


def test_an_incomplete_handoff_at_stability_5_collapses_before_the_bonus():
    run = new_run()
    play_until(run, 94, strategy(handoff=False))
    run.add_arrival(95, "print_queue", tags=["shift:1"])
    run.mode_state["stability"] = 5
    play_until(run, 96, strategy(handoff=False))
    assert run.finished and run.data["result"]["outcome"] == "defeat"
    assert run.mode_state["stability"] == 0 and run.mode_state["counters"]["shifts_complete"] == 0
    assert [d["reason"] for d in run.mode_state["debits"]][-1] == "handoff"
    assert run.mode_state["summaries"] == []


def test_a_saved_summary_with_a_p1_open_cannot_retire_and_keeps_everything():
    run = new_run()
    play_until(run, 94)
    run.add_arrival(95, "sales_outage", tags=["shift:1"])
    play_until(run, 96)
    assert run.mode_state["phase"] == "summary"
    tokens = run.mode_state["tokens"]
    again = restore(run)
    with pytest.raises(SupportError) as blocked:
        cmd(again, "survival_retire", shift_index=1)
    assert blocked.value.code == "retire_blocked" and "open_p1" in blocked.value.params["reasons"]
    assert again.mode_state["tokens"] == tokens and not again.finished
    assert any(t["priority_effective"] == "P1" and t["status"] != "closed" for t in again.data["tickets"])
    with pytest.raises(SupportError) as held:
        cmd(again, "triage_ticket", ticket_id=again.data["tickets"][0]["ticket_id"], category_id="sales", priority="P1")
    assert held.value.code == "shift_summary_open"
    tick = again.tick
    again.advance()
    assert again.tick == tick  # the summary holds the clock


def test_retiring_after_a_clean_shift_settles_once_without_a_next_wave():
    run = new_run()
    play_shifts(run, 1)
    assert run.mode_state["phase"] == "summary" and not run.mode.retire_blockers(run)
    arrivals = len(run.data["arrivals"])
    cmd(run, "survival_retire", shift_index=1)
    result = run.data["result"]
    assert run.finished and result["outcome"] == "victory" and len(run.data["arrivals"]) == arrivals
    score = result["summary"]["score"]
    assert score["total"] == 500 * score["shifts_complete"] + 10 * score["closed_in_sla"] + 50 * score["crises_on_time"] \
        + score["stability"]
    again = restore(run)
    again.advance()
    assert again.data["result"] == result
    assert sum(1 for e in again.data["events"] if e["kind"] == "run_finished") == 1


def test_score_example_of_the_spec():
    run = new_run()
    counters = run.mode_state["counters"]
    counters.update(shifts_complete=3, closed_in_sla=40, crises_on_time=4)
    run.data["tickets"] = []
    run.mode_state["stability"] = 75
    assert run.mode.score_parts(run)["total"] == 2175


def test_a_hundred_shifts_keep_a_bounded_state_and_no_automatic_victory():
    run = new_run()
    play_shifts(run, 100)
    assert run.tick == 9600 and not run.finished and run.tick > 720
    view = run.public_view()
    assert len(view["events"]) <= 30 and len(view["mode_state"]["summaries"]) <= 7
    assert len(json.dumps(run.to_dict())) < 600_000
    assert len(run.mode_state["investigations"]) <= 8 and len(run.data["decisions"]) <= 400
    counters = run.mode_state["counters"]
    assert counters["shifts_complete"] == 100 and counters["archived_tickets"] > 1000


def test_a_restore_mid_night_replays_identically():
    one, two = new_run(), new_run()
    play_shifts(one, 3)
    play_until(two, 230)
    two = restore(two)
    play_shifts(two, 3)
    assert one.mode_state["counters"] == two.mode_state["counters"]
    assert one.mode_state["stability"] == two.mode_state["stability"]


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_each_difficulty_survives_with_care_and_collapses_when_the_queue_is_ignored(difficulty):
    win = new_run(difficulty)
    play_shifts(win, 6)
    assert not win.finished and win.mode_state["counters"]["shifts_complete"] == 6
    lose = new_run(difficulty)
    play_shifts(lose, 6, strategy(idle_common=True))
    assert lose.finished and lose.data["result"]["summary"]["collapse"]["reason"] == "queue"


def test_api_start_and_restore_at_a_summary():
    with TestClient(app) as client:
        owner = {"player_id": "qa-survival"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        body = {"request_id": str(uuid4()), "mode_id": "survival", "difficulty": "standard", "player_id": "qa-survival",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["mode_state"]["shift"] == 1
        support = engine.support
        play_shifts(support, 1)
        engine.current_tick = support.tick
        client.put("/api/saves/2", json={**owner, "name": "Survival"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()["support"]
        assert restored["mode_state"]["phase"] == "summary" and restored["mode_state"]["counters"]["shifts_complete"] == 1
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "survival")
        assert entry["group"] == "crisis" and entry["difficulties"]["chaos"]["queue_limit"] == 16
        assert "end_tick" not in entry["difficulties"]["standard"]
