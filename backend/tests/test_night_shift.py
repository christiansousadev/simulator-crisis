"""M04 - Night shift acceptance (reference seed 404)."""

import json
import sys
from functools import partial
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.engine.support.constants import clock_minute
from app.engine.support.run import SupportError, SupportRun
from app.main import app

sys.path.insert(0, str(Path(__file__).parent))
from night_bot import handoff_entries, play_night_tick  # noqa: E402
from support_bot import play_full  # noqa: E402

SEED = 404


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("night_shift", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def play_until(run, tick, strategy=play_night_tick):
    while run.tick < tick and not run.finished:
        strategy(run)
        run.advance()


def agent(run, tier):
    return next(a for a in run.data["agents"] if a["tier"] == tier)


def code(exc_info):
    return exc_info.value.code


# ---------------------------------------------------------------- opening and clock


def test_opens_paused_at_22h_with_the_inherited_answered_ticket():
    run = new_run()
    assert run.tick == 0 and clock_minute(0, run.data["start_minute"]) == 22 * 60
    (inherited,) = run.data["tickets"]
    assert inherited["case_id"] == "erp_profile" and inherited["status"] == "triaged"
    assert inherited["created_tick"] == -6 and inherited["first_response_tick"] is not None
    assert inherited["resolution_due_tick"] == 18  # 24 ticks of a P3 minus six already used
    assert any(h["kind"] == "inherited" and h["age_ticks"] == 6 for h in inherited["history"])
    n3 = agent(run, "N3")
    assert n3["shift_state"] == "on_call" and n3["energy"] == 80 and agent(run, "N1")["energy"] == 40
    view = run.public_view()
    assert view["mode_state"]["day"] == 1 and view["mode_state"]["specialist"]["pages_left"] == 3


def test_inherited_ticket_saved_at_10_keeps_eight_ticks_and_its_answer():
    run = new_run()
    play_until(run, 10, strategy=lambda r: None)
    restored = SupportRun.from_dict(json.loads(json.dumps(run.to_dict())))
    ticket = restored.data["tickets"][0]
    assert ticket["resolution_due_tick"] - restored.tick == 8
    assert ticket["first_response_tick"] == -5 and not ticket["response_violated"]
    assert sum(1 for h in ticket["history"] if h["kind"] == "inherited") == 1  # age applied once


def test_date_changes_once_at_midnight_and_the_wave_arrives_once():
    run = new_run()
    play_until(run, 23, strategy=lambda r: None)
    assert clock_minute(run.tick, run.data["start_minute"]) == 23 * 60 + 55
    run.advance()
    view = run.public_view()
    assert view["clock_minute"] == 0 and view["mode_state"]["day"] == 2
    assert sum(1 for t in run.data["tickets"] if "wave:0" in t["tags"]) == 5
    for _ in range(4):
        run.advance()
    assert sum(1 for t in run.data["tickets"] if "wave:0" in t["tags"]) == 5
    assert sum(1 for e in run.data["events"] if e["kind"] == "date_changed") == 1


def test_same_seed_and_decisions_give_the_same_report():
    a, b = new_run("chaos"), new_run("chaos")
    play_full(a, play_night_tick)
    for decision in a.data["decisions"]:
        while b.tick < decision["tick"]:
            b.advance()
        cmd(b, decision["action"], **decision["payload"])
    while not b.finished:
        b.advance()
    assert a.data["result"] == b.data["result"]


# ---------------------------------------------------------------- team: breaks and on-call


def test_on_call_specialist_remains_an_escalation_option():
    run = new_run()
    assert agent(run, "N3")["shift_state"] == "on_call"
    ticket = run.data["tickets"][0]
    assert "escalate_ticket" in run.allowed_actions_for(ticket)
    cmd(run, "escalate_ticket", ticket_id=ticket["ticket_id"], target_tier="N3", reason_id="needs_tier")
    assert ticket["min_tier"] == "N3"


def test_last_on_site_technician_cannot_go_on_break():
    run = new_run()
    n1, n2 = agent(run, "N1"), agent(run, "N2")
    run.data["tickets"][0]["status"] = "closed"  # keep both free for the test
    cmd(run, "schedule_break", agent_id=n1["agent_id"])
    energy = n2["energy"]
    with pytest.raises(SupportError) as refused:
        cmd(run, "schedule_break", agent_id=n2["agent_id"])
    assert code(refused) == "coverage_required" and n2["energy"] == energy
    assert run.agent_task(n2["agent_id"]) is None
    with pytest.raises(SupportError) as remote:
        cmd(run, "schedule_break", agent_id=agent(run, "N3")["agent_id"])
    assert code(remote) in ("agent_unavailable", "remote_no_break")


def test_break_from_19_energy_ends_at_55_without_the_tired_extra_tick():
    run = new_run()
    n2 = agent(run, "N2")
    n2["energy"] = 19
    cmd(run, "schedule_break", agent_id=n2["agent_id"])
    for _ in range(3):
        run.advance()
    assert n2["energy"] == 55 and run.agent_task(n2["agent_id"]) is None
    assert run.task_duration(n2, 4) == 4


def test_chaos_page_at_62_arrives_at_65_and_the_p1_closes_at_70():
    run = new_run("chaos")
    play_until(run, 62, strategy=partial(play_night_tick, page_at_warning=False))
    spec = run.mode_state["specialist"]
    assert run.mode_state["warning"] == {"tick": 62, "kind": "sales_instability"}
    before = spec["pages_left"]
    cmd(run, "page_specialist", reason_id="preventive_warning")
    assert spec["pages_left"] == before - 1 and spec["arrival_tick"] == 65
    with pytest.raises(SupportError) as again:
        cmd(run, "page_specialist", reason_id="preventive_warning")
    assert code(again) == "specialist_already_paged" and spec["pages_left"] == before - 1
    play_until(run, 65, strategy=lambda r: None)
    assert agent(run, "N3")["shift_state"] == "on_shift" and spec["coverage_end"] == 77
    play_until(run, 66, strategy=lambda r: None)
    p1 = next(t for t in run.data["tickets"] if t["case_id"] == "sales_outage")
    tid, n3 = p1["ticket_id"], agent(run, "N3")["agent_id"]
    cmd(run, "triage_ticket", ticket_id=tid, category_id="sales", priority="P1")
    cmd(run, "publish_update", ticket_id=tid, template_id="acknowledge")
    cmd(run, "assign_ticket", ticket_id=tid, agent_id=n3)
    cmd(run, "start_work", ticket_id=tid)
    cmd(run, "apply_solution", ticket_id=tid, solution_id="sales_continuity")
    play_until(run, 70, strategy=lambda r: None)
    assert p1["status"] == "closed" and p1["closed_tick"] == 70 and not p1["resolution_violated"]
    assert spec["pages_left"] == before - 1


def test_late_page_in_chaos_misses_the_p1_and_explains_the_wait():
    run = new_run("chaos")
    play_full(run, partial(play_night_tick, page_at_warning=False))
    result = run.data["result"]
    assert result["outcome"] == "defeat"
    assert next(o for o in result["objectives"] if o["id"] == "critical_on_time")["met"] is False
    assert result["insights"][0]["id"] == "specialist_wait"


def test_coverage_window_and_quota():
    run = new_run("chaos")  # two pages, wait three
    cmd(run, "page_specialist", reason_id="investigation")
    spec = run.mode_state["specialist"]
    play_until(run, 3, strategy=lambda r: None)
    assert spec["status"] == "covering" and spec["coverage_end"] == 15
    play_until(run, 15, strategy=lambda r: None)
    assert spec["status"] == "on_call" and agent(run, "N3")["shift_state"] == "on_call"
    cmd(run, "page_specialist", reason_id="investigation")
    play_until(run, 18, strategy=lambda r: None)
    play_until(run, 30, strategy=lambda r: None)
    with pytest.raises(SupportError) as none_left:
        cmd(run, "page_specialist", reason_id="critical_incident")
    assert code(none_left) == "no_pages_left"


def test_coverage_ends_only_after_the_task_in_progress():
    run = new_run()
    cmd(run, "page_specialist", reason_id="investigation")
    play_until(run, 2, strategy=lambda r: None)
    n3 = agent(run, "N3")
    inherited = run.data["tickets"][0]
    cmd(run, "assign_ticket", ticket_id=inherited["ticket_id"], agent_id=n3["agent_id"])
    play_until(run, 12, strategy=lambda r: None)
    cmd(run, "start_work", ticket_id=inherited["ticket_id"])
    cmd(run, "apply_solution", ticket_id=inherited["ticket_id"], solution_id="sync_erp_profile")  # 4 ticks -> 16
    play_until(run, 14, strategy=lambda r: None)
    assert run.mode_state["specialist"]["status"] == "covering"  # expired at 14 but still working
    play_until(run, 16, strategy=lambda r: None)
    assert run.mode_state["specialist"]["status"] == "on_call" and inherited["status"] in ("resolved", "closed")


def test_rack_visit_keeps_someone_at_the_desk():
    run = new_run()
    play_until(run, 48, strategy=lambda r: None)
    rack = next(t for t in run.data["tickets"] if "night:field" in t["tags"])
    n1, n2 = agent(run, "N1"), agent(run, "N2")
    cmd(run, "triage_ticket", ticket_id=rack["ticket_id"], category_id="network", priority="P2")
    cmd(run, "schedule_break", agent_id=n1["agent_id"])
    cmd(run, "assign_ticket", ticket_id=rack["ticket_id"], agent_id=n2["agent_id"])
    with pytest.raises(SupportError) as alone:
        cmd(run, "dispatch_visit", ticket_id=rack["ticket_id"], agent_id=n2["agent_id"], part_id="network_cable")
    assert code(alone) == "coverage_required" and run.mode_state["stock"]["network_cable"]["free"] == 1
    play_until(run, 51, strategy=lambda r: None)
    cmd(run, "dispatch_visit", ticket_id=rack["ticket_id"], agent_id=n2["agent_id"], part_id="network_cable")
    with pytest.raises(SupportError) as desk:
        cmd(run, "schedule_break", agent_id=n1["agent_id"])
    assert code(desk) in ("coverage_required", "agent_rested")
    with pytest.raises(SupportError) as remote_fix:
        other = run.data["tickets"][1]
        cmd(run, "dispatch_visit", ticket_id=other["ticket_id"], agent_id=n1["agent_id"], part_id="network_cable")
    assert code(remote_fix) == "visit_not_needed"


# ---------------------------------------------------------------- hand-off


def handoff_ready(run):
    play_until(run, 84)
    return run


def test_handoff_is_refused_before_05h_and_validated_entry_by_entry():
    run = new_run()
    play_until(run, 83)
    with pytest.raises(SupportError) as early:
        cmd(run, "handoff_shift", entries=[{"ticket_id": "T-001", "next_owner_id": "D-02",
                                            "next_action_id": "continue_diagnosis", "follow_up_tick": 96}])
    assert code(early) == "handoff_not_open"
    play_until(run, 90, strategy=lambda r: None)
    vendor = next(t for t in run.data["tickets"] if "night:vendor" in t["tags"])
    tid = vendor["ticket_id"]
    base = {"ticket_id": tid, "next_owner_id": "D-01", "next_action_id": "follow_up_vendor", "follow_up_tick": 102}
    for entries, expected in (
        ([base, base], "duplicate_entry"),
        ([{**base, "ticket_id": "T-999"}], "unknown_ticket"),
        ([{**base, "next_action_id": "retest"}], "handoff_action_incompatible"),
        ([{**base, "follow_up_tick": 101}], "follow_up_before_vendor"),
        ([{**base, "follow_up_tick": 110}], "follow_up_out_of_window"),
    ):
        with pytest.raises(SupportError) as refused:
            cmd(run, "handoff_shift", entries=entries)
        assert code(refused) == expected
    assert run.mode_state["handoff"]["versions"] == []
    receipt = cmd(run, "handoff_shift", entries=[base])
    entry = run.mode_state["handoff"]["entries"][tid]
    assert entry["attached"]["priority"] == "P4" and entry["attached"]["external_eta"] == 102
    assert entry["attached"]["remaining_ticks"] == vendor["resolution_due_tick"] - 90
    assert any(e["kind"] == "handoff_saved" for e in receipt["events"])


def test_night_links_only_the_investigation_wave_and_preserves_the_vendor_handoff():
    run = new_run()
    play_until(run, 24)
    incident = run.mode_state["investigations"][0]["incident_id"]
    linked = next(t for t in run.data["tickets"] if run.mode.is_wave(t))
    assert "link_incident" in run.allowed_actions_for(linked)
    cmd(run, "link_incident", ticket_id=linked["ticket_id"], incident_id=incident)
    assert linked["incident_id"] == incident
    cmd(run, "unlink_incident", ticket_id=linked["ticket_id"])
    play_until(run, 90)
    vendor = next(t for t in run.data["tickets"] if run.mode.is_vendor(t))
    assert "link_incident" not in run.allowed_actions_for(vendor)
    with pytest.raises(SupportError) as refused:
        cmd(run, "link_incident", ticket_id=vendor["ticket_id"], incident_id=incident)
    assert refused.value.code == "not_in_investigation"
    run.advance()
    assert vendor["status"] == "waiting_external" and vendor["refusals"] == 0
    assert run.mode.handoff_status(run)["missing"] == [vendor["ticket_id"]]


def test_complete_report_at_89_becomes_incomplete_when_the_vendor_item_arrives():
    run = new_run()
    play_until(run, 89)
    status = run.mode.handoff_status(run)
    assert status["complete"]  # every pending item covered (or nothing pending yet)
    run.advance()  # tick 90: the vendor item
    status = run.mode.handoff_status(run)
    vendor = next(t for t in run.data["tickets"] if "night:vendor" in t["tags"])
    assert not status["complete"] and status["missing"] == [vendor["ticket_id"]]
    cmd(run, "handoff_shift", entries=[{"ticket_id": vendor["ticket_id"], "next_owner_id": "D-01",
                                        "next_action_id": "follow_up_vendor", "follow_up_tick": 102}])
    assert run.mode.handoff_status(run)["complete"]


def test_reopening_or_new_owner_requires_reviewing_the_entry():
    run = new_run()
    play_until(run, 84, strategy=partial(play_night_tick, handoff=False))
    run.data["tickets"].append(dict(run.data["tickets"][1], ticket_id="T-900", status="triaged", tags=["night:desk"],
                                    history=[], refusals=0, last_agent_id=None, agent_id=None))
    cmd(run, "handoff_shift", entries=handoff_entries(run))
    assert run.mode.handoff_status(run)["complete"]
    run.ticket("T-900")["refusals"] += 1
    assert run.mode.handoff_status(run)["stale"] == ["T-900"]
    assert run.public_view()["mode_state"]["handoff"]["changed_since_last"] == ["T-900"]


def test_vendor_as_the_only_pending_item_wins_with_a_valid_owner_and_loses_without():
    won = new_run()
    play_full(won, play_night_tick)
    result = won.data["result"]
    pending = next(o for o in result["objectives"] if o["id"] == "pending_max")
    assert result["outcome"] == "victory" and pending["value"] == 1
    assert won.ticket(pending["tickets"][0])["status"] == "waiting_external"
    assert result["summary"]["handoff"]["complete"] and result["summary"]["handoff"]["report"][0]["follow_up_tick"] == 102
    assert result["facts"] == {"valid_handover": 1}
    lost = new_run()
    play_full(lost, partial(play_night_tick, handoff=False))
    assert lost.data["result"]["outcome"] == "defeat"
    assert lost.data["result"]["insights"][-1]["id"] == "handoff_missing"
    assert lost.data["result"]["facts"] == {"valid_handover": 0}


@pytest.mark.parametrize("difficulty,tickets", [("intern", 10), ("standard", 12), ("chaos", 14)])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty, tickets):
    win = new_run(difficulty)
    play_full(win, play_night_tick)
    assert win.data["result"]["outcome"] == "victory" and len(win.data["tickets"]) == tickets
    lose = new_run(difficulty)
    play_full(lose, partial(play_night_tick, handoff=False))
    assert lose.data["result"]["outcome"] == "defeat"


