"""Difficulty, governance and restart coverage on the isolated database from conftest."""

import asyncio
import json
from unittest.mock import patch

from app.core.database import SessionLocal
from app.engine import dilemmas, formulas
from app.engine.scenarios import SCENARIO_REGISTRY
from app.engine.scenarios.custom_scenario import CustomScenario
from app.engine.simulator import DIFFICULTY_PRESETS, SimulationEngine
from app.models.infrastructure import InfrastructureNode
from app.models.session import GameSession

SESSION_ID = "incidentzero-alpha"


def _reset_session_row():
    """DELETE ANY PRIOR ROW FOR SESSION_ID SO THE NEXT ENGINE CONSTRUCTION BOOTSTRAPS FRESH"""
    db = SessionLocal()
    try:
        existing = db.get(GameSession, SESSION_ID)
        if existing:
            db.delete(existing)
            db.commit()
    finally:
        db.close()


def _fresh_engine(**kwargs) -> SimulationEngine:
    _reset_session_row()
    return SimulationEngine(session_id=SESSION_ID, **kwargs)


def test_difficulty_preset_sets_starting_budget_on_init():
    engine = _fresh_engine(difficulty="chaos")
    assert engine.difficulty == "chaos"
    assert engine.budget == DIFFICULTY_PRESETS["chaos"]["starting_budget"]


def test_unknown_difficulty_falls_back_to_standard():
    engine = _fresh_engine(difficulty="not-a-real-difficulty")
    assert engine.difficulty == "standard"
    assert engine.budget == DIFFICULTY_PRESETS["standard"]["starting_budget"]


def test_reset_reapplies_the_requested_difficulty_and_resets_reputation():
    engine = _fresh_engine()
    engine.reputation = 12.0  # simulate a run that tanked its governance reputation

    # reset() starts the tick loop again via asyncio.create_task, which needs a running loop
    async def _do_reset():
        engine.reset(difficulty="intern")
        engine.pause()  # stop the freshly (re)started tick loop before the event loop closes

    asyncio.run(_do_reset())

    assert engine.difficulty == "intern"
    assert engine.budget == DIFFICULTY_PRESETS["intern"]["starting_budget"]
    assert engine.reputation == 50.0


def test_dilemma_resolution_shifts_reputation_and_clamps_to_bounds():
    engine = _fresh_engine()
    assert engine.reputation == 50.0

    dilemma = dilemmas.build_dilemma(engine.current_tick, engine.reputation)
    engine.active_dilemma = dilemma
    choice = dilemma["choices"][0]

    result = engine.resolve_dilemma(dilemma["id"], choice["id"])
    assert result["success"] is True
    assert engine.reputation == max(0.0, min(100.0, 50.0 + choice.get("reputation_delta", 0)))
    assert engine.active_dilemma is None


def test_reputation_gated_dilemmas_only_appear_within_their_threshold():
    # crisis-only callback dilemma must never appear at a comfortable reputation score
    for _ in range(50):
        offer = dilemmas.build_dilemma(current_tick=0, reputation=80.0)
        assert offer["dilemma_key"] != "board_intervention"

    # and the promotion callback must never appear while reputation is still shaky
    for _ in range(50):
        offer = dilemmas.build_dilemma(current_tick=0, reputation=20.0)
        assert offer["dilemma_key"] != "executive_promotion_offer"


def test_engine_restores_core_stats_after_simulated_process_restart():
    original = _fresh_engine()
    original.current_tick = 42
    original.budget = 199999.0
    original.tech_debt = 60
    original.hire_engineer(core_competency="auth", assigned_service_id=None)
    expected_budget = original.budget  # hiring already deducted its cost from the 199999.0 set above
    original._persist_snapshot()

    # simulate the backend process restarting: a brand new engine instance is constructed
    # against the same session_id (deliberately no _reset_session_row here), and should pick
    # the run back up instead of wiping it
    restarted = SimulationEngine(session_id=SESSION_ID)
    assert restarted.current_tick == 42
    assert restarted.budget == expected_budget
    assert restarted.tech_debt == 60
    assert len(restarted.engineers) == 1


