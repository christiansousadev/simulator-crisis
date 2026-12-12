"""Regression tests for persistence, game balance and the post-incident workflow."""

import asyncio
import json
import random
import uuid
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from fastapi import HTTPException, WebSocketDisconnect
from fastapi.testclient import TestClient

from app.api.v1 import audits, career
from app.core.database import SessionLocal
from app.engine import formulas, offline_auditor
from app.engine.event_generator import cause_category_for_root_cause
from app.engine.simulator import DIFFICULTY_PRESETS, MAX_CONCURRENT_INCIDENTS, SimulationEngine
from app.main import app
from app.models.archived_ledger import ArchivedAuditLedger
from app.models.audit import AuditLog
from app.models.career import CareerRecord
from app.models.incident import Incident
from app.models.service import Service
from app.models.session import GameSession
from tests.test_engine_features import SESSION_ID, _fresh_engine, _reset_session_row


def reset(engine, **options):
    async def restart():
        engine.reset(**options)
        engine.pause()
        await asyncio.sleep(0)

    asyncio.run(restart())


def restart():
    return SimulationEngine(session_id=SESSION_ID)


def test_archive_counts_resolved_incidents_and_keeps_opening_events():
    engine = _fresh_engine()
    engine.spawn_tutorial_incident()
    assert engine.apply_mitigation("rollback", "srv-notify")["success"]
    assert not engine.incidents
    engine.current_tick = 17  # a tick may be waiting for its background write
    reset(engine, scenario_id="deployment_rollback")
    archive = engine.audit_logs[0]["details"]
    assert archive["incident_count"] == 1 and archive["final_tick"] == 17
    with SessionLocal() as db:
        assert db.get(ArchivedAuditLedger, archive["archive_id"]).incident_count == 1
    restored = restart()
    assert {inc["service_id"] for inc in restored.incidents} == {"srv-auth", "srv-search"}
    events = {event["event_type"] for event in restored.audit_logs}
    assert {"SESSION_ARCHIVED_AND_PURGED", "DEPLOYMENT_REGRESSION_DETECTED"} <= events
    assert not ({"RUNBOOK_EXECUTED", "INCIDENT_ACKNOWLEDGED"} & events)


def test_terminal_restart_archives_ledger_without_reusing_old_facts():
    engine = _fresh_engine()
    engine.current_tick = 9
    engine.budget = 0
    engine._evaluate_session_status()
    restored = restart()
    details = restored.audit_logs[0]["details"]
    assert details["final_tick"] == 9
    assert details["final_status"] == "bankrupted"
    assert details["events_by_type"]["BANKRUPTCY_LIQUIDATION"] == 1
    assert restored.run_id != engine.run_id


def test_incompatible_incident_and_service_survive_two_resets():
    engine = _fresh_engine()
    incident = engine.spawn_tutorial_incident()["incident"]
    with SessionLocal.begin() as db:
        db.get(GameSession, SESSION_ID).schema_version = 998
    restored = restart()
    reset(restored)
    reset(restored)
    with SessionLocal() as db:
        row = db.get(Incident, incident["id"])
        assert row and row.session_id != SESSION_ID
        assert row.service_id != incident["service_id"]
        assert db.get(Service, row.service_id).session_id == row.session_id
        assert db.query(AuditLog).filter_by(session_id=row.session_id, event_type="SNAPSHOT_VERSION_MISMATCH").count() == 1


def test_stale_worker_cannot_overwrite_ack_or_recreate_purged_incident():
    engine = _fresh_engine()
    key = engine.spawn_tutorial_incident()["incident"]["id"]
    snapshot = engine._build_snapshot_kwargs()
    assert engine.acknowledge_incident(key)
    engine._persist_snapshot_data(*snapshot)
    assert restart().incidents[0]["status"] == "acknowledged"
    reset(engine)
    engine._persist_snapshot_data(*snapshot)
    assert not restart().incidents
    with SessionLocal() as db:
        assert db.get(Incident, key) is None


def test_persistence_error_rolls_back_finance_roster_and_memory():
    engine = _fresh_engine()
    before = engine.budget
    with patch.object(engine, "_merge_snapshot", side_effect=RuntimeError("forced transaction rollback")):
        with pytest.raises(RuntimeError, match="forced transaction"):
            engine.hire_engineer("auth", "srv-auth")
    for observed in (engine, restart()):
        assert observed.budget == before
        assert not observed.engineers
        assert all(event["event_type"] == "SYSTEM_RESTORED" for event in observed.audit_logs)


