import json
import random
from uuid import uuid4

from fastapi.testclient import TestClient

from app.api.v1 import audits, saves
from app.core.database import SessionLocal
from app.main import app
from app.models import ArchivedAuditLedger, AuditLog, GameSession, SaveSlot


def test_checkpoints_restore_only_the_selected_run():
    owner = {"player_id": uuid4().hex}
    with TestClient(app) as client:
        client.post("/api/session/reset", json={**owner, "difficulty": "intern", "scenario_id": "black_friday_rush"})
        path = "/api/saves/1"
        slot = {**owner, "name": "  Plantão A  "}
        assert client.put(path, json=slot).status_code == 409
        client.post("/api/session/pause")
        engine = app.state.engine
        engine.current_tick = 8
        assert client.put("/api/saves/4", json=slot).status_code == 422
        assert client.put(path, json={**slot, "name": "  "}).status_code == 422
        assert client.put(path, json={**slot, "player_id": "other"}).status_code == 409
        assert client.put(path, json=slot).json()["name"] == "Plantão A"
        engine.current_tick = 9
        assert client.put(path, json=slot).json()["tick"] == 9
        assert len(client.get("/api/saves", params=owner).json()) == 1
        assert client.get("/api/saves", params={"player_id": "other"}).json() == []
        client.post("/api/session/reset", json={**owner, "difficulty": "chaos"})
        assert client.post(path + "/load", json=owner).status_code == 409
        client.post("/api/session/pause")
        assert client.post(path + "/load", json={"player_id": "other"}).status_code == 404
        state = client.post(path + "/load", json=owner).json()
        assert state["tick"] == 9 and state["difficulty"] == "intern"
        assert state["active_scenario"]["scenario_id"] == "black_friday_rush"
        assert state["is_running"] is False
        assert len(state["services"]) == len(engine.services)
        with SessionLocal.begin() as db:
            db.get(SaveSlot, (owner["player_id"], 1)).payload = "{}"
        assert client.post(path + "/load", json=owner).status_code == 409
        assert client.get("/api/session/state").json()["tick"] == 9


def _paused_run(client):
    owner = {"player_id": uuid4().hex}
    client.post("/api/session/reset", json={**owner, "difficulty": "intern"}).raise_for_status()
    client.post("/api/session/pause").raise_for_status()
    app.state.engine.current_tick = 5
    return owner


def test_listing_isolates_invalid_slots_without_hiding_valid_games():
    with TestClient(app) as client:
        owner = _paused_run(client)
        for slot in (1, 2, 3):
            client.put(f"/api/saves/{slot}", json={**owner, "name": f"Run {slot}"}).raise_for_status()
        with SessionLocal.begin() as db:
            db.get(SaveSlot, (owner["player_id"], 1)).payload = "{}"
            third = db.get(SaveSlot, (owner["player_id"], 3))
            doc = json.loads(third.payload)
            doc["session"]["runtime_json"] = "{"
            third.payload = json.dumps(doc)
        response = client.get("/api/saves", params=owner)
        response.raise_for_status()
        first, second, third = response.json()
        for bad in (first, third):
            assert bad["incompatible"] is True
            assert bad["name"] == f"Run {bad['slot']}"
            assert bad["saved_at"] and "tick" not in bad
            assert client.post(f"/api/saves/{bad['slot']}/load", json=owner).status_code == 409
        assert second["slot"] == 2 and second["tick"] == 5
        assert client.post("/api/saves/2/load", json=owner).status_code == 200


def test_failed_rehydration_rolls_back_the_session_archive_and_rng():
    with TestClient(app) as client:
        owner = _paused_run(client)
        client.post("/api/tutorial/incident").raise_for_status()
        client.put("/api/saves/1", json={**owner, "name": "Original"}).raise_for_status()
        engine = app.state.engine
        engine.current_tick = 11
        engine._persist_snapshot()
        with SessionLocal.begin() as db:
            saved = db.get(SaveSlot, (owner["player_id"], 1))
            doc = json.loads(saved.payload)
            # This nested JSON is read late, after the engine has reset its random state.
            doc[AuditLog.__tablename__][0]["details_json"] = "{"
            saved.payload = json.dumps(doc)
            archives = db.query(ArchivedAuditLedger).count()
            logs = db.query(AuditLog).count()
        revision = engine._revision
        rng = random.getstate()
        assert client.post("/api/saves/1/load", json=owner).status_code == 409
        assert app.state.engine is engine
        assert engine._revision == revision
        assert random.getstate() == rng
        with SessionLocal() as db:
            assert db.get(GameSession, engine.session_id).current_tick == 11
            assert db.query(ArchivedAuditLedger).count() == archives
            assert db.query(AuditLog).count() == logs


def test_interview_history_is_frozen_per_slot_and_branches_survive_restart(monkeypatch, tmp_path):
    monkeypatch.setattr(audits, "INTERVIEWS_DIR", tmp_path)

    async def auditor(context, transcript):
        return {"verdict": "VALID", "reply": "Accepted", "regulatory_fine_adjustment": -100}

    monkeypatch.setattr(audits, "_invoke_auditor_llm", auditor)
    with TestClient(app) as client:
        owner = _paused_run(client)
        inc = client.post("/api/tutorial/incident").json()["incident"]
        iid = inc["id"]
        assert app.state.engine.apply_mitigation("rollback", inc["service_id"])["success"]
        path = f"/api/audits/postmortem/{iid}/interview"
        client.put("/api/saves/1", json={**owner, "name": "Before interview"}).raise_for_status()
        client.post(path, json={"message": "First defense"}).raise_for_status()
        client.put("/api/saves/2", json={**owner, "name": "Before verdict"}).raise_for_status()
        client.post(path + "/apply-verdict").raise_for_status()
        historical = {f: f.read_bytes() for f in tmp_path.iterdir()}
        assert client.get(path).json()["applied"] is True
        client.post("/api/saves/1/load", json=owner).raise_for_status()
        assert client.get(path).status_code == 404
        assert client.post(path + "/apply-verdict").status_code == 400
        # A conflict on the second output must undo the first file and the staged DB writes.
        before = app.state.engine
        with monkeypatch.context() as patch:
            def conflicting_paths(incident_id, revision=""):
                transcript, _ = audits.interview_paths(incident_id, revision)
                return transcript, audits.interview_paths(incident_id)[1]

            patch.setattr(saves, "interview_paths", conflicting_paths)
            assert client.post("/api/saves/2/load", json=owner).status_code == 500
        assert app.state.engine is before
        assert {f: f.read_bytes() for f in tmp_path.iterdir()} == historical
        assert client.get(path).status_code == 404
        client.post("/api/saves/2/load", json=owner).raise_for_status()
        assert client.get(path).json()["applied"] is False
        assert app.state.engine._action_db is None
        client.post(path, json={"message": "Second defense"}).raise_for_status()
        assert client.get(path).json()["transcript_turn"] == 2
        assert all(f.read_bytes() == data for f, data in historical.items())
    with TestClient(app) as client:
        assert client.get(path).json()["transcript_turn"] == 2
        client.post(path + "/apply-verdict").raise_for_status()
        assert client.get(path).json()["applied"] is True
        client.post("/api/saves/2/load", json=owner).raise_for_status()
        assert client.get(path).json()["transcript_turn"] == 1
        assert client.get(path).json()["applied"] is False
        assert all(f.read_bytes() == data for f, data in historical.items())
