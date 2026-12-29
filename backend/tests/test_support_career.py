"""M11 - IT career, initial delivery (fixture seed 1111 controlled on the server)."""

import json
import os
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.engine.support import career as rules
from app.engine.support import career_store
from app.main import app
from app.models.support_career import SupportCareerProfile, SupportCareerReceipt
from app.models.support_record import SupportRunRecord

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import (  # noqa: E402
    play_desk_limited_fcr,
    play_field_tick,
    play_investigation_tick,
    play_tick,
)

FIXTURE_SEED = 1111
STRATEGY = {"help_desk": play_tick, "field_support": play_field_tick, "technical_investigation": play_investigation_tick}


@pytest.fixture(autouse=True)
def fixture_seed(monkeypatch):
    monkeypatch.setattr(settings, "SUPPORT_FIXTURE_SEED", str(FIXTURE_SEED))


def player() -> str:
    return f"career-{uuid4().hex[:10]}"


def career(client, pid, **params):
    response = client.get("/api/support/career", params={"player_id": pid, **params})
    response.raise_for_status()
    return response.json()


def start(client, pid, mission_id, mode_id="help_desk", difficulty="intern", **extra):
    engine = app.state.engine
    body = {"request_id": str(uuid4()), "mode_id": mode_id, "difficulty": difficulty, "player_id": pid,
            "variant": "career", "mission_id": mission_id, "replace_run_id": engine.run_id, **extra}
    return client.post("/api/modes/start", json=body)


def finish(strategy) -> str:
    """Play the engine's support game to its end through the engine tick (records and settles)."""
    engine = app.state.engine
    while not engine.support.finished:
        strategy(engine.support)
        engine._advance_support()
    return engine.support.run_id


def play_mission(client, pid, mission_id, mode_id="help_desk", difficulty="intern", strategy=None) -> str:
    started = start(client, pid, mission_id, mode_id, difficulty)
    assert started.status_code == 200, started.json()
    assert app.state.engine.support.data["seed"] == FIXTURE_SEED
    return finish(strategy or STRATEGY[mode_id])


def receipts(pid):
    with SessionLocal() as db:
        return db.query(SupportCareerReceipt).filter_by(player_id=pid).all()


def open_client():
    client = TestClient(app)
    client.__enter__()
    client.post("/api/session/reset", json={"player_id": "qa-career"}).raise_for_status()
    client.post("/api/session/pause")
    return client


@pytest.fixture
def client():
    c = open_client()
    yield c
    c.__exit__(None, None, None)


# ---------------------------------------------------------------- acceptance table


def test_intern_wins_desk_once_and_summary_twice_keeps_one_receipt(client):
    pid = player()
    assert career(client, pid)["started"] is False
    began = client.post("/api/support/career/begin", json={"player_id": pid}).json()
    assert began["rank_id"] == "intern" and began["xp"] == 0 and began["intro_pending"] is True
    assert began["next_mission"]["mission_id"] == "career_technician" and began["next_mission"]["available"]
    assert "badge_provisional" in began["rewards"]
    run_id = play_mission(client, pid, "career_technician")
    first = career(client, pid)
    second = career(client, pid)
    assert first == second
    assert first["xp"] == 100 and first["rank_id"] == "support_technician"
    receipt = first["pending_receipt"]
    assert receipt["run_id"] == run_id and receipt["promoted"] and receipt["xp_awarded"] == 100
    assert receipt["rewards"] == ["badge_technician", "service_history"]
    assert len(receipts(pid)) == 1 and first["history"]["total"] == 1
    assert sum(1 for m in first["milestones"] if m["kind"] == "rank") == 2
    # the result screen acknowledges it; reconnecting no longer shows it, nothing is paid again
    client.post(f"/api/support/career/receipts/{run_id}/ack", json={"player_id": pid}).raise_for_status()
    after = career(client, pid)
    assert after["pending_receipt"] is None and after["xp"] == 100
    # a new rank shows its colleague presentation once
    assert after["intro_pending"] is True
    client.post("/api/support/career/intro", json={"player_id": pid, "rank_id": "support_technician"}).raise_for_status()
    assert career(client, pid)["intro_pending"] is False


