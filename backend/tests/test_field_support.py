"""M03 - Field support acceptance (implementacoes/modos/03-suporte-presencial.md), reference seed 303."""

import json
import sys
from pathlib import Path
from uuid import uuid4

import pytest

from app.engine.support.modes.field_support import FIELD_CASES
from app.engine.support.run import SupportError, SupportRun

sys.path.insert(0, str(Path(__file__).parent))
from support_bot import play_field_tick, play_full  # noqa: E402

SEED = 303


def new_run(difficulty="standard", seed=SEED) -> SupportRun:
    return SupportRun.create("field_support", run_id=uuid4().hex, difficulty=difficulty, seed=seed, player_id="qa")


def cmd(run, action, **payload):
    return run.command(command_id=str(uuid4()), run_id=run.run_id, expected_revision=run.revision, action=action,
                       payload=payload)


def advance_to(run, tick):
    while run.tick < tick:
        run.advance()


def rack_ticket(run, case_id="field_rack_link"):
    """Open a rack ticket now (test fixture built through the server's own arrival path)."""
    run.add_arrival(run.tick, case_id, tags=["loc:rack", "svc:srv-payment"])
    run._emit_arrivals(run.tick)
    return run.data["tickets"][-1]


def prepare(run, ticket, agent_id, category="network", priority="P2"):
    cmd(run, "triage_ticket", ticket_id=ticket["ticket_id"], category_id=category, priority=priority)
    cmd(run, "assign_ticket", ticket_id=ticket["ticket_id"], agent_id=agent_id)


def test_opening_queue_and_arrivals():
    run = new_run()
    first = [(t["case_id"], run.mode_state["destinations"][t["ticket_id"]]["node"]) for t in run.data["tickets"]]
    assert first[0] == ("field_reception_printer", "reception-front") and first[1][1].startswith("seat-front-")
    advance_to(run, 72)
    assert len(run.data["tickets"]) == 12 and not run.data["arrivals"]
    assert [a["tier"] for a in run.data["agents"]] == ["N1", "N2"]
    assert {p["free"] for p in run.mode_state["stock"].values()} == {2}


def test_rack_with_the_right_part_confirms_at_9_and_returns_at_11():
    run = new_run()
    t = rack_ticket(run)
    prepare(run, t, "A-02")
    cmd(run, "dispatch_visit", ticket_id=t["ticket_id"], agent_id="A-02", part_id="network_cable")
    visit = run.mode_state["visits"][-1]
    assert (visit["arrive_tick"], visit["inspect_end"], visit["repair_end"], visit["test_end"], visit["return_end"]) == (3, 4, 7, 8, 11)
    advance_to(run, 9)
    assert run.ticket(t["ticket_id"])["closed_tick"] == 9
    assert run.agent_busy_reason(run.agent("A-02")) == "visit"
    advance_to(run, 11)
    assert run.agent_busy_reason(run.agent("A-02")) is None and visit["phase"] == "done"
    stock = run.mode_state["stock"]["network_cable"]
    assert (stock["free"], stock["reserved"], stock["consumed"]) == (1, 0, 1)
    assert run.agent("A-02")["energy"] == 89  # 11 worked ticks: way out, inspection, repair, test and way back


def test_two_dispatches_for_one_cable_accept_one():
    run = SupportRun.create("field_support", run_id=uuid4().hex, difficulty="chaos", seed=SEED, player_id="qa")
    a, b = rack_ticket(run), None
    run.add_arrival(0, "field_station_monitor", tags=["loc:station", "svc:srv-auth"])
    run._emit_arrivals(0)
    b = run.data["tickets"][-1]
    prepare(run, a, "A-02")
    prepare(run, b, "A-01", category="workstation", priority="P3")
    cmd(run, "dispatch_visit", ticket_id=a["ticket_id"], agent_id="A-02", part_id="network_cable")
    with pytest.raises(SupportError) as exc:
        cmd(run, "dispatch_visit", ticket_id=b["ticket_id"], agent_id="A-01", part_id="network_cable")
    assert exc.value.code == "part_unavailable"
    stock = run.mode_state["stock"]["network_cable"]
    assert (stock["free"], stock["reserved"]) == (0, 1)
    assert run.agent_busy_reason(run.agent("A-01")) == "assigned" and run.ticket(b["ticket_id"])["status"] == "assigned"


