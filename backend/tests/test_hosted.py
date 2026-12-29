import time

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.hosted import COOKIE, create_hosted
from app.invite import issue

ORIGIN = "https://game.example"
HEADERS = {"origin": ORIGIN}


@pytest.fixture
def keys(tmp_path, monkeypatch):
    accounts = tmp_path / "accounts"
    monkeypatch.setenv("ACCOUNTS_DIR", str(accounts))
    monkeypatch.setenv("GAME_DATA_DIR", str(tmp_path / "games"))
    monkeypatch.setenv("PUBLIC_ORIGIN", ORIGIN)
    with pytest.raises(ValueError):
        create_hosted()
    with pytest.raises(ValueError):
        issue(accounts, "../outside")
    return [issue(accounts, name) for name in ("alice", "bob")]


def login(client, key):
    client.cookies.clear()
    response = client.post("/auth/login", headers=HEADERS, json={"key": key})
    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert all(flag in cookie for flag in ("secure", "httponly", "samesite=strict"))
    binding = client.get("/auth/session").json()["binding"]
    return f"/play/{binding}", client.cookies[COOKIE]


def test_access(keys):
    with TestClient(create_hosted(), base_url=ORIGIN) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
        assert client.get("/api/session/state").status_code == 404
        assert client.get("/auth/session").status_code == 401
        assert client.post("/auth/login", json={"key": keys[0]}).status_code == 403
        for _ in range(30):
            assert client.post("/auth/login", headers=HEADERS, json={"key": "bad"}).status_code == 401
        assert client.post("/auth/login", headers=HEADERS, json={"key": "bad"}).status_code == 429
        prefix, token = login(client, keys[0])
        assert client.post(prefix + "/api/session/start").status_code == 401
        assert client.post("/auth/logout", headers=HEADERS).status_code == 401
        with pytest.raises(WebSocketDisconnect), client.websocket_connect(prefix + "/ws/telemetry"):
            pass
        headers = {**HEADERS, "cookie": f"{COOKIE}={token}"}
        with client.websocket_connect(prefix + "/ws/telemetry", headers=headers) as ws:
            assert ws.receive_json()["tick"] == 0
            assert client.post("/auth/logout", headers={**HEADERS, "x-binding": prefix.split("/")[-1]}).is_success
            with pytest.raises(WebSocketDisconnect) as exc:
                ws.receive_json()
            assert exc.value.code == 4001
        assert client.get(prefix + "/api/session/state", headers=headers).status_code == 401


def test_two_accounts_and_restart(keys, tmp_path):
    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        alice, token = login(client, keys[0])
        bob, _ = login(client, keys[1])
        assert client.get(alice + "/api/session/state").status_code == 401
        with pytest.raises(WebSocketDisconnect), client.websocket_connect(alice + "/ws/telemetry"):
            pass
        owner = {"player_id": "same"}
        assert client.post(bob + "/api/session/reset", json=owner).is_success
        assert client.post(bob + "/api/session/start").is_success
        for _ in range(60):
            if client.get(bob + "/api/session/state").json()["tick"]:
                break
            time.sleep(0.05)
        assert client.post(bob + "/api/session/pause").is_success
        assert client.put(bob + "/api/saves/1", json={**owner, "name": "Private"}).is_success
        incident = client.post(bob + "/api/tutorial/incident").json()["incident"]["id"]
        path = f"/api/audits/postmortem/{incident}"
        assert client.get(bob + path).is_success
        assert (tmp_path / "games" / "bob" / "reports" / f"{incident}.md").exists()
        client.cookies.clear()
        client.cookies.set(COOKIE, token)
        assert client.get(alice + path).status_code == 404
        assert client.get(alice + "/api/session/state").json()["tick"] == 0
        assert client.get(alice + "/api/saves", params=owner).json() == []
        assert client.post(alice + "/api/saves/1/load", json=owner).status_code == 404
    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        bob, _ = login(client, keys[1])
        assert client.post(bob + "/api/saves/1/load", json=owner).is_success
        assert client.get(bob + "/api/session/state").json()["tick"] > 0


def test_rotation_replacement_and_expiry(keys, monkeypatch, tmp_path):
    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        first, old_cookie = login(client, keys[0])
        second, _ = login(client, keys[0])
        assert second != first
        path = first + "/api/session/state"
        assert client.get(path, headers={"cookie": f"{COOKIE}={old_cookie}"}).status_code == 401
        with pytest.raises(WebSocketDisconnect), client.websocket_connect(
            second + "/ws/telemetry", headers={"origin": "https://other.example"}
        ):
            pass

    new_key = issue(tmp_path / "accounts", "alice", rotate=True)
    monkeypatch.setattr("app.hosted.SESSION_SECONDS", 1)
    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        assert client.post("/auth/login", json={"key": keys[0]}).status_code == 401
        prefix, token = login(client, new_key)
        assert client.get(prefix + "/api/session/state").is_success
        time.sleep(1.1)
        assert client.get(prefix + "/api/session/state", headers={"cookie": f"{COOKIE}={token}"}).status_code == 401