def test_technician_promotes_only_with_five_first_contact_closures(client):
    pid = player()
    client.post("/api/support/career/begin", json={"player_id": pid})
    play_mission(client, pid, "career_technician")
    play_mission(client, pid, "career_n1", strategy=play_desk_limited_fcr(4))
    four = career(client, pid)
    # 200 XP is enough, the mission condition is not: still a technician
    assert four["xp"] == 200 and four["rank_id"] == "support_technician"
    cond = four["pending_receipt"]["conditions"][0]
    assert cond == {"requirement_id": "help_desk_fcr5", "measure": "first_contact_closures", "minimum": 5,
                    "value": 4, "victory": True, "met": False}
    assert four["pending_receipt"]["reason"] == "condition_missing" and not four["pending_receipt"]["promoted"]
    play_mission(client, pid, "career_n1", strategy=play_desk_limited_fcr(5))
    five = career(client, pid)
    assert five["xp"] == 300 and five["rank_id"] == "analyst_n1" and five["pending_receipt"]["promoted"]
    # border example of the sheet: 300 XP before proving the five closures kept the technician rank
    assert [r["rank_after"] for r in reversed(five["history"]["items"])] == [
        "support_technician", "support_technician", "analyst_n1"]


def test_initial_track_reaches_analyst_n3_with_the_real_games(client):
    pid = player()
    client.post("/api/support/career/begin", json={"player_id": pid})
    play_mission(client, pid, "career_technician")
    play_mission(client, pid, "career_n1")
    play_mission(client, pid, "career_n2", "field_support")
    view = career(client, pid)
    assert view["rank_id"] == "analyst_n2" and view["xp"] == 300 and "toolcase_finish" in view["rewards"]
    play_mission(client, pid, "career_n3", "technical_investigation", difficulty="chaos")
    view = career(client, pid)
    assert view["rank_id"] == "analyst_n3" and view["xp"] == 450
    cond = view["pending_receipt"]["conditions"][0]
    assert cond["requirement_id"] == "investigation_first_hypothesis" and cond["value"] >= 1
    # the next promotion is the internet provider (M06), playable now
    mission = view["next_mission"]
    assert mission["mission_id"] == "career_network" and mission["available"] is True
    assert mission["requirements"][0]["mode_id"] == "isp_support"
    refused = start(client, pid, "career_network", mode_id="help_desk")
    assert refused.status_code == 422 and refused.json()["detail"]["code"] == "mission_mode_mismatch"


def test_restored_slot_and_second_tab_settle_once(client):
    pid = player()
    client.post("/api/support/career/begin", json={"player_id": pid})
    assert start(client, pid, "career_technician").status_code == 200
    engine = app.state.engine
    run_id = engine.support.run_id
    play_tick(engine.support)
    engine._advance_support()
    client.put("/api/saves/3", json={"player_id": pid, "name": "Career"}).raise_for_status()
    finish(play_tick)
    # the same end reached again: the other tab, then the slot restored and replayed
    engine._record_support_result()
    client.post("/api/saves/3/load", json={"player_id": pid}).raise_for_status()
    assert app.state.engine.support.run_id == run_id and not app.state.engine.support.finished
    finish(play_tick)
    view = career(client, pid)
    assert view["xp"] == 100 and view["rank_id"] == "support_technician" and len(receipts(pid)) == 1
    with SessionLocal() as db:
        assert db.query(SupportRunRecord).filter_by(id=run_id).count() == 1
    # a new game over the same session never clears the career history
    client.post("/api/session/reset", json={"player_id": "qa-career"}).raise_for_status()
    assert career(client, pid)["history"]["total"] == 1


def test_parallel_settlement_of_the_same_attempt_is_unique():
    pid = player()
    with SessionLocal.begin() as db:
        career_store.begin(db, pid)
    attempt = {"run_id": uuid4().hex, "mission_id": "career_technician", "mode_id": "help_desk",
               "difficulty": "chaos", "outcome": "victory", "result": {"outcome": "victory"}}
    with SessionLocal.begin() as db:
        first = career_store.settle_run(db, pid, attempt)
    with SessionLocal.begin() as db:
        again = career_store.settle_run(db, pid, attempt)
    assert first == again and first["xp_awarded"] == 150
    with SessionLocal() as db:
        assert db.get(SupportCareerProfile, pid).xp == 150
        assert db.query(SupportCareerReceipt).filter_by(player_id=pid).count() == 1


