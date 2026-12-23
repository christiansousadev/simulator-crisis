"""M01 - Help desk acceptance (audits/reports/implementacoes/M01/README.md), reference seed 101."""

import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.modes.base import arrival_ticks
from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_full, play_tick  # noqa: E402

SEED = 101


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("help_desk", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def advance_to(run, tick):
    while run.tick < tick:
        run.advance()


def p1_ticket(run):
    return next(t for t in run.data["tickets"] if t["priority_effective"] == "P1")


def test_arrival_plan_formula():
    assert arrival_ticks(14) == [0, 0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72]
    assert 36 in arrival_ticks(10) and 36 in arrival_ticks(18)


def test_manual_group_targets_only_listed_people_and_does_not_close_tickets():
    run = new_run()
    cmd(run, "open_investigation", ticket_id="T-001")
    group = run.ticket("T-001")["incident_id"]
    cmd(run, "link_incident", incident_id=group, ticket_id="T-002")
    cmd(run, "publish_group", incident_id=group, ticket_ids=["T-002"], template_id="investigating")
    run.advance()
    assert run.ticket("T-001")["first_response_tick"] is None
    assert run.ticket("T-002")["first_response_tick"] == 0
    cmd(run, "publish_group", incident_id=group, ticket_ids=["T-002", "T-001"], template_id="acknowledge")
    assert run.ticket("T-001")["first_response_tick"] == 1
    assert run.ticket("T-002")["first_response_tick"] == 0
    assert all(ticket["status"] == "new" for ticket in run.data["tickets"])
    cmd(run, "unlink_incident", ticket_id="T-002")
    before = run.public_view()
    for ids in [["T-001", "T-002"], ["T-001", "T-001"]]:
        with pytest.raises(SupportError):
            cmd(run, "publish_group", incident_id=group, ticket_ids=ids, template_id="investigating")
        assert run.public_view() == before
    assert max(arrival_ticks(18)) == 72


def test_standard_queue_has_fourteen_ids_one_p1_at_36_and_nothing_after_72():
    run = new_run()
    assert [t["report_id"] for t in run.data["tickets"]] == ["printer_stopped", "cannot_sell"]
    assert {t["priority_effective"] for t in run.data["tickets"]} == {"P4", "P2"}
    advance_to(run, 72)
    ids = [t["ticket_id"] for t in run.data["tickets"]]
    assert len(ids) == len(set(ids)) == 14 and not run.data["arrivals"]
    p1 = [t for t in run.data["tickets"] if t["priority_effective"] == "P1"]
    assert len(p1) == 1 and p1[0]["created_tick"] == 36
    advance_to(run, 90)
    assert len(run.data["tickets"]) == 14


def test_chaos_adds_a_second_p1_on_the_penultimate_arrival():
    run = new_run("chaos")
    advance_to(run, 72)
    p1 = sorted(t["created_tick"] for t in run.data["tickets"] if t["priority_effective"] == "P1")
    assert p1 == [36, arrival_ticks(18)[-2]] and len(run.data["tickets"]) == 18


def _work_p1(run, priority="P1", confirm_delay=0):
    advance_to(run, 37)
    p1 = p1_ticket(run)
    tid = p1["ticket_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="sales", priority=priority)
    cmd(run, "ask_user", ticket_id=tid, question_id="scope")
    advance_to(run, 38 + confirm_delay)
    n3 = next(a for a in run.data["agents"] if a["tier"] == "N3")
    cmd(run, "assign_ticket", ticket_id=tid, agent_id=n3["agent_id"])
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "apply_solution", ticket_id=tid, solution_id="sales_continuity")
    return tid


def test_p1_answered_at_37_and_confirmed_at_42_meets_both_deadlines():
    run = new_run()
    tid = _work_p1(run)
    advance_to(run, 42)
    t = run.ticket(tid)
    assert t["first_response_tick"] == 37 and t["closed_tick"] == 42 and t["status"] == "closed"
    assert not t["response_violated"] and not t["resolution_violated"] and t["csat"] == 100


def test_downgrading_the_p1_keeps_the_original_deadline_and_counts_the_delay_once():
    run = new_run()
    tid = _work_p1(run, priority="P4", confirm_delay=1)
    advance_to(run, 43)
    t = run.ticket(tid)
    assert t["closed_tick"] == 43 and t["resolution_due_tick"] == 42 and t["resolution_violated"]
    assert [h["kind"] for h in t["history"]].count("resolution_breached") == 1
    m = run.metrics()
    assert m["sla"]["denominator"] == m["closed"] + m["backlog"]["overdue"] and t["csat"] == 75


def test_busy_agent_and_repeated_command():
    run = new_run()
    cmd(run, "triage_ticket", ticket_id="T-001", category_id="printing", priority="P4")
    cmd(run, "triage_ticket", ticket_id="T-002", category_id="sales", priority="P2")
    command_id = str(uuid4())
    payload = {"ticket_id": "T-001", "agent_id": "A-01"}
    first = run.command(command_id=command_id, run_id=run.run_id, expected_revision=run.revision,
                        action="assign_ticket", payload=payload)
    with pytest.raises(SupportError) as busy:
        cmd(run, "assign_ticket", ticket_id="T-002", agent_id="A-01")
    assert busy.value.code == "agent_unavailable"
    again = run.command(command_id=command_id, run_id=run.run_id, expected_revision=first["revision"] - 1,
                        action="assign_ticket", payload=payload)
    assert again == first and run.ticket("T-001")["agent_id"] == "A-01" and run.ticket("T-002")["status"] == "triaged"


def test_refusal_reopens_once_and_a_restored_line_does_not_duplicate():
    run = new_run()
    cmd(run, "triage_ticket", ticket_id="T-001", category_id="printing", priority="P4")
    cmd(run, "assign_ticket", ticket_id="T-001", agent_id="A-01")
    cmd(run, "start_work", ticket_id="T-001")
    cmd(run, "apply_solution", ticket_id="T-001", solution_id="replace_toner")  # plausible, wrong
    checkpoint = run.to_dict()
    advance_to(run, 3)
    t = run.ticket("T-001")
    assert t["status"] == "triaged" and t["refusals"] == 1 and t["resolution_due_tick"] == 48
    assert t["history"][-1]["kind"] == "refused"
    replay = SupportRun.from_dict(checkpoint)
    advance_to(replay, 3)
    assert replay.ticket("T-001")["refusals"] == 1
    # the person was released and the ticket can be worked again
    assert replay.agent("A-01")["ticket_id"] is None


def test_eleven_closed_but_pending_p1_is_a_defeat():
    run = new_run()

    def skip_p1(r):
        hidden = [t for t in r.data["tickets"] if t["priority_effective"] == "P1"]
        for t in hidden:
            r.data["tickets"].remove(t)
        try:
            play_tick(r)
        finally:
            r.data["tickets"].extend(hidden)
            r.data["tickets"].sort(key=lambda x: x["ticket_id"])

    play_full(run, skip_p1)
    result = run.data["result"]
    objectives = {o["id"]: o for o in result["objectives"]}
    assert result["outcome"] == "defeat" and objectives["closed"]["value"] >= 11
    assert not objectives["no_open_p1"]["met"] and objectives["no_open_p1"]["tickets"]
    assert any(i["id"] == "p1_open" for i in result["insights"])


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty):
    won = play_full(new_run(difficulty)).data["result"]
    assert won["outcome"] == "victory"

    def careless(r):
        # never asks, guesses the first solution of the category, answers nobody
        for t in r.data["tickets"]:
            if t["status"] == "new":
                cat = {"printer_stopped": "printing", "cannot_sell": "sales", "forgot_password": "access",
                       "computer_frozen": "workstation", "erp_denied": "erp", "finance_offline": "network",
                       "stores_down": "sales", "network_down": "network"}[t["report_id"]]
                cmd(r, "triage_ticket", ticket_id=t["ticket_id"], category_id=cat, priority="P3")

    lost = play_full(new_run(difficulty), careless).data["result"]
    assert lost["outcome"] == "defeat"


