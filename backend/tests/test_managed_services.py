"""M07 - Support company acceptance (reference seed 707)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from management_bot import company_strategy, play_month  # noqa: E402

SEED = 707


def new_run(difficulty="standard", seed=SEED, *, events=False) -> SupportRun:
    return SupportRun.create("managed_services", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa",
                             params_override={"events": True} if events else None)


def cmd(run, action, command_id=None, **payload):
    return run.command(command_id=command_id or str(uuid4()), run_id=run.run_id, expected_revision=run.revision,
                       action=action, payload=payload)


def restore(run) -> SupportRun:
    return SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))


def ledger(run, kind=None, key=None):
    return [e for e in run.mode_state["ledger"] if (kind is None or e["kind"] == kind) and (key is None or e["key"].startswith(key))]


def contract(run, client):
    return next(c for c in run.mode_state["contracts"] if c["client_id"] == client)


def to_summary(run, shift, play=None):
    play_month(run, play or company_strategy(grow=False), until_shift=shift)
    assert run.mode_state["phase"] == "summary" and run.mode_state["shift"] == shift


def test_the_first_day_with_the_two_initial_contracts_loses_425():
    run = new_run("intern")
    state = run.public_view()["mode_state"]
    assert state["monthly"] == 550_000 and [c["client_id"] for c in state["contracts"]] == ["accounting", "market"]
    assert {o["client_id"] for o in state["offers"]} == {"clinic", "college", "industry", "hospitals"}
    to_summary(run, 1)
    revenue = sum(e["cents"] for e in ledger(run, "revenue"))
    payroll = -sum(e["cents"] for e in ledger(run, "payroll"))
    assert (revenue, payroll, revenue - payroll) == (27_500, 70_000, -42_500)
    assert run.mode_state["balance"] == 1_800_000 - 42_500


def test_the_clinic_signed_on_day_1_pays_its_fee_once_and_bills_from_day_2():
    run = new_run()
    command_id = str(uuid4())
    revision = run.revision
    first = run.command(command_id=command_id, run_id=run.run_id, expected_revision=revision, action="sign_contract",
                        payload={"client_id": "clinic", "offer_id": "offer-clinic"})
    again = run.command(command_id=command_id, run_id=run.run_id, expected_revision=revision, action="sign_contract",
                        payload={"client_id": "clinic", "offer_id": "offer-clinic"})
    assert first == again
    with pytest.raises(SupportError) as twice:
        cmd(run, "sign_contract", client_id="clinic", offer_id="offer-clinic")
    assert twice.value.code == "client_not_available"
    assert [e["cents"] for e in ledger(run, "acquisition")] == [-80_000]
    to_summary(run, 1)
    clinic = contract(run, "clinic")
    assert clinic["status"] == "pending" and not ledger(run, key=f"revenue/{clinic['contract_id']}/")
    cmd(run, "it_continue", shift_index=2)
    assert clinic["status"] == "active"
    to_summary(run, 2)
    assert [e["cents"] for e in ledger(run, key=f"revenue/{clinic['contract_id']}/")] == [40_000]


def test_ending_and_opening_share_a_tick_but_do_not_repeat_expenses_or_anticipate_revenue():
    run = new_run()
    cmd(run, "sign_contract", client_id="clinic", offer_id="offer-clinic")
    cmd(run, "hire_technician", level="N2")
    projection = run.mode.projection(run)
    assert projection["future_revenue"] == 40 * 27_500 + 39 * 40_000
    assert projection["future_payroll"] == 40 * 70_000 + 39 * 15_000
    to_summary(run, 1)
    day1 = run.mode_state["shift_reports"][-1]
    assert day1["spent"] == 70_000 + 80_000 + 90_000
    assert day1["balance"] == run.mode_state["balance"]
    assert day1["projection"] == run.mode.projection(run)
    assert day1["projection"]["final_balance"] == projection["final_balance"]
    to_summary(run, 2)
    day2 = run.mode_state["shift_reports"][-1]
    assert day2["spent"] == 85_000
    assert day2["balance"] == day1["balance"] + day2["revenue"] - day2["spent"]


def test_shift_five_opens_with_both_urgent_requests_even_when_the_bot_neglects_market():
    run = new_run()
    care = company_strategy()
    play_month(run, care, until_shift=4)
    company_strategy(skip_clients=("market",))(run)
    urgent = [t for t in run.data["tickets"] if set(t["tags"]) & {"sales_stop", "reception_agenda"}]
    assert {t["priority_effective"] for t in urgent} == {"P1", "P2"}
    assert all(t["created_tick"] == 384 for t in urgent)


def test_a_clinic_active_from_day_11_bills_ten_days_and_nothing_extra_at_the_month():
    run = new_run()
    to_summary(run, 10)
    cmd(run, "sign_contract", client_id="clinic", offer_id="offer-clinic")
    to_summary(run, 20)
    again = restore(run)
    clinic = contract(again, "clinic")
    assert len(ledger(again, key=f"revenue/{clinic['contract_id']}/")) == 10
    assert sum(e["cents"] for e in ledger(again, key=f"revenue/{clinic['contract_id']}/")) == 400_000
    report = again.mode_state["monthly_reports"][-1]
    assert report["month"] == 1 and not any(e["kind"] == "monthly" for e in again.mode_state["ledger"])
    assert again.mode_state["balance"] == run.mode_state["balance"]


def _neglect_market(credit_on_day_5: bool):
    run = new_run()
    neglect = company_strategy(grow=False, credit=False, skip_clients=("market",))
    care = company_strategy(grow=False, credit=False)
    play_month(run, lambda r: (neglect if r.mode_state["shift"] in (4, 5) else care)(r), until_shift=4)
    market = contract(run, "market")
    assert market["status"] == "at_risk" and market["streak"] == 1
    if credit_on_day_5:
        cmd(run, "offer_service_credit", contract_id=market["contract_id"])
        with pytest.raises(SupportError) as twice:
            cmd(run, "offer_service_credit", contract_id=market["contract_id"])
        assert twice.value.code == "credit_already_used"
    play_month(run, lambda r: (neglect if r.mode_state["shift"] in (4, 5) else care)(r), until_shift=5)
    return run, market


def test_two_bad_days_in_a_row_cancel_the_market_after_its_last_revenue():
    run, market = _neglect_market(False)
    assert market["status"] == "cancelled" and market["ended_shift"] == 5
    assert ledger(run, key=f"revenue/{market['contract_id']}/5")[0]["cents"] == 20_000
    cmd(run, "it_continue", shift_index=6)
    assert not any(f"contract:{market['contract_id']}" in a["tags"] for a in run.data["arrivals"] if "shift:6" in a["tags"])
    to_summary(run, 6)
    assert not ledger(run, key=f"revenue/{market['contract_id']}/6")


def test_a_service_credit_on_day_5_keeps_the_market_with_one_bad_day_counted():
    run, market = _neglect_market(True)
    assert [e["cents"] for e in ledger(run, "service_credit")] == [-20_000]
    assert market["status"] == "at_risk" and market["streak"] == 1
    cmd(run, "it_continue", shift_index=6)
    assert market["status"] == "at_risk"


def _market_threat() -> SupportRun:
    run = new_run(events=True)
    assert run.public_view()["events_enabled"] and run.public_view()["mode_state"]["events"] == []
    to_summary(run, 3, company_strategy(credit=False))
    assert run.public_view()["mode_state"]["events"] == []
    to_summary(run, 4, company_strategy(credit=False, skip_clients=("market",)))
    assert run.tick == 384 and not run.finished
    card, = run.public_view()["mode_state"]["events"]
    assert card["status"] == "open" and card["code"] == "client_threatens_cancel"
    assert card["event_id"] == "E-01" and card["client_id"] == "market" and card["contract_id"] == "C-02"
    assert card["options"] == ["offer_credit", "prioritize"] and card["default_option"] == "prioritize"
    assert card["credit_cents"] == 20_000 and card["target_shift"] == 5
    run.advance()
    assert run.tick == 384 and run.mode_state["deck"][0]["status"] == "open"
    return restore(run)


@pytest.mark.parametrize("via_card", [False, True])
def test_contract_card_and_regular_credit_share_one_decision_and_one_charge(via_card):
    run = _market_threat()
    balance = run.mode_state["balance"]
    action = "respond_event" if via_card else "offer_service_credit"
    payload = {"event_id": "E-01", "option_id": "offer_credit"} if via_card else {"contract_id": "C-02"}
    request = dict(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action, payload=payload)
    receipt = run.command(**request)
    run = restore(run)
    assert run.command(**request) == receipt
    assert [e["kind"] for e in receipt["events"]].count("event_resolved") == 1
    assert run.mode_state["balance"] == balance - 20_000
    assert [e["cents"] for e in ledger(run, "service_credit")] == [-20_000]
    card, = run.mode_state["deck"]
    assert card["choice"] == "offer_credit" and not card["auto"] and card["effect"]["credit_cents"] == 20_000
    assert contract(run, "market")["streak"] == 0 and contract(run, "market")["status"] == "at_risk"
    with pytest.raises(SupportError) as repeated:
        cmd(run, "respond_event", event_id="E-01", option_id="prioritize")
    assert repeated.value.code == "event_not_open"
    with pytest.raises(SupportError) as credit:
        cmd(run, "offer_service_credit", contract_id="C-02")
    assert credit.value.code == "credit_already_used"
    to_summary(run, 5, company_strategy(credit=False, skip_clients=("market",)))
    assert contract(run, "market")["status"] == "at_risk" and contract(run, "market")["streak"] == 1
    next_card = run.mode_state["deck"][-1]
    assert next_card["event_id"] == "E-02" and next_card["options"] == ["prioritize"]


@pytest.mark.parametrize("automatic", [True, False])
def test_priority_callbacks_reach_only_the_first_new_ticket_and_do_not_prevent_a_real_cancellation(automatic):
    run = _market_threat()
    balance = run.mode_state["balance"]
    if automatic:
        with pytest.raises(SupportError):
            cmd(run, "it_continue", shift_index=6)
        assert run.mode_state["deck"][0]["status"] == "open"
    else:
        cmd(run, "respond_event", event_id="E-01", option_id="prioritize")
        with pytest.raises(SupportError) as credit:
            cmd(run, "offer_service_credit", contract_id="C-02")
        assert credit.value.code == "event_not_open"
    run = restore(run)
    cmd(run, "it_continue", shift_index=5)
    assert run.mode_state["balance"] == balance and not ledger(run, "service_credit")
    card, = run.mode_state["deck"]
    assert card["choice"] == "prioritize" and card["auto"] == automatic
    first = run.ticket(card["effect"]["ticket_id"])
    assert "sales_stop" in first["tags"] and first["first_response_tick"] == 384
    assert first["updates"] == ["acknowledge"] and first["priority_effective"] == "P1"
    assert first["status"] == "new" and first["confirmations"] == 0
    assert all(t["first_response_tick"] is None for t in run.data["tickets"] if t["created_tick"] == 384 and t != first)
    to_summary(run, 5, company_strategy(credit=False, skip_clients=("market",)))
    assert contract(run, "market")["status"] == "cancelled"
    assert len(ledger(run, key="revenue/C-02/5")) == 1 and len(run.mode_state["deck"]) == 1
    assert all(t["first_response_tick"] is None for t in run.data["tickets"]
               if "client:market" in t["tags"] and t["created_tick"] > 384)
    assert sum(e["kind"] == "contract_cancelled" for e in run.data["events"]) == 1


def test_failed_credit_keeps_the_card_open_and_the_automatic_choice_is_free():
    run = _market_threat()
    run.mode_state["balance"] = 19_999
    before = run.to_dict()
    with pytest.raises(SupportError) as failed:
        cmd(run, "respond_event", event_id="E-01", option_id="offer_credit")
    assert failed.value.code == "insufficient_funds" and run.to_dict() == before
    cmd(run, "it_continue", shift_index=5)
    assert run.mode_state["deck"][0]["choice"] == "prioritize" and run.mode_state["balance"] == 19_999


def test_standard_campaign_never_opens_an_unrequested_threat_card():
    run, market = _neglect_market(False)
    assert market["status"] == "cancelled" and not run.public_view()["events_enabled"]
    assert "deck" not in run.mode_state and run.public_view()["mode_state"]["events"] == []


def test_the_shared_erp_failure_keeps_communications_and_work_per_contract():
    run = new_run()
    play_month(run, company_strategy(), until_shift=17)
    assert {"college", "industry"} <= {c["client_id"] for c in run.mode_state["contracts"] if c["status"] in ("active", "at_risk")}
    cmd(run, "it_continue", shift_index=18)
    while run.mode.local_tick(run) < 37:
        run.advance()
    shared = [t for t in run.data["tickets"] if "shared:erp_vendor" in t["tags"]]
    assert len(shared) == 2
    college = next(t for t in shared if "client:college" in t["tags"])
    industry = next(t for t in shared if "client:industry" in t["tags"])
    cmd(run, "publish_update", ticket_id=college["ticket_id"], template_id="acknowledge")
    assert college["first_response_tick"] is not None and industry["first_response_tick"] is None
    for t in shared:
        cmd(run, "triage_ticket", ticket_id=t["ticket_id"], category_id="erp", priority="P2")
    tech = next(a for a in run.data["agents"] if a["tier"] in ("N2", "N3") and run.agent_busy_reason(a) is None)
    cmd(run, "assign_ticket", ticket_id=college["ticket_id"], agent_id=tech["agent_id"])
    with pytest.raises(SupportError) as busy:
        cmd(run, "assign_ticket", ticket_id=industry["ticket_id"], agent_id=tech["agent_id"])
    assert busy.value.code == "agent_unavailable"


def test_one_shared_erp_investigation_recovers_both_clients_with_separate_confirmations():
    run = new_run()
    play_month(run, company_strategy(), until_shift=18)
    linked = [t for t in run.data["tickets"] if "shared:erp_vendor" in t["tags"]]
    assert len(linked) == 2 and all(t["status"] == "closed" and t["confirmations"] == 1 for t in linked)
    assert linked[0]["incident_id"] == linked[1]["incident_id"]
    investigation, = run.mode_state["investigations"]
    assert investigation["status"] == "recovered" and len(investigation["runbook_attempts"]) == 1
    assert {t["ticket_id"] for t in linked} == set(investigation["links"])
    assert all(t["closed_tick"] == investigation["recovered_tick"] + 1 for t in linked)


def test_profit_of_zero_loses_and_one_cent_wins_on_day_40():
    base = new_run("intern")
    play_month(base, company_strategy(), until_shift=39)
    cmd(base, "it_continue", shift_index=40)
    play = company_strategy()
    while base.mode.local_tick(base) < 95:
        play(base)
        base.advance()
    play(base)
    probe = restore(base)
    probe.advance()
    profit = probe.mode.profit(probe)
    assert probe.finished and profit > 0
    for delta, outcome in ((profit, "defeat"), (profit - 1, "victory")):
        trial = restore(base)
        trial.mode_state["balance"] -= delta
        trial.advance()
        assert trial.finished and trial.mode.profit(trial) == profit - delta
        assert trial.data["result"]["outcome"] == outcome
        if outcome == "defeat":
            assert trial.data["result"]["summary"]["decisive"] == "profit"


def test_offers_show_what_is_missing_and_one_signature_per_day():
    run = new_run()
    offers = {o["client_id"]: o for o in run.public_view()["mode_state"]["offers"]}
    assert offers["clinic"]["missing"] == [] and offers["clinic"]["fee"] == 80_000 and offers["clinic"]["starts"] == 2
    assert "reputation" in offers["college"]["missing"] and "staff" in offers["hospitals"]["missing"]
    cmd(run, "sign_contract", client_id="clinic", offer_id="offer-clinic")
    with pytest.raises(SupportError) as blocked:
        cmd(run, "sign_contract", client_id="college", offer_id="offer-college")
    assert blocked.value.code == "offer_requirements"


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty):
    win = new_run(difficulty)
    play_month(win, company_strategy(), until_shift=40)
    assert win.data["result"]["outcome"] == "victory"
    lose = new_run(difficulty)
    play_month(lose, company_strategy(grow=False), until_shift=40)
    assert lose.data["result"]["outcome"] == "defeat"


def test_api_start_restore_and_catalog_in_brl_only():
    with TestClient(app) as client:
        owner = {"player_id": "qa-ms"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        budget_usd = engine.budget
        body = {"request_id": str(uuid4()), "mode_id": "managed_services", "difficulty": "standard", "player_id": "qa-ms",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["mode_state"]["balance"] == 1_400_000
        support = engine.support
        play_month(support, company_strategy(), until_shift=2)
        engine.current_tick = support.tick
        client.put("/api/saves/2", json={**owner, "name": "Company"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()["support"]
        assert restored["mode_state"]["shift"] == 2 and restored["mode_state"]["phase"] == "summary"
        assert app.state.engine.budget == budget_usd
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "managed_services")
        assert entry["difficulties"]["chaos"]["min_monthly"] == 7_850_000
        assert "events" in entry["capabilities"]
        engine = app.state.engine
        response = client.post("/api/modes/start", json={**body, "request_id": str(uuid4()), "options": {"events": True},
                                                         "replace_run_id": engine.run_id})
        assert response.status_code == 200, response.text
        training = response.json()["state"]["support"]
        assert training["events_enabled"] and not training["mode_state"]["events"]
        to_summary(engine.support, 1, company_strategy(credit=False, skip_clients=("market",)))
        engine.current_tick = engine.support.tick
        command = {"command_id": str(uuid4()), "run_id": engine.support.run_id, "expected_revision": engine.support.revision,
                   "action": "respond_event", "payload": {"event_id": "E-01", "option_id": "offer_credit"}}
        response = client.post("/api/support/commands", json=command)
        response.raise_for_status()
        assert response.json()["support"]["mode_state"]["events"][0]["effect"]["credit_cents"] == 20_000