def test_two_profiles_with_the_same_company_name_are_independent(client):
    a, b = player(), player()
    client.post("/api/support/career/begin", json={"player_id": a})
    play_mission(client, a, "career_technician")
    assert career(client, a)["xp"] == 100
    assert career(client, b)["started"] is False
    client.post("/api/support/career/begin", json={"player_id": b})
    assert career(client, b)["xp"] == 0 and career(client, a)["xp"] == 100
    # a receipt of one profile cannot be acknowledged by the other
    run_id = career(client, a)["pending_receipt"]["run_id"]
    assert client.post(f"/api/support/career/receipts/{run_id}/ack", json={"player_id": b}).status_code == 404


# ---------------------------------------------------------------- start validation and XP rules


def test_career_start_is_validated_on_the_server(client):
    pid = player()
    not_started = start(client, pid, "career_technician")
    assert not_started.status_code == 409 and not_started.json()["detail"]["code"] == "career_not_started"
    client.post("/api/support/career/begin", json={"player_id": pid})
    wrong = start(client, pid, "career_n1")
    assert wrong.status_code == 422 and wrong.json()["detail"]["code"] == "mission_not_current"
    assert start(client, pid, "career_technician", mode_id="field_support").status_code == 422
    # the client never picks the seed or training options of a career attempt
    assert start(client, pid, "career_technician", seed=5).status_code == 422
    assert start(client, pid, "career_technician", options={"events": True}).status_code == 422
    ok = start(client, pid, "career_technician")
    assert ok.status_code == 200
    support = ok.json()["state"]["support"]
    assert support["variant"] == "career" and support["mission_id"] == "career_technician"
    assert support["seed"] is None  # not shown for career attempts
    # a standalone game with a mission id stays refused
    standalone = client.post("/api/modes/start", json={
        "request_id": str(uuid4()), "mode_id": "help_desk", "difficulty": "intern", "player_id": pid,
        "mission_id": "career_technician", "replace_run_id": app.state.engine.run_id})
    assert standalone.status_code == 422


def test_defeat_teaches_once_and_abandon_pays_nothing(client):
    pid = player()
    client.post("/api/support/career/begin", json={"player_id": pid})
    for expected in (20, 20):
        assert start(client, pid, "career_technician").status_code == 200
        finish(lambda run: None)  # an idle shift is a finished defeat
        assert career(client, pid)["xp"] == expected
    view = career(client, pid)
    assert view["pending_receipt"]["reason"] == "learning_already_paid" and view["learning_paid"] == [
        "career_technician:intern"]
    # another difficulty teaches once more
    assert start(client, pid, "career_technician", difficulty="standard").status_code == 200
    finish(lambda run: None)
    assert career(client, pid)["xp"] == 40
    # abandon
    assert start(client, pid, "career_technician").status_code == 200
    engine = app.state.engine
    engine.support_command(command_id=str(uuid4()), run_id=engine.support.run_id,
                           expected_revision=engine.support.revision, action="abandon_run", payload={"confirm": True})
    view = career(client, pid)
    assert view["xp"] == 40 and view["pending_receipt"]["outcome"] == "abandoned"
    assert view["pending_receipt"]["xp_awarded"] == 0 and view["history"]["total"] == 4
    # standalone victories never feed the career
    client.post("/api/modes/start", json={"request_id": str(uuid4()), "mode_id": "help_desk", "difficulty": "intern",
                                          "player_id": pid, "seed": 1111,
                                          "replace_run_id": app.state.engine.run_id}).raise_for_status()
    finish(play_tick)
    assert career(client, pid)["xp"] == 40 and len(receipts(pid)) == 4


