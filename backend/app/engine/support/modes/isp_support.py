"""M06 - Internet provider (``isp_support``): the operations centre of a fictitious provider for one shift.

Audit: audits/reports/implementacoes/M06/README.md

The desk side reuses the M01 queue, contact and individual solutions. What is new here is a small
simulated network (a shared transit link feeding three areas, each with a distribution point and a
local link, 600 fictitious subscribers), readings taken by an N2/N3, declared outages with linked
reports, one field crew for repair missions (M03-style trip, one at a time), the transit recovery
by failover or by the provider, area updates that count as first response only for the reports they
reach, restoration that retests every linked subscriber, and the subscriber-minutes measured per
interval with each subscriber counted once. Nothing here talks to real equipment.
"""

from typing import Any, Dict, List, Literal, Optional, Set

from pydantic import Field, model_validator

from app.engine.support import events as deck_mod
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES, UPDATE_TEMPLATES
from app.engine.support.commands import AgentId, TicketId, _Payload
from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode
from app.engine.support.modes.help_desk import RespondEventPayload
from app.engine.support.run import SupportError

SCRIPT_VERSION = "isp-1"
AREAS = {"C": 300, "N": 200, "S": 100}
AREA_NAME = {"C": "center", "N": "north", "S": "south"}
SEGMENTS = ("transit", "center_pop", "center_link", "north_pop", "north_link", "south_pop", "south_link")
SEGMENT_AREAS = {"transit": ("C", "N", "S"), "center_pop": ("C",), "center_link": ("C",), "north_pop": ("N",),
                 "north_link": ("N",), "south_pop": ("S",), "south_link": ("S",)}
INDIVIDUAL = ("isp_wifi", "isp_registration", "isp_billing")
TOTAL_SUBSCRIBERS = sum(AREAS.values())
BUDGET = 150_000
CREW_ID = "F-01"
# private agenda of the area events (the player only sees symptoms and readings)
EVENTS = {
    "A": {"tick": 12, "segment": "north_pop", "signal": "optical_loss", "repair": {"out": 2, "work": 3, "back": 2, "cents": 30_000},
          "reports": [("N001", "P2"), ("N002", "P2"), ("N003", "P2"), ("N004", "P2")]},
    "B": {"tick": 13, "local": "N005", "reports": [("N005", "P3")]},
    "C": {"tick": 42, "segment": "transit", "signal": "transit_down",
          "reports": [(f"{a}{n:03d}", "P1") for a in ("C", "N", "S") for n in (11, 12)]},
    "D": {"tick": 43, "segment": "south_pop", "signal": "power_lost", "repair": {"out": 2, "work": 1, "back": 2, "cents": 40_000},
          "reports": [("S021", "P2"), ("S022", "P2"), ("S023", "P2")]},
}
RESERVED = {sub for e in EVENTS.values() for sub, _p in e["reports"]}
FAILOVER = {"ticks": 2, "cents": 60_000}
PROVIDER_TICKS = 8


class InspectPayload(_Payload):
    segment_id: Literal[SEGMENTS]  # type: ignore[valid-type]
    agent_id: AgentId


class DeclarePayload(_Payload):
    segment_id: Literal[SEGMENTS]  # type: ignore[valid-type]
    evidence_id: str = Field(pattern=r"^RD-\d{3}$")


class LinkPayload(_Payload):
    ticket_id: TicketId
    incident_id: str = Field(pattern=r"^OUT-\d{2}$")


class UnlinkPayload(_Payload):
    ticket_id: TicketId


class DispatchRepairPayload(_Payload):
    incident_id: str = Field(pattern=r"^OUT-\d{2}$")
    crew_id: str = Field(pattern=r"^F-\d{2}$")


class RecoveryPayload(_Payload):
    incident_id: str = Field(pattern=r"^OUT-\d{2}$")
    method: Literal["failover", "provider"]
    agent_id: AgentId