def test_support_games_are_isolated_per_account(keys):
    """B01: two hosted accounts using the same player_id keep separate support games."""
    from uuid import uuid4

    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        alice, alice_token = login(client, keys[0])
        bob, bob_token = login(client, keys[1])
        body = {"request_id": str(uuid4()), "mode_id": "help_desk", "difficulty": "standard", "player_id": "same",
                "seed": 101}
        client.cookies.clear()
        client.cookies.set(COOKIE, bob_token)
        started = client.post(bob + "/api/modes/start", json=body)
        assert started.is_success
        run = started.json()["state"]["support"]
        client.cookies.clear()
        client.cookies.set(COOKIE, alice_token)
        assert client.get(alice + "/api/session/state").json()["support"] is None
        envelope = {"command_id": str(uuid4()), "run_id": run["run_id"], "expected_revision": run["revision"],
                    "action": "triage_ticket", "payload": {"ticket_id": "T-001", "category_id": "printing", "priority": "P4"}}
        denied = client.post(alice + "/api/support/commands", json=envelope)
        assert denied.status_code == 409 and denied.json()["detail"]["code"] == "run_not_active"
        assert client.get(alice + "/api/support/records", params={"player_id": "same"}).json() == []
        client.cookies.clear()
        client.cookies.set(COOKIE, bob_token)
        assert client.post(bob + "/api/support/commands", json=envelope).is_success


def test_support_career_is_isolated_per_account(keys):
    """M11: two hosted accounts with the same local profile name keep separate careers."""
    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        alice, alice_token = login(client, keys[0])
        bob, bob_token = login(client, keys[1])
        client.cookies.clear()
        client.cookies.set(COOKIE, alice_token)
        began = client.post(alice + "/api/support/career/begin", json={"player_id": "same"})
        assert began.is_success and began.json()["rank_id"] == "intern"
        client.post(alice + "/api/support/career/intro", json={"player_id": "same", "rank_id": "intern"})
        client.cookies.clear()
        client.cookies.set(COOKIE, bob_token)
        assert client.get(bob + "/api/support/career", params={"player_id": "same"}).json()["started"] is False
        client.post(bob + "/api/support/career/begin", json={"player_id": "same"})
        assert client.get(bob + "/api/support/career", params={"player_id": "same"}).json()["intro_pending"] is True
        client.cookies.clear()
        client.cookies.set(COOKIE, alice_token)
        assert client.get(alice + "/api/support/career", params={"player_id": "same"}).json()["intro_pending"] is False


def test_daily_official_is_scoped_to_hosted_account_even_after_profile_switch(keys):
    from uuid import uuid4

    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        alice, _ = login(client, keys[0])
        today = client.get(alice + "/api/support/daily", params={"player_id": "main"}).json()["edition"]
        body = {"request_id": str(uuid4()), "mode_id": today["mode_id"], "difficulty": "standard",
                "player_id": "main", "variant": "daily_challenge", "challenge_id": today["challenge_id"]}
        first = client.post(alice + "/api/modes/start", json=body).json()
        assert first["daily_kind"] == "official"
        switched = client.get(alice + "/api/support/daily", params={"player_id": "other"}).json()
        assert not switched["official_available"] and switched["official_attempt"]["run_id"] == first["run_id"]
        practice = client.post(alice + "/api/modes/start", json={
            **body, "request_id": str(uuid4()), "player_id": "other", "replace_run_id": first["run_id"],
        }).json()
        assert practice["daily_kind"] == "practice"
        bob, _ = login(client, keys[1])
        separate = client.get(bob + "/api/support/daily", params={"player_id": "main"}).json()
        assert separate["official_available"] and not separate["history"]
        assert client.post(bob + "/api/modes/start", json=body).json()["daily_kind"] == "official"


def test_time_attack_finished_run_rejects_replays_and_other_accounts(keys):
    """M09: a finished time attack accepts no new decision and never answers another account."""
    from uuid import uuid4

    with TestClient(create_hosted(), base_url=ORIGIN, headers=HEADERS) as client:
        alice, alice_token = login(client, keys[0])
        bob, bob_token = login(client, keys[1])
        client.cookies.clear()
        client.cookies.set(COOKIE, bob_token)
        body = {"request_id": str(uuid4()), "mode_id": "time_attack", "difficulty": "standard", "player_id": "same",
                "seed": 909}
        run = client.post(bob + "/api/modes/start", json=body).json()["state"]["support"]
        ticket = run["tickets"][0]["ticket_id"]
        abandon = {"command_id": str(uuid4()), "run_id": run["run_id"], "expected_revision": run["revision"],
                   "action": "abandon_run", "payload": {"confirm": True}}
        first = client.post(bob + "/api/support/commands", json=abandon)
        assert first.is_success
        again = client.post(bob + "/api/support/commands", json=abandon)
        assert again.json()["receipt"] == first.json()["receipt"]
        late = {"command_id": str(uuid4()), "run_id": run["run_id"], "expected_revision": first.json()["receipt"]["revision"],
                "action": "triage_ticket", "payload": {"ticket_id": ticket, "category_id": "sales", "priority": "P1"}}
        refused = client.post(bob + "/api/support/commands", json=late)
        assert refused.status_code == 409 and refused.json()["detail"]["code"] == "run_finished"
        client.cookies.clear()
        client.cookies.set(COOKIE, alice_token)
        denied = client.post(alice + "/api/support/commands", json=late)
        assert denied.status_code == 409 and denied.json()["detail"]["code"] == "run_not_active"
        assert client.get(alice + "/api/session/state").json()["support"] is None