def test_paused_state_preserves_intervention_clock_and_dilemma():
    engine = _fresh_engine()
    incident = engine.spawn_tutorial_incident()["incident"]
    assert engine.throttle_service("srv-notify")["success"]
    assert engine.post_status_update(incident["id"], "investigating")["success"]
    engine.next_dilemma_tick = 1
    engine.current_tick = 1
    engine._evaluate_cab_dilemma()
    asyncio.run(engine.flush_pending_broadcasts())
    offer = engine.get_state_payload()["active_dilemma"]
    engine._persist_snapshot()
    restored = restart()
    assert restored.get_state_payload()["active_dilemma"] == offer
    assert not restored.throttle_service("srv-notify")["success"]
    assert not restored.post_status_update(incident["id"], "investigating")["success"]
    assert restored.incidents[0]["throttled_until_tick"] == engine.incidents[0]["throttled_until_tick"]
    assert restored.services == engine.services
    restored.current_tick = offer["expires_at_tick"]
    restored._evaluate_cab_dilemma()
    assert restored.get_state_payload()["active_dilemma"] is None
    assert restart().next_dilemma_tick == restored.next_dilemma_tick > restored.current_tick


def test_disconnect_during_broadcast_does_not_stop_delivery():
    engine = _fresh_engine()
    received = []

    class Client:
        async def send_json(self, payload):
            received.append(payload)

    class Leaving:
        async def send_json(self, payload):
            engine.disconnect_client(self)
            raise RuntimeError("disconnected")

    remaining = Client()
    engine.active_websockets.update((remaining, Leaving()))
    asyncio.run(engine._broadcast_json({"tick": 4}))
    asyncio.run(engine._broadcast_json({"tick": 5}))
    assert received == [{"tick": 4}, {"tick": 5}]
    assert engine.active_websockets == {remaining}


def test_failed_clock_is_stopped_and_health_reports_failure():
    _fresh_engine()
    with TestClient(app) as client:
        engine = app.state.engine
        engine.is_running = True
        engine.tick_rate_seconds = 0
        with patch.object(engine, "_update_simulation_tick", side_effect=RuntimeError("forced tick failure")):
            asyncio.run(engine._run_loop())
        assert not engine.is_running
        assert client.get("/api/health").status_code == 503
        assert client.post("/api/session/reset").status_code == 200
        assert client.get("/api/health").status_code == 200


def test_telemetry_observer_cannot_replace_the_owner():
    _reset_session_row()
    with TestClient(app) as client:
        assert client.get("/api/session/state").json()["fresh_session"]
        client.post("/api/session/start?player_id=owner")
        assert not client.get("/api/session/state").json()["fresh_session"]
        client.post("/api/session/pause")
        with client.websocket_connect("/ws/telemetry?player_id=spectator") as ws:
            assert ws.receive_json()["player_id"] == "owner"
        client.post("/api/session/start?player_id=spectator")
        client.post("/api/session/pause")
        assert app.state.engine.player_id == "owner"
    assert restart().player_id == "owner"


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_monthly_sandbox_economy_at_full_sla(difficulty):
    engine = _fresh_engine(difficulty=difficulty, player_id=uuid.uuid4().hex)
    engine.is_running = True
    engine.next_dilemma_tick = 721
    initial_hazard = engine._current_hazard()
    with patch.object(engine, "_evaluate_random_failures"):
        for tick in range(1, 721):
            engine.current_tick = tick
            engine._update_simulation_tick()
    assert not engine.is_running and engine.status == "victory"
    assert engine.budget == DIFFICULTY_PRESETS[difficulty]["starting_budget"] - 720 * (650 - 475)
    assert engine._current_hazard() > initial_hazard
    assert "soc2_type_ii_certified" in engine.achievements_unlocked