def test_recall_on_the_way_out_returns_the_part_after_the_same_distance():
    run = new_run()
    t = rack_ticket(run)
    prepare(run, t, "A-02")
    cmd(run, "dispatch_visit", ticket_id=t["ticket_id"], agent_id="A-02", part_id="network_cable")
    visit = run.mode_state["visits"][-1]
    run.advance()
    cmd(run, "recall_visit", visit_id=visit["visit_id"])
    assert run.ticket(t["ticket_id"])["status"] == "triaged" and visit["return_end"] == 2
    assert run.mode_state["stock"]["network_cable"]["free"] == 1
    run.advance()
    assert run.mode_state["stock"]["network_cable"]["free"] == 2 and run.agent_busy_reason(run.agent("A-02")) is None
    assert run.ticket(t["ticket_id"])["status"] != "closed"
    with pytest.raises(SupportError):
        cmd(run, "recall_visit", visit_id=visit["visit_id"])


def test_wrong_part_at_reception_comes_back_unused_with_the_clue():
    run = new_run()
    printer = run.data["tickets"][0]
    prepare(run, printer, "A-01", category="printing", priority="P3")
    cmd(run, "dispatch_visit", ticket_id=printer["ticket_id"], agent_id="A-01", part_id="spare_reader")
    advance_to(run, 3)  # out 2, inspection 1
    t = run.ticket(printer["ticket_id"])
    assert t["status"] == "triaged" and t["refusals"] == 0 and t["resolution_due_tick"] == 24
    assert any(a["answer_id"] == "printer_cartridge_empty" for a in t["answers"])
    assert run.mode_state["stock"]["spare_reader"]["consumed"] == 0
    advance_to(run, 5)
    assert run.mode_state["stock"]["spare_reader"]["free"] == 2 and run.agent_busy_reason(run.agent("A-01")) is None


def test_incompatible_part_busy_destination_and_tier_are_refused_without_cost():
    run = new_run()
    printer, monitor = run.data["tickets"][:2]
    prepare(run, printer, "A-01", category="printing", priority="P3")
    before = json.dumps(run.to_dict(), sort_keys=True)
    with pytest.raises(SupportError) as exc:
        cmd(run, "dispatch_visit", ticket_id=printer["ticket_id"], agent_id="A-01", part_id="network_cable")
    assert exc.value.code == "part_not_compatible" and json.dumps(run.to_dict(), sort_keys=True) == before
    cmd(run, "dispatch_visit", ticket_id=printer["ticket_id"], agent_id="A-01", part_id="cartridge")
    run.add_arrival(0, "field_counter_reader", tags=["loc:reception", "svc:"])
    run._emit_arrivals(0)
    reader = run.data["tickets"][-1]
    prepare(run, reader, "A-02", category="sales", priority="P3")
    with pytest.raises(SupportError) as busy:
        cmd(run, "dispatch_visit", ticket_id=reader["ticket_id"], agent_id="A-02", part_id="spare_reader")
    assert busy.value.code == "destination_busy" and busy.value.params["until"] == 6
    rack = rack_ticket(run)
    cmd(run, "triage_ticket", ticket_id=rack["ticket_id"], category_id="network", priority="P2")
    view = run.public_view()
    assert view["tickets"][-1]["compatible_parts"] == ["network_cable"]
    assert "correct" not in json.dumps(view["mode_state"]["visits"])


def test_restock_once_across_save_and_capacity():
    run = new_run()
    t = rack_ticket(run)
    prepare(run, t, "A-02")
    cmd(run, "dispatch_visit", ticket_id=t["ticket_id"], agent_id="A-02", part_id="network_cable")
    with pytest.raises(SupportError) as full:
        cmd(run, "order_part", part_id="cartridge")
    assert full.value.code == "stock_full"
    advance_to(run, 7)  # cable consumed at the end of the repair
    cmd(run, "order_part", part_id="network_cable")
    with pytest.raises(SupportError) as pending:
        cmd(run, "order_part", part_id="network_cable")
    assert pending.value.code == "order_pending"
    saved = run.to_dict()
    restored = SupportRun.from_dict(saved)
    for r in (run, restored):
        advance_to(r, 12)
        assert r.mode_state["stock"]["network_cable"]["free"] == 2 and not r.mode_state["orders"]


