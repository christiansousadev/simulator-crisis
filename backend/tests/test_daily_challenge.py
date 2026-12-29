"""M12 - Daily challenge acceptance (UTC clock fixed through settings in tests)."""

import sys
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.engine.support import daily as rules
from app.engine.support import daily_store
from app.main import app
from app.models.support_career import SupportCareerReceipt
from app.models.support_daily import SupportDailyAttempt

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_desk_limited_fcr, play_tick  # noqa: E402
from time_bot import strategy as time_strategy  # noqa: E402


@pytest.fixture
def day(monkeypatch):
    def set_day(value: str):
        monkeypatch.setattr(settings, "DAILY_FIXED_DATE", value)
        return rules.edition(date.fromisoformat(value))
    return set_day


@pytest.fixture
def client():
    c = TestClient(app)
    c.__enter__()
    c.post("/api/session/reset", json={"player_id": "qa-daily"}).raise_for_status()
    c.post("/api/session/pause")
    yield c
    c.__exit__(None, None, None)


def player() -> str:
    return f"daily-{uuid4().hex[:10]}"


def start(client, pid, ed, request_id=None, **extra):
    engine = app.state.engine
    body = {"request_id": request_id or str(uuid4()), "mode_id": ed["mode_id"], "difficulty": "standard", "player_id": pid,
            "variant": "daily_challenge", "challenge_id": ed["challenge_id"], "replace_run_id": engine.run_id, **extra}
    return client.post("/api/modes/start", json=body)


def finish(strategy, until=None):
    engine = app.state.engine
    while not engine.support.finished and (until is None or engine.support.tick < until):
        strategy(engine.support)
        engine._advance_support()
    return engine.support


def view(client, pid):
    return client.get("/api/support/daily", params={"player_id": pid}).json()


# ---------------------------------------------------------------- calendar


def test_the_calendar_rotates_four_missions_from_2026_01_01_with_the_date_as_seed():
    rows = [rules.edition(date(2026, 1, d)) for d in range(1, 6)]
    assert [r["mode_id"] for r in rows] == ["help_desk", "technical_investigation", "field_support", "time_attack", "help_desk"]
    assert rows[0]["seed"] == 20260101 and rows[3]["seed"] == 20260104
    assert rows[0]["challenge_id"] == "2026-01-01-queue-control-v1" and rows[0]["difficulty"] == "standard"
    assert rules.edition_from_id(rows[3]["challenge_id"]) == rows[3] and rules.edition_from_id("2026-01-04-fake-v1") is None
    late = datetime(2026, 1, 1, 23, 59, tzinfo=timezone.utc)
    assert rules.next_change(late) == datetime(2026, 1, 2, tzinfo=timezone.utc)
    # another time zone does not move the change: 21:30 in UTC-03 is already the next UTC day
    from datetime import timedelta
    brt = datetime(2026, 1, 1, 21, 30, tzinfo=timezone(timedelta(hours=-3)))
    assert rules.edition(brt.astimezone(timezone.utc).date())["date"] == "2026-01-02"


def test_the_points_example_of_the_spec():
    tickets = [{"status": "closed", "response_violated": False, "resolution_violated": False, "refusals": 0}] * 11
    tickets += [{"status": "closed", "response_violated": True, "resolution_violated": False, "refusals": 0}] * 2
    tickets += [{"status": "closed", "response_violated": False, "resolution_violated": False, "refusals": 1}]
    assert rules.score(tickets, True)["points"] == 100 * 12 + 25 * 2 + 200 - 30 == 1420
    assert rules.score(tickets[:13] + [{"status": "triaged", "response_violated": False, "resolution_violated": False,
                                         "refusals": 1}], True)["points"] == 1320