class IspPublishPayload(_Payload):
    ticket_id: Optional[TicketId] = None
    incident_id: Optional[str] = Field(default=None, pattern=r"^OUT-\d{2}$")
    template_id: Literal[UPDATE_TEMPLATES]  # type: ignore[valid-type]

    @model_validator(mode="after")
    def _one_target(self):
        if (self.ticket_id is None) == (self.incident_id is None):
            raise ValueError("ticket_id or incident_id")
        return self


def subscriber_of(ticket) -> str:
    return next(t[4:] for t in ticket["tags"] if t.startswith("sub:"))


class IspSupportMode(SupportMode):
    mode_id = "isp_support"
    group = "operations"
    rules_version = "1.0.0"
    reference_seed = 606
    exposed = True
    capabilities = ("triage", "contact", "assignment", "readings", "outages", "field_crew", "recovery", "impact",
                    "isp", "events")
    allowed_actions = COMMON_ACTIONS | {"inspect_segment", "declare_outage", "link_incident", "unlink_incident",
                                        "dispatch_repair", "request_recovery", "respond_event"}
    DIFFICULTY_TABLE = {
        "intern": {"individual": 6, "_faults": ["A", "B"], "min_closed": 9, "min_sla": 70, "min_csat": 65,
                   "max_impact": 18_000, "hints": True},
        "standard": {"individual": 9, "_faults": ["A", "B", "C"], "min_closed": 17, "min_sla": 80, "min_csat": 75,
                     "max_impact": 30_000, "hints": False},
        "chaos": {"individual": 12, "_faults": ["A", "B", "C", "D"], "min_closed": 24, "min_sla": 85, "min_csat": 80,
                  "max_impact": 36_000, "hints": False},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        for index, tier in enumerate(("N1", "N1", "N2", "N3")):
            run.data["agents"].append({"agent_id": f"A-{index + 1:02d}", "name": ("Rafa Lima", "Bia Santos", "Theo Araujo",
                                                                               "Lia Campos")[index],
                                       "tier": tier, "role": "agent", "specialties": [], "work_mode": "onsite",
                                       "shift_state": "on_shift", "energy": 100, "ticket_id": None, "worked_ticks": 0,
                                       "seat": index})
        n = params["individual"]
        pool = [f"{a}{i:03d}" for a, count in AREAS.items() for i in range(1, count + 1) if f"{a}{i:03d}" not in RESERVED]
        subscribers = run.rng.sample(pool, n)
        for i in range(n):
            tick = (72 * i) // (n - 1)
            run.add_arrival(tick, INDIVIDUAL[i % 3], tags=[f"sub:{subscribers[i]}", "isp:individual"],
                            requester={"name": subscribers[i], "sector": AREA_NAME[subscribers[i][0]]})
        for key in params["_faults"]:
            event = EVENTS[key]
            case = "isp_device" if key == "B" else "isp_area"
            for sub, priority in event["reports"]:
                run.add_arrival(event["tick"], case, priority=priority, tags=[f"sub:{sub}", f"isp:event:{key}"],
                                requester={"name": sub, "sector": AREA_NAME[sub[0]]})
            run.schedule(event["tick"], "isp_fault", event=key)
        run.mode_state.update({
            "script_version": SCRIPT_VERSION,
            "segments": {s: {"status": "ok", "since": None} for s in SEGMENTS},
            "faults": {}, "local_faults": {}, "readings": [], "reading_seq": 0, "outages": [], "outage_seq": 0,
            "missions": [], "mission_seq": 0, "recoveries": [], "balance": BUDGET, "charges": [],
            "impact": 0, "impact_log": [], "last_measured_tick": -1, "crew": {"crew_id": CREW_ID, "status": "base",
                                                                              "mission_id": None},
            "planned": n + sum(len(EVENTS[k]["reports"]) for k in params["_faults"]),
        })
        if params.get("events") is True:
            # The card accompanies the existing fibre failure. Do not add another fault or report.
            deck_mod.build_deck(run, self.capabilities, fixed=["internet_down"])
            start = EVENTS["A"]["tick"]
            deck_mod.deck(run)[0].update(warning_tick=start - deck_mod.WARNING_TICKS, start_tick=start,
                                         deadline_tick=start + deck_mod.DECISION_TICKS)
        self._measure(run)

    def validate_state(self, run) -> None:
        state = run.mode_state
        if state.get("script_version") != SCRIPT_VERSION or set(state.get("segments", {})) != set(SEGMENTS):
            raise ValueError("isp_support state")

    # ------------------------------------------------------------ network
    def offline(self, run) -> Set[str]:
        """Distinct subscribers without access right now (area faults plus local faults)."""
        state = run.mode_state
        out: Set[str] = set()
        for segment, info in state["segments"].items():
            if info["status"] != "ok":
                for area in SEGMENT_AREAS[segment]:
                    out.update(f"{area}{i:03d}" for i in range(1, AREAS[area] + 1))
        out.update(sub for sub, active in state["local_faults"].items() if active)
        return out

    def subscriber_offline(self, run, sub: str) -> bool:
        state = run.mode_state
        if state["local_faults"].get(sub):
            return True
        return any(info["status"] != "ok" and sub[0] in SEGMENT_AREAS[segment] for segment, info in state["segments"].items())

    def _measure(self, run) -> None:
        """Interval [t, t+1): 5 subscriber-minutes per distinct subscriber without access."""
        state = run.mode_state
        if run.tick >= run.data["end_tick"] or state["last_measured_tick"] >= run.tick:
            return
        offline = self.offline(run)
        count = len(offline)
        state["impact"] += 5 * count
        state["last_measured_tick"] = run.tick
        if count:
            state["impact_log"].append({"tick": run.tick, "offline": count,
                                        "by_area": {a: sum(1 for s in offline if s[0] == a) for a in AREAS}})

    def on_scheduled(self, run, item) -> None:
        state = run.mode_state
        kind = item["kind"]
        if kind == "isp_fault":
            event = EVENTS[item["event"]]
            if "segment" in event:
                state["segments"][event["segment"]] = {"status": event["signal"], "since": run.tick}
                state["faults"][item["event"]] = {"segment": event["segment"], "start": run.tick, "end": None}
            else:
                state["local_faults"][event["local"]] = True
                state["faults"][item["event"]] = {"local": event["local"], "start": run.tick, "end": None}
        elif kind == "provider_recovery":
            self._restore_segment(run, item["segment"], item["incident_id"])
            for rec in state["recoveries"]:
                if rec["incident_id"] == item["incident_id"] and rec["method"] == "provider":
                    rec["done_tick"] = run.tick

    def _restore_segment(self, run, segment: str, incident_id: Optional[str]) -> None:
        state = run.mode_state
        if state["segments"][segment]["status"] == "ok":
            return
        state["segments"][segment] = {"status": "ok", "since": run.tick}
        for fault in state["faults"].values():
            if fault.get("segment") == segment and fault["end"] is None:
                fault["end"] = run.tick
        outage = next((o for o in state["outages"] if o["incident_id"] == incident_id), None)
        if outage:
            outage.update(status="restored", restored_tick=run.tick)
        run.emit("segment_restored", segment=segment, incident=incident_id)
        self._retest_linked(run)

    def _retest_linked(self, run) -> None:
        """Every report linked to a restored outage is retested; one still without signal keeps waiting."""
        state = run.mode_state
        restored = {o["incident_id"] for o in state["outages"] if o["status"] == "restored"}
        for ticket in run.data["tickets"]:
            if (ticket.get("incident_id") not in restored or ticket["status"] in ("resolved", "closed")
                    or ticket["pending_question"] or ticket["solution_task_id"]):
                continue
            sub = subscriber_of(ticket)
            area_down = any(info["status"] != "ok" and sub[0] in SEGMENT_AREAS[seg] for seg, info in state["segments"].items())
            if area_down:
                if "waiting_other_fault" not in [h["kind"] for h in ticket["history"][-1:]]:
                    run.log(ticket, run.tick, "waiting_other_fault")
                continue
            if ticket.get("agent_id"):
                run.release_agent(ticket)
            run.mark_resolved(ticket, solution_id="isp_recovery", agent_id=None)

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        if action == "respond_event":
            return lambda run, payload: deck_mod.respond(run, payload, self._regional_check)
        return {"inspect_segment": self._inspect, "declare_outage": self._declare, "link_incident": self._link,
                "unlink_incident": self._unlink, "dispatch_repair": self._dispatch, "request_recovery": self._recovery,
                "publish_update": self._publish, "apply_solution": self._solve}.get(action)

    def payload_models(self) -> Dict[str, Any]:
        return {"inspect_segment": InspectPayload, "declare_outage": DeclarePayload, "link_incident": LinkPayload,
                "unlink_incident": UnlinkPayload, "dispatch_repair": DispatchRepairPayload, "request_recovery": RecoveryPayload,
                "publish_update": IspPublishPayload, "respond_event": RespondEventPayload}

    def _regional_check(self, run, event, option) -> Dict[str, Any]:
        """Use a current reading or an inspection already under way before booking an analyst."""
        segment = EVENTS["A"]["segment"]
        reading = next((r for r in reversed(run.mode_state["readings"]) if r["segment"] == segment
                        and r["tick"] >= event["start_tick"] and r["signal"] != "normal"), None)
        if reading:
            return {"segment_id": segment, "reading_id": reading["reading_id"], "agent_id": reading["agent_id"]}
        active = next((t for t in run.data["tasks"] if t["kind"] == "inspect_segment" and t["segment_id"] == segment), None)
        if active:
            return {"segment_id": segment, "agent_id": active["agent_id"]}
        analyst = next((a for a in run.data["agents"] if a["tier"] in ("N2", "N3") and run.agent_busy_reason(a) is None), None)
        if analyst is None:
            return {"segment_id": segment, "waiting": True}
        self._inspect(run, {"agent_id": analyst["agent_id"], "segment_id": segment})
        return {"segment_id": segment, "agent_id": analyst["agent_id"]}

    def _charge(self, run, key: str, cents: int, kind: str) -> None:
        state = run.mode_state
        if cents > state["balance"]:
            raise SupportError("insufficient_funds", balance=state["balance"], cost=cents)
        state["balance"] -= cents
        state["charges"].append({"key": key, "tick": run.tick, "kind": kind, "cents": -cents, "balance": state["balance"]})
        run.emit("isp_charge", charge=kind, cents=cents, balance=state["balance"])

    def _inspect(self, run, payload) -> None:
        agent = run.agent(payload["agent_id"])
        if TIER_RANK[agent["tier"]] < TIER_RANK["N2"]:
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required="N2")
        reason = run.agent_busy_reason(agent)
        if reason is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=reason)
        run.start_task(agent, "inspect_segment", 1, segment_id=payload["segment_id"], count_work=False)
        run.emit("inspection_started", agent_id=agent["agent_id"], segment=payload["segment_id"])

    def on_task_complete(self, run, task) -> None:
        state = run.mode_state
        if task["kind"] == "inspect_segment":
            state["reading_seq"] += 1
            segment = task["segment_id"]
            reading = {"reading_id": f"RD-{state['reading_seq']:03d}", "segment": segment, "tick": run.tick,
                       "signal": state["segments"][segment]["status"] if state["segments"][segment]["status"] != "ok" else "normal",
                       "agent_id": task["agent_id"]}
            state["readings"].append(reading)
            run.emit("segment_read", segment=segment, reading=reading["reading_id"], signal=reading["signal"])
        elif task["kind"] == "failover":
            rec = next(r for r in state["recoveries"] if r["task_id"] == task["task_id"])
            rec["done_tick"] = run.tick
            self._restore_segment(run, rec["segment"], rec["incident_id"])

    def _declare(self, run, payload) -> None:
        state = run.mode_state
        segment = payload["segment_id"]
        reading = next((r for r in state["readings"] if r["reading_id"] == payload["evidence_id"]), None)
        if reading is None or reading["segment"] != segment:
            raise SupportError("invalid_evidence", status=422, evidence_id=payload["evidence_id"])
        latest = [r for r in state["readings"] if r["segment"] == segment][-1]
        if latest["reading_id"] != reading["reading_id"] or reading["signal"] == "normal":
            raise SupportError("reading_not_abnormal", segment=segment)
        since = state["segments"][segment]["since"]
        if since is not None and reading["tick"] < since:
            # the segment changed after this reading (a repair or a new fault): read it again
            raise SupportError("reading_outdated", segment=segment, reading_tick=reading["tick"])
        if any(o["segment"] == segment and o["status"] != "restored" for o in state["outages"]):
            raise SupportError("outage_already_open", segment=segment)
        state["outage_seq"] += 1
        outage = {"incident_id": f"OUT-{state['outage_seq']:02d}", "segment": segment, "signal": reading["signal"],
                  "declared_tick": run.tick, "evidence_id": reading["reading_id"], "status": "open", "links": [],
                  "updates": [], "restored_tick": None, "mission_id": None, "recovery": None,
                  "areas": list(SEGMENT_AREAS[segment])}
        state["outages"].append(outage)
        run.emit("outage_declared", incident=outage["incident_id"], segment=segment, signal=reading["signal"])

    def outage(self, run, incident_id: str) -> Dict[str, Any]:
        found = next((o for o in run.mode_state["outages"] if o["incident_id"] == incident_id), None)
        if found is None:
            raise SupportError("unknown_incident", incident_id=incident_id)
        return found

    def _link(self, run, payload) -> None:
        ticket = run.ticket(payload["ticket_id"])
        outage = self.outage(run, payload["incident_id"])
        if ticket["status"] in ("closed", "resolved"):
            raise SupportError("ticket_closed", ticket_id=ticket["ticket_id"])
        if ticket["solution_task_id"]:
            raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])
        if ticket.get("incident_id"):
            raise SupportError("already_linked", ticket_id=ticket["ticket_id"], incident_id=ticket["incident_id"])
        if subscriber_of(ticket)[0] not in outage["areas"]:
            raise SupportError("area_not_compatible", ticket_id=ticket["ticket_id"], incident_id=outage["incident_id"])
        ticket["incident_id"] = outage["incident_id"]
        outage["links"].append(ticket["ticket_id"])
        run.log(ticket, run.tick, "linked", incident_id=outage["incident_id"])
        run.emit("ticket_linked", ticket_id=ticket["ticket_id"], incident=outage["incident_id"])
        if outage["status"] == "restored":
            self._retest_linked(run)

    def _unlink(self, run, payload) -> None:
        ticket = run.ticket(payload["ticket_id"])
        if not ticket.get("incident_id"):
            raise SupportError("not_linked", ticket_id=ticket["ticket_id"])
        outage = self.outage(run, ticket["incident_id"])
        outage["links"].remove(ticket["ticket_id"])
        ticket["incident_id"] = None
        run.log(ticket, run.tick, "unlinked", incident_id=outage["incident_id"])

    def _publish(self, run, payload) -> None:
        if payload.get("ticket_id"):
            run._cmd_publish_update({"ticket_id": payload["ticket_id"], "template_id": payload["template_id"]})
            return
        outage = self.outage(run, payload["incident_id"])
        reached = []
        for tid in outage["links"]:
            ticket = run.ticket(tid)
            if ticket["status"] == "closed":
                continue
            ticket["updates"].append(payload["template_id"])
            first = ticket["first_response_tick"] is None
            if first:
                ticket["first_response_tick"] = run.tick
            run.log(ticket, run.tick, "update", template=payload["template_id"], first_response=first, repeated=not first,
                    incident=outage["incident_id"])
            reached.append(tid)
        outage["updates"].append({"tick": run.tick, "template_id": payload["template_id"], "reached": reached})
        run.emit("area_update", incident=outage["incident_id"], template=payload["template_id"], reached=len(reached))

    def _dispatch(self, run, payload) -> None:
        state = run.mode_state
        outage = self.outage(run, payload["incident_id"])
        if payload["crew_id"] != CREW_ID:
            raise SupportError("unknown_crew", crew_id=payload["crew_id"])
        event = next((EVENTS[k] for k, f in state["faults"].items() if f.get("segment") == outage["segment"] and "repair" in EVENTS[k]), None)
        if event is None:
            raise SupportError("repair_not_applicable", incident_id=outage["incident_id"])
        if outage["mission_id"] is not None:
            raise SupportError("mission_already_sent", incident_id=outage["incident_id"])
        if state["crew"]["status"] != "base":
            raise SupportError("crew_busy", crew_id=CREW_ID, mission=state["crew"]["mission_id"])
        repair = event["repair"]
        state["mission_seq"] += 1
        mission_id = f"MS-{state['mission_seq']:02d}"
        self._charge(run, f"mission/{mission_id}", repair["cents"], "repair")
        arrive = run.tick + repair["out"]
        fixed = arrive + repair["work"]
        back = fixed + repair["back"]
        mission = {"mission_id": mission_id, "incident_id": outage["incident_id"], "segment": outage["segment"],
                   "dispatched_tick": run.tick, "arrive_tick": arrive, "repair_end": fixed, "back_tick": back,
                   "phase": "outbound", "cents": repair["cents"]}
        state["missions"].append(mission)
        outage["mission_id"] = mission_id
        state["crew"] = {"crew_id": CREW_ID, "status": "mission", "mission_id": mission_id}
        run.emit("repair_dispatched", incident=outage["incident_id"], mission=mission_id, arrive=arrive, back=back)

    def _recovery(self, run, payload) -> None:
        state = run.mode_state
        outage = self.outage(run, payload["incident_id"])
        if outage["segment"] != "transit":
            raise SupportError("recovery_not_applicable", incident_id=outage["incident_id"])
        if outage["recovery"] is not None or outage["status"] == "restored":
            raise SupportError("recovery_already_requested", incident_id=outage["incident_id"])
        agent = run.agent(payload["agent_id"])
        if agent["tier"] != "N3":
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required="N3")
        reason = run.agent_busy_reason(agent)
        if reason is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=reason)
        record: Dict[str, Any] = {"incident_id": outage["incident_id"], "segment": "transit", "method": payload["method"],
                                  "tick": run.tick, "done_tick": None, "task_id": None}
        if payload["method"] == "failover":
            self._charge(run, f"failover/{outage['incident_id']}", FAILOVER["cents"], "failover")
            task = run.start_task(agent, "failover", FAILOVER["ticks"], count_work=False)
            record["task_id"] = task["task_id"]
            record["due"] = task["end_tick"]
        else:
            # the N3 only opens the request with the provider and is free again at once
            run.schedule(run.tick + PROVIDER_TICKS, "provider_recovery", segment="transit", incident_id=outage["incident_id"])
            record["due"] = run.tick + PROVIDER_TICKS
        outage["recovery"] = payload["method"]
        state["recoveries"].append(record)
        run.emit("recovery_requested", incident=outage["incident_id"], method=payload["method"], due=record["due"])

    # ------------------------------------------------------------ rules hooks
    @staticmethod
    def _can_retest(run, ticket) -> bool:
        # A missed area report can be confirmed individually after service returns.
        # Offer the same check for look-alikes, without disclosing the hidden case.
        return (ticket["report_id"] == "no_internet" and ticket["status"] == "in_progress"
                and not ticket["incident_id"] and not ticket["solution_task_id"]
                and any(o["status"] == "restored" and subscriber_of(ticket)[0] in o["areas"]
                        and ticket["created_tick"] <= o["restored_tick"] for o in run.mode_state["outages"]))

    def _solve(self, run, payload) -> None:
        if payload["solution_id"] != "isp_recovery":
            run._cmd_apply_solution(payload)
            return
        ticket = run.ticket(payload["ticket_id"])
        if not self._can_retest(run, ticket):
            raise SupportError("solution_not_offered", ticket_id=ticket["ticket_id"], solution_id="isp_recovery")
        ticket["attempts"] += 1
        ticket["last_solution_id"] = "isp_recovery"
        run.mark_resolved(ticket, solution_id="isp_recovery", agent_id=ticket["agent_id"])

    def validate_solution(self, run, ticket, agent, solution) -> None:
        if ticket.get("incident_id"):
            raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])

    def confirmation_accepted(self, run, ticket, item) -> bool:
        sub = subscriber_of(ticket)
        case = CASES[ticket["case_id"]]
        if item.get("solution_id") == "isp_recovery":
            # the area is back, but a subscriber with a local fault still has no access
            return case.case_id == "isp_area" and not self.subscriber_offline(run, sub)
        accepted = item.get("solution_id") == case.solution_id and case.case_id != "isp_area"
        if accepted and case.case_id == "isp_device":
            run.mode_state["local_faults"][sub] = False
            fault = run.mode_state["faults"].get("B")
            if fault and fault["end"] is None:
                fault["end"] = run.tick
            # the device is on again, but an area fault may still keep the line down
            return not self.subscriber_offline(run, sub)
        return accepted

    def on_ticket_refused(self, run, ticket) -> None:
        if ticket.get("incident_id"):
            outage = self.outage(run, ticket["incident_id"])
            if ticket["ticket_id"] in outage["links"]:
                outage["links"].remove(ticket["ticket_id"])
            ticket["incident_id"] = None
            run.log(ticket, run.tick, "unlinked", incident_id=outage["incident_id"], reason="refused")

    def ticket_has_intervention(self, run, ticket) -> bool:
        return bool(ticket.get("incident_id"))

    # ------------------------------------------------------------ clock
    def on_tick(self, run) -> None:
        state = run.mode_state
        if state.get("deck"):
            for event in deck_mod.deck(run):
                if event["status"] == "resolved" and event["effect"].get("waiting"):
                    event["effect"] = self._regional_check(run, event, event["choice"])
            deck_mod.tick_deck(run, self._regional_check)
        for mission in state["missions"]:
            if mission["phase"] == "outbound" and run.tick >= mission["arrive_tick"]:
                mission["phase"] = "repair"
                run.emit("crew_arrived", mission=mission["mission_id"])
            if mission["phase"] == "repair" and run.tick >= mission["repair_end"]:
                mission["phase"] = "return"
                self._restore_segment(run, mission["segment"], mission["incident_id"])
            if mission["phase"] == "return" and run.tick >= mission["back_tick"]:
                mission["phase"] = "done"
                state["crew"] = {"crew_id": CREW_ID, "status": "base", "mission_id": None}
                run.emit("crew_back", mission=mission["mission_id"])
        # a report linked to a restored outage that was waiting for another fault is retested now
        self._retest_linked(run)
        self._measure(run)

    # ------------------------------------------------------------ projection
    def extra_ticket_actions(self, run, ticket) -> List[str]:
        if ticket["status"] in ("closed", "resolved"):
            return []
        return ["unlink_incident"] if ticket.get("incident_id") else ["link_incident"]

    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        sub = subscriber_of(ticket)
        extra = {"subscriber": sub, "area": AREA_NAME[sub[0]], "waiting_other_fault": bool(
            ticket.get("incident_id") and ticket["status"] not in ("resolved", "closed")
            and any(o["incident_id"] == ticket["incident_id"] and o["status"] == "restored" for o in run.mode_state["outages"]))}
        if self._can_retest(run, ticket):
            extra["solutions"] = [{"solution_id": "isp_recovery", "min_tier": "N1", "ticks": 0, "onsite": False},
                                  *run.offered_solutions(ticket)]
        return extra

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        case = CASES[ticket["case_id"]]
        return {"useful_question": case.useful_question} if case.useful_question not in ticket["asked"] else {}

    def public_state(self, run) -> Dict[str, Any]:
        state = run.mode_state
        offline = self.offline(run)
        crew_mission = next((m for m in state["missions"] if m["mission_id"] == state["crew"]["mission_id"]), None)
        return {
            "script_version": SCRIPT_VERSION, "areas": {AREA_NAME[a]: n for a, n in AREAS.items()},
            "events": deck_mod.public_deck(run),
            # what the monitor shows: each segment's observed state is the last reading, not the private agenda
            "segments": [{"segment_id": s, "areas": [AREA_NAME[a] for a in SEGMENT_AREAS[s]],
                          "last_reading": next((r for r in reversed(state["readings"]) if r["segment"] == s), None)}
                         for s in SEGMENTS],
            "readings": state["readings"][-20:],
            "outages": [dict(o) for o in state["outages"]],
            "missions": [dict(m) for m in state["missions"]],
            "crew": {**state["crew"], "mission": dict(crew_mission) if crew_mission else None},
            "recoveries": list(state["recoveries"]),
            "balance": state["balance"], "budget": BUDGET, "charges": list(state["charges"]),
            "prices": {"failover": FAILOVER["cents"], "failover_ticks": FAILOVER["ticks"], "provider_ticks": PROVIDER_TICKS},
            "impact": state["impact"], "max_impact": run.params["max_impact"],
            "availability": round(100 * (1 - state["impact"] / 288_000), 2),
            # the operations centre sees how many lines dropped (the network alarm), never which fault it is
            "offline_now": len(offline),
            "offline_by_area": {AREA_NAME[a]: sum(1 for s in offline if s[0] == a) for a in AREAS},
            "impact_log": state["impact_log"][-24:],
        }

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        return {}

    # ------------------------------------------------------------ result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        state = run.mode_state
        m = run.metrics()
        down = [s for s, info in state["segments"].items() if info["status"] != "ok"]
        open_p1 = [t["ticket_id"] for t in run.data["tickets"] if t["priority_effective"] == "P1" and t["status"] != "closed"]
        return [
            {"id": "closed", "target": params["min_closed"], "value": m["closed"], "met": m["closed"] >= params["min_closed"]},
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"], "numerator": m["sla"]["numerator"],
             "denominator": m["sla"]["denominator"], "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
            {"id": "csat", "target": params["min_csat"], "value": m["csat"]["value"], "denominator": m["csat"]["denominator"],
             "met": metrics_mod.meets_minimum(m["csat"], params["min_csat"])},
            {"id": "impact", "target": params["max_impact"], "value": state["impact"], "met": state["impact"] <= params["max_impact"]},
            {"id": "segments_ok", "target": 0, "value": len(down), "met": not down},
            {"id": "no_open_p1", "target": 0, "value": len(open_p1), "tickets": open_p1, "met": not open_p1},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        north = next((o for o in run.mode_state["outages"] if o["segment"] == "north_pop" and o["status"] == "restored"), None)
        return {"north_fiber_restored": int(north is not None)}

    def evaluate(self, run) -> Dict[str, Any]:
        state = run.mode_state
        objectives = self.objectives(run)
        victory = all(o["met"] for o in objectives)
        faults = []
        for key, fault in state["faults"].items():
            end = fault["end"] if fault["end"] is not None else run.tick
            faults.append({"event": key, "segment": fault.get("segment"), "local": fault.get("local"), "start": fault["start"],
                           "end": fault["end"], "minutes": 5 * (end - fault["start"])})
        first_comm = [o["updates"][0]["tick"] - o["declared_tick"] for o in state["outages"] if o["updates"]]
        summary = {"faults": faults, "impact": state["impact"], "availability": round(100 * (1 - state["impact"] / 288_000), 2),
                   "spent": BUDGET - state["balance"], "still_offline": len(self.offline(run)),
                   "first_update_minutes": [5 * x for x in first_comm], "impact_log": state["impact_log"],
                   "script_version": SCRIPT_VERSION}
        insights: List[Dict[str, Any]] = []
        if state["impact"] > run.params["max_impact"]:
            insights.append({"id": "impact_over", "count": state["impact"], "effect": "defeat", "try": "declare_and_repair_early"})
        waited = [r for r in state["recoveries"] if r["method"] == "provider"]
        if waited:
            insights.append({"id": "provider_wait", "count": PROVIDER_TICKS * 5, "effect": "impact", "try": "consider_failover"})
        refused = [t["ticket_id"] for t in run.data["tickets"] if t["refusals"]]
        if refused:
            insights.append({"id": "local_fault_refused", "count": len(refused), "tickets": refused, "effect": "refusals_or_retests",
                             "try": "ask_what_the_device_shows"})
        if victory and not insights:
            insights.append({"id": "clean_network", "count": 0, "effect": "none", "try": "raise_difficulty"})
        return {"outcome": "victory" if victory else "defeat", "objectives": objectives, "insights": insights, "summary": summary}
