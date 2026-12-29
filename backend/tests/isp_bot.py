"""M06 internet provider reference operator (valid commands only, public data only).

Reads the reports, asks the useful question, inspects the distribution point of the area the
no-internet reports come from (the shared transit when they come from more than one area), declares
the outage on an abnormal reading, links the area reports, informs them, sends the crew or the
failover, and solves individual cases like the M01 player. ``recovery`` picks failover or provider.
"""

from typing import Optional

from support_bot import send

from app.engine.support.run import SupportRun

CATEGORY = {"wifi_unstable": "network", "registration_pending": "access", "invoice_doubt": "erp", "no_internet": "network"}
QUESTION = {"wifi_unstable": "other_device", "registration_pending": "identity", "invoice_doubt": "recent_change",
            "no_internet": "error_message"}
SOLUTION = {"only_my_wifi_drops": "guide_wifi", "contract_signed_not_activated": "fix_registration",
            "plan_changed_this_month": "explain_invoice", "equipment_lights_off": "guide_power_check"}
TIER = {"guide_wifi": 1, "fix_registration": 2, "explain_invoice": 1, "guide_power_check": 1}
RANK = {"N1": 1, "N2": 2, "N3": 3}
AREA_POP = {"center": "center_pop", "north": "north_pop", "south": "south_pop"}
AREA_OF = {"C": "center", "N": "north", "S": "south"}


def _device_off(t) -> bool:
    return any(a["answer_id"] == "equipment_lights_off" for a in t["answers"])


def play_isp_tick(run: SupportRun, *, recovery: str = "failover", link: bool = True, inform: bool = True,
                  repair: bool = True) -> None:
    mode = run.mode
    view = mode.public_state(run)
    tickets = run.data["tickets"]
    extra = {t["ticket_id"]: mode.public_ticket_extra(run, t) for t in tickets}
    for t in tickets:
        if t["status"] == "closed":
            continue
        tid = t["ticket_id"]
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id=CATEGORY[t["report_id"]], priority=t["priority_effective"] if t["impact_known"] else "P3")
        if t["first_response_tick"] is None and t["report_id"] != "no_internet":
            send(run, "publish_update", ticket_id=tid, template_id="acknowledge")
        q = QUESTION[t["report_id"]]
        if q not in t["asked"] and t["pending_question"] is None and t["status"] in ("new", "triaged"):
            send(run, "ask_user", ticket_id=tid, question_id=q)
    # network: inspect, declare, link, inform, repair
    outages = {o["segment"]: o for o in view["outages"] if o["status"] != "restored"}
    reports = [t for t in tickets if t["report_id"] == "no_internet" and t["status"] not in ("closed", "resolved")
               and not t.get("incident_id") and not _device_off(t)]
    areas = {extra[t["ticket_id"]]["area"] for t in reports}
    first_seen = min((t["created_tick"] for t in reports), default=run.tick)
    wanted = []
    if len(areas) > 1 and "transit" not in outages:
        wanted.append("transit")
    for area in sorted(areas):
        if AREA_POP[area] not in outages and "transit" not in outages:
            wanted.append(AREA_POP[area])
    # a report still without signal after its outage was restored: another fault in its area
    for t in tickets:
        if extra[t["ticket_id"]].get("waiting_other_fault") and AREA_POP[extra[t["ticket_id"]]["area"]] not in outages:
            wanted.append(AREA_POP[extra[t["ticket_id"]]["area"]])
            first_seen = min(first_seen, run.tick - 1)
    readings = {r["segment"]: r for r in view["readings"]}
    for segment in dict.fromkeys(wanted):
        last = readings.get(segment)
        fresh = last is not None and last["tick"] >= first_seen
        if fresh and last["signal"] != "normal":
            if send(run, "declare_outage", segment_id=segment, evidence_id=last["reading_id"]):
                continue
        elif fresh:
            continue
        busy = any(task["kind"] == "inspect_segment" and task.get("segment_id") == segment for task in run.data["tasks"])
        analyst = next((a for a in run.data["agents"] if a["tier"] in ("N2", "N3") and run.agent_busy_reason(a) is None), None)
        if analyst and not busy:
            send(run, "inspect_segment", segment_id=segment, agent_id=analyst["agent_id"])
    view = mode.public_state(run)
    for outage in view["outages"]:
        if outage["status"] == "restored":
            continue
        if link:
            served = [AREA_OF[a] for a in outage["areas"]]
            for t in tickets:
                if (t["report_id"] == "no_internet" and not t.get("incident_id") and t["status"] not in ("closed", "resolved")
                        and extra[t["ticket_id"]]["area"] in served and not _device_off(t)):
                    send(run, "link_incident", ticket_id=t["ticket_id"], incident_id=outage["incident_id"])
        if inform:
            linked = [run.ticket(tid) for tid in mode.outage(run, outage["incident_id"])["links"]]
            if any(t["first_response_tick"] is None for t in linked):
                send(run, "publish_update", incident_id=outage["incident_id"], template_id="investigating")
        if repair and outage["segment"] != "transit" and outage["mission_id"] is None and view["crew"]["status"] == "base":
            send(run, "dispatch_repair", incident_id=outage["incident_id"], crew_id="F-01")
        if outage["segment"] == "transit" and outage["recovery"] is None:
            n3 = next((a for a in run.data["agents"] if a["tier"] == "N3" and run.agent_busy_reason(a) is None), None)
            if n3:
                send(run, "request_recovery", incident_id=outage["incident_id"], method=recovery, agent_id=n3["agent_id"])
    # individual work
    for t in tickets:
        if t["status"] != "triaged" or t.get("incident_id"):
            continue
        solution: Optional[str] = next((SOLUTION[a["answer_id"]] for a in t["answers"] if a["answer_id"] in SOLUTION), None)
        if solution is None:
            continue
        free = sorted((a for a in run.data["agents"] if run.agent_busy_reason(a) is None and RANK[a["tier"]] >= TIER[solution]),
                      key=lambda a: (RANK[a["tier"]], a["agent_id"]))
        if free and send(run, "assign_ticket", ticket_id=t["ticket_id"], agent_id=free[0]["agent_id"]):
            send(run, "start_work", ticket_id=t["ticket_id"])
            send(run, "apply_solution", ticket_id=t["ticket_id"], solution_id=solution)


def strategy(**kwargs):
    return lambda run: play_isp_tick(run, **kwargs)
