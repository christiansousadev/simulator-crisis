"""B01 (engine, API, persistence), B02 (tickets and indicators) and B03 (staff rules) contracts."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.engine.support import metrics
from app.engine.support.run import SupportError, SupportRun
from app.main import app
from app.models import SaveSlot
from app.models.support_record import SupportCommandReceipt, SupportRunRecord

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_full, send  # noqa: E402


def new_run(difficulty="standard", seed=101) -> SupportRun:
    return SupportRun.create("help_desk", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, expected=None, command_id=None, **payload):
    return run.command(command_id=command_id or str(uuid4()), run_id=run.run_id,
                       expected_revision=run.revision if expected is None else expected, action=action, payload=payload)


def start_body(**extra):
    body = {"request_id": str(uuid4()), "mode_id": "help_desk", "difficulty": "standard", "player_id": "qa-local",
            "seed": 101}
    body.update(extra)
    return body


# ---------------------------------------------------------------- B02 formulas

def _ticket(tid, priority, created=0, response=None, closed=None, status="triaged", csat=None):
    from app.engine.support.constants import PRIORITY_DEADLINES

    r, c = PRIORITY_DEADLINES[priority]
    return {"ticket_id": tid, "priority_effective": priority, "created_tick": created, "response_due_tick": created + r,
            "resolution_due_tick": created + c, "first_response_tick": response, "closed_tick": closed,
            "status": status, "csat": csat, "work_ticks": 0, "refusals": 0, "escalations": [], "attempts": 1,
            "confirmations": 1 if closed is not None else 0}


def test_b02_reference_example_and_denominator():
    a = _ticket("A", "P1", response=1, closed=6, status="closed")
    b = _ticket("B", "P2", response=3, closed=11, status="closed")
    a["csat"], b["csat"] = metrics.csat_score(a), metrics.csat_score(b)
    assert (a["csat"], b["csat"]) == (100, 85)
    c = _ticket("C", "P2", response=2)
    d = _ticket("D", "P4", response=4, status="waiting_external")
    m = metrics.compute_metrics([a, b, c, d], 14)
    assert (m["sla"]["numerator"], m["sla"]["denominator"]) == (1, 3)
    assert m["csat"]["value"] == 92.5 and m["tme_minutes"]["value"] == 12.5
    assert m["backlog"]["open"] == 2 and m["backlog"]["overdue"] == 1
    c.update(status="closed", closed_tick=15, csat=metrics.csat_score({**c, "closed_tick": 15}))
    m2 = metrics.compute_metrics([a, b, c, d], 15)
    assert (m2["sla"]["numerator"], m2["sla"]["denominator"]) == (1, 3)
    empty = metrics.compute_metrics([], 0)
    assert empty["sla"]["value"] is None and not metrics.meets_minimum(empty["sla"], 0)


def test_deadline_is_inclusive_and_violation_counts_once():
    t = _ticket("X", "P3", created=10)
    assert not metrics.response_violated(t, 14) and metrics.response_violated(t, 15)
    t["first_response_tick"] = 14
    assert metrics.response_met(t)


# ---------------------------------------------------------------- B01 commands

def test_receipts_revision_and_rejections_without_cost():
    run = new_run()
    rev = run.revision
    command_id = str(uuid4())
    receipt = cmd(run, "triage_ticket", command_id=command_id, ticket_id="T-001", category_id="printing", priority="P4")
    assert receipt["revision"] == rev + 1 == run.revision
    # identical replay returns the original receipt even after the revision moved on
    cmd(run, "publish_update", ticket_id="T-001", template_id="acknowledge")
    again = run.command(command_id=command_id, run_id=run.run_id, expected_revision=rev, action="triage_ticket",
                        payload={"ticket_id": "T-001", "category_id": "printing", "priority": "P4"})
    assert again == receipt and run.revision == rev + 2
    with pytest.raises(SupportError) as conflict:
        run.command(command_id=command_id, run_id=run.run_id, expected_revision=rev, action="triage_ticket",
                    payload={"ticket_id": "T-001", "category_id": "access", "priority": "P4"})
    assert conflict.value.code == "command_conflict"
    with pytest.raises(SupportError) as stale:
        cmd(run, "ask_user", expected=rev, ticket_id="T-001", question_id="scope")
    assert stale.value.code == "stale_revision"
    before = json.dumps(run.to_dict(), sort_keys=True)
    for bad in (
        {"action": "assign_ticket", "ticket_id": "T-002", "agent_id": "A-01"},  # not triaged
        {"action": "assign_ticket", "ticket_id": "T-001", "agent_id": "A-99"},
        {"action": "start_work", "ticket_id": "T-001"},
    ):
        action = bad.pop("action")
        with pytest.raises(SupportError):
            cmd(run, action, **bad)
    assert json.dumps(run.to_dict(), sort_keys=True) == before
    with pytest.raises(SupportError) as other:
        run.command(command_id=str(uuid4()), run_id="f" * 32, expected_revision=run.revision, action="publish_update",
                    payload={"ticket_id": "T-001", "template_id": "acknowledge"})
    assert other.value.code == "run_not_active"


def test_question_reply_after_one_tick_and_restore_mid_question():
    run = new_run()
    cmd(run, "triage_ticket", ticket_id="T-002", category_id="sales", priority="P2")
    cmd(run, "ask_user", ticket_id="T-002", question_id="scope")
    t = run.ticket("T-002")
    assert t["status"] == "waiting_user" and t["first_response_tick"] == 0
    with pytest.raises(SupportError):
        cmd(run, "ask_user", ticket_id="T-002", question_id="workaround")
    saved = run.to_dict()
    run.advance()
    assert run.ticket("T-002")["answers"][0]["answer_id"] == "only_sales_station_locked"
    restored = SupportRun.from_dict(saved)
    restored.advance()
    assert json.dumps(restored.to_dict(), sort_keys=True) == json.dumps(run.to_dict(), sort_keys=True)


def test_same_seed_and_decisions_reproduce_the_game():
    a, b = play_full(new_run(seed=4242)), play_full(new_run(seed=4242))
    strip = lambda r: {k: v for k, v in r.to_dict().items() if k not in ("run_id", "receipts", "receipt_order")}  # noqa: E731
    assert json.dumps(strip(a), sort_keys=True) == json.dumps(strip(b), sort_keys=True)


def test_corrupt_or_unknown_blocks_are_rejected():
    run = new_run()
    good = run.to_dict()
    for mutate in (
        lambda d: d.update(version=99),
        lambda d: d.update(mode_id="nope"),
        lambda d: d["tickets"][0].update(case_id="nope"),
        lambda d: d["tickets"][0].update(agent_id="A-unknown"),
        lambda d: d["tickets"][0].update(status="expired"),
        lambda d: d["scheduled"].append({"kind": "confirm", "tick": 1, "seq": 1, "ticket_id": "T-999"}),
        lambda d: d.update(variant="other"),
        lambda d: d["seq"].pop("task"),
        lambda d: d["receipt_order"].append("lost"),
        lambda d: d["agents"][0].update(ticket_id="T-999"),
        lambda d: d.pop("tickets"),
    ):
        broken = json.loads(json.dumps(good))
        mutate(broken)
        with pytest.raises((ValueError, KeyError, TypeError)):
            SupportRun.from_dict(broken)


# ---------------------------------------------------------------- B03 staff

def _work(run, agent_id, ticket_id, solution, category):
    cmd(run, "triage_ticket", ticket_id=ticket_id, category_id=category, priority="P3")
    cmd(run, "assign_ticket", ticket_id=ticket_id, agent_id=agent_id)
    cmd(run, "start_work", ticket_id=ticket_id)
    cmd(run, "apply_solution", ticket_id=ticket_id, solution_id=solution)


def test_agent_productivity_counts_available_time_and_quality_only_after_confirmation():
    run = new_run()
    first = run.public_agent(run.agent("A-01"))
    assert first["productivity_per_hour"] is None and first["quality_pct"] is None
    cmd(run, "publish_update", ticket_id="T-001", template_id="acknowledge")
    _work(run, "A-01", "T-001", "redirect_print_queue", "printing")
    run.advance()
    run.advance()
    assert run.agent("A-01")["closed_count"] == 0
    cmd(run, "schedule_break", agent_id="A-01")
    run = SupportRun.from_dict(run.to_dict())
    confirmation = next(item for item in run.data["scheduled"] if item["kind"] == "confirm")
    run.advance()
    run._confirm_resolution(confirmation)  # A duplicate callback cannot award a second closure.
    while run.tick < 15:
        run.advance()
    credited = run.public_agent(run.agent("A-01"))
    assert (credited["worked_ticks"], credited["service_ticks"]) == (2, 12)
    assert (credited["closed_count"], credited["quality_count"]) == (1, 1)
    assert credited["productivity_per_hour"] == 1 and credited["quality_pct"] == 100
    idle = run.public_agent(run.agent("A-02"))
    assert idle["service_ticks"] == 15 and idle["productivity_per_hour"] == 0 and idle["quality_pct"] is None


def test_only_the_final_technician_is_credited_and_refusal_or_late_contact_excludes_quality():
    run = new_run()
    cmd(run, "publish_update", ticket_id="T-001", template_id="acknowledge")
    _work(run, "A-01", "T-001", "replace_toner", "printing")
    for _ in range(3):
        run.advance()
    assert run.ticket("T-001")["refusals"] == 1 and run.agent("A-01")["closed_count"] == 0
    _work(run, "A-02", "T-001", "redirect_print_queue", "printing")
    for _ in range(3):
        run.advance()
    final = run.public_agent(run.agent("A-02"))
    assert final["closed_count"] == 1 and final["quality_pct"] == 0
    assert run.agent("A-01")["closed_count"] == 0
    cmd(run, "publish_update", ticket_id="T-002", template_id="acknowledge")
    _work(run, "A-01", "T-002", "recover_terminal_session", "sales")
    for _ in range(4):
        run.advance()
    assert run.agent("A-01")["closed_count"] == 1 and run.agent("A-01")["quality_count"] == 0


def test_contact_hours_exclude_on_call_time_and_legacy_saves_start_at_the_resume_tick():
    run = SupportRun.create("night_shift", run_id=uuid4().hex, difficulty="standard", seed=404, player_id="qa")
    for _ in range(3):
        run.advance()
    specialist = next(a for a in run.data["agents"] if a["tier"] == "N3")
    assert specialist["service_ticks"] == 0
    cmd(run, "page_specialist", reason_id="investigation")
    while run.tick < 19:
        run.advance()
    assert specialist["service_ticks"] == 12 and specialist["shift_state"] == "on_call"
    old = run.to_dict()
    for person in old["agents"]:
        for key in ("service_ticks", "closed_count", "quality_count", "metrics_since_tick"):
            person.pop(key)
    restored = SupportRun.from_dict(old)
    agent = restored.public_agent(restored.agent("A-01"))
    assert agent["metrics_since_tick"] == 19 and agent["productivity_per_hour"] is None
    restored.advance()
    restored = SupportRun.from_dict(restored.to_dict())
    assert restored.agent("A-01")["service_ticks"] == 1
    assert restored.agent("A-01")["metrics_since_tick"] == 19
    bad = restored.to_dict()
    bad["agents"][0]["quality_count"] = 2
    with pytest.raises(ValueError, match="Invalid agent counters"):
        SupportRun.from_dict(bad)


def test_survival_archive_and_team_change_keep_the_outgoing_agents_totals():
    from survival_bot import strategy

    run = SupportRun.create("survival", run_id=uuid4().hex, difficulty="standard", seed=1010, player_id="qa")
    play = strategy()
    while run.tick < 96 and not run.finished:
        play(run)
        run.advance()
    assert run.mode_state["counters"]["archived_tickets"] > 0
    outgoing = [a for a in run.data["agents"] if a.get("team") == "day"]
    assert sum(a["closed_count"] for a in outgoing) > 0
    counters = {a["agent_id"]: (a["closed_count"], a["quality_count"], a["service_ticks"]) for a in outgoing}
    run = SupportRun.from_dict(run.to_dict())
    run.advance()
    assert run.tick == 96
    cmd(run, "survival_continue", shift_index=2)
    run.advance()
    for aid, values in counters.items():
        a = run.agent(aid)
        assert (a["closed_count"], a["quality_count"], a["service_ticks"]) == values


def test_tired_agents_take_one_more_tick_and_energy_is_per_worked_tick():
    run = new_run()
    for _ in range(8):
        run.advance()
    run.agent("A-01")["energy"], run.agent("A-02")["energy"] = 19, 20
    _work(run, "A-01", "T-001", "replace_toner", "printing")  # 2 ticks base
    _work(run, "A-02", "T-002", "reinstall_pos_app", "sales")  # 4 ticks base
    ends = {t["agent_id"]: t["end_tick"] for t in run.data["tasks"]}
    assert ends == {"A-01": 11, "A-02": 12}
    for _ in range(4):
        run.advance()
    assert run.agent("A-01")["energy"] == 16 and run.agent("A-02")["energy"] == 16


def test_three_tick_tasks_from_the_contract():
    run = new_run()
    for _ in range(8):
        run.advance()
    run.agent("A-01")["energy"], run.agent("A-02")["energy"] = 19, 20
    for agent_id in ("A-01", "A-02"):
        task = run.start_task(run.agent(agent_id), "solution_probe", run.task_duration(run.agent(agent_id), 3))
        task["count_work"] = False
    assert {t["agent_id"]: t["end_tick"] for t in run.data["tasks"]} == {"A-01": 12, "A-02": 11}
    for _ in range(4):
        run.advance()
    assert (run.agent("A-01")["energy"], run.agent("A-02")["energy"]) == (15, 17)


def test_break_recovery_survives_save_and_restore():
    run = new_run()
    for _ in range(8):
        run.advance()
    run.agent("A-01")["energy"] = 19
    cmd(run, "schedule_break", agent_id="A-01")
    run.advance()
    assert run.agent("A-01")["energy"] == 31
    restored = SupportRun.from_dict(run.to_dict())
    restored.advance()
    restored.advance()
    assert restored.agent("A-01")["energy"] == 55 and restored.agent_busy_reason(restored.agent("A-01")) is None
    assert [e["kind"] for e in restored.data["events"]].count("break_finished") == 1


def test_two_tabs_same_agent_only_one_decision():
    run = new_run()
    cmd(run, "triage_ticket", ticket_id="T-001", category_id="printing", priority="P4")
    run.agent("A-01")["energy"] = 50
    rev = run.revision
    cmd(run, "assign_ticket", expected=rev, ticket_id="T-001", agent_id="A-01")
    with pytest.raises(SupportError) as exc:
        cmd(run, "schedule_break", expected=rev, agent_id="A-01")
    assert exc.value.code == "stale_revision"
    with pytest.raises(SupportError) as busy:
        cmd(run, "schedule_break", agent_id="A-01")
    assert busy.value.code == "agent_unavailable"
    assert not [t for t in run.data["tasks"] if t["kind"] == "break"]


def test_break_keeps_coverage():
    run = SupportRun.create("help_desk", run_id=uuid4().hex, difficulty="chaos", seed=1, player_id="qa")
    for agent in run.data["agents"]:
        agent["energy"] = 50
    cmd(run, "schedule_break", agent_id="A-01")
    cmd(run, "schedule_break", agent_id="A-02")
    with pytest.raises(SupportError) as exc:
        cmd(run, "schedule_break", agent_id="A-03")
    assert exc.value.code == "coverage_required"


# ---------------------------------------------------------------- B01 API, persistence and isolation

def test_api_start_commands_saves_and_classic_isolation():
    with TestClient(app) as client:
        owner = {"player_id": "qa-local"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause").raise_for_status()
        modes = client.get("/api/modes", params=owner).json()["modes"]
        assert modes[0]["mode_id"] == "classic" and any(m["mode_id"] == "help_desk" for m in modes)
        engine = app.state.engine
        engine.current_tick = 3  # a classic run in progress
        body = start_body()
        refused = client.post("/api/modes/start", json=body)
        assert refused.status_code == 409 and refused.json()["detail"]["code"] == "active_session"
        assert app.state.engine.support is None and app.state.engine.current_tick == 3
        body["replace_run_id"] = engine.run_id
        started = client.post("/api/modes/start", json=body)
        started.raise_for_status()
        state = started.json()["state"]
        support = state["support"]
        assert state["is_running"] is False and support["tick"] == 0 and len(support["tickets"]) == 2
        assert "case_id" not in json.dumps(support) and "arrivals" not in support
        # identical replay of the start returns the same game, changed content is a conflict
        assert client.post("/api/modes/start", json=body).json()["run_id"] == support["run_id"]
        assert client.post("/api/modes/start", json={**body, "difficulty": "chaos"}).status_code == 409
        assert client.post("/api/modes/start", json=start_body(mode_id="nope")).status_code == 404
        assert client.post("/api/modes/start", json=start_body(mode_id="academy_triage")).status_code == 422
        assert client.post("/api/modes/start", json={**start_body(), "variant": "career"}).status_code == 422
        # classic-only mutations are blocked while a support game owns the session
        assert client.post("/api/tutorial/incident").status_code == 409
        assert client.post("/api/staff/hire", json={"core_competency": "auth"}).status_code == 409
        envelope = {"command_id": str(uuid4()), "run_id": support["run_id"], "expected_revision": support["revision"],
                    "action": "triage_ticket", "payload": {"ticket_id": "T-001", "category_id": "printing", "priority": "P4"}}
        ok = client.post("/api/support/commands", json=envelope)
        ok.raise_for_status()
        assert ok.json()["receipt"]["revision"] == support["revision"] + 1
        assert client.post("/api/support/commands", json=envelope).json()["receipt"] == ok.json()["receipt"]
        stale = client.post("/api/support/commands", json={**envelope, "command_id": str(uuid4())})
        assert stale.status_code == 409 and stale.json()["detail"]["code"] == "stale_revision"
        bad = {**envelope, "command_id": str(uuid4()), "expected_revision": support["revision"] + 1,
               "payload": {"ticket_id": "T-001", "category_id": "printing", "priority": "P9"}}
        assert client.post("/api/support/commands", json=bad).status_code == 422
        extra = {**bad, "payload": {"ticket_id": "T-001", "category_id": "printing", "priority": "P4", "x": 1}}
        assert client.post("/api/support/commands", json=extra).status_code == 422
        # saving needs one tick; the support block travels with the slot
        assert client.put("/api/saves/2", json={**owner, "name": "Desk"}).status_code == 409
        app.state.engine.support.advance()
        app.state.engine.current_tick = app.state.engine.support.tick
        saved = client.put("/api/saves/2", json={**owner, "name": "Desk"}).json()
        assert saved["mode_id"] == "help_desk" and saved["shift_tick"] == 1
        revision_before = app.state.engine.support.revision
        # back to classic, then restore the support slot
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause").raise_for_status()
        assert client.get("/api/session/state").json()["support"] is None
        restored = client.post("/api/saves/2/load", json=owner).json()
        assert restored["support"]["run_id"] == support["run_id"] and restored["support"]["tick"] == 1
        assert restored["support"]["revision"] > revision_before and restored["is_running"] is False
        # a broken support block keeps the slot listed but non-loadable, current game intact
        with SessionLocal.begin() as db:
            row = db.get(SaveSlot, ("qa-local", 2))
            doc = json.loads(row.payload)
            runtime = json.loads(doc["session"]["runtime_json"])
            runtime["support"]["version"] = 99
            doc["session"]["runtime_json"] = json.dumps(runtime)
            row.payload = json.dumps(doc)
        assert client.post("/api/saves/2/load", json=owner).status_code == 409
        assert client.get("/api/session/state").json()["support"]["run_id"] == support["run_id"]


def test_persistence_failure_rolls_back_queue_and_rng(monkeypatch):
    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-local"}).raise_for_status()
        client.post("/api/session/pause")
        state = client.post("/api/modes/start", json=start_body(replace_run_id=app.state.engine.run_id)).json()["state"]
        engine = app.state.engine
        before = json.dumps(engine.support.to_dict(), sort_keys=True)

        def explode(*_args, **_kwargs):
            raise RuntimeError("disk full")

        monkeypatch.setattr(type(engine), "_merge_snapshot", staticmethod(explode))
        with pytest.raises(RuntimeError):
            engine.support_command(command_id=str(uuid4()), run_id=state["support"]["run_id"],
                                   expected_revision=state["support"]["revision"], action="triage_ticket",
                                   payload={"ticket_id": "T-001", "category_id": "printing", "priority": "P4"})
        monkeypatch.undo()
        assert json.dumps(engine.support.to_dict(), sort_keys=True) == before


def test_evicted_receipts_survive_restart_and_slot_branches_never_reuse_revisions(monkeypatch):
    from app.engine.simulator import SimulationEngine

    # Exercise eviction with three decisions rather than requiring 401 calls to the API.
    monkeypatch.setattr("app.engine.support.run.RECEIPT_LIMIT", 1)
    with TestClient(app) as client:
        owner = {"player_id": "receipt-profile"}
        body = start_body(**owner, replace_run_id=app.state.engine.run_id)
        run_id = client.post("/api/modes/start", json=body).json()["run_id"]

        def decision(revision, priority):
            return {"command_id": str(uuid4()), "run_id": run_id, "expected_revision": revision,
                    "action": "triage_ticket",
                    "payload": {"ticket_id": "T-001", "category_id": "printing", "priority": priority}}

        def send_decision(payload):
            return client.post("/api/support/commands", json=payload)

        first = decision(1, "P4")
        receipt = send_decision(first).json()["receipt"]
        send_decision(decision(2, "P3")).raise_for_status()
        engine = app.state.engine
        assert first["command_id"] not in engine.support.data["receipts"]
        engine._advance_support()
        client.put("/api/saves/1", json={**owner, "name": "Before priority change"}).raise_for_status()
        app.state.engine = SimulationEngine(session_id=engine.session_id)
        assert send_decision(first).json()["receipt"] == receipt
        reused = send_decision({**decision(3, "P1"), "command_id": first["command_id"]})
        assert reused.status_code == 409 and reused.json()["detail"]["code"] == "command_conflict"
        discarded = decision(3, "P2")
        send_decision(discarded).raise_for_status()
        revisions = []
        for _ in range(2):
            client.post("/api/session/reset", json=owner).raise_for_status()
            client.post("/api/session/pause").raise_for_status()
            restored = client.post("/api/saves/1/load", json=owner).json()["support"]
            revisions.append(restored["revision"])
        assert revisions[1] > revisions[0] > 4
        assert send_decision(discarded).status_code == 409
        assert send_decision(decision(revisions[0], "P1")).status_code == 409
        assert send_decision(first).json()["receipt"] == receipt
        assert app.state.engine.support.ticket("T-001")["priority_declared"] == "P3"
        send_decision(decision(revisions[1], "P4")).raise_for_status()
        with SessionLocal() as db:
            rows = db.query(SupportCommandReceipt).filter_by(run_id=run_id).all()
            assert len([row for row in rows if row.command_id]) == 4
            assert all(row.player_id == owner["player_id"] for row in rows)


def test_shared_runbook_effort_is_counted_once_across_the_linked_tickets():
    from support_bot import play_investigation_tick

    run = SupportRun.create("technical_investigation", run_id=uuid4().hex, difficulty="standard", seed=202, player_id="qa")
    for _ in range(16):
        play_investigation_tick(run)
        run.advance()
    shared = [t for t in run.data["tickets"] if t["incident_id"] == "INV-01"]
    assert len(shared) == 4 and all(t["status"] == "closed" for t in shared)
    # One tick to collect evidence and three shared ticks, split into four 0.75-tick shares.
    assert sorted(t["work_ticks"] for t in shared) == [0.75, 0.75, 0.75, 1.75]
    assert metrics.compute_metrics(shared, run.tick)["tma_minutes"]["value"] == 5


def test_engine_restart_resumes_the_support_game_and_records_once():
    from app.engine.simulator import SimulationEngine

    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-local"}).raise_for_status()
        client.post("/api/session/pause")
        client.post("/api/modes/start", json=start_body(replace_run_id=app.state.engine.run_id)).raise_for_status()
        engine = app.state.engine
        for _ in range(5):
            engine._advance_support()
        engine._persist_snapshot()
        resumed = SimulationEngine(session_id=engine.session_id)
        assert resumed.support.to_dict() == engine.support.to_dict() and resumed.current_tick == 5
        play_full(resumed.support)
        resumed.support.data["phase"] = "running"
        resumed.support.data["result"] = None
        resumed.support.finish()
        resumed._record_support_result()
        resumed._record_support_result()
        with SessionLocal() as db:
            assert db.query(SupportRunRecord).filter_by(id=resumed.support.run_id).count() == 1
        records = client.get("/api/support/records", params={"player_id": "qa-local"}).json()
        assert records and records[0]["run_id"] == resumed.support.run_id


def test_reset_leaves_support_and_tick_rate():
    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-local"}).raise_for_status()
        client.post("/api/session/pause")
        client.post("/api/modes/start", json=start_body(replace_run_id=app.state.engine.run_id)).raise_for_status()
        assert app.state.engine.support is not None
        client.post("/api/session/reset", json={"player_id": "qa-local"}).raise_for_status()
        state = client.get("/api/session/state").json()
        assert state["support"] is None and state["game_mode"] == "classic" and len(state["services"]) == 5
        client.post("/api/session/pause")


def test_send_helper_rejects_quietly():
    run = new_run()
    assert send(run, "start_work", ticket_id="T-001") is None


def test_test_only_pause_at_survives_the_page_pausing_and_resuming():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        engine = app.state.engine
        client.post("/api/session/start?pause_at=5")
        # the page pauses and resumes the clock around its dialogs: the requested stop stays
        client.post("/api/session/pause")
        client.post("/api/session/start")
        assert engine._support_pause_at == 5
        client.post("/api/session/pause")


def test_a_rejection_naming_a_ticket_state_answers_409_with_the_state_as_a_parameter():
    from app.engine.support.run import SupportError

    exc = SupportError("ticket_busy", ticket_id="T-002", status="waiting_user")
    assert exc.status == 409 and exc.params == {"status": "waiting_user", "ticket_id": "T-002"}
    assert SupportError("invalid_evidence", status=422).status == 422


def test_a_loop_paused_while_sleeping_never_advances_the_game():
    import asyncio

    from app.main import app

    async def scenario():
        engine = app.state.engine
        engine.tick_rate_seconds = 0.05
        engine.is_running = True
        task = asyncio.create_task(engine._run_loop())
        await asyncio.sleep(0.01)
        before = engine.current_tick
        engine.is_running = False  # what starting a paused support game does
        await asyncio.sleep(0.15)
        assert engine.current_tick == before
        await asyncio.wait_for(task, 1)

    from fastapi.testclient import TestClient

    with TestClient(app):
        asyncio.run(scenario())
