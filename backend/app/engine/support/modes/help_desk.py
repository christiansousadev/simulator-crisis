"""M01 - Help desk (``help_desk``): one 08:00-16:00 shift coordinating the service desk.

Audit: audits/reports/implementacoes/M01/README.md
"""

from typing import Any, Dict, List, Literal

from pydantic import Field

from app.engine.support import correlation as corr
from app.engine.support import events as deck_mod
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES
from app.engine.support.commands import InvestigationId, TicketId, TicketPayload, _Payload
from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode, arrival_ticks
from app.engine.support.run import SupportError

P1_CASES = ("sales_outage", "company_network")
ROUTINE_CASES = ("print_queue", "account_access", "slow_device", "erp_profile", "finance_network", "sales_terminal")
EVENT_OPTIONS = tuple(sorted({o for c in deck_mod.CARDS.values() for o in c["options"]}))


class RespondEventPayload(_Payload):
    event_id: str = Field(pattern=r"^E-[0-9]{2}$")
    option_id: Literal[EVENT_OPTIONS]  # type: ignore[valid-type]


class LinkReport(_Payload):
    ticket_id: TicketId
    incident_id: InvestigationId


class ContactGroup(_Payload):
    incident_id: InvestigationId
    ticket_ids: List[TicketId] = Field(min_length=1, max_length=18)
    template_id: Literal["acknowledge", "investigating"]


GROUP_ACTIONS = {
    "open_investigation": TicketPayload, "link_incident": LinkReport,
    "unlink_incident": TicketPayload, "publish_group": ContactGroup,
}