def test_projection_never_reveals_the_answers():
    run = new_run()
    play_until(run, 30)
    view = json.dumps(run.public_view())
    assert "case_id" not in view and "inv_session" not in view
    assert all("cause_id" not in inv for inv in run.public_view()["mode_state"]["investigations"])


# ---------------------------------------------------------------- API and persistence


def test_api_start_restore_mid_night_with_pending_arrival_and_break():
    with TestClient(app) as client:
        owner = {"player_id": "qa-night"}
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        engine = app.state.engine
        body = {"request_id": str(uuid4()), "mode_id": "night_shift", "difficulty": "standard", "player_id": "qa-night",
                "seed": SEED, "replace_run_id": engine.run_id}
        state = client.post("/api/modes/start", json=body).json()["state"]
        assert state["support"]["clock_minute"] == 22 * 60 and state["is_running"] is False
        support = engine.support
        play_until(support, 40)
        engine.current_tick = support.tick
        cmd(support, "page_specialist", reason_id="field_backup") if support.mode_state["specialist"]["status"] == "on_call" else None
        n1 = agent(support, "N1")
        if support.agent_busy_reason(n1) is None and n1["energy"] < 100:
            cmd(support, "schedule_break", agent_id=n1["agent_id"])
        snapshot = json.dumps(support.to_dict(), sort_keys=True)
        client.put("/api/saves/2", json={**owner, "name": "Night"}).raise_for_status()
        client.post("/api/session/reset", json=owner).raise_for_status()
        client.post("/api/session/pause")
        restored = client.post("/api/saves/2/load", json=owner).json()
        assert restored["support"]["mode_id"] == "night_shift" and restored["support"]["tick"] == 40
        reloaded = app.state.engine.support.to_dict()
        before = json.loads(snapshot)
        for key in ("scheduled", "tasks", "arrivals", "mode_state", "tickets", "agents"):
            assert reloaded[key] == before[key], key
        modes = client.get("/api/modes", params=owner).json()["modes"]
        entry = next(m for m in modes if m["mode_id"] == "night_shift")
        assert entry["difficulties"]["chaos"]["n3_wait"] == 3 and entry["reference_seed"] == SEED


def test_owner_level_follows_what_the_player_sees():
    run = new_run()
    play_until(run, 84, strategy=lambda r: None)
    printer = next(t for t in run.data["tickets"] if t["case_id"] == "print_queue")
    entry = {"ticket_id": printer["ticket_id"], "next_owner_id": "D-01", "next_action_id": "continue_diagnosis",
             "follow_up_tick": 96}
    cmd(run, "triage_ticket", ticket_id=printer["ticket_id"], category_id="printing", priority="P1")
    with pytest.raises(SupportError) as low:
        cmd(run, "handoff_shift", entries=[entry])
    assert code(low) == "owner_tier_too_low" and low.value.params["required"] == "N3"
    cmd(run, "triage_ticket", ticket_id=printer["ticket_id"], category_id="printing", priority="P4")
    cmd(run, "handoff_shift", entries=[entry])
    assert run.public_view()["tickets"][1]["handoff_min_tier"] == "N1"
