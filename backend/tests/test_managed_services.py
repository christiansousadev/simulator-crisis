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


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("managed_services", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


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
