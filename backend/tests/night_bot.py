"""Reference strategy of M04 night shift (valid commands only, decided from what the player sees)."""

from support_bot import (
    CATEGORY_FOR_REPORT,
    CAUSE_RUNBOOK,
    INV_CATEGORY,
    PRIORITY_GUESS,
    QUESTION_FOR_REPORT,
    SIGNAL_CAUSE,
    answered_solution,
    send,
)

from app.engine.support.cases import CASES, SOLUTIONS
from app.engine.support.constants import TIER_RANK
from app.engine.support.run import SupportRun

OWNER_FOR_TIER = {"N1": "D-01", "N2": "D-02", "N3": "D-03"}


def handoff_entries(run: SupportRun):
    """One compatible entry for every pending item, as a careful coordinator writes it at 05:00."""
    entries = []
    for tid in run.mode.handoff_status(run)["required"]:
        t = run.ticket(tid)
        owner = OWNER_FOR_TIER[CASES[t["case_id"]].min_tier]
        if t["status"] == "waiting_external":
            entries.append({"ticket_id": tid, "next_owner_id": owner, "next_action_id": "follow_up_vendor",
                            "follow_up_tick": 102})
        elif t["status"] == "resolved":
            entries.append({"ticket_id": tid, "next_owner_id": owner, "next_action_id": "confirm_resolution",
                            "follow_up_tick": 96})
        else:
            due = t["resolution_due_tick"]
            follow = min(max(96, due), 108) if due >= run.tick else 96
            entries.append({"ticket_id": tid, "next_owner_id": owner, "next_action_id": "continue_diagnosis",
                            "follow_up_tick": follow})
    return entries