def test_write_failure_rolls_back_and_the_retry_settles_once(client, monkeypatch):
    pid = player()
    client.post("/api/support/career/begin", json={"player_id": pid})
    assert start(client, pid, "career_technician").status_code == 200
    engine = app.state.engine
    while engine.support.tick < engine.support.data["end_tick"] - 1:
        play_tick(engine.support)
        engine._advance_support()

    def broken(*_args, **_kwargs):
        raise RuntimeError("disk full")

    monkeypatch.setattr(career_store, "settle_run", broken)
    with pytest.raises(RuntimeError):
        engine._advance_support()
    monkeypatch.undo()
    with SessionLocal() as db:
        assert db.get(SupportRunRecord, engine.support.run_id) is None  # result and receipt together, or none
    assert receipts(pid) == []
    # reopening the career finds the finished game and settles it now, once
    assert career(client, pid)["xp"] == 100
    assert career(client, pid)["xp"] == 100 and len(receipts(pid)) == 1


def test_classic_profile_opens_the_career_without_touching_classic_records(client):
    pid = player()
    client.post("/api/session/reset", json={"player_id": pid}).raise_for_status()
    client.post("/api/session/pause")
    view = career(client, pid)
    assert view["started"] is False and len(view["ladder"]) == 10 and view["ladder"][-1]["xp"] == 1100
    client.post("/api/support/career/begin", json={"player_id": pid}).raise_for_status()
    client.post("/api/support/career/begin", json={"player_id": pid}).raise_for_status()
    with SessionLocal() as db:
        assert db.query(SupportCareerProfile).filter_by(player_id=pid).count() == 1
    # the classic hall of fame stays a separate list
    assert client.get("/api/career/records", params={"player_id": pid}).json() == []


# ---------------------------------------------------------------- pure rules (complete track)


def _win(state, mission_id, mode_id, facts=None, difficulty="intern", outcome="victory", result=None):
    result = result or {"outcome": outcome, "facts": facts or {}, "metrics": {"fcr": {"numerator": 5}}}
    return rules.settle(state, {"run_id": uuid4().hex, "mission_id": mission_id, "mode_id": mode_id,
                                "difficulty": difficulty, "outcome": outcome, "result": result})


def test_two_coordination_goals_survive_a_restart_and_promote_once():
    state = rules.new_state()
    state.update(rank_id="network_specialist", xp=600)
    state, receipt = _win(state, "career_coordinator", "time_attack")
    assert not receipt["promoted"] and state["progress"] == ["time_attack_win"]
    state = json.loads(json.dumps(state))  # server restart: only the stored JSON survives
    state, receipt = _win(state, "career_coordinator", "night_shift", {"valid_handover": 1})
    assert receipt["promoted"] and state["rank_id"] == "it_coordinator" and state["xp"] == 800
    kinds = [(m["kind"], m.get("requirement_id") or m.get("rank_id")) for m in state["milestones"]]
    assert kinds.count(("requirement", "time_attack_win")) == 1 and kinds.count(("rank", "it_coordinator")) == 1


def test_complete_minimum_track_reaches_cto_at_1100_and_pays_the_final_prize_once():
    steps = [
        ("career_technician", "help_desk", {}),
        ("career_n1", "help_desk", {}),
        ("career_n2", "field_support", {"first_time_visits": 3}),
        ("career_n3", "technical_investigation", {"first_try_hypotheses": 1}),
        ("career_network", "isp_support", {"north_fiber_restored": 1}),
        ("career_coordinator", "night_shift", {"valid_handover": 1}),
        ("career_coordinator", "time_attack", {}),
        ("career_manager", "it_management", {"positive_cash": 1}),
        ("career_director", "managed_services", {}),
        ("career_director", "crisis_room", {}),
        ("career_cto", "survival", {"voluntary_retreat_after_two_shifts": 1}),
    ]
    state = rules.new_state()
    for mission_id, mode_id, facts in steps:
        state, receipt = _win(state, mission_id, mode_id, facts)
        assert receipt["xp_awarded"] == 100
    assert len(steps) == 11 and state["xp"] == 1100 and state["rank_id"] == "cto"
    assert state["rewards"].count("final_badge") == 1
    assert rules.next_rank("cto") is None and rules.mission_view(state, {"survival"}) is None
    state, receipt = _win(state, "career_cto", "survival", {"voluntary_retreat_after_two_shifts": 1})
    assert receipt["xp_awarded"] == 0 and receipt["reason"] == "mission_outdated"
    assert state["rewards"].count("final_badge") == 1 and state["xp"] == 1100
    with pytest.raises(rules.CareerError):
        rules.validate_start(state, "career_cto", "survival", {"survival"})