@pytest.mark.parametrize("value", ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"])
def test_each_reference_edition_can_be_won_with_its_extra_goal(value):
    from support_bot import play_field_tick, play_full, play_investigation_tick

    from app.engine.support.run import SupportRun

    ed = rules.edition(date.fromisoformat(value))
    strategy = {"help_desk": play_tick, "technical_investigation": play_investigation_tick, "field_support": play_field_tick,
                "time_attack": time_strategy()}[ed["mode_id"]]
    run = SupportRun.create(ed["mode_id"], run_id=uuid4().hex, difficulty="standard", seed=ed["seed"], player_id="qa",
                            variant="daily_challenge", challenge_id=ed["challenge_id"])
    play_full(run, strategy)
    assert rules.settle(ed, run.data["result"], run.data["tickets"])["challenge_won"] is True


# ---------------------------------------------------------------- attempts


def test_two_accounts_get_the_same_day_and_separate_histories(client, day):
    ed = day("2026-01-04")
    results = []
    for pid in (player(), player()):
        assert start(client, pid, ed).status_code == 200
        run = finish(time_strategy())
        results.append((pid, run.data["result"]["finished_tick"], [e["kind"] for e in run.data["events"]][-20:]))
    (a, tick_a, events_a), (b, tick_b, events_b) = results
    assert tick_a == tick_b and events_a == events_b
    va, vb = view(client, a), view(client, b)
    assert va["official_attempt"]["points"] == vb["official_attempt"]["points"] > 0
    assert {h["run_id"] for h in va["history"]}.isdisjoint({h["run_id"] for h in vb["history"]})
    assert va["board"] == "mine"


def test_a_double_click_opens_one_attempt_and_slots_stay_untouched(client, day):
    ed = day("2026-01-04")
    pid = player()
    body = {"request_id": str(uuid4()), "mode_id": ed["mode_id"], "difficulty": "standard", "player_id": pid,
            "variant": "daily_challenge", "challenge_id": ed["challenge_id"], "replace_run_id": app.state.engine.run_id}
    first = client.post("/api/modes/start", json=body)
    again = client.post("/api/modes/start", json=body)
    assert first.status_code == again.status_code == 200 and again.json()["replayed"] is True
    assert first.json()["daily_kind"] == "official"
    assert again.json()["daily_kind"] == first.json()["state"]["support"]["daily_kind"] == "official"
    finish(time_strategy(), until=5)
    saved = client.put("/api/saves/1", json={"player_id": pid, "name": "Daily"})
    assert saved.status_code == 409 and saved.json()["detail"]["code"] == "daily_no_slots"
    loaded = client.post("/api/saves/1/load", json={"player_id": pid})
    assert loaded.status_code in (404, 409)
    # a second start is a practice run from the beginning; the official one is closed
    practice = start(client, pid, ed)
    assert practice.json()["daily_kind"] == "practice"
    assert practice.json()["state"]["support"]["daily_kind"] == "practice"
    assert view(client, pid)["official_attempt"]["status"] == "abandoned"
    with SessionLocal() as db:
        rows = db.query(SupportDailyAttempt).filter_by(player_id=pid).all()
    assert sorted(r.kind for r in rows) == ["official", "practice"]


def test_an_attempt_started_before_midnight_counts_for_its_own_day(client, day):
    ed = day("2026-01-04")
    pid = player()
    start(client, pid, ed)
    finish(time_strategy(), until=20)
    tomorrow = day("2026-01-05")
    finish(time_strategy())
    with SessionLocal() as db:
        row = db.query(SupportDailyAttempt).filter_by(player_id=pid).one()
    assert row.challenge_id == ed["challenge_id"] and row.status == "victory"
    current = view(client, pid)
    assert current["edition"]["challenge_id"] == tomorrow["challenge_id"] and current["official_available"] is True
    stale = start(client, pid, ed)
    assert stale.status_code == 409 and stale.json()["detail"]["code"] == "challenge_not_current"


def test_a_base_win_without_the_extra_goal_is_not_a_challenge_win_and_practice_changes_nothing(client, day):
    ed = day("2026-01-01")
    pid = player()
    start(client, pid, ed)
    run = finish(play_desk_limited_fcr(3))
    assert run.data["result"]["outcome"] == "victory"
    official = view(client, pid)["official_attempt"]
    assert official["base_outcome"] == "victory" and official["extra_met"] is False and official["challenge_won"] is False
    start(client, pid, ed)
    finish(play_tick)
    after = view(client, pid)
    assert after["official_attempt"] == official and after["streak"] == 0
    assert any(h["kind"] == "practice" and h["challenge_won"] for h in after["history"])
    assert after["best"] == []  # neither a loss nor a successful practice is an official record
    with SessionLocal() as db:
        assert db.query(SupportCareerReceipt).filter_by(player_id=pid).count() == 0


def test_the_result_is_settled_once_and_never_taken_from_the_client(client, day):
    ed = day("2026-01-04")
    pid = player()
    start(client, pid, ed)
    run = finish(time_strategy())
    with SessionLocal() as db:
        again = daily_store.settle(db, run.run_id, ed, run.data["result"], run.data["tickets"])
    assert again is None
    tampered = client.post("/api/modes/start", json={"request_id": str(uuid4()), "mode_id": ed["mode_id"], "difficulty": "standard",
                                                     "player_id": pid, "variant": "daily_challenge",
                                                     "challenge_id": ed["challenge_id"], "seed": 1})
    assert tampered.status_code == 422


def test_records_compare_only_the_same_mode_and_rules_version(client, day):
    pid = player()
    for value in ("2026-01-04", "2026-01-08"):
        ed = day(value)
        start(client, pid, ed)
        finish(time_strategy())
    best = view(client, pid)["best"]
    assert len(best) == 1 and best[0]["mode_id"] == "time_attack"
    assert view(client, pid)["streak"] == 1  # 01-04 and 01-08 are not consecutive


def test_a_wrong_mode_or_a_missing_edition_is_refused(client, day):
    ed = day("2026-01-04")
    pid = player()
    wrong = start(client, pid, {**ed, "mode_id": "help_desk"})
    assert wrong.status_code == 422 and wrong.json()["detail"]["code"] == "challenge_mismatch"
    missing = client.post("/api/modes/start", json={"request_id": str(uuid4()), "mode_id": "time_attack", "difficulty": "standard",
                                                    "player_id": pid, "variant": "daily_challenge"})
    assert missing.status_code == 422


def test_replacing_a_daily_with_classic_closes_the_official_attempt(client, day):
    ed = day("2026-01-04")
    pid = player()
    start(client, pid, ed).raise_for_status()
    client.post("/api/session/reset", json={"player_id": pid}).raise_for_status()
    record = view(client, pid)
    assert record["official_attempt"]["status"] == "abandoned"
    assert not record["official_available"] and not record["best"]


def test_daily_reservation_and_replacement_commit_together(client, day, monkeypatch):
    ed = day("2026-01-04")
    previous, other = player(), player()
    original = start(client, previous, ed).json()
    reserve = daily_store.reserve

    def fail_after_reservation(db, *args):
        reserve(db, *args)
        db.flush()
        raise RuntimeError("failed to persist reservation")

    monkeypatch.setattr(daily_store, "reserve", fail_after_reservation)
    with pytest.raises(RuntimeError, match="failed to persist reservation"):
        start(client, other, ed)
    assert app.state.engine.run_id == original["run_id"]
    assert view(client, previous)["official_attempt"]["status"] == "running"
    assert view(client, other)["official_available"] is True
    from app.engine.simulator import SimulationEngine

    restored = SimulationEngine(session_id=app.state.engine.session_id)
    assert restored.run_id == original["run_id"]
    assert restored.support.public_view()["daily_kind"] == "official"


def test_official_results_ignore_the_recent_history_limit(client, day):
    from datetime import timedelta

    ed = day("2026-03-10")
    pid = player()
    today = daily_store.today()
    with SessionLocal.begin() as db:
        for delta in reversed(range(64)):
            edition = rules.edition(today - timedelta(days=delta))
            run_id = uuid4().hex
            assert daily_store.reserve(db, pid, edition, run_id) == "official"
            db.flush()
            attempt = db.get(SupportDailyAttempt, run_id)
            attempt.status = "victory"
            attempt.challenge_won = True
            attempt.points = 100 + delta
            attempt.final_tick = 42
        for _ in range(61):
            assert daily_store.reserve(db, pid, ed, uuid4().hex) == "practice"
    record = view(client, pid)
    assert len(record["history"]) == 30
    assert record["official_attempt"]["status"] == "victory"
    assert record["streak"] == 64
    assert record["best"][0]["points"] == 163