def play_night_tick(run: SupportRun, *, page_at_warning: bool = True, page_for_wave: bool = True,
                    handoff: bool = True, breaks: bool = True) -> None:
    mode = run.mode
    view = mode.public_state(run)
    spec = view["specialist"]
    agents = run.data["agents"]

    def free(tier):
        return [a for a in agents if a["tier"] == tier and run.agent_busy_reason(a) is None]

    tickets = [run.ticket(tid) for tid in run.queue_order()]
    # 1. answer, triage and ask the useful question
    for t in tickets:
        tid, report = t["ticket_id"], t["report_id"]
        if t["status"] in ("closed", "waiting_external", "resolved"):
            continue
        if mode.is_wave(t):
            if t["status"] == "new":
                send(run, "triage_ticket", ticket_id=tid, category_id=INV_CATEGORY[report], priority="P2")
            if "other_device" not in t["asked"] and t["pending_question"] is None and t["status"] in ("new", "triaged"):
                send(run, "ask_user", ticket_id=tid, question_id="other_device")
            continue
        if mode.is_field(t):
            if t["status"] == "new":
                send(run, "triage_ticket", ticket_id=tid, category_id="network", priority="P2")
            if t["first_response_tick"] is None:
                send(run, "publish_update", ticket_id=tid, template_id="acknowledge")
            continue
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id=CATEGORY_FOR_REPORT[report], priority=PRIORITY_GUESS[report])
        if t["first_response_tick"] is None:
            send(run, "publish_update", ticket_id=tid, template_id="acknowledge")
        if t["status"] in ("new", "triaged") and not t["asked"] and t["pending_question"] is None \
                and t["category_declared"] != "erp":
            send(run, "ask_user", ticket_id=tid, question_id=QUESTION_FOR_REPORT[report])
    # 2. the on-call N3: page for the wave and on the sales warning (or for an open P1)
    spec = mode.public_state(run)["specialist"]
    if spec["status"] == "on_call":
        invs = mode.public_state(run)["investigations"]
        wave_needs = page_for_wave and invs and invs[0]["status"] != "recovered" and invs[0]["links"]
        warned = page_at_warning and view["warning"] is not None and run.tick < 70
        critical = any(t["priority_effective"] == "P1" and t["status"] != "closed" for t in tickets)
        if wave_needs:
            send(run, "page_specialist", reason_id="investigation")
        elif critical:
            send(run, "page_specialist", reason_id="critical_incident")
        elif warned:
            send(run, "page_specialist", reason_id="preventive_warning")
    # 3. the wave: link shared reports, evidence by the N2, hypothesis, runbook by the N3
    invs = mode.public_state(run)["investigations"]
    inv = invs[0] if invs else None
    for t in [x for x in tickets if mode.is_wave(x)]:
        answers = {a["answer_id"] for a in t["answers"]}
        if not answers or t["status"] in ("closed", "resolved"):
            continue
        if "works_on_other_station" in answers:
            if t["status"] == "triaged" and t["category_declared"] != "erp":
                send(run, "triage_ticket", ticket_id=t["ticket_id"], category_id="erp", priority="P3")
        elif not t.get("incident_id") and inv:
            send(run, "link_incident", ticket_id=t["ticket_id"], incident_id=inv["incident_id"])
    inv = (mode.public_state(run)["investigations"] or [None])[0]
    if inv and inv["status"] != "recovered" and inv["links"]:
        state = mode.public_state(run)
        observations = [o for o in state["observations"] if o["obs_id"] in inv["evidence"]]
        if not observations:
            holder = next((run.ticket(x) for x in inv["links"] if run.ticket(x)["agent_id"]), None)
            if holder is None and free("N2"):
                target = next((run.ticket(x) for x in inv["links"] if run.ticket(x)["status"] == "triaged"), None)
                if target and send(run, "assign_ticket", ticket_id=target["ticket_id"], agent_id=free("N2")[0]["agent_id"]):
                    send(run, "start_work", ticket_id=target["ticket_id"])
                    send(run, "collect_evidence", ticket_id=target["ticket_id"], source_id="metrics")
            elif holder is not None and run.agent_task(holder["agent_id"]) is None:
                send(run, "collect_evidence", ticket_id=holder["ticket_id"], source_id="metrics")
        else:
            hyp = inv["hypothesis"]
            if hyp is None or hyp["status"] != "sustained":
                clue = next((f"CLUE-{x}-{a['question_id']}" for x in inv["links"] for a in run.ticket(x)["answers"]), None)
                if clue:
                    send(run, "submit_hypothesis", incident_id=inv["incident_id"],
                         cause_id=SIGNAL_CAUSE[observations[0]["signal"]], evidence_ids=[clue, observations[0]["obs_id"]])
                    inv = mode.public_state(run)["investigations"][0]
                    hyp = inv["hypothesis"]
            if hyp and hyp["status"] == "sustained" and inv["runbook_task_id"] is None:
                n3 = [a for a in agents if a["tier"] == "N3" and (run.agent_busy_reason(a) is None or (
                    run.agent_busy_reason(a) == "assigned" and a["ticket_id"] in inv["links"]))]
                if n3:
                    send(run, "apply_runbook", incident_id=inv["incident_id"], agent_id=n3[0]["agent_id"],
                         runbook_id=CAUSE_RUNBOOK[hyp["cause_id"]])
    # 4. the rack: the N2 with the cable while the N1 stays at the desk
    for t in tickets:
        if mode.is_field(t) and t["status"] == "triaged" and free("N2"):
            agent_id = free("N2")[0]["agent_id"]
            if send(run, "assign_ticket", ticket_id=t["ticket_id"], agent_id=agent_id):
                send(run, "dispatch_visit", ticket_id=t["ticket_id"], agent_id=agent_id, part_id="network_cable")
    # 5. desk work by level
    for t in [run.ticket(x) for x in run.queue_order()]:
        if t["status"] != "triaged" or mode.is_field(t) or t.get("incident_id"):
            continue
        if mode.is_wave(t) and t["category_declared"] != "erp":
            continue
        solution = "sync_erp_profile" if t["category_declared"] == "erp" else answered_solution(t)
        if solution is None:
            continue
        need = max(TIER_RANK[SOLUTIONS[solution].min_tier], TIER_RANK[t["min_tier"]])
        candidates = [a for a in agents if run.agent_busy_reason(a) is None and TIER_RANK[a["tier"]] >= need]
        # keep the N2 home when the rack call is about to arrive
        if need == 1:
            candidates = [a for a in candidates if a["tier"] == "N1"] or candidates
        if not candidates:
            continue
        agent = min(candidates, key=lambda a: (TIER_RANK[a["tier"]], a["agent_id"]))
        if send(run, "assign_ticket", ticket_id=t["ticket_id"], agent_id=agent["agent_id"]):
            send(run, "start_work", ticket_id=t["ticket_id"])
            send(run, "apply_solution", ticket_id=t["ticket_id"], solution_id=solution)
    # 6. breaks for tired on-site people when nothing waits and no milestone is close
    if breaks:
        waiting = [t for t in run.data["tickets"] if t["status"] in ("new", "triaged") and not t.get("incident_id")]
        milestone_soon = any(m - 4 <= run.tick < m for m in (24, 48, 66))
        for agent in agents:
            if agent["tier"] in ("N1", "N2") and agent["energy"] < 50 and run.agent_busy_reason(agent) is None \
                    and not waiting and not milestone_soon:
                send(run, "schedule_break", agent_id=agent["agent_id"])
    # 7. the hand-off at 05:00 (rewritten whenever something changed)
    if handoff and mode.public_state(run)["handoff"]["open"] and not mode.handoff_status(run)["complete"]:
        entries = handoff_entries(run)
        if entries:
            send(run, "handoff_shift", entries=entries)


def by_tier(run: SupportRun, agent_id: str) -> str:
    return run.agent(agent_id)["tier"]