def test_engine_does_not_restore_a_terminal_or_fresh_session():
    # current_tick still 0 (never advanced) means there is nothing meaningful to resume
    _fresh_engine()
    resumed = SimulationEngine(session_id=SESSION_ID)
    assert resumed.current_tick == 0
    assert resumed.budget == DIFFICULTY_PRESETS["standard"]["starting_budget"]


def test_apply_mitigation_enforces_server_side_cooldown():
    # apply_mitigation previously had no cooldown check of its own -- MITIGATION_CATALOG's
    # cooldown_ticks was only ever enforced client-side by MitigationsPanel's own timer, so a
    # scripted client could fire the same runbook every tick
    engine = _fresh_engine()
    engine.budget = 100000.0
    # a runbook now needs something to fix (see test_runbook_requires_an_open_incident...)
    engine._trigger_service_failure(next(s for s in engine.services if s["id"] == "srv-auth"))

    first = engine.apply_mitigation("rollback", "srv-auth")
    assert first["success"] is True

    immediate_retry = engine.apply_mitigation("rollback", "srv-auth")
    assert immediate_retry["success"] is False
    assert "cooldown" in immediate_retry["error"].lower()

    # advancing past the catalog's declared cooldown window allows it again
    engine.current_tick += formulas.find_mitigation("rollback")["cooldown_ticks"]
    engine._trigger_service_failure(next(s for s in engine.services if s["id"] == "srv-auth"))
    after_cooldown = engine.apply_mitigation("rollback", "srv-auth")
    assert after_cooldown["success"] is True


def test_restored_legacy_read_replica_still_reduces_failure_probability():
    engine = _fresh_engine()
    engine.budget = 100000.0
    engine.tech_debt = 25

    with patch("app.engine.formulas.cascading_failure_probability", return_value=0.5), patch(
        "random.random", return_value=0.3
    ):
        # baseline (no infra node): 0.3 < 0.5 -> the service must fail
        engine._evaluate_random_failures()
        assert any(s["id"] == "srv-auth" and s["status"] != "healthy" for s in engine.services)

    # Simulate an older run with a persisted replica, then restart with that run intact.
    engine = _fresh_engine()
    engine.tech_debt = 25
    engine.current_tick = 42
    engine._persist_snapshot()
    with SessionLocal.begin() as db:
        db.add(
            InfrastructureNode(
                id="legacy-auth-replica",
                session_id=SESSION_ID,
                node_type="db_read_replica",
                grid_x=0,
                grid_y=0,
                status="active",
                config_json=json.dumps({"target_service_id": "srv-auth"}),
            )
        )

    engine = SimulationEngine(session_id=SESSION_ID)
    assert [node["id"] for node in engine.infrastructure_nodes] == ["legacy-auth-replica"]

    with patch("app.engine.formulas.cascading_failure_probability", return_value=0.5), patch(
        "random.random", return_value=0.3
    ):
        engine._evaluate_random_failures()
        assert all(s["status"] == "healthy" for s in engine.services if s["id"] == "srv-auth")


def test_registered_scenarios_evaluate_victory_at_expiry_without_error():
    engine = _fresh_engine()
    for scenario_cls in SCENARIO_REGISTRY.values():
        scenario = scenario_cls(engine)
        scenario.elapsed_ticks = scenario.duration_ticks
        outcome = scenario.evaluate_victory()
        assert outcome is not None
        assert outcome["scenario_id"] == scenario_cls.scenario_id


def test_custom_scenario_evaluates_victory_and_defeat_conditions():
    engine = _fresh_engine()
    config = {"duration_ticks": 10, "hazard_multiplier": 1.0, "chaos_injections": [], "budget_floor": 1000.0}
    scenario = CustomScenario(engine, config)

    # neither expired nor under the budget floor yet -> still in progress
    assert scenario.evaluate_victory() is None

    # budget at/under the configured floor -> defeat, regardless of elapsed_ticks
    engine.budget = 500.0
    assert scenario.evaluate_victory() == {"scenario_id": "custom", "outcome": "defeat", "compliant": False}

    # restore budget and expire the window -> victory
    engine.budget = 50000.0
    scenario.elapsed_ticks = scenario.duration_ticks
    assert scenario.evaluate_victory() == {"scenario_id": "custom", "outcome": "victory", "compliant": True}