def test_custom_restart_preserves_config_and_only_new_prestige_is_recorded():
    _fresh_engine()
    player_id = uuid.uuid4().hex
    config = {"duration_ticks": 10, "hazard_multiplier": 0, "budget_floor": 0,
              "starting_budget": 24000, "starting_tech_debt": 0,
              "chaos_injections": [{"at_tick": 0, "service_id": "srv-auth"}]}
    with TestClient(app) as client:
        url = f"/api/scenarios/custom/load?player_id={player_id}&difficulty=intern"
        assert client.post(url, json=config).status_code == 200
        for index in (0, 1):
            if index:
                assert client.post("/api/session/reset", json={"scenario_id": "custom"}).status_code == 200
            client.post("/api/session/pause")
            engine = app.state.engine
            assert engine.player_id == player_id and engine.difficulty == "intern"
            assert engine.budget == 24000 and engine.tech_debt == 0
            assert engine.active_scenario.config["chaos_injections"] == config["chaos_injections"]
            assert len(engine.incidents) == 1
            engine.current_tick = engine.active_scenario.elapsed_ticks = 10
            engine._evaluate_session_status()
            assert engine.status == "victory"
            assert "soc2_type_ii_certified" not in engine.achievements_unlocked
        with SessionLocal() as db:
            earned = [row.prestige_earned for row in db.query(CareerRecord).filter_by(player_id=player_id)]
            assert sorted(earned) == [0, 45]


def test_regression_goals_survive_resolution_and_restart():
    engine = _fresh_engine(scenario_id="deployment_rollback")
    for inc in list(engine.incidents):
        assert engine.acknowledge_incident(inc["id"])
        engine.submit_triage(inc["id"], inc["root_cause_line_id"])
        assert inc["triage_solved"]
        assert engine.apply_mitigation("rollback", inc["service_id"])["success"]
        engine.current_tick += formulas.find_mitigation("rollback")["cooldown_ticks"]
        engine.active_scenario.elapsed_ticks = engine.current_tick
    assert not engine.incidents
    restored = restart()
    scenario = restored.active_scenario
    scenario.elapsed_ticks = 40
    assert all(goal["done"] for goal in scenario.objectives())
    assert set(scenario.evaluate_victory()["restored_at"]) == {"srv-auth", "srv-search"}


def test_ransomware_respects_source_containment_and_down_status():
    engine = _fresh_engine(scenario_id="ransomware_infiltration")
    assert engine.apply_mitigation("circuit_breaker", "srv-notify")["success"]
    restored = restart()
    scenario = restored.active_scenario
    scenario.elapsed_ticks = 4
    scenario.on_tick()
    assert scenario.infected_service_ids == {"srv-notify"}
    scenario.infected_service_ids.add("srv-payment")
    payment = next(s for s in restored.services if s["id"] == "srv-payment")
    payment["status"] = "down"
    scenario.on_tick()
    assert scenario.evaluate_victory()["master_db_encrypted"]


def test_concurrent_incident_limit_applies_to_every_addition_and_pre_alert():
    engine = _fresh_engine()
    for srv in engine.services[:3]:
        engine._trigger_service_failure(srv)
    with patch("app.engine.simulator.random.random", return_value=0):
        engine._evaluate_random_failures()
    assert len(engine.incidents) == MAX_CONCURRENT_INCIDENTS
    engine._queue_pre_alert(engine.services[-1])
    engine.current_tick = 100
    engine._progress_pre_alerts()
    assert len(engine.incidents) == MAX_CONCURRENT_INCIDENTS


def test_surcharge_timing_and_report_cost_match_actual_charges():
    engine = _fresh_engine()
    engine.purchased_upgrade_ids.add("apm_tracing")
    engine.current_tick = 14  # simulated 22:00
    engine.traffic_factor = formulas.circadian_traffic_factor(engine.current_tick)
    inc = engine.spawn_tutorial_incident()["incident"]
    assert inc["ticks_to_breach"] == 14
    assert engine.acknowledge_incident(inc["id"]) and engine._night_shift_ack_seen
    assert restart()._night_shift_ack_seen
    before = engine.budget
    assert engine.throttle_service("srv-notify")["success"]
    shown = engine.public_incidents()[0]
    assert shown["ticks_to_breach"] is None
    engine._apply_budget_burn()
    assert round(engine.incidents[0]["accrued_surcharge"], 2) == shown["surcharge_per_tick"]
    assert engine.apply_mitigation("rollback", "srv-notify")["success"]
    with SessionLocal() as db:
        report = audits._build_incident_dossier(db, db.get(Incident, inc["id"]))
    impact = report["financial_impact"]
    assert impact["throttle_cost"] == formulas.THROTTLE_COST
    assert impact["total"] == round(before - engine.budget - 650 + 475, 2)
    assert any(entry["phase"] == "traffic_throttled" for entry in report["timeline"])


