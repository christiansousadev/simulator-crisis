"""M05 - IT management acceptance (reference seed 505)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from management_bot import play_management_tick, play_month, strategy  # noqa: E402

SEED = 505


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("it_management", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, command_id=None, **payload):
    return run.command(command_id=command_id or str(uuid4()), run_id=run.run_id, expected_revision=run.revision,
                       action=action, payload=payload)


def play_until(run, tick, play=None):
    play = play or strategy()
    while run.tick < tick and not run.finished:
        play(run)
        if run.mode_state["phase"] == "active":
            run.advance()


def restore(run) -> SupportRun:
    return SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))


def payrolls(run):
    return [e for e in run.mode_state["ledger"] if e["kind"] == "payroll"]


# ---------------------------------------------------------------- money


def test_opening_shows_the_roster_cost_and_the_month_projection():
    run = new_run()
    view = run.public_view()
    state = view["mode_state"]
    assert view["clock_minute"] == 8 * 60 and state["shift"] == 1 and state["payroll"] == 70000
    assert state["balance"] == 2_400_000 and state["ledger"] == []
    assert state["projection"] == {"remaining_shifts": 20, "future_payroll": 1400000, "final_balance": 1000000}
    assert sorted(a["tier"] for a in run.data["agents"]) == ["N1", "N1", "N2", "N3"] and state["morale"] == 75


def test_a_month_without_extra_spending_costs_exactly_14000():
    run = new_run()
    play_month(run, strategy(relief=False))
    entries = payrolls(run)
    assert len(entries) == 20 and len({e["key"] for e in entries}) == 20
    assert -sum(e["cents"] for e in entries) == 1_400_000
    assert run.mode_state["balance"] == 1_000_000
    assert run.data["result"]["outcome"] == "victory"


def test_training_at_10_saved_at_15_promotes_at_22_and_costs_the_new_wage_next_shift():
    run = new_run()
    play_until(run, 10, lambda r: None)
    n1 = next(a for a in run.data["agents"] if a["tier"] == "N1" and run.agent_busy_reason(a) is None)
    cmd(run, "train_technician", agent_id=n1["agent_id"])
    assert run.mode.projection(run)["future_payroll"] == 70_000 + 19 * 76_000
    play_until(run, 15, lambda r: None)
    run = restore(run)
    play_until(run, 22, lambda r: None)
    assert run.public_view()["mode_state"]["payroll"] == 70_000
    assert run.mode.projection(run)["future_payroll"] == 70_000 + 19 * 76_000
    assert run.agent(n1["agent_id"])["tier"] == "N2"
    assert [e["key"] for e in run.mode_state["ledger"] if e["kind"] == "training"] == [f"training/{n1['agent_id']}"]
    play_until(run, 96, strategy())
    assert payrolls(run)[-1]["cents"] == -70000  # the day's roster was set at the opening
    play_until(run, 193, strategy())
    assert payrolls(run)[-1]["cents"] == -76000 and payrolls(run)[-1]["key"] == "payroll/2"
    with pytest.raises(SupportError) as again:
        cmd(run, "train_technician", agent_id=n1["agent_id"])
    assert again.value.code in ("already_trained", "agent_unavailable")


def test_printer_prevention_does_not_remove_the_sector_move():
    run = new_run()
    cmd(run, "fund_prevention", category="printer")
    play_month(run, until_shift=18)
    cmd(run, "it_continue", shift_index=19)
    run.advance()
    move = next(t for t in run.data["tickets"] if "sector_move" in t["tags"])
    assert move["case_id"] == "field_station_monitor" and move["priority_effective"] == "P2"
    assert run.mode_state["avoided"] == 18
    assert sum(a["case_id"] == "field_reception_printer" for a in run.data["arrivals"]) == 1


def test_departing_relief_cannot_complete_a_visit_after_leaving_the_shift():
    run = new_run()
    play_until(run, 95, lambda r: None)
    cmd(run, "book_relief", level="N1")
    relief = run.mode_state["relief"]["agent_id"]
    ticket = run.data["tickets"][0]
    tid = ticket["ticket_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="printing", priority="P3")
    cmd(run, "assign_ticket", ticket_id=tid, agent_id=relief)
    cmd(run, "dispatch_visit", ticket_id=tid, agent_id=relief, part_id="cartridge")
    run.advance()
    assert ticket["status"] == "triaged" and ticket["agent_id"] is None
    assert run.mode_state["stock"]["cartridge"]["reserved"] == 0
    assert run.mode_state["stock"]["cartridge"]["free"] == 2
    cmd(run, "it_continue", shift_index=2)
    play_until(run, 108, lambda r: None)
    assert ticket["status"] == "triaged" and ticket["closed_tick"] is None


def test_dispatch_respects_required_tier_and_keeps_visits_assigned():
    run = new_run()
    play_until(run, 13, lambda r: None)
    printer = run.data["tickets"][0]
    erp = next(t for t in run.data["tickets"] if t["case_id"] == "erp_profile")
    cmd(run, "triage_ticket", ticket_id=printer["ticket_id"], category_id="printing", priority="P3")
    cmd(run, "triage_ticket", ticket_id=erp["ticket_id"], category_id="erp", priority="P3")
    cmd(run, "set_dispatch_policy", policy="deadline")
    run.advance()
    assert printer["status"] == "assigned" and run.agent(printer["agent_id"])["tier"] == "N1"
    assert erp["status"] == "in_progress" and run.agent(erp["agent_id"])["tier"] == "N2"


def test_the_absent_n2_cannot_be_assigned_and_one_relief_is_charged_once():
    run = new_run()
    play_month(run, until_shift=5)
    report = run.mode_state["shift_reports"][-1]
    assert report["announce"] == "n2_absence"
    cmd(run, "it_continue", shift_index=6)
    n2 = run.agent("A-03")
    assert n2["shift_state"] == "absent"
    play_until(run, run.tick + 2, lambda r: None)
    ticket = next(t for t in run.data["tickets"] if t["status"] == "new")
    cmd(run, "triage_ticket", ticket_id=ticket["ticket_id"], category_id="access", priority="P3")
    with pytest.raises(SupportError) as denied:
        cmd(run, "assign_ticket", ticket_id=ticket["ticket_id"], agent_id="A-03")
    assert denied.value.code == "agent_unavailable"
    command_id = str(uuid4())
    revision = run.revision
    first = run.command(command_id=command_id, run_id=run.run_id, expected_revision=revision, action="book_relief",
                        payload={"level": "N2"})
    again = run.command(command_id=command_id, run_id=run.run_id, expected_revision=revision, action="book_relief",
                        payload={"level": "N2"})
    assert first == again
    with pytest.raises(SupportError) as second:
        cmd(run, "book_relief", level="N2")
    assert second.value.code == "relief_already_booked"
    relief = [e for e in run.mode_state["ledger"] if e["kind"] == "relief"]
    assert len(relief) == 1 and relief[0]["cents"] == -30000
    assert sum(1 for a in run.data["agents"] if a["role"] == "relief") == 1


def test_morale_60_with_an_exhausted_person_and_a_new_p1_breach_closes_at_53_once():
    run = new_run()
    play_until(run, 88)
    run.add_arrival(89, "sales_outage", tags=["shift:1"])
    play_until(run, 95, lambda r: None)
    run.mode_state["morale"] = 60
    run.agent("A-01")["energy"] = 15
    play_until(run, 96, lambda r: None)
    assert run.mode_state["phase"] == "summary" and run.mode_state["morale"] == 53
    for _ in range(2):
        again = restore(run)
        assert again.mode_state["morale"] == 53 and again.public_view()["mode_state"]["morale"] == 53
    report = run.mode_state["shift_reports"][-1]
    assert {c["reason"] for c in report["changes"]} == {"exhausted", "p1_breached"}
    cmd(run, "it_continue", shift_index=2)
    play_until(run, 192, lambda r: None)
    assert not any(c["reason"] == "p1_breached" for c in run.mode_state["shift_reports"][-1]["changes"])


def _month_with(skip_in_last_shift):
    run = new_run()
    base = strategy()
    late = strategy(skip_reports=skip_in_last_shift)
    play_month(run, lambda r: (late if r.mode_state["shift"] == 20 else base)(r))
    return run


def test_a_p2_left_open_on_day_20_is_a_defeat_while_only_p3_pending_still_wins():
    with_p2 = _month_with(("finance_offline",))
    goals = {o["id"]: o for o in with_p2.data["result"]["objectives"]}
    assert with_p2.data["result"]["outcome"] == "defeat" and not goals["no_open_p1_p2"]["met"]
    assert with_p2.data["result"]["summary"]["decisive"] in ("no_open_p1_p2", "sla")
    with_p3 = _month_with(("erp_denied",))
    goals = {o["id"]: o for o in with_p3.data["result"]["objectives"]}
    assert goals["closed_share"]["value"] < 100 and goals["closed_share"]["met"]
    assert with_p3.data["result"]["outcome"] == "victory"


# ---------------------------------------------------------------- events and decisions


def test_onboarding_waves_and_the_erp_failure_of_shift_12_need_the_directors_update():
    run = new_run()
    play_until(run, 3, lambda r: None)
    assert sum(1 for t in run.data["tickets"] if "onboarding" in t["tags"]) == 3
    play_month(run, until_shift=11)
    cmd(run, "it_continue", shift_index=12)
    play_until(run, run.tick + 20, lambda r: None)
    erp = next(t for t in run.data["tickets"] if "erp_p1" in t["tags"])
    assert erp["priority_effective"] == "P1"
    tid = erp["ticket_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="access", priority="P1")
    cmd(run, "ask_user", ticket_id=tid, question_id="other_device")
    inv = run.mode_state["investigations"][-1]
    cmd(run, "link_incident", ticket_id=tid, incident_id=inv["incident_id"])
    play_until(run, run.tick + 1, lambda r: None)
    cmd(run, "assign_ticket", ticket_id=tid, agent_id="A-03")
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "collect_evidence", ticket_id=tid, source_id="metrics")
    play_until(run, run.tick + 2, lambda r: None)
    obs = inv["evidence"][0]
    cmd(run, "submit_hypothesis", incident_id=inv["incident_id"], cause_id="auth_config_regression",
        evidence_ids=[f"CLUE-{tid}-other_device", obs])
    with pytest.raises(SupportError) as blocked:
        cmd(run, "apply_runbook", incident_id=inv["incident_id"], agent_id="A-04", runbook_id="restore_previous_config")
    assert blocked.value.code == "directors_update_required"
    cmd(run, "publish_update", ticket_id=tid, template_id="investigating")
    cmd(run, "apply_runbook", incident_id=inv["incident_id"], agent_id="A-04", runbook_id="restore_previous_config")


def test_hiring_prevention_and_policy_are_validated_and_charged_once():
    run = new_run()
    play_until(run, 2, lambda r: None)
    cmd(run, "hire_technician", level="N1")
    cmd(run, "hire_technician", level="N2")
    with pytest.raises(SupportError) as full:
        cmd(run, "hire_technician", level="N3")
    assert full.value.code == "no_vacancy"
    cmd(run, "fund_prevention", category="printer")
    with pytest.raises(SupportError) as twice:
        cmd(run, "fund_prevention", category="printer")
    assert twice.value.code == "prevention_already_funded"
    cmd(run, "set_dispatch_policy", policy="severity")
    play_until(run, 96, strategy())
    cmd(run, "it_continue", shift_index=2)
    assert len([a for a in run.data["agents"] if a["role"] == "staff"]) == 6
    assert run.mode_state["avoided"] == 1 and run.public_view()["mode_state"]["payroll"] == 70000 + 9000 + 15000
    assert sum(r["cents"] for r in run.mode_state["roster"]) + 15000 == 70000 + 9000 + 15000
    assert -sum(e["cents"] for e in run.mode_state["ledger"] if e["kind"] in ("hire", "prevention")) == 60000 + 90000 + 100000


def test_the_summary_holds_the_clock_and_accepts_only_planning_decisions():
    run = new_run()
    play_until(run, 96)
    assert run.mode_state["phase"] == "summary"
    tick = run.tick
    run.advance()
    assert run.tick == tick
    with pytest.raises(SupportError) as held:
        cmd(run, "book_relief", level="N1")
    assert held.value.code == "shift_summary_open"
    cmd(run, "set_dispatch_policy", policy="deadline")
    cmd(run, "it_continue", shift_index=2)
    assert run.public_view()["clock_minute"] == 8 * 60 and run.mode_state["origin"] == 96


def test_bankruptcy_after_a_closing_is_a_defeat():
    run = new_run("chaos")
    play_until(run, 2, lambda r: None)
    run.mode_state["balance"] = 50_000  # less than one day of payroll
    play_until(run, 96, lambda r: None)
    assert run.finished and run.data["result"]["summary"]["end_reason"] == "bankrupt"


def test_api_start_restore_and_catalog():
    with TestClient(app) as client:
        owner = {"player_id": "qa-itm"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        body = {"request_id": str(uuid4()), "mode_id": "it_management", "difficulty": "standard", "player_id": "qa-itm",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["mode_state"]["balance"] == 2_400_000
        support = engine.support
        play_until(support, 96)
        engine.current_tick = support.tick
        client.put("/api/saves/2", json={**owner, "name": "IT"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()["support"]
        assert restored["mode_state"]["phase"] == "summary" and len(restored["mode_state"]["ledger"]) == 1
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "it_management")
        assert entry["group"] == "operations" and entry["difficulties"]["chaos"]["budget"] == 2_100_000


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_reference_month_can_be_won_or_lost_in_every_difficulty(difficulty):
    won = play_month(new_run(difficulty))
    lost = play_month(new_run(difficulty), strategy(skip_reports=("finance_offline",)))
    assert won.data["result"]["outcome"] == "victory"
    assert lost.data["result"]["outcome"] == "defeat"


def test_reference_bot_respects_rules_each_tick():
    run = new_run("intern")
    play_until(run, 50, lambda r: play_management_tick(r))
    assert not run.finished