def test_one_rank_per_result_and_excess_xp_is_kept():
    state = rules.new_state()
    state, receipt = _win(state, "career_technician", "help_desk", difficulty="chaos")
    assert receipt["promoted"] and state["rank_id"] == "support_technician" and state["xp"] == 150
    state, receipt = _win(state, "career_n1", "help_desk", difficulty="chaos")
    assert state["rank_id"] == "analyst_n1" and state["xp"] == 300 and receipt["rank_before"] == "support_technician"


# ---------------------------------------------------------------- complete track (M11, second delivery)


def test_complete_track_reaches_cto_with_the_real_games(client):
    """Eleven real victories in intern (the N3 one in chaos, like the initial track) from intern to CTO;
    the coordinator and director promotions keep the first win while the second is chased."""
    from crisis_bot import strategy as crisis_strategy
    from isp_bot import strategy as isp_strategy
    from management_bot import company_strategy
    from management_bot import strategy as management_strategy
    from night_bot import play_night_tick
    from survival_bot import strategy as survival_strategy
    from time_bot import strategy as time_strategy

    pid = player()
    client.post("/api/support/career/begin", json={"player_id": pid})
    play_mission(client, pid, "career_technician")
    play_mission(client, pid, "career_n1")
    play_mission(client, pid, "career_n2", "field_support")
    play_mission(client, pid, "career_n3", "technical_investigation", difficulty="chaos")
    assert career(client, pid)["rank_id"] == "analyst_n3"
    play_mission(client, pid, "career_network", "isp_support", strategy=isp_strategy())
    view = career(client, pid)
    assert view["rank_id"] == "network_specialist" and view["xp"] == 550
    play_mission(client, pid, "career_coordinator", "night_shift", strategy=play_night_tick)
    view = career(client, pid)
    assert view["rank_id"] == "network_specialist"
    assert [r["met"] for r in view["next_mission"]["requirements"]] == [True, False]
    play_mission(client, pid, "career_coordinator", "time_attack", strategy=time_strategy())
    assert career(client, pid)["rank_id"] == "it_coordinator"
    play_mission(client, pid, "career_manager", "it_management", strategy=management_strategy())
    assert career(client, pid)["rank_id"] == "it_manager"
    play_mission(client, pid, "career_director", "managed_services", strategy=company_strategy())
    play_mission(client, pid, "career_director", "crisis_room", strategy=crisis_strategy())
    assert career(client, pid)["rank_id"] == "technology_director"
    play_mission(client, pid, "career_cto", "survival", strategy=survival_strategy(retire_after=2))
    view = career(client, pid)
    assert view["rank_id"] == "cto" and view["xp"] == 1150 and "retrospective" in view["rewards"]
    assert view["next_mission"] is None
    retro = view["retrospective"]
    assert [p["rank_id"] for p in retro["promotions"]][-1] == "cto" and len(retro["promotions"]) == 9
    assert retro["victories"] == retro["attempts"] == 11 and retro["xp"] == 1150
    assert retro["by_mode"]["survival"] == {"attempts": 1, "victories": 1}
    assert sum(m["victories"] for m in retro["by_mode"].values()) == 11
    if os.environ.get("CAREER_CTO_FIXTURE"):
        # the browser capture of the CTO retrospective shows this real server response
        Path(os.environ["CAREER_CTO_FIXTURE"]).write_text(json.dumps(view, indent=1), encoding="utf-8")
    promotions = [r for r in receipts(pid) if r.promoted]
    assert len(promotions) == 9 and {r.rank_after for r in promotions} >= {"cto", "technology_director", "it_manager"}
    # a further survival win pays nothing new and never repeats the final badge
    again = start(client, pid, "career_cto", "survival")
    assert again.status_code in (409, 422) and again.json()["detail"]["code"]