def test_auditor_scores_the_answer_after_each_question():
    context = {"mtta_ticks": 15}
    reason = "The logs document the priority because of the risk to the customer."
    greeting = {"role": "player", "content": "hello"}
    defence = {"role": "player", "content": reason}
    assert offline_auditor.respond(context, [greeting, defence])["verdict"] == "JUSTIFIED"
    assert offline_auditor.respond(context, [defence, greeting])["verdict"] == "NON_COMPLIANT"


def test_remote_auditor_maps_roles_and_reports_fallback(monkeypatch):
    transcript = [{"role": "player", "content": "hi"}, {"role": "auditor", "content": "why?"},
                  {"role": "player", "content": "because"}]
    seen = []

    def respond(request):
        seen.extend(m["role"] for m in json.loads(request.content)["messages"])
        return httpx.Response(503)

    client = httpx.AsyncClient(transport=httpx.MockTransport(respond))
    monkeypatch.setattr(audits.settings, "LLM_API_KEY", "local-mock")
    monkeypatch.setattr(audits.settings, "LLM_API_BASE_URL", "https://provider.invalid/completions")
    with patch.object(audits.httpx, "AsyncClient", return_value=client):
        response = asyncio.run(audits._invoke_auditor_llm({}, transcript))
    assert seen == ["system", "system", "user", "assistant", "user"]
    assert response["offline_reason"] == "provider_unavailable"


def play_month(engine, seed):
    """A repeatable operator policy. Wait one tick, investigate, use the matching runbook."""
    random.seed(seed)
    engine.is_running = True
    engine.next_dilemma_tick = 50
    for tick in range(1, 721):
        engine.current_tick = tick
        engine._update_simulation_tick()
        if not engine.is_running:
            break
        offer = engine.active_dilemma
        if offer:
            choice = max(offer["choices"], key=lambda c: c["budget_delta"] - 500 * c["tech_debt_delta"])
            engine.resolve_dilemma(offer["id"], choice["id"])
        for inc in list(engine.incidents):
            if tick == inc["created_tick"]:
                continue
            engine.acknowledge_incident(inc["id"])
            engine.submit_triage(inc["id"], inc["root_cause_line_id"])
            category = cause_category_for_root_cause(inc["root_cause"])
            action = next(k for k, v in formulas.MITIGATION_EFFECTIVENESS.items() if v[category] == 1)
            engine.apply_mitigation(action, inc["service_id"])


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_monthly_sandbox_possible_with_real_outages_and_decisions(difficulty):
    engine = _fresh_engine(difficulty=difficulty, player_id=uuid.uuid4().hex)
    state = random.getstate()
    try:
        play_month(engine, seed=42)
    finally:
        random.setstate(state)
    assert engine.status == "victory" and engine.current_tick == 720
    assert engine.budget > 0 and engine.sla_percentage >= formulas.SLA_BREACH_THRESHOLD
    assert engine._resolved_incident_count > 0
    assert any(entry["event_type"] == "DILEMMA_OFFERED" for entry in engine.audit_logs)
    # Replaying a save from the same run must not duplicate rewards in the hall of fame.
    engine._persist_career_record("victory")
    with SessionLocal() as db:
        row = db.query(CareerRecord).filter_by(player_id=engine.player_id).one()
        assert row.prestige_earned == engine.run_prestige
        assert not career._serialize_record(row)["prestige_legacy"]
        row.id = "career-old"
        legacy = career._serialize_record(row)
        assert legacy["prestige_earned"] == 0 and legacy["legacy_prestige_balance"] == row.prestige_earned


