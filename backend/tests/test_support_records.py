"""B05/M08-M10: personal rankings use the mode's stored score and tie-breakers."""

import asyncio
import json
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.v1.support import list_modes, support_records
from app.core.database import SessionLocal
from app.engine.support.records import SCRIPTS
from app.main import app
from app.models.support_daily import SupportDailyAttempt
from app.models.support_record import SupportRunRecord


@pytest.fixture
def history():
    player = uuid4().hex
    order = 0

    def add(mode, key, *, seed=909, outcome="victory", version="1.0.0", script=None, difficulty="standard",
            owner=player, variant="standalone", closed=8):
        nonlocal order
        order += 1
        total = key[1] if mode == "survival" else key[0]
        result = {"summary": {"script_version": script or SCRIPTS[mode], "ranking_key": key,
                              "score": {"total": total}}}
        run_id = uuid4().hex
        with SessionLocal.begin() as db:
            db.add(SupportRunRecord(
                id=run_id, player_id=owner, mode_id=mode, difficulty=difficulty, rules_version=version, seed=seed,
                outcome=outcome, finished_tick=48, variant=variant, closed=closed, result_json=json.dumps(result),
                recorded_at=datetime(2026, 1, 1) + timedelta(seconds=order),
                score=None,  # pre-existing rows have no indexed score
            ))
            if variant == "daily_challenge":
                db.add(SupportDailyAttempt(
                    run_id=run_id, player_id=owner, mode_id=mode, challenge_id="daily_20260104",
                    edition_date="2026-01-04", rules_version="v1", kind="official",
                    status="defeat", extra_met=False, points=400,
                ))
        return run_id

    def read(mode, limit=30):
        modes = asyncio.run(list_modes(player))["modes"]
        best = next(m["best"] for m in modes if m["mode_id"] == mode)
        rows = asyncio.run(support_records(player, mode, limit))
        return best.get("standard"), {r["run_id"]: r for r in rows}

    return add, read


def test_time_attack_records_separate_seeds_versions_difficulty_profiles_and_daily_attempts(history):
    add, read = history
    mode = "time_attack"
    add(mode, [900, 12, 0, -36], seed=123)
    winner = add(mode, [580, 8, 0, -42])
    slower = add(mode, [580, 8, 0, -43], closed=12)
    add(mode, [800, 12, 0, -32], owner=uuid4().hex)
    add(mode, [800, 12, 0, -32], version="0.9.0")
    add(mode, [800, 12, 0, -32], script="ta-0")
    add(mode, [800, 12, 0, -32], difficulty="intern")
    daily = add(mode, [800, 12, 0, -32], variant="daily_challenge")
    lost = add(mode, [800, 12, 0, -32], outcome="defeat")
    best, rows = read(mode)
    assert len(rows) == 8
    assert best["run_id"] == winner and best["score"] == 580 and best["seed"] == 909
    assert rows[winner]["position"] == 1 and rows[slower]["position"] == 2
    assert rows[winner]["score"] == 580
    assert rows[lost]["position"] is rows[daily]["position"] is None
    assert rows[daily]["daily"]["points"] == 400 and rows[daily]["daily"]["status"] == "defeat"
    assert rows[daily]["outcome"] == "victory"  # the base game is a different result


def test_crisis_matches_script_and_shares_position_for_ties_even_outside_visible_page(history):
    add, read = history
    mode = "crisis_room"
    add(mode, [550, 7, -120, -68], seed=101)
    add(mode, [550, 7, -120, -68], seed=102)
    third = add(mode, [550, 7, -121, -65])
    add(mode, [600, 8, -111, -64], outcome="defeat")
    best, rows = read(mode)
    assert sorted(r["position"] for r in rows.values() if r["position"]) == [1, 1, 3]
    assert rows[best["run_id"]]["position"] == 1
    _, page = read(mode, limit=2)
    assert len(page) == 2 and page[third]["position"] == 3


def test_survival_orders_by_shifts_then_points_then_reopenings_and_keeps_defeats_separate(history):
    add, read = history
    mode = "survival"
    fewer = add(mode, [2, 2300, 0])
    lower = add(mode, [3, 2150, 0])
    winner = add(mode, [3, 2175, -1])
    extra = add(mode, [3, 2175, -2])
    loss = add(mode, [4, 2950, -1], outcome="defeat")
    another = add(mode, [4, 2900, -1], outcome="defeat")
    stopped = add(mode, [5, 3300, 0], outcome="abandoned")
    best, rows = read(mode)
    assert [rows[run]["position"] for run in (winner, extra, lower, fewer)] == [1, 2, 3, 4]
    assert rows[loss]["position"] == 1 and rows[another]["position"] == 2
    assert rows[stopped]["position"] is None
    assert best["run_id"] == loss and best["outcome"] == "defeat" and best["score"] == 2950


def test_survival_defeat_persists_only_an_earlier_comparable_loss_and_never_compares_against_itself(history):
    add, _ = history
    player = uuid4().hex
    with TestClient(app) as client:
        def lose(seed):
            client.post("/api/modes/start", json={
                "player_id": player, "mode_id": "survival", "difficulty": "standard", "seed": seed,
                "request_id": uuid4().hex, "replace_run_id": app.state.engine.run_id,
            }).raise_for_status()
            engine = app.state.engine
            for _ in range(3 * 96):
                state = engine.support.mode_state
                if state["phase"] == "summary":
                    engine.support_command(command_id=uuid4().hex, run_id=engine.run_id,
                                           expected_revision=engine.support.revision, action="survival_continue",
                                           payload={"shift_index": state["shift"] + 1})
                engine._advance_support()
                if engine.support.finished:
                    break
            result = engine.support.data["result"]
            assert result["outcome"] == "defeat"
            return result["summary"]

        assert lose(909)["previous_best"] is None
        add("survival", [4, 2600, 0], owner=player)  # retirement, ineligible
        add("survival", [3, 2100, -1], owner=player, outcome="defeat", seed=1010)
        add("survival", [2, 1520, -1], owner=player, outcome="defeat", version="0.9.0")
        add("survival", [2, 1490, -2], owner=player, outcome="defeat")
        add("survival", [1, 1500, -1], owner=player, outcome="defeat")
        summary = lose(909)
        assert summary["previous_best"] == {"shifts_complete": 2, "total": 1490, "reopenings": 2}
        add("survival", [4, 3000, 0], owner=player, outcome="defeat")
        app.state.engine._record_support_result()
        row = next(r for r in asyncio.run(support_records(player, "survival", 30))
                   if r["run_id"] == app.state.engine.run_id)
        assert row["score"] == summary["score"]["total"]
        assert row["result"]["summary"]["previous_best"] == summary["previous_best"]
        assert summary["previous_best"]["total"] == 1490
