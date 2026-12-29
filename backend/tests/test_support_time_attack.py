"""M09 - Time attack acceptance (reference seed 909)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.modes.time_attack import WAVES, wave_of
from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_full  # noqa: E402
from time_bot import strategy  # noqa: E402

SEED = 909


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("time_attack", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def play_until(run, tick, play=None):
    play = play or strategy()
    while run.tick < tick and not run.finished:
        play(run)
        run.advance()


def idle(run):
    return None


def agent(run, tier):
    return next(a for a in run.data["agents"] if a["tier"] == tier)


def restore(run) -> SupportRun:
    return SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))


# ---------------------------------------------------------------- waves


def test_opens_paused_with_the_first_wave_and_only_the_volume_of_the_next():
    run = new_run()
    view = run.public_view()
    assert run.tick == 0 and run.data["end_tick"] == 48 and view["clock_minute"] == 8 * 60
    assert len(run.data["tickets"]) == 3 and {t["case_id"] for t in run.data["tickets"]} == set(WAVES[0][1][:3])
    state = view["mode_state"]
    assert state["next_wave"] == {"index": 1, "tick": 10, "count": 3} and state["ticks_left"] == 48
    assert state["released"] == 3 and state["total"] == 12
    assert "sales_outage" not in json.dumps(view) and "case_id" not in json.dumps(view)


def test_wave_at_10_survives_a_restore_without_being_emitted_twice():
    run = new_run()
    play_until(run, 9)
    run.advance()
    again = restore(run)
    ids = [t["ticket_id"] for t in again.data["tickets"]]
    assert len(ids) == 6 == len(set(ids))
    assert again.public_view()["mode_state"]["next_wave"]["tick"] == 22
    play_until(again, 12)
    assert len(again.data["tickets"]) == 6
    assert sum(1 for e in again.data["events"] if e["kind"] == "wave_released") == 2


def test_empty_queue_waits_for_the_next_wave_without_settling():
    run = new_run()
    play_until(run, 8)
    assert all(t["status"] == "closed" for t in run.data["tickets"])
    run.advance()
    assert not run.finished and run.data["result"] is None


def test_seed_varies_order_and_names_but_never_the_distribution():
    one, other = new_run(seed=SEED), new_run(seed=17)
    for run in (one, other):
        play_until(run, 34, idle)
    by_wave = lambda r: sorted((wave_of(t), t["case_id"], t["created_tick"]) for t in r.data["tickets"])  # noqa: E731
    assert by_wave(one) == by_wave(other)
    assert [t["requester"]["name"] for t in one.data["tickets"]] != [t["requester"]["name"] for t in other.data["tickets"]]


# ---------------------------------------------------------------- score


def _p1_closed_at(confirm_tick):
    run = new_run()
    play_until(run, 11, idle)
    p1 = next(t for t in run.data["tickets"] if t["case_id"] == "sales_outage")
    tid = p1["ticket_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="sales", priority="P1")
    cmd(run, "publish_update", ticket_id=tid, template_id="acknowledge")
    assert p1["first_response_tick"] == 11
    play_until(run, confirm_tick - 4, idle)
    cmd(run, "assign_ticket", ticket_id=tid, agent_id=agent(run, "N3")["agent_id"])
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "apply_solution", ticket_id=tid, solution_id="sales_continuity")
    play_until(run, confirm_tick, idle)
    assert p1["status"] == "closed" and p1["closed_tick"] == confirm_tick
    return run.public_view()["tickets"], tid


def test_p1_of_10_closed_at_16_is_worth_120_and_at_17_only_60():
    tickets, tid = _p1_closed_at(16)
    assert next(t for t in tickets if t["ticket_id"] == tid)["points"] == 120
    tickets, tid = _p1_closed_at(17)
    assert next(t for t in tickets if t["ticket_id"] == tid)["points"] == 60


def test_same_decisions_give_the_same_result_and_final_tick():
    first, second = new_run(), new_run()
    play_full(first, strategy())
    # a restore every ten ticks stands for pauses, reconnections and speed changes: the server only counts ticks
    run = second
    while not run.finished:
        strategy()(run)
        run.advance()
        if run.tick % 10 == 0 and not run.finished:
            run = restore(run)
    assert first.data["result"]["finished_tick"] == run.data["result"]["finished_tick"]
    assert first.data["result"]["summary"] == run.data["result"]["summary"]


def test_confirmation_due_at_48_counts_and_the_one_due_at_49_stays_pending():
    run = new_run()
    play_until(run, 34, strategy(hold_last_wave_until=99))
    last = {t["case_id"]: t for t in run.data["tickets"] if wave_of(t) == 3}
    for case, (category, priority) in {"print_queue": ("printing", "P4"), "erp_profile": ("erp", "P3")}.items():
        cmd(run, "triage_ticket", ticket_id=last[case]["ticket_id"], category_id=category, priority=priority)
        cmd(run, "publish_update", ticket_id=last[case]["ticket_id"], template_id="acknowledge")
    play_until(run, 44, idle)
    erp = last["erp_profile"]["ticket_id"]
    cmd(run, "assign_ticket", ticket_id=erp, agent_id=agent(run, "N2")["agent_id"])
    cmd(run, "start_work", ticket_id=erp)
    cmd(run, "apply_solution", ticket_id=erp, solution_id="sync_erp_profile")
    play_until(run, 45, idle)
    printer = last["print_queue"]["ticket_id"]
    cmd(run, "assign_ticket", ticket_id=printer, agent_id=agent(run, "N1")["agent_id"])
    cmd(run, "start_work", ticket_id=printer)
    cmd(run, "apply_solution", ticket_id=printer, solution_id="redirect_print_queue")
    play_until(run, 48, idle)
    assert run.finished and run.data["result"]["finished_tick"] == 48
    assert run.ticket(printer)["status"] == "closed" and run.ticket(printer)["closed_tick"] == 48
    assert run.ticket(erp)["status"] == "resolved"
    assert run.mode_state["score"]["time_bonus"] == 0 and run.mode_state["end_reason"] == "time_up"


def test_numeric_goals_with_an_open_p1_are_a_defeat_without_time_bonus():
    run = new_run()
    play_full(run, strategy(skip_reports=("stores_down",)))
    result = run.data["result"]
    goals = {o["id"]: o for o in result["objectives"]}
    assert goals["closed"]["met"] and goals["sla"]["met"] and not goals["no_open_p1"]["met"]
    p1 = next(t["ticket_id"] for t in run.data["tickets"] if t["case_id"] == "sales_outage")
    assert result["outcome"] == "defeat" and goals["no_open_p1"]["tickets"] == [p1]
    assert result["summary"]["score"]["time_bonus"] == 0 and result["finished_tick"] == 48
    assert result["insights"][0]["id"] in ("high_score_defeat", "p1_open")


def test_intern_example_eight_on_time_closed_at_42_scores_580_once():
    run = new_run("intern")
    priorities = sorted(t["priority_effective"] for t in run.data["tickets"])
    play_full(run, strategy(hold_last_wave_until=36))
    result = run.data["result"]
    assert result["outcome"] == "victory" and result["finished_tick"] == 42
    assert result["summary"]["score"] == {"service": 520, "reopenings": 0, "penalty": 0, "time_bonus": 60, "total": 580,
                                          "closed_on_time": 8, "closed_late": 0}
    assert sorted(t["priority_effective"] for t in run.data["tickets"]) == ["P1", "P2", "P2", "P2", "P3", "P3", "P4", "P4"]
    assert priorities == ["P2", "P4"]
    again = restore(run)
    again.advance()
    assert again.data["result"] == result and sum(1 for e in again.data["events"] if e["kind"] == "run_finished") == 1
    with pytest.raises(SupportError) as late:
        cmd(again, "publish_update", ticket_id="T-001", template_id="acknowledge")
    assert late.value.code == "run_finished"


def test_reopening_costs_15_and_the_answer_twice_gives_no_extra_points():
    run = new_run("intern")
    play_until(run, 1, idle)
    printer = next(t for t in run.data["tickets"] if t["case_id"] == "print_queue")
    tid = printer["ticket_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="printing", priority="P4")
    cmd(run, "publish_update", ticket_id=tid, template_id="acknowledge")
    cmd(run, "publish_update", ticket_id=tid, template_id="investigating")
    assert printer["first_response_tick"] == 1
    cmd(run, "assign_ticket", ticket_id=tid, agent_id=agent(run, "N1")["agent_id"])
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "apply_solution", ticket_id=tid, solution_id="replace_toner")
    play_until(run, 4, idle)
    assert printer["status"] == "triaged" and printer["refusals"] == 1
    estimate = run.public_view()["mode_state"]["estimate"]
    assert estimate["penalty"] == 15 and estimate["service"] == 0 and estimate["total"] == 0


@pytest.mark.parametrize("difficulty,tickets", [("intern", 8), ("standard", 12), ("chaos", 16)])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty, tickets):
    win = new_run(difficulty)
    play_full(win, strategy())
    assert win.data["result"]["outcome"] == "victory" and len(win.data["tickets"]) == tickets
    assert win.data["result"]["summary"]["score"]["time_bonus"] > 0
    lose = new_run(difficulty)
    play_full(lose, strategy(skip_reports=("stores_down",)))
    assert lose.data["result"]["outcome"] == "defeat"


def test_visibility_by_difficulty():
    intern, standard, chaos = new_run("intern"), new_run("standard"), new_run("chaos")
    first = lambda r: r.public_view()["tickets"][0]  # noqa: E731
    assert first(intern)["hints"]["suggested_tier"] in ("N1", "N2", "N3") and first(standard)["hints"] == {}
    tid = standard.data["tickets"][0]["ticket_id"]
    assert next(t for t in standard.public_view()["tickets"] if t["ticket_id"] == tid)["estimate_ticks"] is None
    cmd(standard, "triage_ticket", ticket_id=tid, category_id="sales", priority="P2")
    assert next(t for t in standard.public_view()["tickets"] if t["ticket_id"] == tid)["estimate_ticks"] is not None
    cid = chaos.data["tickets"][0]["ticket_id"]
    cmd(chaos, "triage_ticket", ticket_id=cid, category_id="sales", priority="P2")
    assert next(t for t in chaos.public_view()["tickets"] if t["ticket_id"] == cid)["estimate_ticks"] is None
    cmd(chaos, "publish_update", ticket_id=cid, template_id="acknowledge")
    assert next(t for t in chaos.public_view()["tickets"] if t["ticket_id"] == cid)["estimate_ticks"] is not None


def test_final_minutes_are_announced_once_with_the_critical_items():
    run = new_run()
    play_until(run, 43, strategy(skip_reports=("stores_down",)))
    marks = [e for e in run.data["events"] if e["kind"] == "final_minutes"]
    assert len(marks) == 1 and marks[0]["tick"] == 42 and marks[0]["data"]["critical"]
    assert run.public_view()["mode_state"]["final_minutes"] is True


# ---------------------------------------------------------------- API


def test_api_start_restore_at_10_and_catalog_entry():
    with TestClient(app) as client:
        owner = {"player_id": "qa-time"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        body = {"request_id": str(uuid4()), "mode_id": "time_attack", "difficulty": "standard", "player_id": "qa-time",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["mode_state"]["ticks_left"] == 48 and state["is_running"] is False
        support = engine.support
        play_until(support, 10)
        engine.current_tick = support.tick
        client.put("/api/saves/2", json={**owner, "name": "Clock"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()["support"]
        assert restored["tick"] == 10 and len(restored["tickets"]) == 6
        assert restored["mode_state"]["next_wave"]["tick"] == 22
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "time_attack")
        assert entry["duration_ticks"] == 48 and entry["difficulties"]["chaos"]["min_closed"] == 14
        assert entry["reference_seed"] == SEED
