"""M08 - Crisis room acceptance (reference seed 808)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from crisis_bot import strategy  # noqa: E402
from support_bot import play_full  # noqa: E402

SEED = 808


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("crisis_room", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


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


def inv(run, incident_id):
    return next(i for i in run.mode_state["investigations"] if i["incident_id"] == incident_id)


def leads(run):
    return [a["agent_id"] for a in run.data["agents"] if a.get("lead_enabled")]


def restore(run) -> SupportRun:
    return SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))


def code(exc_info):
    return exc_info.value.code


# ---------------------------------------------------------------- opening


def test_opens_with_the_first_incident_two_reports_and_the_collective_p1():
    run = new_run()
    p1, p2 = run.data["tickets"]
    assert (p1["priority_effective"], p1["response_due_tick"], p1["resolution_due_tick"]) == ("P1", 1, 8)
    assert (p2["priority_effective"], p2["resolution_due_tick"]) == ("P2", 12)
    assert p1["requester"]["sector"] == "customer_service" and p2["requester"]["sector"] == "finance"
    view = run.public_view()
    card = view["mode_state"]["investigations"][0]
    assert card["service"] == "srv-auth" and card["signal"] == "login_failures_after_change"
    assert card["first_update_due"] == 3 and card["restore_due"] == 24 and "cause_id" not in card
    assert view["mode_state"]["confidence"] == 90 and len(leads(run)) == 2
    play_until(run, 2, idle)
    assert [t["priority_effective"] for t in run.data["tickets"]] == ["P1", "P2", "P3"]
    assert "crisis_auth" not in json.dumps(run.public_view())


# ---------------------------------------------------------------- leads


def test_a_busy_lead_keeps_one_valid_assignment_and_no_deadline_restarts():
    run = new_run()
    play_until(run, 4, idle)
    first, second = leads(run)
    cmd(run, "crisis_assign_lead", incident_id="INV-01", agent_id=first)
    before = {i["incident_id"]: (i["first_update_due"], i["restore_due"]) for i in run.mode_state["investigations"]}
    with pytest.raises(SupportError) as busy:
        cmd(run, "crisis_assign_lead", incident_id="INV-02", agent_id=first)
    assert code(busy) == "lead_busy"
    assert inv(run, "INV-01")["lead"] == first and inv(run, "INV-02")["lead"] is None
    # an atomic swap on INV-01 keeps evidence and deadlines
    cmd(run, "crisis_assign_lead", incident_id="INV-01", agent_id=second)
    assert inv(run, "INV-01")["lead"] == second and inv(run, "INV-01")["ack_tick"] == 4
    cmd(run, "crisis_assign_lead", incident_id="INV-02", agent_id=first)
    after = {i["incident_id"]: (i["first_update_due"], i["restore_due"]) for i in run.mode_state["investigations"]}
    assert after == before


def test_a_lead_cannot_take_a_report_of_another_front():
    run = new_run()
    play_until(run, 5)
    lead = inv(run, "INV-02")["lead"]
    other = next(t for t in run.data["tickets"] if t["incident_id"] == "INV-01" and t["status"] == "triaged"
                 and not t["agent_id"]) if any(t["incident_id"] == "INV-01" and t["status"] == "triaged"
                                               and not t["agent_id"] for t in run.data["tickets"]) else None
    if other is None:
        pytest.skip("no free report of INV-01 at tick 5 for this seed")
    with pytest.raises(SupportError) as busy:
        cmd(run, "assign_ticket", ticket_id=other["ticket_id"], agent_id=lead)
    assert code(busy) == "lead_busy"


# ---------------------------------------------------------------- communication


def test_updates_follow_the_stages_with_verified_facts_and_never_twice():
    run = new_run()
    with pytest.raises(SupportError) as early:
        cmd(run, "publish_update", incident_id="INV-01", template_id="investigating")
    assert code(early) == "stage_not_supported" and early.value.params["missing"] == "lead"
    cmd(run, "crisis_assign_lead", incident_id="INV-01", agent_id=leads(run)[0])
    with pytest.raises(SupportError) as unlinked:
        cmd(run, "publish_update", incident_id="INV-01", template_id="investigating")
    assert unlinked.value.params["missing"] == "link"
    cmd(run, "link_incident", ticket_id="T-001", incident_id="INV-01")
    with pytest.raises(SupportError) as skip:
        cmd(run, "publish_update", incident_id="INV-01", template_id="identified")
    assert code(skip) == "stage_out_of_order"
    cmd(run, "publish_update", incident_id="INV-01", template_id="investigating")
    with pytest.raises(SupportError) as again:
        cmd(run, "publish_update", incident_id="INV-01", template_id="investigating")
    assert code(again) == "stage_already_published"
    with pytest.raises(SupportError) as undiagnosed:
        cmd(run, "publish_update", incident_id="INV-01", template_id="identified")
    assert undiagnosed.value.params["missing"] == "diagnosis"
    assert inv(run, "INV-01")["stages"] == {"investigating": 0} and run.mode_state["confidence"] == 90
    # the M01 contact with a ticket still works through the same action
    cmd(run, "publish_update", ticket_id="T-002", template_id="acknowledge")
    assert run.ticket("T-002")["first_response_tick"] == 0


@pytest.mark.parametrize("delay,lost", [(3, 0), (4, 10)])
def test_first_update_of_the_incident_at_4_is_on_time_at_7_and_costs_10_once_at_8(delay, lost):
    run = new_run()
    play_until(run, 12, strategy(late_first={"INV-02": delay}))
    card = inv(run, "INV-02")
    assert card["opened_tick"] == 4 and card["first_update_due"] == 7 and card["stages"]["investigating"] == 4 + delay
    losses = [p for p in run.mode_state["losses"] if p["incident_id"] == "INV-02" and p["kind"] == "first_update"]
    assert sum(p["points"] for p in losses) == lost
    again = restore(run)
    play_until(again, 20)
    assert [p for p in again.mode_state["losses"] if p["incident_id"] == "INV-02" and p["kind"] == "first_update"] == losses


# ---------------------------------------------------------------- recovery


def test_collective_p1_closes_within_its_window_after_two_healthy_ticks():
    run = new_run()
    play_until(run, 9)
    card = inv(run, "INV-01")
    p1 = run.ticket("T-001")
    assert p1["first_response_tick"] <= 1 and card["fixed_tick"] == 5 and card["recovered_tick"] == 7
    assert p1["closed_tick"] == 8 and p1["resolution_due_tick"] == 8 and not p1["resolution_violated"]
    assert any(e["kind"] == "service_restored" for e in run.data["events"]) or card["stages"]["recovered"] == 7


def test_a_relapse_restarts_only_the_stability_count_and_holds_the_lead():
    run = new_run()
    relapsing = run.mode_state["relapsing"]
    assert relapsing == [1]  # standard: one seeded relapse, on the payment incident for seed 808
    play_until(run, 12)
    card = inv(run, "INV-02")
    assert card["fixed_tick"] == 9 and card["relapses"] == 1 and card["status"] == "stabilizing"
    assert card["lead"] is not None and card["restore_due"] == 28
    play_until(run, 13)
    card = inv(run, "INV-02")
    assert card["status"] == "recovered" and card["recovered_tick"] == 13 and card["lead"] is None


def test_a_wrong_link_is_refused_once_unlinked_and_keeps_its_deadline():
    run = new_run()
    play_until(run, 4, strategy())
    play_until(run, 6, strategy(wrong_link="T-004"))
    wrong = run.ticket("T-004")
    assert wrong["incident_id"] == "INV-01"
    due = wrong["resolution_due_tick"]
    play_until(run, 9, strategy(wrong_link="T-004"))
    # refused once, the wrong link is gone (the coordinator then links it to the payment incident)
    assert wrong["refusals"] == 1 and wrong["incident_id"] != "INV-01"
    assert any(h["kind"] == "unlinked" and h["reason"] == "refused" for h in wrong["history"])
    assert wrong["resolution_due_tick"] == due
    play_full(run, strategy())
    assert run.ticket("T-004")["status"] == "closed" and run.ticket("T-004")["refusals"] == 1
    assert any(i["id"] == "wrong_links" for i in run.data["result"]["insights"])


def test_one_requester_still_pending_blocks_the_victory_until_it_confirms():
    run = new_run()
    play_until(run, 10, strategy(hold_link={"T-003": 30}))
    assert inv(run, "INV-01")["status"] == "recovered"
    assert [run.ticket(t)["status"] for t in ("T-001", "T-002", "T-003")] == ["closed", "closed", "triaged"]
    play_until(run, 60, strategy(hold_link={"T-003": 30}))
    assert run.ticket("T-003")["status"] == "closed"


def test_last_confirmation_at_96_gives_one_victory_with_it_counted():
    run = new_run()
    last = None
    play_until(run, 49)
    last = next(t["ticket_id"] for t in run.data["tickets"] if t["created_tick"] == 49)
    play_until(run, 95, strategy(hold_link={last: 95}))
    run.mode_state["confidence"] = 50  # the threshold itself must win
    assert run.ticket(last)["status"] == "triaged" and not run.finished
    play_full(run, strategy())
    result = run.data["result"]
    assert result["outcome"] == "victory" and result["finished_tick"] == 96
    assert run.ticket(last)["closed_tick"] == 96 and result["summary"]["score"]["confidence"] == 50
    assert sum(1 for e in run.data["events"] if e["kind"] == "run_finished") == 1


def test_a_missing_update_is_a_defeat_naming_it():
    run = new_run()
    play_full(run, strategy(skip_stage="mitigating"))
    result = run.data["result"]
    assert result["outcome"] == "defeat" and result["finished_tick"] == 96
    goal = next(o for o in result["objectives"] if o["id"] == "updates_published")
    assert {m["incident_id"] for m in goal["missing"]} == {"INV-01", "INV-02", "INV-03"}
    assert all(m["stages"] == ["mitigating"] for m in goal["missing"])
    assert result["insights"][0]["id"] == "missing_updates"


def test_confidence_at_zero_ends_the_crisis_at_once():
    run = new_run("chaos")
    play_until(run, 3, idle)
    run.mode_state["confidence"] = 10
    play_until(run, 10, idle)
    assert run.finished and run.data["result"]["outcome"] == "defeat"
    assert run.mode_state["end_reason"] == "confidence_zero"


# ---------------------------------------------------------------- score and balance


@pytest.mark.parametrize("difficulty,tickets,total", [("intern", 4, 400), ("standard", 9, 560), ("chaos", 16, 740)])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty, tickets, total):
    win = new_run(difficulty)
    play_full(win, strategy())
    assert win.data["result"]["outcome"] == "victory" and len(win.data["tickets"]) == tickets
    score = win.data["result"]["summary"]["score"]
    expected = 100 * score["restored_on_time"] + 30 * score["first_updates_on_time"] + 10 * score["closed_in_sla"] \
        + score["confidence"]
    assert score["total"] == expected == total
    lose = new_run(difficulty)
    play_full(lose, strategy(late_first=5))
    assert lose.data["result"]["outcome"] == "defeat"


def test_projection_never_reveals_the_cause_or_the_grouping():
    run = new_run()
    play_until(run, 6)
    public = run.public_view()
    view = json.dumps(public)
    # the only cause shown is the one the player stated in a hypothesis
    assert all("cause_id" not in card for card in public["mode_state"]["investigations"])
    assert "crisis_payment" not in view and "relapse_pending" not in view and "relapsing" not in view


def test_api_start_restore_mid_crisis_and_catalog():
    with TestClient(app) as client:
        owner = {"player_id": "qa-crisis"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        body = {"request_id": str(uuid4()), "mode_id": "crisis_room", "difficulty": "standard", "player_id": "qa-crisis",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["mode_state"]["confidence"] == 90
        support = engine.support
        play_until(support, 10)
        engine.current_tick = support.tick
        snapshot = json.loads(json.dumps(support.to_dict()))
        client.put("/api/saves/2", json={**owner, "name": "Crisis"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()["support"]
        assert restored["mode_id"] == "crisis_room" and restored["tick"] == 10
        reloaded = app.state.engine.support.to_dict()
        for key in ("scheduled", "tasks", "arrivals", "mode_state", "tickets", "agents"):
            assert reloaded[key] == snapshot[key], key
        envelope = {"command_id": str(uuid4()), "run_id": restored["run_id"], "expected_revision": restored["revision"],
                    "action": "publish_update", "payload": {"incident_id": "INV-01", "ticket_id": "T-001",
                                                           "template_id": "investigating"}}
        assert client.post("/api/support/commands", json=envelope).status_code == 422
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "crisis_room")
        assert entry["group"] == "crisis" and entry["difficulties"]["chaos"]["leads"] == 3
        assert entry["reference_seed"] == SEED