def test_p2_confirmed_at_96_with_the_technician_still_returning_is_a_victory():
    run = new_run("intern")
    play = True
    while run.tick < 85:
        if play:
            play_field_tick(run)
        run.advance()
    while run.tick < 87:
        play_field_tick(run)
        run.advance()
    rack = rack_ticket(run)
    prepare(run, rack, "A-02")
    if run.agent_busy_reason(run.agent("A-02")) == "assigned":
        cmd(run, "dispatch_visit", ticket_id=rack["ticket_id"], agent_id="A-02", part_id="network_cable")
    while not run.finished:
        play_field_tick(run)
        run.advance()
    assert run.ticket(rack["ticket_id"])["closed_tick"] == 96
    assert run.data["result"]["outcome"] == "victory"
    assert any(v["phase"] == "return" for v in run.mode_state["visits"])


@pytest.mark.parametrize("difficulty", ["intern", "standard", "chaos"])
def test_each_difficulty_has_a_winning_and_a_losing_line(difficulty):
    assert play_full(new_run(difficulty), play_field_tick).data["result"]["outcome"] == "victory"

    def guesser(r):
        # never asks: takes the first compatible part from the shelf
        for t in list(r.data["tickets"]):
            if t["status"] == "new":
                cmd(r, "triage_ticket", ticket_id=t["ticket_id"], category_id="printing", priority="P3")
            if t["status"] == "triaged":
                free = [a for a in r.data["agents"] if r.agent_busy_reason(a) is None]
                if free and r.mode.public_ticket_extra(r, t)["destination_busy_until"] is None:
                    part = r.mode.public_ticket_extra(r, t)["compatible_parts"][0]
                    try:
                        cmd(r, "assign_ticket", ticket_id=t["ticket_id"], agent_id=free[-1]["agent_id"])
                        cmd(r, "dispatch_visit", ticket_id=t["ticket_id"], agent_id=free[-1]["agent_id"], part_id=part)
                    except SupportError:
                        pass

    assert play_full(new_run(difficulty), guesser).data["result"]["outcome"] == "defeat"


def test_case_table_is_the_spec():
    assert {k: (v["travel"], v["repair"], v["part"]) for k, v in FIELD_CASES.items()} == {
        "field_reception_printer": (2, 2, "cartridge"),
        "field_station_monitor": (1, 2, "video_cable"),
        "field_counter_reader": (2, 3, "spare_reader"),
        "field_rack_link": (3, 3, "network_cable"),
    }


def test_restoring_mid_trip_continues_without_double_debit():
    run = new_run()
    t = rack_ticket(run)
    prepare(run, t, "A-02")
    cmd(run, "dispatch_visit", ticket_id=t["ticket_id"], agent_id="A-02", part_id="network_cable")
    advance_to(run, 5)  # repairing
    restored = SupportRun.from_dict(run.to_dict())
    for r in (run, restored):
        advance_to(r, 12)
    assert json.dumps(run.to_dict(), sort_keys=True) == json.dumps(restored.to_dict(), sort_keys=True)
    assert restored.agent("A-02")["energy"] == 89


def test_api_lists_and_starts_field_support():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        client.post("/api/session/reset", json={"player_id": "qa-m03"}).raise_for_status()
        client.post("/api/session/pause")
        modes = {m["mode_id"]: m for m in client.get("/api/modes").json()["modes"]}
        assert modes["field_support"]["difficulties"]["chaos"]["stock_per_part"] == 1
        state = client.post("/api/modes/start", json={
            "request_id": str(uuid4()), "mode_id": "field_support", "difficulty": "standard", "player_id": "qa-m03",
            "seed": SEED, "replace_run_id": client.get("/api/session/state").json()["run_id"]}).json()["state"]
        support = state["support"]
        assert support["mode_id"] == "field_support" and support["tickets"][0]["destination"]["node"] == "reception-front"
        assert "apply_solution" not in support["allowed_actions"] and "dispatch_visit" in support["allowed_actions"]
        bad = client.post("/api/support/commands", json={
            "command_id": str(uuid4()), "run_id": support["run_id"], "expected_revision": support["revision"],
            "action": "dispatch_visit", "payload": {"ticket_id": "T-001", "agent_id": "A-01", "part_id": "hammer"}})
        assert bad.status_code == 422
        client.post("/api/session/reset", json={"player_id": "qa-m03"}).raise_for_status()
        client.post("/api/session/pause")
