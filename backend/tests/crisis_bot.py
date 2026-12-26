"""M08 crisis room reference coordinator (valid commands only, public data only).

It reads the report text and the public incident card (affected service and signal), never the
private cause or the true grouping. ``late_first`` delays the first public update; ``skip_stage``
never publishes that stage (losing lines); ``one_lead`` keeps a single lead for every incident.
"""

from typing import Optional

from support_bot import send

from app.engine.support.run import SupportRun

REPORT_SERVICE = {"login_failing": "srv-auth", "payments_unconfirmed": "srv-payment",
                  "portal_intermittent": "srv-api-gw", "notices_not_arriving": "srv-notify"}
REPORT_CATEGORY = {"login_failing": "access", "payments_unconfirmed": "sales", "portal_intermittent": "network",
                   "notices_not_arriving": "erp"}
SIGNAL_CAUSE = {
    "auth_config_changed_before_failures": "auth_config_regression", "auth_errors_spike": "auth_config_regression",
    "payment_queue_grows_with_traffic": "payment_capacity", "payment_version_stable_no_change": "payment_capacity",
    "gateway_waits_concentrated_on_search": "search_dependency_slow", "no_change_on_search": "search_dependency_slow",
    "notify_queue_grows_no_sends": "notify_processing_stalled", "no_change_on_notify": "notify_processing_stalled",
}
CAUSE_RUNBOOK = {"auth_config_regression": "restore_previous_config", "payment_capacity": "scale_replicas",
                 "search_dependency_slow": "isolate_search", "notify_processing_stalled": "restart_service"}


def _free(run, tier):
    return [a for a in run.data["agents"] if a["tier"] == tier and run.agent_busy_reason(a) is None]


def play_crisis_tick(run: SupportRun, *, late_first=0, skip_stage: Optional[str] = None,
                     one_lead: bool = False, wrong_link: Optional[str] = None, hold_link=None) -> None:
    """``late_first`` is a delay in ticks (int) or a map incident -> delay; ``hold_link`` maps a ticket
    id to the tick before which it is not linked."""
    delay_of = (lambda iid: late_first.get(iid, 0)) if isinstance(late_first, dict) else (lambda iid: late_first)
    hold_link = hold_link or {}
    view = run.mode.public_state(run)
    invs = [i for i in view["investigations"] if i["status"] != "recovered"]
    by_service = {i["service"]: i for i in view["investigations"]}
    mode = run.mode
    # 1. a lead for each incident without one
    for inv in invs:
        if inv["lead"] is None:
            leads = [a for a in run.data["agents"] if a.get("lead_enabled") and mode.lead_of(run, a["agent_id"]) is None
                     and not a.get("ticket_id") and a.get("shift_state", "on_shift") == "on_shift"]
            if one_lead:
                leads = leads[:1] if not any(mode.lead_of(run, a["agent_id"]) for a in run.data["agents"]) else []
            if leads:
                send(run, "crisis_assign_lead", incident_id=inv["incident_id"], agent_id=leads[0]["agent_id"])
    # 2. triage, ask the scope and link every report to the incident of its service
    for tid in run.queue_order():
        t = run.ticket(tid)
        if t["status"] == "closed":
            continue
        report = t["report_id"]
        if t["status"] == "new":
            send(run, "triage_ticket", ticket_id=tid, category_id=REPORT_CATEGORY[report],
                 priority=t["priority_effective"] if t["impact_known"] else "P2")
        if t["first_response_tick"] is None and t["status"] != "resolved":
            send(run, "publish_update", ticket_id=tid, template_id="acknowledge")
        if "scope" not in t["asked"] and t["pending_question"] is None and t["status"] in ("new", "triaged"):
            send(run, "ask_user", ticket_id=tid, question_id="scope")
        target = by_service.get(REPORT_SERVICE[report])
        if wrong_link and tid == wrong_link and not t.get("incident_id") and not t["refusals"]:
            target = next((i for i in view["investigations"] if i["service"] != REPORT_SERVICE[report]), target)
        if tid in hold_link and run.tick < hold_link[tid]:
            continue
        if target and not t.get("incident_id") and t["status"] not in ("resolved",):
            send(run, "link_incident", ticket_id=tid, incident_id=target["incident_id"])
    view = run.mode.public_state(run)
    for inv in [i for i in view["investigations"] if i["status"] != "recovered"]:
        iid = inv["incident_id"]
        ready = inv["stage_ready"]
        if ready and ready != skip_stage and not (ready == "investigating" and run.tick < inv["opened_tick"] + delay_of(iid)):
            send(run, "publish_update", incident_id=iid, template_id=ready)
        if inv["fixed_tick"] is not None:
            continue
        observations = [o for o in view["observations"] if o["obs_id"] in inv["evidence"]]
        lead = run.agent(inv["lead"]) if inv["lead"] else None
        if not observations:
            if lead is None:
                continue
            held = lead.get("ticket_id")
            if not held:
                target = next((t for t in inv["links"] if run.ticket(t)["status"] == "triaged"), None)
                if target and send(run, "assign_ticket", ticket_id=target, agent_id=lead["agent_id"]):
                    send(run, "start_work", ticket_id=target)
                    held = target
            if held and run.agent_task(lead["agent_id"]) is None:
                send(run, "collect_evidence", ticket_id=held, source_id="metrics")
            continue
        hyp = inv["hypothesis"]
        if hyp is None or hyp["status"] != "sustained":
            clue = next((f"CLUE-{t}-{a['question_id']}" for t in inv["links"] for a in run.ticket(t)["answers"]), None)
            if not clue:
                continue
            send(run, "submit_hypothesis", incident_id=iid, cause_id=SIGNAL_CAUSE[observations[0]["signal"]],
                 evidence_ids=[clue, observations[0]["obs_id"]])
            hyp = next(i for i in run.mode.public_state(run)["investigations"] if i["incident_id"] == iid)["hypothesis"]
            if not hyp or hyp["status"] != "sustained":
                continue
            ready = next(i for i in run.mode.public_state(run)["investigations"] if i["incident_id"] == iid)["stage_ready"]
            if ready and ready != skip_stage and ready != "investigating":
                send(run, "publish_update", incident_id=iid, template_id=ready)
        n3 = _free(run, "N3")
        if inv["runbook_task_id"] is None and n3:
            if send(run, "apply_runbook", incident_id=iid, agent_id=n3[0]["agent_id"],
                    runbook_id=CAUSE_RUNBOOK[hyp["cause_id"]]):
                ready = next(i for i in run.mode.public_state(run)["investigations"] if i["incident_id"] == iid)["stage_ready"]
                if ready == "mitigating" and skip_stage != "mitigating":
                    send(run, "publish_update", incident_id=iid, template_id="mitigating")


def strategy(**kwargs):
    return lambda run: play_crisis_tick(run, **kwargs)
