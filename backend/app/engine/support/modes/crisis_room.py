"""M08 - Crisis room (``crisis_room``): coordinate simultaneous outages of several services.

Spec: implementacoes/modos/08-sala-de-crise.md

The crisis reuses the M02 rules (evidence, links, hypothesis, runbook by the N3, individual
confirmation) over the same ``mode_state`` keys and adds what is new here: one N2 lead per incident,
three public updates in the order of the classic war room (``STATUS_STAGES``) with server-verified
preconditions, two healthy ticks of stability before a service counts as restored (a seeded relapse
restarts only that count), a confidence score shared by the whole operation and the points total.
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import Field, model_validator

from app.engine.support import correlation as corr
from app.engine.support.cases import REQUESTER_NAMES, UPDATE_TEMPLATES
from app.engine.support.commands import AgentId, TicketId, _Payload
from app.engine.support.modes.base import COMMON_ACTIONS
from app.engine.support.modes.technical_investigation import CAUSES as INV_CAUSES
from app.engine.support.modes.technical_investigation import RUNBOOKS as INV_RUNBOOKS
from app.engine.support.modes.technical_investigation import SCENARIO, TechnicalInvestigationMode
from app.engine.support.run import SupportError
from app.engine.war_room import STATUS_STAGES, stage_rank

SCRIPT_VERSION = "cr-1"
CAUSES = INV_CAUSES + ("notify_processing_stalled",)
RUNBOOKS = INV_RUNBOOKS
# the four rows of the spec, in order; each difficulty takes the first 2/3/4
PLAN = (
    {"service": "srv-auth", "scenario": "session_loss", "case": "crisis_auth", "signal": "login_failures_after_change",
     "sectors": ("customer_service", "finance", "sales", "directors")},
    {"service": "srv-payment", "scenario": "payment_capacity", "case": "crisis_payment", "signal": "payments_not_confirmed",
     "sectors": ("store", "cashier", "billing", "audit")},
    {"service": "srv-api-gw", "scenario": "gateway_dependency", "case": "crisis_gateway", "signal": "portal_intermittent",
     "sectors": ("partners", "operations", "purchasing", "support")},
    {"service": "srv-notify", "scenario": "notify_stalled", "case": "crisis_notify", "signal": "notice_queues_growing",
     "sectors": ("logistics", "deliveries", "commercial", "management")},
)
# the collective P1 of the crisis: one tick to answer, eight to a confirmed resolution (spec exception)
P1_DEADLINES = (1, 8)
STABLE_TICKS = 2
FIRST_UPDATE_PENALTY = 10
LATE_RESTORE_PENALTY = 15
MIN_CONFIDENCE = 50
STAGE_ORDER = STATUS_STAGES  # investigating -> identified -> mitigating (classic war room order)


class CrisisPublishPayload(_Payload):
    """``publish_update`` accepts the M01 ticket contact or, with ``incident_id``, a crisis update."""

    ticket_id: Optional[TicketId] = None
    incident_id: Optional[str] = Field(default=None, pattern=r"^INV-\d{2,3}$")
    template_id: Literal[UPDATE_TEMPLATES + STATUS_STAGES]  # type: ignore[valid-type]

    @model_validator(mode="after")
    def _one_target(self):
        if (self.ticket_id is None) == (self.incident_id is None):
            raise ValueError("ticket_id or incident_id")
        if self.ticket_id is not None and self.template_id not in UPDATE_TEMPLATES:
            raise ValueError("ticket template")
        if self.incident_id is not None and self.template_id not in STATUS_STAGES:
            raise ValueError("crisis stage")
        return self


class AssignLeadPayload(_Payload):
    incident_id: str = Field(pattern=r"^INV-\d{2,3}$")
    agent_id: AgentId


class CrisisHypothesisPayload(_Payload):
    incident_id: str = Field(pattern=r"^INV-\d{2,3}$")
    cause_id: Literal[CAUSES]  # type: ignore[valid-type]
    evidence_ids: List[str] = Field(min_length=1, max_length=8)


class CrisisRunbookPayload(_Payload):
    incident_id: str = Field(pattern=r"^INV-\d{2,3}$")
    agent_id: AgentId
    runbook_id: Literal[RUNBOOKS]  # type: ignore[valid-type]


class CrisisRoomMode(TechnicalInvestigationMode):
    mode_id = "crisis_room"
    group = "crisis"
    rules_version = "1.0.0"
    reference_seed = 808
    exposed = True
    capabilities = ("triage", "contact", "evidence", "correlation", "hypothesis", "runbooks", "leads", "status_updates",
                    "confidence")
    # reports of a crisis close only through the recovery of their service: no individual solution
    allowed_actions = (COMMON_ACTIONS - {"apply_solution"}) | {"collect_evidence", "link_incident", "unlink_incident", "submit_hypothesis",
                                        "apply_runbook", "crisis_assign_lead"}
    DIFFICULTY_TABLE = {
        "intern": {"incidents": [0, 36], "per_incident": 2, "leads": 2, "first_update_ticks": 4, "restore_ticks": 30,
                   "confidence": 100, "relapses": 0, "context_lines": 2, "staff": ["N1", "N1", "N2", "N2", "N3"],
                   "tickets": 4, "hints": True},
        "standard": {"incidents": [0, 4, 48], "per_incident": 3, "leads": 2, "first_update_ticks": 3,
                     "restore_ticks": 24, "confidence": 90, "relapses": 1, "context_lines": 5,
                     "staff": ["N1", "N1", "N2", "N2", "N3"], "tickets": 9, "hints": False},
        "chaos": {"incidents": [0, 2, 30, 50], "per_incident": 4, "leads": 3, "first_update_ticks": 2,
                  "restore_ticks": 20, "confidence": 80, "relapses": 2, "context_lines": 9,
                  "staff": ["N1", "N1", "N2", "N2", "N2", "N3"], "tickets": 16, "hints": False},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        for agent in run.data["agents"]:
            if agent["tier"] == "N2":
                agent["lead_enabled"] = True
        starts = params["incidents"]
        relapsing = set(run.rng.sample(range(len(starts)), params["relapses"]))
        waves = []
        for index, start in enumerate(starts):
            row = PLAN[index]
            waves.append({"index": index, "tick": start, "scenario": row["scenario"], "incident_id": None})
            for order in range(params["per_incident"]):
                priority = "P1" if order == 0 else "P2" if order == 1 else "P3"
                extra: Dict[str, Any] = {"priority": priority, "tags": [f"wave:{index}", f"svc:{row['service']}"],
                                         "requester": {"name": run.rng.choice(REQUESTER_NAMES), "sector": row["sectors"][order]}}
                if priority == "P1":
                    extra["deadlines"] = P1_DEADLINES
                run.add_arrival(start + max(0, order - 1), row["case"], **extra)
        run.mode_state.update({
            "script_version": SCRIPT_VERSION, "waves": waves, "observations": {}, "obs_by_source": {}, "obs_seq": 0,
            "investigations": [], "inv_seq": 0, "wrong_actions": [], "confidence": params["confidence"],
            "relapsing": sorted(relapsing), "losses": [], "end_reason": None, "score": None,
        })

    def validate_state(self, run) -> None:
        super().validate_state(run)
        if run.mode_state.get("script_version") != SCRIPT_VERSION or not isinstance(run.mode_state.get("confidence"), int):
            raise ValueError("crisis_room state")

    def on_ticket_opened(self, run, ticket) -> None:
        wave = run.mode_state["waves"][self.wave_of(ticket)]
        if wave["incident_id"] is None:
            spec = SCENARIO[wave["scenario"]]
            params = run.params
            inv = corr.open_investigation(run, cause_id=spec["cause"], wave=wave["index"], service=spec["service"],
                                          origin="crisis")
            inv.update({
                "signal": PLAN[wave["index"]]["signal"], "lead": None, "ack_tick": None, "stages": {},
                "first_update_due": run.tick + params["first_update_ticks"],
                "restore_due": run.tick + params["restore_ticks"], "healthy": 0, "mitigation_tick": None,
                "fixed_tick": None, "relapse_pending": wave["index"] in run.mode_state["relapsing"], "relapses": 0,
                "penalties": [], "lead_history": [],
            })
            wave["incident_id"] = inv["incident_id"]

    @staticmethod
    def service_of(ticket) -> str:
        return next(t[4:] for t in ticket["tags"] if t.startswith("svc:"))

    def is_shared(self, ticket) -> bool:
        return True

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        if action == "publish_update":
            return self._publish
        if action == "crisis_assign_lead":
            return self._assign_lead
        return super().command_handler(action)

    def payload_models(self) -> Dict[str, Any]:
        return {**super().payload_models(), "publish_update": CrisisPublishPayload,
                "crisis_assign_lead": AssignLeadPayload, "submit_hypothesis": CrisisHypothesisPayload,
                "apply_runbook": CrisisRunbookPayload}

    def _active(self, run, incident_id: str) -> Dict[str, Any]:
        inv = corr.investigation(run, incident_id)
        if inv["status"] == "recovered":
            raise SupportError("incident_recovered", incident_id=incident_id)
        return inv

    def lead_of(self, run, agent_id: str) -> Optional[Dict[str, Any]]:
        return next((i for i in corr.investigations(run) if i.get("lead") == agent_id and i["status"] != "recovered"), None)

    def _assign_lead(self, run, payload: Dict[str, Any]) -> None:
        inv = self._active(run, payload["incident_id"])
        agent = run.agent(payload["agent_id"])
        if not agent.get("lead_enabled"):
            raise SupportError("not_a_lead", agent_id=agent["agent_id"])
        if agent.get("shift_state", "on_shift") != "on_shift":
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=agent["shift_state"])
        if inv["lead"] == agent["agent_id"]:
            raise SupportError("already_lead", agent_id=agent["agent_id"], incident_id=inv["incident_id"])
        current = self.lead_of(run, agent["agent_id"])
        if current is not None:
            raise SupportError("lead_busy", agent_id=agent["agent_id"], incident_id=current["incident_id"])
        held = agent.get("ticket_id")
        if held and run.ticket(held).get("incident_id") != inv["incident_id"]:
            raise SupportError("lead_busy", agent_id=agent["agent_id"], ticket_id=held)
        # atomic swap: the previous lead steps back, evidence and deadlines stay as they are
        previous = inv["lead"]
        inv["lead"] = agent["agent_id"]
        inv["lead_history"].append({"tick": run.tick, "agent_id": agent["agent_id"], "previous": previous})
        if inv["ack_tick"] is None:
            inv["ack_tick"] = run.tick
            run.emit("incident_acknowledged", agent_id=agent["agent_id"], incident=inv["incident_id"])
        run.emit("lead_assigned", agent_id=agent["agent_id"], incident=inv["incident_id"], previous=previous)

    def _publish(self, run, payload: Dict[str, Any]) -> None:
        if payload.get("ticket_id"):
            run._cmd_publish_update({"ticket_id": payload["ticket_id"], "template_id": payload["template_id"]})
            return
        inv = self._active(run, payload["incident_id"])
        stage = payload["template_id"]
        if stage in inv["stages"]:
            raise SupportError("stage_already_published", incident_id=inv["incident_id"], stage=stage)
        rank = stage_rank(stage)
        if rank > 1 and STAGE_ORDER[rank - 2] not in inv["stages"]:
            raise SupportError("stage_out_of_order", incident_id=inv["incident_id"], stage=stage,
                               required=STAGE_ORDER[rank - 2])
        if stage == "investigating" and (inv["ack_tick"] is None or not inv["links"]):
            raise SupportError("stage_not_supported", incident_id=inv["incident_id"], stage=stage,
                               missing="lead" if inv["ack_tick"] is None else "link")
        if stage == "identified" and not (inv["hypothesis"] and inv["hypothesis"]["status"] == "sustained"):
            raise SupportError("stage_not_supported", incident_id=inv["incident_id"], stage=stage, missing="diagnosis")
        if stage == "mitigating" and inv["mitigation_tick"] is None:
            raise SupportError("stage_not_supported", incident_id=inv["incident_id"], stage=stage, missing="mitigation")
        inv["stages"][stage] = run.tick
        on_time = stage != "investigating" or run.tick <= inv["first_update_due"]
        run.emit("status_published", incident=inv["incident_id"], stage=stage, on_time=on_time)

    def validate_assignment(self, run, ticket, agent) -> None:
        led = self.lead_of(run, agent["agent_id"])
        if led is not None and ticket.get("incident_id") != led["incident_id"]:
            raise SupportError("lead_busy", agent_id=agent["agent_id"], incident_id=led["incident_id"])

    def _runbook(self, run, payload: Dict[str, Any]) -> None:
        inv = self._active(run, payload["incident_id"])
        if inv.get("fixed_tick") is not None:
            raise SupportError("incident_stabilizing", incident_id=inv["incident_id"])
        super()._runbook(run, payload)
        if inv["mitigation_tick"] is None:
            inv["mitigation_tick"] = run.tick

    def _finish_runbook(self, run, task) -> None:
        inv = corr.investigation(run, task["incident_id"])
        inv["runbook_task_id"] = None
        spec = SCENARIO[run.mode_state["waves"][inv["wave"]]["scenario"]]
        ok = task["runbook_id"] == spec["runbook"]
        inv["runbook_attempts"].append({"runbook_id": task["runbook_id"], "tick": run.tick, "ok": ok})
        if not ok:
            run.mode_state["wrong_actions"].append({"tick": run.tick, "kind": "runbook", "incident": inv["incident_id"],
                                                    "ticks": 3})
            run.emit("runbook_failed", incident=inv["incident_id"], signal=spec["persist"])
            return
        # the fix is in: two complete healthy ticks before it counts as restored
        inv["status"] = "stabilizing"
        inv["fixed_tick"] = run.tick
        inv["healthy"] = 0
        run.emit("service_stabilizing", incident=inv["incident_id"], service=spec["service"], agent_id=task["agent_id"])

    def _retest(self, run, ticket, inv) -> None:
        ticket["resolved_by"] = inv["incident_id"]
        run.mark_resolved(ticket, solution_id="investigation", agent_id=ticket.get("agent_id"))

    def _restore(self, run, inv) -> None:
        inv["status"] = "recovered"
        inv["recovered_tick"] = run.tick
        lead = inv["lead"]
        inv["lead"] = None
        inv["stages"].setdefault("recovered", run.tick)
        if "investigating" not in inv["stages"] and not any(p["kind"] == "first_update" for p in inv["penalties"]):
            self._lose(run, inv, FIRST_UPDATE_PENALTY, "first_update")
        run.emit("service_restored", incident=inv["incident_id"], service=inv["service"], agent_id=lead,
                 on_time=run.tick <= inv["restore_due"])
        run.emit("status_published", incident=inv["incident_id"], stage="recovered", on_time=True, automatic=True)
        for tid in list(inv["links"]):
            ticket = run.ticket(tid)
            if ticket["status"] not in ("closed", "resolved"):
                self._retest(run, ticket, inv)

    def confirmation_accepted(self, run, ticket, item) -> bool:
        source = ticket.get("resolved_by") or ticket.get("incident_id")
        if item.get("solution_id") != "investigation" or not source:
            return False
        return corr.investigation(run, source)["service"] == self.service_of(ticket)

    def _unlink(self, run, payload: Dict[str, Any]) -> None:
        ticket = run.ticket(payload["ticket_id"])
        if ticket.get("incident_id") and corr.investigation(run, ticket["incident_id"]).get("fixed_tick") is not None:
            raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])
        corr.unlink(run, ticket)

    def on_ticket_refused(self, run, ticket) -> None:
        ticket["resolved_by"] = None
        if ticket.get("incident_id"):
            corr.unlink(run, ticket, reason="refused")

    # ------------------------------------------------------------ clock
    def _lose(self, run, inv, points: int, kind: str) -> None:
        state = run.mode_state
        state["confidence"] = max(0, state["confidence"] - points)
        entry = {"tick": run.tick, "incident_id": inv["incident_id"], "kind": kind, "points": points}
        inv["penalties"].append(entry)
        state["losses"].append(entry)
        run.emit("confidence_lost", incident=inv["incident_id"], reason=kind, points=points,
                 confidence=state["confidence"])

    def on_tick(self, run) -> None:
        for inv in corr.investigations(run):
            kinds = {p["kind"] for p in inv["penalties"]}
            if inv["status"] != "recovered":
                if "investigating" not in inv["stages"] and run.tick > inv["first_update_due"] and "first_update" not in kinds:
                    self._lose(run, inv, FIRST_UPDATE_PENALTY, "first_update")
                if run.tick > inv["restore_due"] and "late_restore" not in kinds:
                    self._lose(run, inv, LATE_RESTORE_PENALTY, "late_restore")
            if inv["status"] == "stabilizing" and inv["fixed_tick"] < run.tick:
                if inv["relapse_pending"] and inv["healthy"] == 1:
                    inv["relapse_pending"] = False
                    inv["relapses"] += 1
                    inv["healthy"] = 0
                    run.emit("service_relapsed", incident=inv["incident_id"], service=inv["service"])
                    continue
                inv["healthy"] += 1
                if inv["healthy"] >= STABLE_TICKS:
                    self._restore(run, inv)

    def all_arrived(self, run) -> bool:
        return not run.data["arrivals"]

    def should_end(self, run) -> bool:
        if run.mode_state["confidence"] <= 0:
            return True
        return self.all_arrived(run) and all(o["met"] for o in self.objectives(run))

    # ------------------------------------------------------------ projection
    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        extra = super().public_ticket_extra(run, ticket)
        extra["resolved_by"] = ticket.get("resolved_by")
        return extra

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        return {"useful_question": "scope"} if "scope" not in ticket["asked"] else {}

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        led = self.lead_of(run, agent["agent_id"])
        return {"lead_enabled": bool(agent.get("lead_enabled")), "leading": led["incident_id"] if led else None}

    def next_due(self, run, inv) -> Optional[Dict[str, Any]]:
        if inv["status"] == "recovered":
            return None
        if "investigating" not in inv["stages"]:
            return {"kind": "first_update", "tick": inv["first_update_due"]}
        return {"kind": "restore", "tick": inv["restore_due"]}

    def public_investigation(self, run, inv) -> Dict[str, Any]:
        public = {k: v for k, v in inv.items() if k not in ("cause_id", "linked_ever", "relapse_pending")}
        public["next_due"] = self.next_due(run, inv)
        public["stage_ready"] = self._stage_ready(inv)
        return public

    @staticmethod
    def _stage_ready(inv) -> Optional[str]:
        """The next update the record already supports (what the panel offers to publish)."""
        if inv["status"] == "recovered":
            return None
        for stage in STAGE_ORDER:
            if stage in inv["stages"]:
                continue
            if stage == "investigating":
                return stage if inv["ack_tick"] is not None and inv["links"] else None
            if stage == "identified":
                return stage if inv["hypothesis"] and inv["hypothesis"]["status"] == "sustained" else None
            return stage if inv["mitigation_tick"] is not None else None
        return None

    def public_state(self, run) -> Dict[str, Any]:
        base = super().public_state(run)
        state = run.mode_state
        base.update({
            "script_version": SCRIPT_VERSION,
            "causes": list(CAUSES), "runbooks": list(RUNBOOKS),
            "confidence": state["confidence"], "min_confidence": MIN_CONFIDENCE,
            "losses": list(state["losses"]),
            "leads": [a["agent_id"] for a in run.data["agents"] if a.get("lead_enabled")],
            "stages": list(STAGE_ORDER),
            "incidents_total": len(run.params["incidents"]),
            "incidents_started": sum(1 for w in state["waves"] if w["incident_id"]),
            "estimate": self.score_parts(run) if state["score"] is None else None,
            "score": state["score"],
            "end_reason": state["end_reason"],
            # the rack is down until the fix, degraded while under watch, healthy once restored
            "service_status": {inv["service"]: ("degraded" if inv["status"] == "stabilizing" else "down")
                               for inv in corr.investigations(run) if inv["status"] != "recovered"},
        })
        return base

    # ------------------------------------------------------------ result
    def score_parts(self, run) -> Dict[str, Any]:
        invs = corr.investigations(run)
        restored = sum(1 for i in invs if i["status"] == "recovered" and i["recovered_tick"] <= i["restore_due"])
        first = sum(1 for i in invs if "investigating" in i["stages"] and i["stages"]["investigating"] <= i["first_update_due"])
        in_sla = sum(1 for t in run.data["tickets"] if t["status"] == "closed" and not t["resolution_violated"])
        confidence = run.mode_state["confidence"]
        return {"restored_on_time": restored, "first_updates_on_time": first, "closed_in_sla": in_sla,
                "confidence": confidence, "total": 100 * restored + 30 * first + 10 * in_sla + confidence,
                "restore_minutes": 5 * sum((i["recovered_tick"] or run.tick) - i["opened_tick"] for i in invs)}

    def objectives(self, run) -> List[Dict[str, Any]]:
        invs = corr.investigations(run)
        expected = len(run.params["incidents"])
        restored = [i for i in invs if i["status"] == "recovered"]
        open_tickets = [t["ticket_id"] for t in run.data["tickets"] if t["status"] != "closed"]
        missing_updates = [{"incident_id": i["incident_id"], "stages": [s for s in STAGE_ORDER if s not in i["stages"]]}
                           for i in invs if any(s not in i["stages"] for s in STAGE_ORDER)]
        complete = expected - len(missing_updates) - (expected - len(invs))
        confidence = run.mode_state["confidence"]
        return [
            {"id": "services_restored", "target": expected, "value": len(restored), "met": len(restored) == expected},
            {"id": "all_closed", "target": 0, "value": len(open_tickets), "tickets": open_tickets,
             "met": not open_tickets and self.all_arrived(run)},
            {"id": "updates_published", "target": expected, "value": complete, "missing": missing_updates,
             "met": complete == expected},
            {"id": "confidence", "target": MIN_CONFIDENCE, "value": confidence, "met": confidence >= MIN_CONFIDENCE},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        return {"restored_on_time": self.score_parts(run)["restored_on_time"]}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        victory = all(o["met"] for o in objectives)
        state = run.mode_state
        score = self.score_parts(run)
        state["score"] = score
        state["end_reason"] = ("confidence_zero" if state["confidence"] <= 0 else
                               "all_done" if victory and run.tick < run.data["end_tick"] else "time_up")
        invs = corr.investigations(run)
        insights: List[Dict[str, Any]] = []
        missing = next(o for o in objectives if o["id"] == "updates_published")["missing"]
        if missing:
            insights.append({"id": "missing_updates", "count": sum(len(m["stages"]) for m in missing),
                             "tickets": [m["incident_id"] for m in missing], "missing": missing,
                             "effect": "defeat", "try": "publish_each_stage"})
        late_first = [p["incident_id"] for p in state["losses"] if p["kind"] == "first_update"]
        if late_first:
            insights.append({"id": "late_first_update", "count": len(late_first), "tickets": late_first,
                             "effect": "confidence", "try": "lead_then_link_then_publish"})
        late_restore = [p["incident_id"] for p in state["losses"] if p["kind"] == "late_restore"]
        if late_restore:
            insights.append({"id": "late_restore", "count": len(late_restore), "tickets": late_restore,
                             "effect": "confidence", "try": "split_the_team"})
        refused = [t["ticket_id"] for t in run.data["tickets"] if t["refusals"]]
        if refused:
            insights.append({"id": "wrong_links", "count": len(refused), "tickets": refused,
                             "effect": "refusals_or_retests", "try": "compare_symptoms"})
        relapsed = [i["incident_id"] for i in invs if i["relapses"]]
        if relapsed:
            insights.append({"id": "relapses", "count": len(relapsed), "tickets": relapsed, "effect": "stability_watch",
                             "try": "watch_stability"})
        if victory and not insights:
            insights.append({"id": "clean_crisis", "count": 0, "effect": "none", "try": "raise_difficulty"})
        timeline = []
        for inv in invs:
            timeline.append({"incident_id": inv["incident_id"], "service": inv["service"], "opened": inv["opened_tick"],
                             "lead": [h["tick"] for h in inv["lead_history"]], "stages": dict(inv["stages"]),
                             "fixed": inv["fixed_tick"], "restored": inv["recovered_tick"],
                             "restore_due": inv["restore_due"], "first_update_due": inv["first_update_due"],
                             "relapses": inv["relapses"], "penalties": list(inv["penalties"])})
        return {"outcome": "victory" if victory else "defeat", "objectives": objectives, "insights": insights,
                "summary": {"score": score, "timeline": timeline, "end_reason": state["end_reason"],
                            "quality": self._quality(run), "script_version": SCRIPT_VERSION,
                            "ranking_key": [score["total"], score["closed_in_sla"], -score["restore_minutes"], -run.tick]}}

    def _quality(self, run) -> List[Dict[str, Any]]:
        out = []
        for inv in corr.investigations(run):
            related = [t["ticket_id"] for t in run.data["tickets"] if self.service_of(t) == inv["service"]]
            out.append({"incident_id": inv["incident_id"], **corr.link_quality(run, inv, related)})
        return out
