"""B04 - deck of unexpected events (deterministic agenda, decisions, eligibility, restore)."""

import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine.support import events as deck_mod
from app.engine.support.run import SupportError, SupportRun
from app.main import app


def new_run(difficulty="standard", seed=101, events=True) -> SupportRun:
    return SupportRun.create("help_desk", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa",
                             params_override={"events": events})


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def advance_to(run, tick):
    while run.tick < tick:
        run.advance()


def test_cards_per_level_and_eligibility():
    assert [len(new_run(d).mode_state["deck"]) for d in ("intern", "standard", "chaos")] == [1, 2, 3]
    for seed in range(30):
        codes = {e["code"] for e in new_run("chaos", seed=seed).mode_state["deck"]}
        # cards that need visits, contracts or ISP outages never reach the help desk
        assert not codes & {"office_move", "equipment_end_of_life", "client_threatens_cancel", "internet_down"}
    assert "deck" not in new_run(events=False).mode_state


def test_same_seed_same_agenda_and_fixed_list():
    a, b = new_run("chaos", seed=7), new_run("chaos", seed=7)
    assert a.mode_state["deck"] == b.mode_state["deck"]
    run = new_run(events=False)
    deck_mod.build_deck(run, run.mode.capabilities, fixed=["power_outage", "office_move", "sick_leave"])
    assert [e["code"] for e in run.mode_state["deck"]] == ["power_outage", "sick_leave"]


def _with_card(code, difficulty="standard"):
    run = new_run(events=False, difficulty=difficulty)
    deck_mod.build_deck(run, run.mode.capabilities, fixed=[code])
    return run


def test_warning_start_decision_and_automatic_default():
    run = _with_card("power_outage")
    event = run.mode_state["deck"][0]
    assert (event["warning_tick"], event["start_tick"], event["deadline_tick"]) == (4, 6, 9)
    advance_to(run, 4)
    assert event["status"] == "warned"
    with pytest.raises(SupportError) as early:
        cmd(run, "respond_event", event_id="E-01", option_id="switch_backup")
    assert early.value.code == "event_not_open"
    advance_to(run, 9)
    assert event["status"] == "resolved" and event["auto"] and event["choice"] == "wait_power"
    assert run.mode_state["blocked_until"] == 15


def test_power_outage_blocks_fixes_until_power_returns():
    run = _with_card("power_outage")
    advance_to(run, 6)
    cmd(run, "respond_event", event_id="E-01", option_id="wait_power")
    cmd(run, "triage_ticket", ticket_id="T-001", category_id="printing", priority="P4")
    cmd(run, "assign_ticket", ticket_id="T-001", agent_id="A-01")
    cmd(run, "start_work", ticket_id="T-001")
    with pytest.raises(SupportError) as blocked:
        cmd(run, "apply_solution", ticket_id="T-001", solution_id="redirect_print_queue")
    assert blocked.value.code == "power_outage" and blocked.value.params["until"] == 12
    advance_to(run, 12)
    cmd(run, "apply_solution", ticket_id="T-001", solution_id="redirect_print_queue")


def test_sick_leave_releases_work_keeps_deadlines_and_returns_after_12():
    run = _with_card("sick_leave")
    cmd(run, "triage_ticket", ticket_id="T-001", category_id="printing", priority="P4")
    cmd(run, "assign_ticket", ticket_id="T-001", agent_id="A-02")
    advance_to(run, 6)
    cmd(run, "respond_event", event_id="E-01", option_id="redistribute")
    agent = run.agent("A-02")
    assert agent["shift_state"] == "off" and run.ticket("T-001")["status"] == "triaged"
    assert run.ticket("T-001")["resolution_due_tick"] == 48
    advance_to(run, 18)
    assert agent["shift_state"] == "on_shift"


def test_sick_leave_never_removes_the_only_specialist():
    run = _with_card("sick_leave", difficulty="chaos")  # 1 N1, 1 N2, 1 N3
    advance_to(run, 9)
    assert run.mode_state["deck"][0]["effect"] == {"skipped": "coverage"}