class HelpDeskMode(SupportMode):
    mode_id = "help_desk"
    group = "support"
    rules_version = "1.0.0"
    reference_seed = 101
    exposed = True
    capabilities = ("triage", "contact", "assignment", "escalation", "breaks", "events", "correlation")
    allowed_actions = COMMON_ACTIONS | {"respond_event"} | set(GROUP_ACTIONS)
    DIFFICULTY_TABLE = {
        "intern": {"tickets": 10, "staff": ["N1", "N1", "N2", "N3"], "min_closed": 7, "min_sla": 70, "min_csat": 65,
                   "hints": True, "hide_ambiguous_impact": False},
        "standard": {"tickets": 14, "staff": ["N1", "N1", "N2", "N3"], "min_closed": 11, "min_sla": 80, "min_csat": 75,
                     "hints": False, "hide_ambiguous_impact": False},
        "chaos": {"tickets": 18, "staff": ["N1", "N2", "N3"], "min_closed": 15, "min_sla": 85, "min_csat": 80,
                  "hints": False, "hide_ambiguous_impact": True},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        total = params["tickets"]
        ticks = arrival_ticks(total)
        midpoint_index = 1 + (total - 2) // 2  # the arrival at tick 36
        collective = run.rng.choice(P1_CASES)
        other_p1 = P1_CASES[1] if collective == P1_CASES[0] else P1_CASES[0]
        pool: List[str] = []
        plan: List[str] = []
        for index in range(total):
            if index == 0:
                plan.append("print_queue")
            elif index == 1:
                plan.append("sales_terminal")
            elif index == midpoint_index:
                plan.append(collective)
            elif run.data["difficulty"] == "chaos" and index == total - 2:
                plan.append(other_p1)
            else:
                if not pool:
                    pool = list(ROUTINE_CASES)
                    run.rng.shuffle(pool)
                plan.append(pool.pop())
        for tick, case_id in zip(ticks, plan, strict=True):
            run.add_arrival(tick, case_id)
        run.mode_state.update({"explained_categories": [], "planned_tickets": total, "collective_tick": ticks[midpoint_index],
                               "blocked_until": None})
        if params.get("events"):
            # B04 training with unexpected events: 1/2/3 cards drawn by the seed
            deck_mod.build_deck(run, self.capabilities)

    def validate_state(self, run) -> None:
        if not isinstance(run.mode_state.get("explained_categories"), list):
            raise ValueError("help_desk mode_state")

    # ------------------------------------------------------------ B04 events
    def command_handler(self, action: str):
        if action == "respond_event":
            return lambda run, payload: deck_mod.respond(run, payload, self.apply_event)
        if action in GROUP_ACTIONS:
            return lambda run, payload: self._group(run, action, payload)
        return None

    def payload_models(self):
        return {"respond_event": RespondEventPayload, **GROUP_ACTIONS}

    @staticmethod
    def _group(run, action, payload):
        # A desk investigation is a working hypothesis. No shared cause or fix
        # is inferred from symptoms, and each ticket still needs confirmation.
        if action == "publish_group":
            group = corr.investigation(run, payload["incident_id"])
            ids = payload["ticket_ids"]
            if len(ids) != len(set(ids)) or not set(ids).issubset(group["links"]):
                raise SupportError("not_linked")
            # Validate the entire audience before recording anyone's response.
            for tid in ids:
                run._open_ticket_or_fail(tid)
            for tid in ids:
                run._cmd_publish_update({"ticket_id": tid, "template_id": payload["template_id"]})
            return
        ticket = run._open_ticket_or_fail(payload["ticket_id"])
        if action == "unlink_incident":
            corr.unlink(run, ticket)
            return
        if ticket.get("incident_id"):
            raise SupportError("already_linked", ticket_id=ticket["ticket_id"])
        if ticket["status"] == "resolved":
            raise SupportError("ticket_awaiting_confirmation", ticket_id=ticket["ticket_id"])
        if action == "open_investigation":
            group = corr.open_investigation(run, cause_id="unconfirmed", origin="desk")
        else:
            group = corr.investigation(run, payload["incident_id"])
        corr.link(run, ticket, group)

    def on_tick(self, run) -> None:
        for agent in run.data["agents"]:
            if agent.get("off_until") is not None and run.tick >= agent["off_until"]:
                agent["shift_state"] = "on_shift"
                agent["off_until"] = None
                run.emit("agent_back", agent_id=agent["agent_id"])
        if run.mode_state.get("deck"):
            deck_mod.tick_deck(run, self.apply_event)

    def validate_solution(self, run, ticket, agent, solution) -> None:
        blocked = run.mode_state.get("blocked_until")
        if blocked is not None and run.tick < blocked:
            raise SupportError("power_outage", until=blocked)

    # the help desk has closed ticket counts: a card never ADDS tickets, it converts or moves cases
    # already planned (non-P1, earliest first). With nothing left to convert the queue stays as planned.
    def _planned(self, run, count: int, prefer: str = ""):
        future = [a for a in run.data["arrivals"] if CASES[a["case_id"]].priority != "P1" and a["tick"] > run.tick]
        future.sort(key=lambda a: (CASES[a["case_id"]].priority != prefer, a["tick"]))
        return future[:count]

    def _convert(self, run, count: int, case_id: str, *, when=None, prefer: str = "P4", **extra):
        chosen = self._planned(run, count, prefer)
        for arrival in chosen:
            arrival.update(case_id=case_id, tick=run.tick if when is None else when, **extra)
            arrival.pop("priority", None)
            arrival.pop("deadlines", None)
        before = len(run.data["tickets"])
        run._emit_arrivals(run.tick)
        return run.data["tickets"][before:] if when is None else chosen

    def _reserve(self, run, tier: str, kind: str, ticks: int, **extra):
        free = [a for a in run.data["agents"] if a["tier"] == tier and run.agent_busy_reason(a) is None]
        if not free:
            return None
        run.start_task(free[0], kind, ticks, **extra)
        return free[0]["agent_id"]

    @staticmethod
    def _auto_response(run, ticket, template: str) -> None:
        ticket["first_response_tick"] = run.tick
        ticket["updates"].append(template)
        run.log(ticket, run.tick, "update", template=template, first_response=True, repeated=False)

    def on_task_complete(self, run, task) -> None:
        # onboarding session: the two new hires leave with working access and confirm individually
        if task["kind"] == "onboarding":
            for tid in task.get("tickets", []):
                ticket = run.ticket(tid)
                if ticket["status"] in ("new", "triaged") and not ticket.get("agent_id"):
                    run.mark_resolved(ticket, solution_id="access_recovery", agent_id=task["agent_id"])

    def apply_event(self, run, event, option: str):
        code = event["code"]
        if code == "monday_rush":
            # two planned cases arrive now; preparing the triage means both already got an answer
            moved = self._planned(run, 2, prefer="P3")
            for arrival in moved:
                arrival["tick"] = run.tick
            before = len(run.data["tickets"])
            run._emit_arrivals(run.tick)
            tickets = run.data["tickets"][before:]
            if option == "prepare_triage":
                for t in tickets:
                    self._auto_response(run, t, "acknowledge")
            return {"tickets": [t["ticket_id"] for t in tickets]}
        if code == "back_from_vacation":
            tickets = self._convert(run, 2, "account_access")
            if option == "group_notice":
                for t in tickets:
                    self._auto_response(run, t, "acknowledge")
            return {"tickets": [t["ticket_id"] for t in tickets]}
        if code == "sick_leave":
            on = [a for a in run.data["agents"] if a.get("shift_state", "on_shift") == "on_shift"]
            tiers = [a["tier"] for a in on]
            candidates = [a for a in on if tiers.count(a["tier"]) > 1]
            if not candidates:
                return {"skipped": "coverage"}
            agent = sorted(candidates, key=lambda a: (TIER_RANK[a["tier"]], a["agent_id"]))[-1]
            if agent.get("ticket_id"):
                held = run.ticket(agent["ticket_id"])
                run.release_agent(held)
                if held["status"] in ("assigned", "in_progress"):
                    held["status"] = "triaged"
            for task in [t for t in run.data["tasks"] if t["agent_id"] == agent["agent_id"]]:
                run.data["tasks"].remove(task)
                if task.get("ticket_id"):
                    run.ticket(task["ticket_id"])["solution_task_id"] = None
            agent.update(shift_state="off", off_until=run.tick + 12)
            return {"agent_id": agent["agent_id"], "until": run.tick + 12}
        if code == "power_outage":
            if option == "switch_backup" and self._reserve(run, "N2", "backup_power", 2):
                return {"backup": True}
            run.mode_state["blocked_until"] = run.tick + 6
            return {"blocked_until": run.tick + 6}
        if code == "new_hires":
            tickets = self._convert(run, 2, "account_access")
            ids = [t["ticket_id"] for t in tickets]
            if option == "onboarding" and ids:
                agent_id = self._reserve(run, "N1", "onboarding", 3, tickets=ids)
                return {"tickets": ids, "agent_id": agent_id}
            return {"tickets": ids}
        if code == "erp_update":
            when = run.tick + 12 if option == "postpone" else None
            moved = self._convert(run, 2, "erp_profile", when=when)
            return {"arrival_tick": when if when is not None else run.tick, "count": len(moved)}
        if code == "director_urgent":
            tickets = self._convert(run, 1, "account_access", requester={"name": "Diretoria", "sector": "operations"})
            if not tickets:
                return {"skipped": "no_planned"}
            ticket = tickets[0]
            if option == "explain_deadline":
                self._auto_response(run, ticket, "eta")
            else:
                free = sorted((a for a in run.data["agents"] if run.agent_busy_reason(a) is None),
                              key=lambda a: TIER_RANK[a["tier"]])
                if free:
                    ticket.update(status="assigned", agent_id=free[0]["agent_id"], last_agent_id=free[0]["agent_id"],
                                  category_declared="access", priority_declared=ticket["priority_effective"])
                    free[0]["ticket_id"] = ticket["ticket_id"]
                    run.log(ticket, run.tick, "assigned", agent_id=free[0]["agent_id"])
            return {"ticket_id": ticket["ticket_id"]}
        if code == "month_close":
            # watching the batch prevents the slow report; without it one planned case becomes an ERP complaint
            if option == "watch_batch":
                agent_id = self._reserve(run, "N2", "batch_watch", 2)
                if agent_id:
                    return {"agent_id": agent_id}
            tickets = self._convert(run, 1, "erp_profile")
            return {"tickets": [t["ticket_id"] for t in tickets]}
        return {}

    def public_state(self, run):
        state = {"events": deck_mod.public_deck(run), "blocked_until": run.mode_state.get("blocked_until")}
        if "open_investigation" in self.allowed_actions:
            state["suggestions"] = corr.suggestions(run, lambda t: t["report_id"])
        return state

    # ------------------------------------------------------------ hints (intern)
    def on_triaged(self, run, ticket) -> None:
        if run.params.get("hints"):
            category = CASES[ticket["case_id"]].category
            explained = run.mode_state["explained_categories"]
            if category not in explained:
                explained.append(category)

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        case = CASES[ticket["case_id"]]
        hint: Dict[str, Any] = {}
        if case.useful_question not in ticket["asked"]:
            hint["useful_question"] = case.useful_question
        if case.category not in run.mode_state["explained_categories"]:
            hint["explain_priority"] = case.priority
            hint["category"] = case.category
        return hint

    # ------------------------------------------------------------ objectives and result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        m = run.metrics()
        open_p1 = [t["ticket_id"] for t in run.data["tickets"] if t["priority_effective"] == "P1" and t["status"] != "closed"]
        return [
            {"id": "closed", "target": params["min_closed"], "value": m["closed"], "met": m["closed"] >= params["min_closed"]},
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"],
             "numerator": m["sla"]["numerator"], "denominator": m["sla"]["denominator"],
             "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
            {"id": "csat", "target": params["min_csat"], "value": m["csat"]["value"],
             "denominator": m["csat"]["denominator"], "met": metrics_mod.meets_minimum(m["csat"], params["min_csat"])},
            {"id": "no_open_p1", "target": 0, "value": len(open_p1), "tickets": open_p1, "met": not open_p1},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        """First-contact closures, the same count as the FCR numerator (M11 Analyst N1)."""
        return {"first_contact_closures": int(run.metrics()["fcr"]["numerator"])}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        victory = all(o["met"] for o in objectives)
        return {
            "outcome": "victory" if victory else "defeat",
            "objectives": objectives,
            "insights": self.insights(run, objectives),
        }

    @staticmethod
    def insights(run, objectives: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        tickets = run.data["tickets"]
        found: List[Dict[str, Any]] = []
        late_response = [t["ticket_id"] for t in tickets if t["response_violated"]]
        late_closure = [t["ticket_id"] for t in tickets if t["resolution_violated"]]
        refused = [t["ticket_id"] for t in tickets if t["refusals"]]
        escalated_badly = [t["ticket_id"] for t in tickets if t["bad_escalations"]]
        tired = sum(1 for a in run.data["agents"] if a["energy"] < 20)
        if late_response:
            found.append({"id": "late_responses", "count": len(late_response), "tickets": late_response[:6],
                          "effect": "csat_and_sla", "try": "answer_first"})
        if late_closure:
            found.append({"id": "late_closures", "count": len(late_closure), "tickets": late_closure[:6],
                          "effect": "sla", "try": "prioritize_by_deadline"})
        if refused:
            found.append({"id": "refused_solutions", "count": len(refused), "tickets": refused[:6],
                          "effect": "reopen_and_csat", "try": "ask_useful_question"})
        if escalated_badly:
            found.append({"id": "unneeded_escalations", "count": len(escalated_badly), "tickets": escalated_badly[:6],
                          "effect": "csat", "try": "keep_with_qualified"})
        if tired:
            found.append({"id": "tired_team", "count": tired, "effect": "slower_work", "try": "schedule_breaks"})
        open_p1 = next((o for o in objectives if o["id"] == "no_open_p1"), None)
        if open_p1 and not open_p1["met"]:
            found.append({"id": "p1_open", "count": open_p1["value"], "tickets": open_p1["tickets"],
                          "effect": "defeat", "try": "escalate_p1_to_n3"})
        if not found:
            found.append({"id": "clean_shift", "count": 0, "effect": "none", "try": "raise_difficulty"})
        return found
