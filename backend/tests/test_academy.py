"""B05 Support Academy: three short practice lessons on the validated rules."""

import sys
from pathlib import Path
from uuid import uuid4

import pytest

from app.engine.support.modes import MODE_REGISTRY
from app.engine.support.run import SupportRun

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_field_tick, play_full, play_investigation_tick, play_tick, send  # noqa: E402

LESSONS = ("academy_triage", "academy_diagnosis", "academy_visit")


def new(mode_id: str) -> SupportRun:
    return SupportRun.create(mode_id, run_id=uuid4().hex, difficulty="intern", seed=MODE_REGISTRY[mode_id].reference_seed,
                            player_id="academy")


def test_the_three_lessons_are_listed_with_one_level_and_never_feed_the_career():
    from app.engine.support import career

    for mode_id in LESSONS:
        entry = MODE_REGISTRY[mode_id].catalog_entry()
        assert entry["group"] == "academy" and list(entry["difficulties"]) == ["intern"]
        assert all(req["mode_id"] != mode_id for req in career.REQUIREMENTS.values())


def test_triage_lesson_is_won_by_a_careful_triage_and_ends_when_everything_is_closed():
    run = play_full(new("academy_triage"))
    result = run.data["result"]
    assert result["outcome"] == "victory"
    assert [o["id"] for o in result["objectives"]] == ["triage_correct", "closed", "no_refusals"]
    assert result["finished_tick"] < 36  # ended early, everything closed
    assert result["insights"][0]["id"] == "lesson_clean"


def test_a_wrong_first_triage_fails_the_lesson_even_if_corrected_later():
    run = new("academy_triage")
    run.advance()
    first = run.data["tickets"][0]  # the printer: P4
    send(run, "triage_ticket", ticket_id=first["ticket_id"], category_id="printing", priority="P1")
    send(run, "triage_ticket", ticket_id=first["ticket_id"], category_id="printing", priority="P4")
    play_full(run)
    result = run.data["result"]
    triage = result["objectives"][0]
    assert result["outcome"] == "defeat" and triage["value"] == 3 and triage["tickets"] == [first["ticket_id"]]
    assert result["insights"][0]["id"] == "triage_mismatch"


def test_diagnosis_lesson_has_five_differently_worded_reports_from_one_database_cause():
    run = new("academy_diagnosis")
    for _ in range(5):
        run.advance()
    first_round = run.data["tickets"][:5]
    assert [t["created_tick"] for t in first_round] == [0, 1, 2, 3, 4]
    assert len({t["report_id"] for t in first_round}) == 5
    assert all(run.mode.is_shared(t) for t in first_round)
    # no "same symptom" suggestion: the names differ on purpose
    assert run.mode.public_state(run)["suggestions"] == []


def test_diagnosis_lesson_second_round_swaps_payroll_for_a_local_permission_and_the_reference_wins():
    run = play_full(new("academy_diagnosis"), play_investigation_tick)
    second = [t for t in run.data["tickets"] if run.mode.wave_of(t) == 1]
    assert sum(1 for t in second if not run.mode.is_shared(t)) == 1
    assert next(t for t in second if not run.mode.is_shared(t))["report_id"] == "payroll_unavailable"
    result = run.data["result"]
    assert result["outcome"] == "victory", result["objectives"]
    assert {o["id"]: o["met"] for o in result["objectives"]}["causes_recovered"]
    assert result["summary"]["lesson"] == "diagnosis"
    assert "sla" not in {o["id"] for o in result["objectives"]}
    assert result["insights"][-1]["id"] == "lesson_clean"
    assert run.data["end_tick"] == 72


def test_grouping_the_payroll_look_alike_is_refused_and_named_in_the_review():
    run = new("academy_diagnosis")

    def careless(r):
        # links every report of the second round, including the local permission
        for t in r.data["tickets"]:
            if r.mode.wave_of(t) == 1 and t["status"] == "new" and not t.get("incident_id"):
                wave = next(w for w in r.mode_state["waves"] if w["index"] == 1)
                send(r, "triage_ticket", ticket_id=t["ticket_id"], category_id="erp", priority="P2")
                send(r, "link_incident", ticket_id=t["ticket_id"], incident_id=wave["incident_id"])
        play_investigation_tick(r)

    play_full(run, careless)
    result = run.data["result"]
    local = next(t for t in run.data["tickets"] if t["case_id"] == "academy_payroll_permission")
    assert local["refusals"] >= 1
    assert any(i["id"] == "lesson_lookalike" and local["ticket_id"] in i["tickets"] for i in result["insights"])


def test_visit_lesson_counts_visits_solved_on_the_first_trip():
    run = play_full(new("academy_visit"), play_field_tick)
    result = run.data["result"]
    assert result["outcome"] == "victory", result["objectives"]
    assert {o["id"]: o["value"] for o in result["objectives"]} == {"first_visit": 2, "closed": 2}
    assert result["finished_tick"] < 36


@pytest.mark.parametrize("mode_id", LESSONS)
def test_lessons_restore_from_a_snapshot(mode_id):
    run = new(mode_id)
    for _ in range(3):
        if mode_id == "academy_triage":
            play_tick(run)
        run.advance()
    again = SupportRun.from_dict(run.to_dict())
    assert again.tick == run.tick and again.data["tickets"] == run.data["tickets"]
    again.advance()
    assert again.tick == run.tick + 1