def test_slower_coordination_loses_chaos_but_not_intern():
    """Difficulty is perceptible: reacting only every 4 ticks (20 virtual minutes)."""
    outcomes = {}
    for difficulty in ("intern", "chaos"):
        run = new_run(difficulty)
        while not run.finished:
            if run.tick % 4 == 0:
                play_tick(run)
            run.advance()
        outcomes[difficulty] = run.data["result"]["outcome"]
    assert outcomes == {"intern": "victory", "chaos": "defeat"}


def test_equality_counts_as_success(monkeypatch):
    run = new_run()
    fake = run.metrics()
    fake.update(closed=11, sla={"value": 80.0, "numerator": 4, "denominator": 5},
                csat={"value": 75.0, "numerator": 300, "denominator": 4})
    monkeypatch.setattr(run, "metrics", lambda: fake)
    for t in run.data["tickets"]:
        t["priority_effective"] = "P4"
    assert all(o["met"] for o in run.mode.objectives(run))
    fake["sla"] = {"value": None, "numerator": 0, "denominator": 0}
    assert not next(o for o in run.mode.objectives(run) if o["id"] == "sla")["met"]


def test_intern_hints_and_chaos_hidden_reach():
    intern = new_run("intern")
    hints = intern.public_view()["tickets"][1]["hints"]
    assert hints == {"useful_question": "scope", "explain_priority": "P2", "category": "sales"}
    assert new_run("standard").public_view()["tickets"][1]["hints"] == {}
    chaos = new_run("chaos")
    assert chaos.public_view()["tickets"][1]["impact"] is None
    cmd(chaos, "ask_user", ticket_id="T-002", question_id="scope")
    chaos.advance()
    assert chaos.public_view()["tickets"][1]["impact"] == "P2"


def test_last_tick_confirmations_count_before_the_result():
    run = new_run()
    advance_to(run, 72)
    last = run.data["tickets"][-1]
    cmd(run, "triage_ticket", ticket_id=last["ticket_id"], category_id="printing", priority="P4")
    advance_to(run, 93)
    cmd(run, "assign_ticket", ticket_id=last["ticket_id"], agent_id="A-01")
    cmd(run, "start_work", ticket_id=last["ticket_id"])
    solution = "redirect_print_queue" if last["report_id"] == "printer_stopped" else None
    if solution is None:
        pytest.skip("reference seed changed the last arrival")
    cmd(run, "apply_solution", ticket_id=last["ticket_id"], solution_id=solution)
    advance_to(run, 96)
    assert run.ticket(last["ticket_id"])["closed_tick"] == 96 and run.finished


def test_classic_session_has_no_support_queue():
    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-classic", "difficulty": "intern"}).raise_for_status()
        client.post("/api/session/pause")
        state = client.get("/api/session/state").json()
        assert state["support"] is None and state["game_mode"] == "classic" and state["budget"] == 320000
        assert client.post("/api/support/commands", json={
            "command_id": str(uuid4()), "run_id": "0" * 32, "expected_revision": 1, "action": "publish_update",
            "payload": {"ticket_id": "T-001", "template_id": "acknowledge"}}).json()["detail"]["code"] == "run_not_active"
