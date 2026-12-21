"""M13 - Classic & Free behind the new game catalog (implementacoes/modos/13-classico-e-livre.md)."""

import uuid
from collections import deque
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.engine.scenarios.custom_scenario import CustomScenario
from app.engine.simulator import DIFFICULTY_PRESETS, VICTORY_TICK_THRESHOLD
from app.main import app
from app.models.career import CareerRecord
from tests.test_engine_features import _fresh_engine


def test_catalog_lists_classic_entry_and_six_missions_for_a_new_profile():
    with TestClient(app) as client:
        player = {"player_id": uuid.uuid4().hex}
        modes = client.get("/api/modes", params=player).json()["modes"]
        classic = next(m for m in modes if m["mode_id"] == "classic")
        assert classic["capabilities"] == ["campaign", "sandbox", "custom"]
        chapters = client.get("/api/scenarios/catalog", params=player).json()
        assert len(chapters) == 6
        unlocked = {c["scenario_id"]: c["unlocked"] for c in chapters}
        assert unlocked["black_friday_rush"] is True
        assert unlocked["third_party_outage"] is False
        # classic ids are never accepted as a support game
        start = client.post("/api/modes/start", json={"request_id": str(uuid4()), "mode_id": "classic",
                                                       "difficulty": "standard", "player_id": player["player_id"]})
        assert start.status_code == 404


def test_black_friday_intern_starts_at_tick_zero_with_intern_budget():
    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-m13", "difficulty": "intern",
                                                "scenario_id": "black_friday_rush"}).raise_for_status()
        client.post("/api/session/pause")
        state = client.get("/api/session/state").json()
        assert state["budget"] == DIFFICULTY_PRESETS["intern"]["starting_budget"] == 320000
        assert state["active_scenario"]["scenario_id"] == "black_friday_rush" and state["support"] is None
        assert state["tick"] <= 1


def _at(engine, tick, sla):
    engine.current_tick = tick
    engine.sla_percentage = sla
    engine._sla_window = deque([sla], maxlen=VICTORY_TICK_THRESHOLD)
    engine.is_running = True
    engine._evaluate_session_status()


def test_free_mode_needs_720_ticks_and_99_percent():
    engine = _fresh_engine(player_id=uuid.uuid4().hex)
    _at(engine, 720, 98.99)
    assert engine.is_running and engine.status != "victory"
    _at(engine, 721, 99.0)
    assert not engine.is_running and engine.status == "victory"


def test_long_custom_scenario_keeps_running_past_720():
    engine = _fresh_engine(player_id=uuid.uuid4().hex)
    engine.active_scenario = CustomScenario(engine, {
        "duration_ticks": 800, "hazard_multiplier": 1.0, "budget_floor": 0, "starting_budget": None,
        "starting_tech_debt": None, "chaos_injections": [],
    })
    engine.active_scenario.elapsed_ticks = 720
    _at(engine, 720, 98.99)
    assert engine.is_running
    engine.active_scenario.elapsed_ticks = 721
    _at(engine, 721, 99.0)
    assert engine.is_running and engine.status != "victory"


def test_sandbox_and_custom_replay_requests_are_rejected_without_replacing():
    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-m13"}).raise_for_status()
        client.post("/api/session/pause")
        run_id = client.get("/api/session/state").json()["run_id"]
        assert client.post("/api/session/reset", json={"scenario_id": "sandbox"}).status_code == 422
        assert client.post("/api/session/reset", json={"scenario_id": "custom"}).status_code == 409
        assert client.get("/api/session/state").json()["run_id"] == run_id


def test_classic_slot_restores_after_a_support_game_without_queue():
    owner = {"player_id": "qa-m13-slot"}
    with TestClient(app) as client:
        client.post("/api/session/reset", json={**owner, "difficulty": "intern",
                                                "scenario_id": "black_friday_rush"}).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        engine.current_tick = 6
        engine.budget = 301234.5
        saved = client.put("/api/saves/2", json={**owner, "name": "Classic"}).json()
        assert saved["mode_id"] == "classic"
        before = client.get("/api/session/state").json()
        started = client.post("/api/modes/start", json={"request_id": str(uuid4()), "mode_id": "help_desk",
                                                         "difficulty": "standard", "replace_run_id": before["run_id"],
                                                         **owner})
        assert started.json()["state"]["support"]["tick"] == 0
        app.state.engine.support.advance()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()
        assert restored["support"] is None and restored["game_mode"] == "classic"
        assert (restored["run_id"], restored["tick"], restored["difficulty"]) == (before["run_id"], 6, "intern")
        assert restored["budget"] == 301234.5 and restored["is_running"] is False
        assert restored["active_scenario"]["scenario_id"] == "black_friday_rush" and len(restored["services"]) == 5


def test_bankruptcy_and_scenario_victory_on_the_same_tick_record_one_bankruptcy():
    player = uuid.uuid4().hex
    engine = _fresh_engine(player_id=player, scenario_id="black_friday_rush")
    engine.is_running = True
    engine.budget = -1.0
    engine.active_scenario.evaluate_victory = lambda: {"compliant": True, "reason": "forced"}
    engine._evaluate_session_status()
    engine._evaluate_session_status()
    assert engine.status == "bankrupted" and not engine.is_running
    with SessionLocal() as db:
        rows = db.query(CareerRecord).filter_by(player_id=player).all()
    assert [r.outcome for r in rows] == ["bankrupted"]