def test_old_incident_dialog_cannot_mitigate_a_new_outage_or_interview_an_open_one():
    _reset_session_row()
    with TestClient(app) as client:
        engine = app.state.engine
        first = engine.spawn_tutorial_incident()["incident"]
        assert engine.apply_mitigation("rollback", "srv-notify")["success"]
        engine.current_tick += 50
        other = engine.spawn_tutorial_incident()["incident"]
        balance = engine.budget
        payload = {"action_id": "rollback", "service_id": "srv-notify", "incident_id": first["id"]}
        assert client.post("/api/mitigations/execute", json=payload).status_code == 409
        assert engine.budget == balance
        path = f"/api/audits/postmortem/{other['id']}/interview"
        assert client.post(path, json={"message": "hello"}).status_code == 409
        assert client.post(path + "/apply-verdict").status_code == 409
        assert client.post("/api/mitigations/execute", json={**payload, "incident_id": other["id"]}).status_code == 200
        assert client.post(path, json={"message": "hello"}).status_code == 200
        logged = engine.audit_logs[-1]
        assert logged["event_type"] == "AI_AUDITOR_INTERVIEW_TURN"
        assert logged["tick"] == engine.current_tick == 50


def test_effective_deadline_uses_qualified_engineer_even_when_first_is_resting():
    engine = _fresh_engine()
    assert engine.hire_engineer("auth", "srv-auth")["success"]
    assert engine.rotate_shift(engine.engineers[0]["id"])["success"]
    assert engine.hire_engineer("auth", "srv-auth")["success"]
    engine.purchased_upgrade_ids.add("apm_tracing")
    engine._trigger_service_failure(next(s for s in engine.services if s["id"] == "srv-auth"))
    assert engine.public_incidents()[0]["ticks_to_breach"] == 15
    for _ in range(14):
        engine._progress_incidents()
    assert engine.public_incidents()[0]["ticks_to_breach"] == 1
    assert not any(e["event_type"] == "UNATTENDED_ALERT_VIOLATION" for e in engine.audit_logs)
    engine._progress_incidents()
    assert engine.audit_logs[-1]["event_type"] == "UNATTENDED_ALERT_VIOLATION"


def test_invalid_command_does_not_discard_last_tick():
    engine = _fresh_engine()
    engine.current_tick = 17
    pending_tick = engine._build_snapshot_kwargs()
    assert not engine.acknowledge_incident("missing")
    engine._persist_snapshot_data(*pending_tick)
    assert restart().current_tick == 17


def test_liveops_and_http_share_the_loopback_origin_rules():
    _reset_session_row()
    with TestClient(app) as client:
        local = "http://127.0.0.1:45127"
        response = client.get("/api/health", headers={"Origin": local})
        assert response.headers["access-control-allow-origin"] == local
        with client.websocket_connect("/ws/telemetry", headers={"Origin": local}) as ws:
            assert ws.receive_json()["type"] == "TICK_BROADCAST"
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/telemetry", headers={"Origin": "https://other.invalid"}):
                pytest.fail("An unauthorized page subscribed to telemetry")


def test_concurrent_interview_turns_cannot_overwrite_each_other(monkeypatch, tmp_path):
    monkeypatch.setattr(audits, "INTERVIEWS_DIR", tmp_path)
    engine = _fresh_engine()
    inc = engine.spawn_tutorial_incident()["incident"]
    assert engine.apply_mitigation("rollback", "srv-notify")["success"]
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(engine=engine)), client=None)
    payload = audits.InterviewMessageRequest(message="opening")

    async def overlapping_requests():
        started, finish = asyncio.Event(), asyncio.Event()

        async def provider(context, transcript):
            started.set()
            await finish.wait()
            return offline_auditor.respond(context, transcript)

        monkeypatch.setattr(audits, "_invoke_auditor_llm", provider)
        first = asyncio.create_task(audits.conduct_interview(inc["id"], payload, request))
        await asyncio.wait_for(started.wait(), timeout=2)
        with pytest.raises(HTTPException) as response:
            await audits.conduct_interview(inc["id"], payload, request)
        assert response.value.status_code == 409
        finish.set()
        assert (await first)["transcript_turn"] == 1
        assert (await audits.conduct_interview(inc["id"], payload, request))["transcript_turn"] == 2

    asyncio.run(overlapping_requests())
    assert len(audits._load_or_init_transcript(inc["id"])) == 4
    assert sum(e["event_type"] == "AI_AUDITOR_INTERVIEW_TURN" for e in engine.audit_logs) == 2
