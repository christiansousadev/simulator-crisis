"""M02 - Technical investigation and B04 correlation acceptance (reference seed 202)."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest

from app.engine.support.run import SupportError, SupportRun

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_full, play_investigation_tick  # noqa: E402

SEED = 202


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("technical_investigation", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def advance_to(run, tick):
    while run.tick < tick:
        run.advance()


def wave0(run):
    shared = [t for t in run.data["tickets"] if t["case_id"] == "inv_session_shared"]
    local = next(t for t in run.data["tickets"] if t["case_id"] == "inv_session_local")
    return shared, local


def ask_all(run, question="other_device"):
    for t in run.data["tickets"]:
        cmd(run, "triage_ticket", ticket_id=t["ticket_id"], category_id="access", priority="P2")
        cmd(run, "ask_user", ticket_id=t["ticket_id"], question_id=question)
    run.advance()


def collect(run, ticket, agent="A-02", source="metrics"):
    cmd(run, "assign_ticket", ticket_id=ticket["ticket_id"], agent_id=agent)
    cmd(run, "start_work", ticket_id=ticket["ticket_id"])
    cmd(run, "collect_evidence", ticket_id=ticket["ticket_id"], source_id=source)
    run.advance()
    return run.mode_state["obs_by_source"][f"0:{source}"]


def test_reference_seed_opens_on_session_loss_with_one_investigation():
    run = new_run()
    assert [w["scenario"] for w in run.mode_state["waves"]][0] == "session_loss"
    shared, local = wave0(run)
    assert len(shared) == 4 and local and len(run.data["tickets"]) == 5
    view = run.public_view()
    # the cause list is a menu of options; the investigation itself never carries its true cause
    assert "cause_id" not in json.dumps(view["mode_state"]["investigations"]) and "inv_session" not in json.dumps(view)
    assert run.public_view()["mode_state"]["investigations"][0]["incident_id"] == "INV-01"


def test_only_the_local_case_stops_on_another_station():
    run = new_run()
    ask_all(run)
    answers = {t["case_id"]: t["answers"][0]["answer_id"] for t in run.data["tickets"]}
    assert answers["inv_session_local"] == "works_on_other_station"
    assert answers["inv_session_shared"] == "error_follows_account"


def test_later_wave_cannot_retest_against_previous_recovery_but_same_wave_is_eligible():
    run = new_run()
    while run.tick < 30:
        play_investigation_tick(run)
        run.advance()
    assert run.mode_state["investigations"][0]["status"] == "recovered"
    current = [t for t in run.data["tickets"] if "wave:1" in t["tags"]]
    shared = next(t for t in current if run.mode.is_shared(t))
    local = next(t for t in current if not run.mode.is_shared(t))
    before = run.to_dict()
    with pytest.raises(SupportError) as refused:
        cmd(run, "link_incident", ticket_id=shared["ticket_id"], incident_id="INV-01")
    assert refused.value.code == "not_in_investigation" and run.to_dict() == before
    for ticket in (shared, local):
        cmd(run, "link_incident", ticket_id=ticket["ticket_id"], incident_id="INV-02")
    run.advance()
    assert all(t["incident_id"] == "INV-02" and t["status"] == "new" for t in (shared, local))


def test_duplicate_or_foreign_evidence_is_rejected_without_cost():
    run = new_run()
    ask_all(run)
    shared, _ = wave0(run)
    for t in shared:
        cmd(run, "link_incident", ticket_id=t["ticket_id"], incident_id="INV-01")
    obs = collect(run, shared[0])
    clue = f"CLUE-{shared[0]['ticket_id']}-other_device"
    before = json.dumps(run.to_dict(), sort_keys=True)
    for evidence in ([obs, obs], ["OBS-999", clue], [clue], [obs]):
        with pytest.raises(SupportError):
            cmd(run, "submit_hypothesis", incident_id="INV-01", cause_id="auth_config_regression", evidence_ids=evidence)
    assert json.dumps(run.to_dict(), sort_keys=True) == before
    assert run.mode_state["investigations"][0]["hypothesis"] is None


def test_wrong_hypothesis_costs_two_ticks_and_wrong_runbook_explains_the_signal():
    run = new_run()
    ask_all(run)
    shared, _ = wave0(run)
    for t in shared:
        cmd(run, "link_incident", ticket_id=t["ticket_id"], incident_id="INV-01")
    obs = collect(run, shared[0])
    clue = f"CLUE-{shared[0]['ticket_id']}-other_device"
    cmd(run, "submit_hypothesis", incident_id="INV-01", cause_id="payment_capacity", evidence_ids=[clue, obs])
    inv = run.mode_state["investigations"][0]
    assert inv["hypothesis"]["status"] == "contradicted" and inv["hypothesis"]["contradiction"] == "payment_queue_normal"
    assert run.agent_task("A-02")["kind"] == "hypothesis_review"
    with pytest.raises(SupportError) as needs:
        cmd(run, "apply_runbook", incident_id="INV-01", agent_id="A-03", runbook_id="scale_replicas")
    assert needs.value.code == "hypothesis_required"
    cmd(run, "submit_hypothesis", incident_id="INV-01", cause_id="auth_config_regression", evidence_ids=[clue, obs])
    cmd(run, "apply_runbook", incident_id="INV-01", agent_id="A-03", runbook_id="restart_service")
    advance_to(run, run.tick + 3)
    assert inv["status"] == "open" and inv["runbook_attempts"][-1]["ok"] is False
    assert any(e["kind"] == "runbook_failed" and e["data"]["signal"] == "auth_errors_persist" for e in run.data["events"])


def test_five_linked_reports_give_four_confirmations_one_reopening_and_one_recovery():
    run = new_run()
    ask_all(run)
    shared, local = wave0(run)
    for t in shared + [local]:
        cmd(run, "link_incident", ticket_id=t["ticket_id"], incident_id="INV-01")
    obs = collect(run, shared[0])
    cmd(run, "submit_hypothesis", incident_id="INV-01", cause_id="auth_config_regression",
        evidence_ids=[f"CLUE-{shared[0]['ticket_id']}-other_device", obs])
    cmd(run, "apply_runbook", incident_id="INV-01", agent_id="A-03", runbook_id="restore_previous_config")
    advance_to(run, run.tick + 3)
    inv = run.mode_state["investigations"][0]
    assert inv["status"] == "recovered"
    assert [e["kind"] for e in run.data["events"]].count("service_recovered") == 1
    run.advance()
    assert all(run.ticket(t["ticket_id"])["status"] == "closed" for t in shared)
    assert run.ticket(local["ticket_id"])["status"] == "triaged" and run.ticket(local["ticket_id"])["refusals"] == 1
    assert run.ticket(local["ticket_id"])["incident_id"] is None
    summary = run.mode.evaluate(run)["summary"]["quality"][0]
    assert (summary["precision"], summary["coverage"]) == (80.0, 100.0)


def test_report_linked_after_recovery_is_retested_without_a_new_fix():
    run = new_run()
    ask_all(run)
    shared, _ = wave0(run)
    for t in shared[:3]:
        cmd(run, "link_incident", ticket_id=t["ticket_id"], incident_id="INV-01")
    obs = collect(run, shared[0])
    cmd(run, "submit_hypothesis", incident_id="INV-01", cause_id="auth_config_regression",
        evidence_ids=[f"CLUE-{shared[0]['ticket_id']}-other_device", obs])
    cmd(run, "apply_runbook", incident_id="INV-01", agent_id="A-03", runbook_id="restore_previous_config")
    advance_to(run, run.tick + 4)
    attempts = len(run.mode_state["investigations"][0]["runbook_attempts"])
    late = shared[3]
    cmd(run, "link_incident", ticket_id=late["ticket_id"], incident_id="INV-01")
    assert run.ticket(late["ticket_id"])["status"] == "resolved"
    run.advance()
    assert run.ticket(late["ticket_id"])["status"] == "closed"
    assert len(run.mode_state["investigations"][0]["runbook_attempts"]) == attempts


def test_saved_during_collection_resumes_with_the_same_observations():
    run = new_run()
    ask_all(run)
    shared, _ = wave0(run)
    cmd(run, "link_incident", ticket_id=shared[0]["ticket_id"], incident_id="INV-01")
    cmd(run, "assign_ticket", ticket_id=shared[0]["ticket_id"], agent_id="A-02")
    cmd(run, "start_work", ticket_id=shared[0]["ticket_id"])
    cmd(run, "collect_evidence", ticket_id=shared[0]["ticket_id"], source_id="logs")
    restored = SupportRun.from_dict(run.to_dict())
    for r in (run, restored):
        r.advance()
    a, b = run.mode_state["observations"], restored.mode_state["observations"]
    assert a == b and list(a)[0] == "OBS-001"
    energy = restored.agent("A-02")["energy"]
    cmd(restored, "collect_evidence", ticket_id=shared[0]["ticket_id"], source_id="logs")  # frozen: free
    assert restored.agent_task("A-02") is None and restored.agent("A-02")["energy"] == energy
    assert len(restored.mode_state["observations"]) == 1


def test_volume_without_the_local_case_is_a_defeat():
    run = new_run("intern")

    def skip_local(r):
        hidden = [t for t in r.data["tickets"] if t["case_id"].endswith("_local")]
        for t in hidden:
            r.data["tickets"].remove(t)
        try:
            play_investigation_tick(r)
        finally:
            r.data["tickets"].extend(hidden)
            r.data["tickets"].sort(key=lambda x: x["ticket_id"])

    play_full(run, skip_local)
    result = run.data["result"]
    objectives = {o["id"]: o for o in result["objectives"]}
    assert result["outcome"] == "defeat" and objectives["causes_recovered"]["met"]
    assert not objectives["local_cases_closed"]["met"]
    assert any(i["id"] == "local_open" for i in result["insights"])


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty):
    assert play_full(new_run(difficulty), play_investigation_tick).data["result"]["outcome"] == "victory"
    slow = new_run(difficulty)
    while not slow.finished:
        if slow.tick % 6 == 0:
            play_investigation_tick(slow)
        slow.advance()
    assert slow.data["result"]["outcome"] == "defeat"


def test_waves_per_difficulty_and_context_lines():
    assert [len(new_run(d).mode_state["waves"]) for d in ("intern", "standard", "chaos")] == [2, 3, 4]
    run = new_run("chaos")
    ask_all(run)
    shared = [t for t in run.data["tickets"] if t["case_id"].endswith("_shared")][0]
    cmd(run, "assign_ticket", ticket_id=shared["ticket_id"], agent_id="A-02")
    cmd(run, "start_work", ticket_id=shared["ticket_id"])
    cmd(run, "collect_evidence", ticket_id=shared["ticket_id"], source_id="logs")
    run.advance()
    obs = next(iter(run.mode_state["observations"].values()))
    assert len(obs["lines"]) == 9 and obs["signal"]
