"""M04 - Night shift (``night_shift``): 22:00-06:00 with a reduced team and a hand-off to the morning.

Audit: audits/reports/implementacoes/M04/README.md

The night reuses validated rules instead of copying them: the 00:00 wave is the M02 investigation
(delegated to :class:`TechnicalInvestigationMode` over the same ``mode_state`` keys) and the 02:00
rack call is an M03 visit (delegated to :class:`FieldSupportMode`). This module adds what is new:
the inherited ticket, the on-call N3 paged remotely, breaks that must keep someone on site, the
sales warning, the vendor pending item and the hand-off report validated on the server.
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.engine.support import correlation as corr
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES, FIELD_PARTS
from app.engine.support.commands import _Payload
from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode
from app.engine.support.modes.field_support import FieldSupportMode
from app.engine.support.modes.technical_investigation import SCENARIO as INV_SCENARIO
from app.engine.support.modes.technical_investigation import TechnicalInvestigationMode
from app.engine.support.run import SupportError

NIGHT_START_MINUTE = 22 * 60
DATE_CHANGE_TICK = 24
HANDOFF_OPEN_TICK = 84
WARNING_TICK = 62
VENDOR_TICK = 90
VENDOR_ETA_TICK = 102
FOLLOW_UP_WINDOW = (96, 108)
COVERAGE_TICKS = 12
ON_SITE_TIERS = ("N1", "N2")
EXTRA_CASES = ("slow_device", "account_access")
WAVE_SCENARIO = "session_loss"

PAGE_REASONS = ("investigation", "critical_incident", "preventive_warning", "field_backup")
HANDOFF_ACTIONS = ("retest", "contact_requester", "continue_diagnosis", "confirm_resolution", "follow_up_vendor")
# fictitious members of the morning shift (never agents of this night)
NEXT_SHIFT = (
    {"owner_id": "D-01", "name": "Lia Campos", "tier": "N1"},
    {"owner_id": "D-02", "name": "Caio Freitas", "tier": "N2"},
    {"owner_id": "D-03", "name": "Vera Lins", "tier": "N3"},
)

# hour-by-hour script of the reference night (seed 404 varies requesters and the rack service)
SCRIPT = (
    {"tick": 0, "case_id": "erp_profile", "kind": "inherited"},
    {"tick": 12, "case_id": "print_queue", "kind": "desk"},
    {"tick": 24, "case_id": None, "kind": "wave"},
    {"tick": 48, "case_id": "field_rack_link", "kind": "field"},
    {"tick": 66, "case_id": "sales_outage", "kind": "critical"},
    {"tick": VENDOR_TICK, "case_id": "print_queue", "kind": "vendor"},
)


class PageSpecialistPayload(_Payload):
    reason_id: Literal[PAGE_REASONS]  # type: ignore[valid-type]


class HandoffEntry(_Payload):
    ticket_id: str = Field(pattern=r"^T-\d{3,4}$")
    next_owner_id: str = Field(pattern=r"^D-0[1-3]$")
    next_action_id: Literal[HANDOFF_ACTIONS]  # type: ignore[valid-type]
    follow_up_tick: int = Field(ge=0, le=200)


class HandoffPayload(_Payload):
    entries: List[HandoffEntry] = Field(min_length=1, max_length=20)


def _has_tag(ticket: Dict[str, Any], prefix: str) -> bool:
    return any(tag.startswith(prefix) for tag in ticket.get("tags", []))


class NightShiftMode(SupportMode):
    mode_id = "night_shift"
    group = "support"
    rules_version = "1.0.0"
    reference_seed = 404
    exposed = True
    capabilities = ("triage", "contact", "assignment", "breaks", "evidence", "correlation", "hypothesis", "runbooks",
                    "visits", "on_call", "handoff")
    allowed_actions = COMMON_ACTIONS | {
        "collect_evidence", "link_incident", "unlink_incident", "submit_hypothesis", "apply_runbook",
        "dispatch_visit", "recall_visit", "order_part", "page_specialist", "handoff_shift",
    }
    DIFFICULTY_TABLE = {
        "intern": {"tickets": 10, "staff": ["N1", "N2", "N3"], "energy": 60, "n3_wait": 1, "pages": 4, "extras": [],
                   "min_sla": 70, "context_lines": 2, "restock_ticks": 4, "max_pending": 2, "hints": True,
                   "start_minute": NIGHT_START_MINUTE},
        "standard": {"tickets": 12, "staff": ["N1", "N2", "N3"], "energy": 40, "n3_wait": 2, "pages": 3,
                     "extras": [18, 54], "min_sla": 80, "context_lines": 5, "restock_ticks": 4, "max_pending": 2,
                     "hints": False, "start_minute": NIGHT_START_MINUTE},
        "chaos": {"tickets": 14, "staff": ["N1", "N2", "N3"], "energy": 25, "n3_wait": 3, "pages": 2,
                  "extras": [18, 36, 54, 72], "min_sla": 85, "context_lines": 9, "restock_ticks": 4, "max_pending": 2,
                  "hints": False, "start_minute": NIGHT_START_MINUTE},
    }

    def __init__(self) -> None:
        self.inv = TechnicalInvestigationMode()
        self.field = FieldSupportMode()

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        for agent in run.data["agents"]:
            if agent["tier"] == "N3":
                # on call from home: keeps its energy between pages and never walks to a desk
                agent.update(energy=80, shift_state="on_call", work_mode="remote")
            else:
                agent["energy"] = params["energy"]
        plan = [dict(step) for step in SCRIPT]
        for index, tick in enumerate(params["extras"]):
            plan.append({"tick": tick, "case_id": EXTRA_CASES[index % 2], "kind": "extra"})
        plan.sort(key=lambda s: s["tick"])
        for step in plan:
            kind = step["kind"]
            if kind == "inherited":
                # opened six ticks before the shift and already answered: 18 ticks left to resolve
                run.add_arrival(step["tick"], step["case_id"], created_tick=-6, first_response_tick=-5,
                                status="triaged", category_declared="erp", priority_declared="P3",
                                tags=["night:inherited"])
            elif kind == "wave":
                spec = INV_SCENARIO[WAVE_SCENARIO]
                cases = [spec["shared"]] * 4 + [spec["local"]]
                run.rng.shuffle(cases)
                for case_id in cases:
                    run.add_arrival(step["tick"], case_id, tags=["wave:0", f"scenario:{WAVE_SCENARIO}", "night:wave"])
            elif kind == "field":
                service = run.rng.choice(("srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"))
                run.add_arrival(step["tick"], step["case_id"], tags=["loc:rack", f"svc:{service}", "night:field"])
            elif kind == "vendor":
                # waiting for a fictitious vendor that answers at 06:30, after the night
                run.add_arrival(step["tick"], step["case_id"], status="waiting_external", first_response_tick=step["tick"],
                                category_declared="printing", priority_declared="P4",
                                tags=["night:vendor", f"eta:{VENDOR_ETA_TICK}"])
            else:
                run.add_arrival(step["tick"], step["case_id"], tags=[f"night:{kind}"])
        # M03 stock: one network cable at the base; other parts can be ordered (capacity one)
        stock = {p: {"free": 1 if p == "network_cable" else 0, "reserved": 0, "consumed": 0, "capacity": 1}
                 for p in FIELD_PARTS}
        run.mode_state.update({
            # M02 keys (single wave at 00:00)
            "waves": [{"index": 0, "tick": DATE_CHANGE_TICK, "scenario": WAVE_SCENARIO, "incident_id": None}],
            "observations": {}, "obs_by_source": {}, "obs_seq": 0, "investigations": [], "inv_seq": 0,
            "wrong_actions": [],
            # M03 keys
            "stock": stock, "orders": [], "visits": [], "seq": 0, "destinations": {},
            # night
            "planned_tickets": len(plan) + 4,
            "specialist": {"status": "on_call", "pages_left": params["pages"], "wait": params["n3_wait"],
                           "paged_tick": None, "arrival_tick": None, "coverage_end": None, "pages": []},
            "warning": None,
            "handoff": {"open": False, "versions": [], "entries": {}},
            "break_waits": [],
            "inherited_age": 6,
        })

    def validate_state(self, run) -> None:
        state = run.mode_state
        if not isinstance(state.get("specialist"), dict) or not isinstance(state.get("handoff"), dict):
            raise ValueError("night_shift state")
        self.inv.validate_state(run)
        self.field.validate_state(run)

    # ------------------------------------------------------------ ticket kinds
    @staticmethod
    def is_wave(ticket) -> bool:
        return _has_tag(ticket, "wave:")

    @staticmethod
    def is_field(ticket) -> bool:
        return _has_tag(ticket, "loc:")

    @staticmethod
    def is_vendor(ticket) -> bool:
        return _has_tag(ticket, "night:vendor")

    @staticmethod
    def kind_of(ticket) -> str:
        tag = next((t for t in ticket.get("tags", []) if t.startswith("night:")), "night:desk")
        return tag[len("night:"):]

    def on_ticket_opened(self, run, ticket) -> None:
        if self.is_wave(ticket):
            self.inv.on_ticket_opened(run, ticket)
        elif self.is_field(ticket):
            self.field.on_ticket_opened(run, ticket)
        elif _has_tag(ticket, "night:inherited"):
            run.log(ticket, run.tick, "inherited", age_ticks=run.mode_state["inherited_age"],
                    first_response=ticket["first_response_tick"])
        elif self.is_vendor(ticket):
            run.log(ticket, run.tick, "waiting_external", eta=VENDOR_ETA_TICK)
        if run.mode_state["handoff"]["open"]:
            run.emit("handoff_incomplete", ticket_id=ticket["ticket_id"])

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        if action in ("collect_evidence", "link_incident", "unlink_incident", "submit_hypothesis", "apply_runbook"):
            inner = self.inv.command_handler(action)
            if action in ("collect_evidence", "link_incident"):
                return lambda run, payload: (self._require_wave(run, payload), inner(run, payload))
            return inner
        if action == "dispatch_visit":
            return self._dispatch
        if action in ("recall_visit", "order_part"):
            return self.field.command_handler(action)
        if action == "page_specialist":
            return self._page
        if action == "handoff_shift":
            return self._handoff
        return None

    def payload_models(self) -> Dict[str, Any]:
        return {**self.inv.payload_models(), **self.field.payload_models(),
                "page_specialist": PageSpecialistPayload, "handoff_shift": HandoffPayload}

    def _require_wave(self, run, payload) -> None:
        if not self.is_wave(run.ticket(payload["ticket_id"])):
            raise SupportError("not_in_investigation", ticket_id=payload["ticket_id"])

    @staticmethod
    def _on_site_cover(run, exclude: str) -> List[Dict[str, Any]]:
        """On-site technicians still at the desk: on shift, not on a break and not on a visit."""
        out = []
        for agent in run.data["agents"]:
            if agent["agent_id"] == exclude or agent["tier"] not in ON_SITE_TIERS:
                continue
            if agent.get("shift_state", "on_shift") != "on_shift":
                continue
            task = run.agent_task(agent["agent_id"])
            if task is not None and task["kind"] in ("break", "visit"):
                continue
            out.append(agent)
        return out

    def _dispatch(self, run, payload) -> None:
        ticket = run.ticket(payload["ticket_id"])
        if not self.is_field(ticket):
            raise SupportError("visit_not_needed", ticket_id=ticket["ticket_id"])
        if not self._on_site_cover(run, payload["agent_id"]):
            raise SupportError("coverage_required", agent_id=payload["agent_id"])
        self.field._dispatch(run, payload)

    def validate_break(self, run, agent) -> None:
        if agent["tier"] not in ON_SITE_TIERS:
            raise SupportError("remote_no_break", agent_id=agent["agent_id"])
        if not self._on_site_cover(run, agent["agent_id"]):
            raise SupportError("coverage_required", agent_id=agent["agent_id"])

    def _specialist_agent(self, run) -> Dict[str, Any]:
        return next(a for a in run.data["agents"] if a["tier"] == "N3")

    def _page(self, run, payload) -> None:
        spec = run.mode_state["specialist"]
        if spec["status"] != "on_call":
            raise SupportError("specialist_already_paged", status=spec["status"], arrival=spec["arrival_tick"],
                               coverage_end=spec["coverage_end"])
        if spec["pages_left"] < 1:
            raise SupportError("no_pages_left")
        arrival = run.tick + spec["wait"]
        spec.update(status="paged", pages_left=spec["pages_left"] - 1, paged_tick=run.tick, arrival_tick=arrival,
                    coverage_end=None)
        spec["pages"].append({"tick": run.tick, "reason_id": payload["reason_id"], "arrival_tick": arrival})
        run.schedule(arrival, "n3_arrival")
        run.emit("specialist_paged", agent_id=self._specialist_agent(run)["agent_id"], reason=payload["reason_id"],
                 arrival=arrival)

    def on_scheduled(self, run, item) -> None:
        if item["kind"] != "n3_arrival":
            return
        spec = run.mode_state["specialist"]
        agent = self._specialist_agent(run)
        agent["shift_state"] = "on_shift"
        spec.update(status="covering", coverage_end=run.tick + COVERAGE_TICKS)
        run.emit("specialist_online", agent_id=agent["agent_id"], until=spec["coverage_end"])

    # --- hand-off report
    @staticmethod
    def _stamp(ticket) -> str:
        """Changes that require reviewing an entry again: a reopening or a new owner."""
        return f"{ticket['refusals']}:{ticket['last_agent_id'] or '-'}"

    def _action_ok(self, ticket, action: str) -> bool:
        if ticket["status"] == "waiting_external":
            return action == "follow_up_vendor"
        if action == "follow_up_vendor":
            return False
        if ticket["status"] == "resolved":
            return action in ("confirm_resolution", "retest")
        return action in ("retest", "contact_requester", "continue_diagnosis")

    @staticmethod
    def _eta(ticket) -> Optional[int]:
        tag = next((t for t in ticket.get("tags", []) if t.startswith("eta:")), None)
        return int(tag[4:]) if tag else None

    def _validate_entry(self, run, ticket, entry) -> None:
        tid = ticket["ticket_id"]
        if ticket["status"] == "closed":
            raise SupportError("ticket_closed", ticket_id=tid)
        owner = next((m for m in NEXT_SHIFT if m["owner_id"] == entry["next_owner_id"]), None)
        if owner is None:
            raise SupportError("unknown_owner", status=422, owner_id=entry["next_owner_id"])
        required = self.required_owner_tier(ticket)
        if TIER_RANK[owner["tier"]] < TIER_RANK[required]:
            raise SupportError("owner_tier_too_low", ticket_id=tid, required=required)
        if not self._action_ok(ticket, entry["next_action_id"]):
            raise SupportError("handoff_action_incompatible", ticket_id=tid, action=entry["next_action_id"],
                               status=ticket["status"])
        low, high = FOLLOW_UP_WINDOW
        follow = entry["follow_up_tick"]
        if not low <= follow <= high:
            raise SupportError("follow_up_out_of_window", ticket_id=tid, low=low, high=high)
        eta = self._eta(ticket)
        if eta is not None and entry["next_action_id"] == "follow_up_vendor" and follow < eta:
            raise SupportError("follow_up_before_vendor", ticket_id=tid, eta=eta)
        due = ticket["resolution_due_tick"]
        if low <= due <= high and due >= run.tick and follow > due:
            # the original deadline is still reachable in the morning: the follow-up must keep it
            raise SupportError("follow_up_after_deadline", ticket_id=tid, due=due)

    @staticmethod
    def required_owner_tier(ticket) -> str:
        """Level the morning owner needs, from what the player can see: the ticket's current level
        (raised by escalations) and a declared P1, which only an N3 takes over."""
        tier = ticket["min_tier"]
        if ticket.get("priority_declared") == "P1" and TIER_RANK["N3"] > TIER_RANK[tier]:
            tier = "N3"
        return tier

    def _attachment(self, run, ticket) -> Dict[str, Any]:
        last_diag = None
        if ticket["answers"]:
            last_diag = {"kind": "answer", "id": ticket["answers"][-1]["answer_id"]}
        if ticket.get("last_solution_id"):
            last_diag = {"kind": "solution", "id": ticket["last_solution_id"]}
        visit = next((v for v in reversed(run.mode_state["visits"]) if v["ticket_id"] == ticket["ticket_id"]), None)
        if visit and visit.get("outcome"):
            last_diag = {"kind": "visit", "id": visit["outcome"]}
        return {"priority": ticket["priority_effective"], "status": ticket["status"], "history_len": len(ticket["history"]),
                "last_diagnosis": last_diag, "remaining_ticks": ticket["resolution_due_tick"] - run.tick,
                "resolution_due_tick": ticket["resolution_due_tick"], "external_eta": self._eta(ticket)}

    def _handoff(self, run, payload) -> None:
        handoff = run.mode_state["handoff"]
        if run.tick < HANDOFF_OPEN_TICK:
            raise SupportError("handoff_not_open", opens=HANDOFF_OPEN_TICK)
        seen = set()
        validated = []
        for entry in payload["entries"]:
            if entry["ticket_id"] in seen:
                raise SupportError("duplicate_entry", status=422, ticket_id=entry["ticket_id"])
            seen.add(entry["ticket_id"])
            ticket = run.ticket(entry["ticket_id"])  # an id outside this game is refused here
            self._validate_entry(run, ticket, entry)
            validated.append((ticket, entry))
        version = len(handoff["versions"]) + 1
        for ticket, entry in validated:
            handoff["entries"][ticket["ticket_id"]] = {
                **entry, "version": version, "tick": run.tick, "stamp": self._stamp(ticket),
                "attached": self._attachment(run, ticket),
            }
        handoff["versions"].append({"version": version, "tick": run.tick, "tickets": sorted(seen)})
        status = self.handoff_status(run)
        run.emit("handoff_saved", version=version, complete=status["complete"], missing=len(status["missing"]))

    def handoff_status(self, run) -> Dict[str, Any]:
        handoff = run.mode_state["handoff"]
        required = [t for t in run.data["tickets"] if t["status"] != "closed"]
        missing, stale, ok = [], [], []
        for ticket in required:
            entry = handoff["entries"].get(ticket["ticket_id"])
            if entry is None:
                missing.append(ticket["ticket_id"])
            elif entry["stamp"] != self._stamp(ticket) or not self._action_ok(ticket, entry["next_action_id"]):
                stale.append(ticket["ticket_id"])
            else:
                ok.append(ticket["ticket_id"])
        return {"required": [t["ticket_id"] for t in required], "missing": missing, "stale": stale, "ok": ok,
                "complete": not missing and not stale}

    # ------------------------------------------------------------ clock
    def on_tick(self, run) -> None:
        tick = run.tick
        self.field.on_tick(run)
        spec = run.mode_state["specialist"]
        if spec["status"] == "covering" and tick >= spec["coverage_end"]:
            agent = self._specialist_agent(run)
            if run.agent_task(agent["agent_id"]) is None:
                # the remote coverage ends once the work in progress is done; held tickets go back
                if agent.get("ticket_id"):
                    held = run.ticket(agent["ticket_id"])
                    run.release_agent(held)
                    if held["status"] in ("assigned", "in_progress"):
                        held["status"] = "triaged"
                    run.log(held, tick, "returned_to_queue", agent_id=agent["agent_id"])
                agent["shift_state"] = "on_call"
                spec.update(status="on_call", paged_tick=None, arrival_tick=None, coverage_end=None)
                run.emit("specialist_offline", agent_id=agent["agent_id"])
        if tick == WARNING_TICK and run.mode_state["warning"] is None:
            run.mode_state["warning"] = {"tick": tick, "kind": "sales_instability"}
            run.emit("sales_warning")
        if tick >= HANDOFF_OPEN_TICK and not run.mode_state["handoff"]["open"]:
            run.mode_state["handoff"]["open"] = True
            run.emit("handoff_opened")
        if tick == DATE_CHANGE_TICK:
            run.emit("date_changed", day=2)
        # tickets left waiting in the queue while an on-site technician rested (explained in the summary)
        resting = any((run.agent_task(a["agent_id"]) or {}).get("kind") == "break" for a in run.data["agents"])
        if resting:
            waits = run.mode_state["break_waits"]
            for ticket in run.data["tickets"]:
                if ticket["status"] in ("new", "triaged") and ticket["ticket_id"] not in waits:
                    waits.append(ticket["ticket_id"])

    def on_task_complete(self, run, task) -> None:
        if task["kind"] in ("collect", "runbook"):
            self.inv.on_task_complete(run, task)
        elif task["kind"] == "visit":
            self.field.on_task_complete(run, task)

    # ------------------------------------------------------------ rules hooks
    def validate_assignment(self, run, ticket, agent) -> None:
        spec = run.mode_state["specialist"]
        if agent["tier"] == "N3" and (spec["coverage_end"] is None or run.tick >= spec["coverage_end"]):
            raise SupportError("coverage_ended", agent_id=agent["agent_id"])

    def validate_solution(self, run, ticket, agent, solution) -> None:
        if self.is_field(ticket):
            raise SupportError("visit_required", ticket_id=ticket["ticket_id"])
        self.validate_assignment(run, ticket, agent)

    def agent_unavailable_reason(self, run, agent) -> Optional[str]:
        spec = run.mode_state["specialist"]
        if agent["tier"] == "N3" and spec["coverage_end"] is not None and run.tick >= spec["coverage_end"]:
            return "coverage_ended"
        return None

    def confirmation_accepted(self, run, ticket, item) -> bool:
        solution = item.get("solution_id")
        if solution == "investigation":
            return self.is_wave(ticket) and self.inv.is_shared(ticket)
        if self.is_field(ticket):
            return solution == "field_visit"
        return solution == CASES[ticket["case_id"]].solution_id

    def on_ticket_refused(self, run, ticket) -> None:
        if ticket.get("incident_id"):
            corr.unlink(run, ticket, reason="refused")

    def ticket_has_intervention(self, run, ticket) -> bool:
        if ticket.get("incident_id") and self.inv.ticket_has_intervention(run, ticket):
            return True
        return self.is_field(ticket) and self.field.ticket_has_intervention(run, ticket)

    # ------------------------------------------------------------ projection
    def extra_ticket_actions(self, run, ticket) -> List[str]:
        actions: List[str] = []
        if self.is_field(ticket):
            actions.extend(self.field.extra_ticket_actions(run, ticket))
        if self.is_wave(ticket) and ticket["status"] not in ("closed", "resolved", "waiting_external"):
            actions.append("unlink_incident" if ticket.get("incident_id") else "link_incident")
        if self.is_wave(ticket) and ticket["status"] in ("assigned", "in_progress") and ticket["agent_id"] \
                and TIER_RANK[run.agent(ticket["agent_id"])["tier"]] >= 2:
            actions.append("collect_evidence")
        return actions

    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        extra: Dict[str, Any] = {"night_kind": self.kind_of(ticket), "external_eta": self._eta(ticket),
                                 "handoff_min_tier": self.required_owner_tier(ticket)}
        if self.is_wave(ticket):
            extra.update(self.inv.public_ticket_extra(run, ticket))
        if self.is_field(ticket):
            extra.update(self.field.public_ticket_extra(run, ticket))
        return extra

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        if agent["tier"] == "N3":
            spec = run.mode_state["specialist"]
            return {"remote": True, "on_call_status": spec["status"], "arrival_tick": spec["arrival_tick"],
                    "coverage_end": spec["coverage_end"]}
        return {"remote": False, **self.field.public_agent_extra(run, agent)}

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        if self.is_wave(ticket):
            return self.inv.hints(run, ticket)
        if self.is_field(ticket):
            return self.field.hints(run, ticket)
        case = CASES[ticket["case_id"]]
        hint: Dict[str, Any] = {}
        if case.useful_question not in ticket["asked"]:
            hint["useful_question"] = case.useful_question
        if case.min_tier == "N3":
            hint["page_specialist"] = True
        return hint

    def public_state(self, run) -> Dict[str, Any]:
        state = run.mode_state
        inv = self.inv.public_state(run)
        field = self.field.public_state(run)
        handoff = state["handoff"]
        status = self.handoff_status(run)
        tick = run.tick
        return {
            **inv,
            **field,
            "day": 1 if tick < DATE_CHANGE_TICK else 2,
            "date_change_tick": DATE_CHANGE_TICK,
            "specialist": {k: v for k, v in state["specialist"].items()},
            "page_reasons": list(PAGE_REASONS),
            "warning": state["warning"],
            "handoff": {
                "open": handoff["open"], "opens_tick": HANDOFF_OPEN_TICK, "versions": handoff["versions"],
                "entries": handoff["entries"], "status": status, "actions": list(HANDOFF_ACTIONS),
                "window": list(FOLLOW_UP_WINDOW), "next_shift": [dict(m) for m in NEXT_SHIFT],
                # what changed since the last saved version (new tickets, reopenings, new owners)
                "changed_since_last": status["missing"] + status["stale"] if handoff["versions"] else [],
            },
            "vendor_eta_tick": VENDOR_ETA_TICK,
        }

    # ------------------------------------------------------------ objectives and result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        m = run.metrics()
        tickets = run.data["tickets"]
        critical_failed = [t["ticket_id"] for t in tickets if t["priority_effective"] in ("P1", "P2")
                           and not (t["status"] == "closed" and metrics_mod.resolution_met(t))]
        pending = [t["ticket_id"] for t in tickets if t["status"] != "closed"]
        status = self.handoff_status(run)
        return [
            {"id": "critical_on_time", "target": 0, "value": len(critical_failed), "tickets": critical_failed,
             "met": not critical_failed},
            {"id": "pending_max", "target": params["max_pending"], "value": len(pending), "tickets": pending,
             "met": len(pending) <= params["max_pending"]},
            {"id": "handoff_valid", "target": len(status["required"]), "value": len(status["ok"]),
             "tickets": status["missing"] + status["stale"], "met": status["complete"]},
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"], "numerator": m["sla"]["numerator"],
             "denominator": m["sla"]["denominator"], "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        """M11 coordinator mission: a won night with a valid hand-off."""
        status = self.handoff_status(run)
        return {"valid_handover": int(bool(run.mode_state["handoff"]["versions"]) and status["complete"])}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        tickets = run.data["tickets"]
        spec = run.mode_state["specialist"]
        late = [t for t in tickets if t["resolution_violated"] or (t["priority_effective"] in ("P1", "P2")
                                                                   and t["status"] != "closed")]
        insights: List[Dict[str, Any]] = []
        needs_n3 = [t["ticket_id"] for t in late if CASES[t["case_id"]].min_tier == "N3" or self.is_wave(t)]
        rested = [t["ticket_id"] for t in late if t["ticket_id"] in run.mode_state["break_waits"]
                  and t["ticket_id"] not in needs_n3]
        slow = [t["ticket_id"] for t in late if t["ticket_id"] not in needs_n3 and t["ticket_id"] not in rested]
        if needs_n3:
            insights.append({"id": "specialist_wait", "count": len(needs_n3), "tickets": needs_n3[:6], "effect": "sla",
                             "try": "page_on_warning", "pages": len(spec["pages"])})
        if rested:
            insights.append({"id": "break_timing", "count": len(rested), "tickets": rested[:6], "effect": "sla",
                             "try": "rest_before_peaks"})
        if slow:
            insights.append({"id": "slow_diagnosis", "count": len(slow), "tickets": slow[:6], "effect": "sla",
                             "try": "ask_useful_question"})
        status = self.handoff_status(run)
        if not status["complete"]:
            insights.append({"id": "handoff_missing", "count": len(status["missing"]) + len(status["stale"]),
                             "tickets": (status["missing"] + status["stale"])[:6], "effect": "defeat",
                             "try": "review_handoff"})
        if not insights:
            insights.append({"id": "clean_night", "count": 0, "effect": "none", "try": "raise_difficulty"})
        outcome = "victory" if all(o["met"] for o in objectives) else "defeat"
        handoff = run.mode_state["handoff"]
        report = [{"ticket_id": tid, **{k: v for k, v in entry.items() if k != "stamp"}}
                  for tid, entry in sorted(handoff["entries"].items()) if tid in status["required"]]
        return {"outcome": outcome, "objectives": objectives, "insights": insights,
                "summary": {"handoff": {"report": report, "versions": len(handoff["versions"]),
                                        "complete": status["complete"], "missing": status["missing"],
                                        "stale": status["stale"]},
                            "pages": spec["pages"]}}