def test_group_notice_answers_both_and_choice_survives_restore():
    run = _with_card("back_from_vacation")
    advance_to(run, 6)
    cmd(run, "respond_event", event_id="E-01", option_id="group_notice")
    tickets = [run.ticket(t) for t in run.mode_state["deck"][0]["effect"]["tickets"]]
    assert all(t["first_response_tick"] == 6 for t in tickets)
    restored = SupportRun.from_dict(run.to_dict())
    for r in (run, restored):
        advance_to(r, 20)
    assert json.dumps(run.to_dict(), sort_keys=True) == json.dumps(restored.to_dict(), sort_keys=True)
    with pytest.raises(SupportError):
        cmd(restored, "respond_event", event_id="E-01", option_id="individual")


def test_two_events_on_one_fixture_and_unknown_option():
    run = new_run(events=False)
    deck_mod.build_deck(run, run.mode.capabilities, fixed=["erp_update", "new_hires"])
    advance_to(run, 6)
    with pytest.raises(ValidationError):
        run.mode.payload_models()["respond_event"].model_validate({"event_id": "E-01", "option_id": "nope"})
    planned = len(run.data["arrivals"]) + len(run.data["tickets"])
    cmd(run, "respond_event", event_id="E-01", option_id="postpone")
    assert sum(1 for a in run.data["arrivals"] if a["case_id"] == "erp_profile" and a["tick"] == 18) >= 2
    advance_to(run, 33)
    assert run.mode_state["deck"][1]["status"] == "resolved"
    # closed ticket counts: cards convert planned cases, they never add tickets
    assert len(run.data["arrivals"]) + len(run.data["tickets"]) == planned


def test_onboarding_resolves_both_new_hires_and_they_confirm_individually():
    run = _with_card("new_hires")
    planned = len(run.data["arrivals"]) + len(run.data["tickets"])
    advance_to(run, 6)
    cmd(run, "respond_event", event_id="E-01", option_id="onboarding")
    effect = run.mode_state["deck"][0]["effect"]
    assert len(effect["tickets"]) == 2 and effect["agent_id"]
    advance_to(run, 9)
    assert all(run.ticket(t)["status"] == "resolved" for t in effect["tickets"])
    advance_to(run, 10)
    assert all(run.ticket(t)["status"] == "closed" for t in effect["tickets"])
    assert len(run.data["arrivals"]) + len(run.data["tickets"]) == planned


def test_month_close_watch_prevents_the_complaint_and_skipping_it_converts_one():
    watched, skipped = _with_card("month_close"), _with_card("month_close")
    for run, option in ((watched, "watch_batch"), (skipped, "run_investigation")):
        advance_to(run, 6)
        cmd(run, "respond_event", event_id="E-01", option_id=option)
    assert "agent_id" in watched.mode_state["deck"][0]["effect"]
    assert run.ticket(skipped.mode_state["deck"][0]["effect"]["tickets"][0])["case_id"] == "erp_profile"


def test_director_divert_assigns_someone_now_and_preparing_triage_answers_early():
    run = _with_card("director_urgent")
    advance_to(run, 6)
    cmd(run, "respond_event", event_id="E-01", option_id="divert_agent")
    ticket = run.ticket(run.mode_state["deck"][0]["effect"]["ticket_id"])
    assert ticket["status"] == "assigned" and ticket["requester"]["name"] == "Diretoria"
    rush = _with_card("monday_rush")
    advance_to(rush, 6)
    cmd(rush, "respond_event", event_id="E-01", option_id="prepare_triage")
    assert all(rush.ticket(t)["first_response_tick"] == 6 for t in rush.mode_state["deck"][0]["effect"]["tickets"])


def test_api_start_option():
    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-b04"}).raise_for_status()
        client.post("/api/session/pause")
        base = {"request_id": str(uuid4()), "difficulty": "chaos", "player_id": "qa-b04", "seed": 7,
                "replace_run_id": client.get("/api/session/state").json()["run_id"], "options": {"events": True}}
        assert client.post("/api/modes/start", json={**base, "mode_id": "technical_investigation"}).status_code == 422
        state = client.post("/api/modes/start", json={**base, "mode_id": "help_desk"}).json()["state"]
        assert len(state["support"]["mode_state"]["events"]) == 0  # scheduled cards stay hidden until warned
        client.post("/api/session/reset", json={"player_id": "qa-b04"}).raise_for_status()
        client.post("/api/session/pause")
