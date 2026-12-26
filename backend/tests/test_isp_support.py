"""M06 - Internet provider acceptance (reference seed 606)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from isp_bot import strategy  # noqa: E402
from support_bot import play_full  # noqa: E402

SEED = 606


def new_run(difficulty="standard", seed=SEED, *, events=False) -> SupportRun:
    return SupportRun.create("isp_support", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa",
                             params_override={"events": True} if events else None)


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def idle(run):
    return None


def play_until(run, tick, play=idle):
    while run.tick < tick and not run.finished:
        play(run)
        run.advance()


def restore(run) -> SupportRun:
    return SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))


def by_sub(run, sub):
    return next(t for t in run.data["tickets"] if f"sub:{sub}" in t["tags"])


def last_reading(run, segment):
    return [r for r in run.mode_state["readings"] if r["segment"] == segment][-1]["reading_id"]


def declare_north(run):
    """Read the north distribution point at 12 and declare it at 13 (N2 analyst)."""
    play_until(run, 12)
    cmd(run, "inspect_segment", segment_id="north_pop", agent_id="A-03")
    play_until(run, 13)
    cmd(run, "declare_outage", segment_id="north_pop", evidence_id=last_reading(run, "north_pop"))
    return run.mode_state["outages"][-1]["incident_id"]


def test_opening_has_the_network_the_budget_and_no_private_agenda():
    run = new_run()
    view = run.public_view()
    state = view["mode_state"]
    assert state["areas"] == {"center": 300, "north": 200, "south": 100} and state["balance"] == 150_000
    assert [s["segment_id"] for s in state["segments"]][0] == "transit" and state["offline_now"] == 0
    text = json.dumps(view)
    assert "optical_loss" not in text and "isp_area" not in text and "faults" not in state


@pytest.mark.parametrize("difficulty,planned", [("intern", 11), ("standard", 20), ("chaos", 26)])
def test_optional_internet_card_reuses_the_fibre_failure_and_does_not_change_the_agenda(difficulty, planned):
    normal = new_run(difficulty)
    run = new_run(difficulty, events=True)
    assert not normal.public_view()["events_enabled"] and "deck" not in normal.mode_state
    assert run.public_view()["events_enabled"] and run.public_view()["mode_state"]["events"] == []
    assert run.mode_state["planned"] == normal.mode_state["planned"] == planned
    assert run.data["scheduled"] == normal.data["scheduled"] and run.data["arrivals"] == normal.data["arrivals"]
    play_until(run, 10)
    card, = run.public_view()["mode_state"]["events"]
    assert card["code"] == "internet_down" and card["status"] == "warned" and card["start_tick"] == 12
    assert "optical_loss" not in json.dumps(run.public_view())
    with pytest.raises(SupportError) as early:
        cmd(run, "respond_event", event_id="E-01", option_id="regional_check")
    assert early.value.code == "event_not_open"
    play_until(run, 12)
    run = restore(run)
    card, = run.public_view()["mode_state"]["events"]
    assert card["status"] == "open" and card["options"] == ["regional_check"] and card["deadline_tick"] == 15
    cmd(run, "respond_event", event_id="E-01", option_id="regional_check")
    run = restore(run)
    with pytest.raises(SupportError) as repeated:
        cmd(run, "respond_event", event_id="E-01", option_id="regional_check")
    assert repeated.value.code == "event_not_open"
    play_until(run, 16)
    play_until(normal, 16)
    reading, = run.mode_state["readings"]
    assert reading["tick"] == 13 and reading["signal"] == "optical_loss" and reading["agent_id"] == "A-03"
    assert run.mode_state["charges"] == [] and run.mode_state["outages"] == []
    assert run.mode_state["impact_log"] == normal.mode_state["impact_log"]
    assert run.mode_state["impact"] == 5000 and run.mode_state["local_faults"] == {"N005": True}
    assert run.data["tickets"] == normal.data["tickets"]


@pytest.mark.parametrize("start", [12, 14, 15])
def test_internet_card_reuses_existing_or_concurrent_inspection(start):
    run = new_run(events=True)
    play_until(run, min(start, 14))
    if start == 15:
        play_until(run, 15)  # no manual answer: start the automatic check on the deadline
    else:
        cmd(run, "inspect_segment", segment_id="north_pop", agent_id="A-04")
        if start == 14:
            cmd(run, "respond_event", event_id="E-01", option_id="regional_check")
    play_until(run, 16)
    reading, = run.mode_state["readings"]
    card, = run.mode_state["deck"]
    assert card["auto"] == (start != 14)
    assert card["effect"]["agent_id"] == reading["agent_id"] and reading["tick"] == start + 1
    if start == 12:
        assert card["effect"]["reading_id"] == reading["reading_id"]


def test_internet_card_waits_for_a_free_analyst_and_survives_a_save():
    run = new_run(events=True)
    play_until(run, 12)
    for agent in ("A-03", "A-04"):
        cmd(run, "inspect_segment", segment_id="center_pop", agent_id=agent)
    cmd(run, "respond_event", event_id="E-01", option_id="regional_check")
    assert run.mode_state["deck"][0]["effect"]["waiting"]
    assert len(run.data["tasks"]) == 2
    run = restore(run)
    play_until(run, 16)
    checks = [r for r in run.mode_state["readings"] if r["segment"] == "north_pop"]
    assert len(checks) == 1 and checks[0]["tick"] == 14 and not run.data["tasks"]


def test_north_restored_at_18_and_the_device_back_at_20_cost_6010_subscriber_minutes():
    run = new_run("intern")
    incident = declare_north(run)
    cmd(run, "dispatch_repair", incident_id=incident, crew_id="F-01")
    play_until(run, 17)
    n005 = by_sub(run, "N005")
    cmd(run, "triage_ticket", ticket_id=n005["ticket_id"], category_id="network", priority="P3")
    cmd(run, "assign_ticket", ticket_id=n005["ticket_id"], agent_id="A-01")
    cmd(run, "start_work", ticket_id=n005["ticket_id"])
    cmd(run, "apply_solution", ticket_id=n005["ticket_id"], solution_id="guide_power_check")
    play_until(run, 20)
    assert run.mode_state["segments"]["north_pop"]["status"] == "ok" and run.mode_state["segments"]["north_pop"]["since"] == 18
    assert run.mode_state["impact"] == 200 * 6 * 5 + 1 * 2 * 5 == 6010
    assert run.mode_state["local_faults"]["N005"] is False


def test_transit_and_south_together_add_3000_for_600_distinct_subscribers():
    run = new_run("chaos")
    play_until(run, 43)
    before = run.mode_state["impact"]
    play_until(run, 44)
    assert run.mode_state["impact"] - before == 5 * 600 == 3000


def test_unlinked_report_can_be_retested_after_restoration_but_local_fault_still_needs_repair():
    run = new_run("intern")
    incident = declare_north(run)
    cmd(run, "dispatch_repair", incident_id=incident, crew_id="F-01")
    area = by_sub(run, "N001")
    local = by_sub(run, "N005")
    for t in (area, local):
        cmd(run, "triage_ticket", ticket_id=t["ticket_id"], category_id="network", priority="P2")
        cmd(run, "assign_ticket", ticket_id=t["ticket_id"], agent_id="A-01" if t is area else "A-02")
        cmd(run, "start_work", ticket_id=t["ticket_id"])
    with pytest.raises(SupportError) as premature:
        cmd(run, "apply_solution", ticket_id=area["ticket_id"], solution_id="isp_recovery")
    assert premature.value.code == "solution_not_offered"
    play_until(run, 18)
    for t in (area, local):
        assert "isp_recovery" in {s["solution_id"] for s in run.public_ticket(t)["solutions"]}
        cmd(run, "apply_solution", ticket_id=t["ticket_id"], solution_id="isp_recovery")
        assert t["status"] == "resolved" and not t["incident_id"]
    run.advance()
    assert area["status"] == "closed" and area["closed_tick"] == 19
    assert local["status"] == "triaged" and local["refusals"] == 1


def test_a_pending_answer_does_not_erase_the_confirmation_after_an_area_repair():
    run = new_run()
    incident = declare_north(run)
    cmd(run, "dispatch_repair", incident_id=incident, crew_id="F-01")
    play_until(run, 18)
    area = by_sub(run, "N001")
    cmd(run, "ask_user", ticket_id=area["ticket_id"], question_id="error_message")
    cmd(run, "link_incident", ticket_id=area["ticket_id"], incident_id=incident)
    play_until(run, 20)
    assert area["status"] == "closed" and area["confirmations"] == 1


def test_south_restored_at_47_lets_the_south_p1_confirm_at_48_and_the_crew_back_at_49():
    run = new_run("chaos")
    play_until(run, 42, strategy())
    cmd(run, "inspect_segment", segment_id="transit", agent_id="A-03")
    play_until(run, 43)
    transit = None
    cmd(run, "declare_outage", segment_id="transit", evidence_id=last_reading(run, "transit"))
    transit = run.mode_state["outages"][-1]["incident_id"]
    for sub in ("S011", "S012"):
        cmd(run, "link_incident", ticket_id=by_sub(run, sub)["ticket_id"], incident_id=transit)
    cmd(run, "request_recovery", incident_id=transit, method="failover", agent_id="A-04")
    cmd(run, "inspect_segment", segment_id="south_pop", agent_id="A-03")
    play_until(run, 44)
    cmd(run, "declare_outage", segment_id="south_pop", evidence_id=last_reading(run, "south_pop"))
    south = run.mode_state["outages"][-1]["incident_id"]
    cmd(run, "dispatch_repair", incident_id=south, crew_id="F-01")
    play_until(run, 47)
    assert run.mode_state["segments"]["transit"]["status"] == "ok" and run.mode_state["segments"]["south_pop"]["since"] == 47
    play_until(run, 48)
    for sub in ("S011", "S012"):
        ticket = by_sub(run, sub)
        assert ticket["closed_tick"] == 48 == ticket["resolution_due_tick"] and not ticket["resolution_violated"]
    play_until(run, 49)
    assert run.mode_state["crew"]["status"] == "base"


def test_four_linked_reports_get_one_update_one_visit_and_1200_left():
    run = new_run("intern")
    incident = declare_north(run)
    for sub in ("N001", "N002", "N003", "N004"):
        cmd(run, "link_incident", ticket_id=by_sub(run, sub)["ticket_id"], incident_id=incident)
    cmd(run, "publish_update", incident_id=incident, template_id="investigating")
    reports = [by_sub(run, s) for s in ("N001", "N002", "N003", "N004")]
    assert all(t["first_response_tick"] == 13 for t in reports) and not any(t["status"] == "closed" for t in reports)
    cmd(run, "dispatch_repair", incident_id=incident, crew_id="F-01")
    with pytest.raises(SupportError) as again:
        cmd(run, "dispatch_repair", incident_id=incident, crew_id="F-01")
    assert again.value.code == "mission_already_sent"
    assert run.mode_state["balance"] == 120_000 and len(run.mode_state["missions"]) == 1
    cmd(run, "publish_update", incident_id=incident, template_id="eta")
    assert all(t["first_response_tick"] == 13 for t in reports)


def test_a_device_fault_linked_to_the_north_returns_to_triage_with_its_deadline():
    run = new_run("intern")
    incident = declare_north(run)
    n005 = by_sub(run, "N005")
    due = n005["resolution_due_tick"]
    for sub in ("N001", "N002", "N003", "N004", "N005"):
        cmd(run, "link_incident", ticket_id=by_sub(run, sub)["ticket_id"], incident_id=incident)
    cmd(run, "dispatch_repair", incident_id=incident, crew_id="F-01")
    play_until(run, 19)
    assert all(by_sub(run, s)["status"] == "closed" for s in ("N001", "N002", "N003", "N004"))
    assert n005["status"] == "triaged" and n005["refusals"] == 1 and n005["incident_id"] is None
    assert n005["resolution_due_tick"] == due


def test_a_restore_on_the_way_out_keeps_one_charge_and_the_same_impact_series():
    straight = new_run("intern")
    incident = declare_north(straight)
    cmd(straight, "dispatch_repair", incident_id=incident, crew_id="F-01")
    saved = restore(straight)
    play_until(straight, 30)
    play_until(saved, 14)
    saved = restore(saved)
    play_until(saved, 30)
    assert saved.mode_state["impact"] == straight.mode_state["impact"]
    assert saved.mode_state["impact_log"] == straight.mode_state["impact_log"]
    assert len(saved.mode_state["charges"]) == 1 and saved.mode_state["crew"]["status"] == "base"


@pytest.mark.parametrize("impact,outcome", [(30_000, "victory"), (30_005, "defeat")])
def test_the_impact_limit_is_compared_on_the_raw_integer(impact, outcome):
    run = new_run()
    play_until(run, 95, strategy())
    run.mode_state["impact"] = impact
    play_until(run, 96, strategy())
    assert run.data["result"]["outcome"] == outcome
    assert run.data["result"]["summary"]["availability"] == round(100 * (1 - impact / 288_000), 2)


def test_declaring_needs_a_current_abnormal_reading():
    run = new_run("intern")
    play_until(run, 12)
    cmd(run, "inspect_segment", segment_id="center_pop", agent_id="A-03")
    play_until(run, 13)
    with pytest.raises(SupportError) as normal:
        cmd(run, "declare_outage", segment_id="center_pop", evidence_id=last_reading(run, "center_pop"))
    assert normal.value.code == "reading_not_abnormal"
    with pytest.raises(SupportError) as low:
        cmd(run, "inspect_segment", segment_id="north_pop", agent_id="A-01")
    assert low.value.code == "tier_too_low"


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty):
    win = new_run(difficulty)
    play_full(win, strategy())
    assert win.data["result"]["outcome"] == "victory"
    lose = new_run(difficulty)
    play_full(lose, strategy(repair=False))
    assert lose.data["result"]["outcome"] == "defeat"


def test_waiting_for_the_provider_costs_the_standard_goals():
    run = new_run()
    play_full(run, strategy(recovery="provider"))
    goals = {o["id"]: o for o in run.data["result"]["objectives"]}
    assert run.data["result"]["outcome"] == "defeat" and not goals["impact"]["met"]
    assert any(i["id"] == "provider_wait" for i in run.data["result"]["insights"])


def test_api_start_restore_and_catalog():
    with TestClient(app) as client:
        owner = {"player_id": "qa-isp"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        body = {"request_id": str(uuid4()), "mode_id": "isp_support", "difficulty": "standard", "player_id": "qa-isp",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["mode_state"]["balance"] == 150_000
        support = engine.support
        play_until(support, 16, strategy())
        engine.current_tick = support.tick
        snapshot = json.loads(json.dumps(support.to_dict()))
        client.put("/api/saves/2", json={**owner, "name": "ISP"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()["support"]
        assert restored["tick"] == 16
        assert app.state.engine.support.to_dict()["mode_state"] == snapshot["mode_state"]
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "isp_support")
        assert entry["difficulties"]["chaos"]["max_impact"] == 36_000
        assert "events" in entry["capabilities"] and "_faults" not in entry["difficulties"]["standard"]
        engine = app.state.engine
        response = client.post("/api/modes/start", json={**body, "request_id": str(uuid4()), "options": {"events": True},
                                                         "replace_run_id": engine.run_id})
        assert response.status_code == 200, response.text
        training = response.json()["state"]["support"]
        assert training["events_enabled"] and not training["mode_state"]["events"]
        play_until(engine.support, 12)
        engine.current_tick = engine.support.tick
        command = {"command_id": str(uuid4()), "run_id": engine.support.run_id, "expected_revision": engine.support.revision,
                   "action": "respond_event", "payload": {"event_id": "E-01", "option_id": "regional_check"}}
        response = client.post("/api/support/commands", json=command)
        response.raise_for_status()
        assert response.json()["support"]["mode_state"]["events"][0]["effect"]["agent_id"] == "A-03"
