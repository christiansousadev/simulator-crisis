"""One support game in progress: the server-side authority of contracts B01, B02 and B03.

``SupportRun`` owns a plain, JSON-serializable block (``self.data``) that is persisted verbatim in
``GameSession.runtime_json["support"]``. It has its own random generator (seeded per run) so the
same seed, rules version, difficulty and command sequence reproduce the same game, independent of
the classic simulation and of real time. It never touches the network or SQL.
"""

import hashlib
import json
import random
from copy import deepcopy
from typing import Any, Callable, Dict, List, Optional, Tuple

from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES, SOLUTIONS, solutions_for_category
from app.engine.support.constants import (
    BREAK_RECOVERY_PER_TICK,
    BREAK_TICKS,
    DAY_START_MINUTE,
    ENERGY_MAX,
    PRIORITY_DEADLINES,
    PUBLIC_EVENT_LIMIT,
    RECEIPT_LIMIT,
    SUPPORT_BLOCK_VERSION,
    TICK_MINUTES,
    TICKET_STATUSES,
    TIER_RANK,
    TIRED_THRESHOLD,
    VARIANTS,
    clock_minute,
)


class SupportError(Exception):
    """A rejected decision. ``code`` is a stable, localizable identifier."""

    def __init__(self, code: str, status: Any = 409, **params: Any):
        super().__init__(code)
        if not isinstance(status, int):
            # ``status`` named in a call is the state of a ticket, event or contract (a message
            # parameter), never the HTTP status: keep it as a parameter and answer 409
            params = {"status": status, **params}
            status = 409
        self.code = code
        self.status = status
        self.params = params

    def detail(self) -> Dict[str, Any]:
        return {"code": self.code, "params": self.params}


# ---------------------------------------------------------------- helpers

def command_hash(action: str, payload: Dict[str, Any], expected_revision: int) -> str:
    raw = json.dumps({"a": action, "p": payload, "r": expected_revision}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _rng_from_state(state: Optional[List[Any]], seed: int) -> random.Random:
    rng = random.Random(seed)
    if state:
        version, internal, gauss = state
        rng.setstate((version, tuple(internal), gauss))
    return rng


def _rng_state(rng: random.Random) -> List[Any]:
    version, internal, gauss = rng.getstate()
    return [version, list(internal), gauss]


ACTIVE_TICKET_STATES = ("assigned", "in_progress")
AGENT_COUNTERS = ("service_ticks", "closed_count", "quality_count", "metrics_since_tick")


class SupportRun:
    """Live support game. All mutations go through ``command`` or ``advance``."""

    def __init__(self, data: Dict[str, Any]):
        self.data = data
        self.rng = _rng_from_state(data.get("rng_state"), data["seed"])
        # public events produced by the operation in progress (returned in the receipt)
        self._fresh_events: List[Dict[str, Any]] = []

    # ------------------------------------------------------------ identity

    @property
    def mode(self):
        from app.engine.support.modes import get_mode

        return get_mode(self.data["mode_id"])

    @property
    def run_id(self) -> str:
        return self.data["run_id"]

    @property
    def tick(self) -> int:
        return self.data["tick"]

    @property
    def revision(self) -> int:
        return self.data["revision"]

    @property
    def finished(self) -> bool:
        return self.data["phase"] == "finished"

    @property
    def mode_state(self) -> Dict[str, Any]:
        return self.data["mode_state"]

    @property
    def params(self) -> Dict[str, Any]:
        return self.data["params"]

    # ------------------------------------------------------------ creation / persistence

    @classmethod
    def create(
        cls,
        mode_id: str,
        *,
        run_id: str,
        difficulty: str,
        seed: int,
        player_id: str,
        variant: str = "standalone",
        mission_id: Optional[str] = None,
        challenge_id: Optional[str] = None,
        params_override: Optional[Dict[str, Any]] = None,
    ) -> "SupportRun":
        from app.engine.support.modes import get_mode

        mode = get_mode(mode_id)
        params = deepcopy(mode.difficulty_params(difficulty))
        if params_override:
            params.update(params_override)
        data: Dict[str, Any] = {
            "version": SUPPORT_BLOCK_VERSION,
            "run_id": run_id,
            "mode_id": mode_id,
            "variant": variant,
            "rules_version": mode.rules_version,
            "difficulty": difficulty,
            "seed": int(seed),
            "player_id": player_id,
            "mission_id": mission_id,
            "challenge_id": challenge_id,
            "params": params,
            "revision": 1,
            "tick": 0,
            "end_tick": params.get("end_tick", 96),
            "start_minute": params.get("start_minute", DAY_START_MINUTE),
            "phase": "running",
            "rng_state": None,
            "seq": {"ticket": 0, "task": 0, "event": 0, "sched": 0},
            "arrivals": [],
            "tickets": [],
            "agents": [],
            "tasks": [],
            "scheduled": [],
            "receipts": {},
            "receipt_order": [],
            "events": [],
            "decisions": [],
            "mode_state": {},
            "result": None,
        }
        run = cls(data)
        mode.setup(run)
        run._emit_arrivals(0)
        run._refresh_violations()
        run.data["rng_state"] = _rng_state(run.rng)
        run._fresh_events = []
        return run

    def to_dict(self) -> Dict[str, Any]:
        self.data["rng_state"] = _rng_state(self.rng)
        return deepcopy(self.data)

    @classmethod
    def from_dict(cls, block: Any) -> "SupportRun":
        """Validate a persisted block before it replaces anything. Raises ValueError."""
        from app.engine.support.modes import MODE_REGISTRY

        if not isinstance(block, dict) or block.get("version") != SUPPORT_BLOCK_VERSION:
            raise ValueError("Unknown support block version")
        required = {
            "run_id": str, "mode_id": str, "variant": str, "difficulty": str, "seed": int, "revision": int,
            "tick": int, "end_tick": int, "phase": str, "tickets": list, "agents": list, "tasks": list,
            "scheduled": list, "receipts": dict, "events": list, "mode_state": dict, "params": dict, "arrivals": list,
            "seq": dict, "receipt_order": list, "player_id": str, "rules_version": str, "decisions": list,
            "start_minute": int, "rng_state": list,
        }
        for key, kind in required.items():
            if not isinstance(block.get(key), kind):
                raise ValueError(f"Invalid support field {key}")
        if block["mode_id"] not in MODE_REGISTRY:
            raise ValueError("Unknown support mode")
        if block["variant"] not in VARIANTS or block["difficulty"] not in MODE_REGISTRY[block["mode_id"]].DIFFICULTY_TABLE:
            raise ValueError("Invalid support variant or difficulty")
        if any(not isinstance(block["seq"].get(k), int) for k in ("ticket", "task", "event", "sched")):
            raise ValueError("Invalid sequence counters")
        if (len(block["receipts"]) != len(block["receipt_order"])
                or set(block["receipts"]) != set(block["receipt_order"])):
            raise ValueError("Invalid command receipts")
        if block["phase"] not in ("running", "finished") or block["tick"] < 0 or block["revision"] < 1:
            raise ValueError("Invalid support phase")
        ticket_ids = set()
        for ticket in block["tickets"]:
            if (not isinstance(ticket, dict) or ticket.get("case_id") not in CASES
                    or not ticket.get("ticket_id") or ticket["ticket_id"] in ticket_ids
                    or ticket.get("status") not in TICKET_STATUSES):
                raise ValueError("Invalid ticket")
            ticket_ids.add(ticket["ticket_id"])
        agent_ids = {a.get("agent_id") for a in block["agents"] if isinstance(a, dict)}
        if None in agent_ids or len(agent_ids) != len(block["agents"]):
            raise ValueError("Invalid agents")
        for agent in block["agents"]:
            if not any(k in agent for k in AGENT_COUNTERS):
                continue  # Older saves have no attendance history. Start observing at the next interval.
            if (any(type(agent.get(k)) is not int or agent[k] < 0 for k in AGENT_COUNTERS)
                    or agent["quality_count"] > agent["closed_count"]
                    or agent["service_ticks"] + agent["metrics_since_tick"] > block["tick"]):
                raise ValueError("Invalid agent counters")
        for ticket in block["tickets"]:
            if ticket.get("agent_id") is not None and ticket["agent_id"] not in agent_ids:
                raise ValueError("Broken assignee reference")
        for agent in block["agents"]:
            if agent.get("ticket_id") is not None and agent["ticket_id"] not in ticket_ids:
                raise ValueError("Broken agent reference")
        for task in block["tasks"]:
            if (not isinstance(task, dict) or task.get("agent_id") not in agent_ids
                    or (task.get("ticket_id") and task.get("count_work", True) and task["ticket_id"] not in ticket_ids)):
                raise ValueError("Broken task reference")
        for item in block["scheduled"]:
            if (not isinstance(item, dict) or not isinstance(item.get("tick"), int)
                    or (item.get("resolved_agent_id") is not None and item["resolved_agent_id"] not in agent_ids)
                    or (item.get("kind") in ("answer", "confirm") and item.get("ticket_id") not in ticket_ids)):
                raise ValueError("Broken scheduled reference")
        run = cls(deepcopy(block))
        run.mode.validate_state(run)
        # Older clients could start remote work on a reserved visit or escalate a field ticket
        # to N3 on an N1/N2-only roster. Restore the dispatchable state without restarting trips.
        for ticket in run.data["tickets"]:
            if not run.needs_visit(ticket):
                continue
            if (ticket["status"] == "in_progress" and ticket.get("agent_id")
                    and run.agent_task(ticket["agent_id"]) is None):
                ticket["status"] = "assigned"
            if (ticket["status"] == "triaged" and ticket["min_tier"] == "N3"
                    and not run.has_tier("N3") and run.has_tier("N2")):
                ticket["min_tier"] = "N2"
        return run

    # ------------------------------------------------------------ lookups

    def ticket(self, ticket_id: Any) -> Dict[str, Any]:
        for ticket in self.data["tickets"]:
            if ticket["ticket_id"] == ticket_id:
                return ticket
        raise SupportError("unknown_ticket", ticket_id=ticket_id)

    def agent(self, agent_id: Any) -> Dict[str, Any]:
        for agent in self.data["agents"]:
            if agent["agent_id"] == agent_id:
                return agent
        raise SupportError("unknown_agent", agent_id=agent_id)

    def agent_task(self, agent_id: str) -> Optional[Dict[str, Any]]:
        return next((t for t in self.data["tasks"] if t["agent_id"] == agent_id), None)

    def has_tier(self, tier: str) -> bool:
        # An on-call specialist or a busy technician remains a valid escalation level.
        return any(a["tier"] == tier for a in self.data["agents"])

    def needs_visit(self, ticket: Dict[str, Any]) -> bool:
        return ticket["ticket_id"] in self.mode_state.get("destinations", {})

    def agent_busy_reason(self, agent: Dict[str, Any]) -> Optional[str]:
        if agent.get("shift_state", "on_shift") != "on_shift":
            return agent.get("shift_state")
        task = self.agent_task(agent["agent_id"])
        if task is not None:
            return task["kind"]
        if agent.get("ticket_id"):
            return "assigned"
        return self.mode.agent_unavailable_reason(self, agent)

    def _next_id(self, kind: str) -> int:
        self.data["seq"][kind] += 1
        return self.data["seq"][kind]

    # ------------------------------------------------------------ events and history

    def emit(self, kind: str, *, ticket_id: Optional[str] = None, agent_id: Optional[str] = None, **data: Any) -> None:
        event = {"seq": self._next_id("event"), "tick": self.tick, "kind": kind}
        if ticket_id:
            event["ticket_id"] = ticket_id
        if agent_id:
            event["agent_id"] = agent_id
        if data:
            event["data"] = data
        self.data["events"].append(event)
        del self.data["events"][:-PUBLIC_EVENT_LIMIT]
        self._fresh_events.append(event)

    @staticmethod
    def log(ticket: Dict[str, Any], tick: int, kind: str, **data: Any) -> None:
        entry = {"tick": tick, "kind": kind}
        entry.update(data)
        ticket["history"].append(entry)

    # ------------------------------------------------------------ ticket creation

    def add_arrival(self, tick: int, case_id: str, **extra: Any) -> None:
        """Schedule a future ticket (private). Modes build their whole plan at setup."""
        if case_id not in CASES:
            raise ValueError(case_id)
        requester = extra.pop("requester", None) or self._random_requester(CASES[case_id])
        channel = extra.pop("channel", None) or self.rng.choice(("phone", "chat", "email", "walk_in"))
        self.data["arrivals"].append({"tick": tick, "case_id": case_id, "requester": requester, "channel": channel, **extra})

    def _random_requester(self, case) -> Dict[str, Any]:
        from app.engine.support.cases import REQUESTER_NAMES, SECTORS

        name = self.rng.choice(REQUESTER_NAMES)
        sector = case.sector or self.rng.choice(SECTORS)
        return {"name": name, "sector": sector}

    def _emit_arrivals(self, tick: int) -> None:
        due = [a for a in self.data["arrivals"] if a["tick"] == tick]
        self.data["arrivals"] = [a for a in self.data["arrivals"] if a["tick"] != tick]
        for arrival in due:
            self.open_ticket(arrival)

    def open_ticket(self, arrival: Dict[str, Any]) -> Dict[str, Any]:
        case = CASES[arrival["case_id"]]
        number = self._next_id("ticket")
        priority = arrival.get("priority") or case.priority
        response_due, resolution_due = arrival.get("deadlines") or PRIORITY_DEADLINES[priority]
        created = arrival.get("created_tick", self.tick)
        ticket = {
            "ticket_id": f"T-{number:03d}",
            "case_id": case.case_id,
            "report_id": case.report_id,
            "requester": {"id": f"R-{number:03d}", **arrival["requester"]},
            "channel": arrival["channel"],
            "category_declared": None,
            "priority_declared": None,
            "priority_effective": priority,
            "created_tick": created,
            "response_due_tick": created + response_due,
            "resolution_due_tick": created + resolution_due,
            "first_response_tick": arrival.get("first_response_tick"),
            "resolved_tick": None,
            "closed_tick": None,
            "status": arrival.get("status", "new"),
            "prev_status": None,
            "agent_id": None,
            "last_agent_id": None,
            "incident_id": None,
            "min_tier": "N1",
            "escalations": [],
            "transfers": 0,
            "bad_escalations": 0,
            "attempts": 0,
            "refusals": 0,
            "confirmations": 0,
            "work_ticks": 0,
            "asked": [],
            "answers": [],
            "updates": [],
            "pending_question": None,
            "solution_task_id": None,
            "last_solution_id": None,
            "response_violated": False,
            "resolution_violated": False,
            "csat": None,
            "impact_known": not (case.ambiguous and self.params.get("hide_ambiguous_impact", False)),
            "tags": list(arrival.get("tags", [])),
            "history": [],
        }
        if arrival.get("category_declared"):
            ticket["category_declared"] = arrival["category_declared"]
            ticket["priority_declared"] = arrival.get("priority_declared", priority)
        self.log(ticket, self.tick, "opened", channel=ticket["channel"])
        self.data["tickets"].append(ticket)
        self.emit("ticket_arrived", ticket_id=ticket["ticket_id"], priority=priority, channel=ticket["channel"])
        self.mode.on_ticket_opened(self, ticket)
        return ticket

    # ------------------------------------------------------------ commands

    def command(
        self, *, command_id: str, run_id: str, expected_revision: int, action: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Apply one decision. Returns the receipt. Raises SupportError (no state change)."""
        if run_id != self.run_id:
            raise SupportError("run_not_active")
        digest = command_hash(action, payload, expected_revision)
        stored = self.data["receipts"].get(command_id)
        if stored is not None:
            if stored["hash"] != digest:
                raise SupportError("command_conflict")
            return deepcopy(stored["receipt"])
        if self.finished:
            raise SupportError("run_finished")
        if expected_revision != self.revision:
            raise SupportError("stale_revision", revision=self.revision)
        self.mode.guard_command(self, action)
        handler = self._handler(action)
        self._fresh_events = []
        handler(payload)
        self.data["revision"] += 1
        receipt = {
            "command_id": command_id,
            "run_id": self.run_id,
            "revision": self.revision,
            "action": action,
            "tick": self.tick,
            "events": deepcopy(self._fresh_events),
        }
        self.data["receipts"][command_id] = {"hash": digest, "receipt": receipt}
        self.data["receipt_order"].append(command_id)
        while len(self.data["receipt_order"]) > RECEIPT_LIMIT:
            self.data["receipts"].pop(self.data["receipt_order"].pop(0), None)
        # the decision log reproduces the game: same seed + same commands at the same ticks
        self.data["decisions"].append({"tick": self.tick, "action": action, "payload": payload})
        self._refresh_violations()
        self._fresh_events = []
        return deepcopy(receipt)

    def _handler(self, action: str) -> Callable[[Dict[str, Any]], None]:
        if action not in self.mode.allowed_actions:
            raise SupportError("action_not_allowed", action=action)
        custom = self.mode.command_handler(action)
        if custom is not None:
            return lambda payload: custom(self, payload)
        common = {
            "triage_ticket": self._cmd_triage,
            "publish_update": self._cmd_publish_update,
            "ask_user": self._cmd_ask_user,
            "assign_ticket": self._cmd_assign,
            "start_work": self._cmd_start_work,
            "escalate_ticket": self._cmd_escalate,
            "apply_solution": self._cmd_apply_solution,
            "schedule_break": self._cmd_schedule_break,
            "abandon_run": self._cmd_abandon,
        }
        if action not in common:
            raise SupportError("action_not_allowed", action=action)
        return common[action]

    # --- common ticket decisions

    def _open_ticket_or_fail(self, ticket_id: str) -> Dict[str, Any]:
        ticket = self.ticket(ticket_id)
        if ticket["status"] == "closed":
            raise SupportError("ticket_closed", ticket_id=ticket_id)
        return ticket

    def _cmd_triage(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        if ticket["status"] == "resolved":
            raise SupportError("ticket_awaiting_confirmation", ticket_id=ticket["ticket_id"])
        previous = (ticket["category_declared"], ticket["priority_declared"])
        ticket["category_declared"] = payload["category_id"]
        ticket["priority_declared"] = payload["priority"]
        if ticket["status"] == "new":
            ticket["status"] = "triaged"
        self.log(ticket, self.tick, "triaged", category=payload["category_id"], priority=payload["priority"],
                 corrected=previous[0] is not None)
        self.emit("ticket_triaged", ticket_id=ticket["ticket_id"], priority=payload["priority"])
        self.mode.on_triaged(self, ticket)

    def _register_response(self, ticket: Dict[str, Any]) -> None:
        if ticket["first_response_tick"] is None:
            ticket["first_response_tick"] = self.tick

    def _cmd_publish_update(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        template = payload["template_id"]
        first = ticket["first_response_tick"] is None
        self._register_response(ticket)
        repeated = template in ticket["updates"]
        if not repeated:
            ticket["updates"].append(template)
        self.log(ticket, self.tick, "update", template=template, first_response=first, repeated=repeated)
        self.emit("update_published", ticket_id=ticket["ticket_id"], template=template, first_response=first)

    def _cmd_ask_user(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        question = payload["question_id"]
        if ticket["pending_question"] is not None or ticket["status"] == "waiting_user":
            raise SupportError("question_pending", ticket_id=ticket["ticket_id"])
        if ticket["status"] in ("resolved", "waiting_external"):
            raise SupportError("ticket_not_reachable", ticket_id=ticket["ticket_id"])
        if ticket["solution_task_id"] is not None or self.mode.ticket_has_intervention(self, ticket):
            raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])
        if question in ticket["asked"]:
            raise SupportError("question_already_answered", ticket_id=ticket["ticket_id"], question_id=question)
        first = ticket["first_response_tick"] is None
        self._register_response(ticket)
        ticket["asked"].append(question)
        ticket["pending_question"] = {"question_id": question, "answer_tick": self.tick + 1}
        ticket["prev_status"] = ticket["status"]
        ticket["status"] = "waiting_user"
        self.schedule(self.tick + 1, "answer", ticket_id=ticket["ticket_id"])
        self.log(ticket, self.tick, "asked", question=question, first_response=first)
        self.emit("question_asked", ticket_id=ticket["ticket_id"], question=question, first_response=first)

    def _cmd_assign(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        agent = self.agent(payload["agent_id"])
        if ticket["status"] != "triaged":
            raise SupportError("ticket_not_triaged" if ticket["status"] == "new" else "ticket_busy",
                               ticket_id=ticket["ticket_id"], status=ticket["status"])
        reason = self.agent_busy_reason(agent)
        if reason is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=reason)
        if TIER_RANK[agent["tier"]] < TIER_RANK[ticket["min_tier"]]:
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required=ticket["min_tier"])
        self.mode.validate_assignment(self, ticket, agent)
        if ticket["last_agent_id"] and ticket["last_agent_id"] != agent["agent_id"]:
            ticket["transfers"] += 1
        ticket["agent_id"] = agent["agent_id"]
        ticket["last_agent_id"] = agent["agent_id"]
        ticket["status"] = "assigned"
        agent["ticket_id"] = ticket["ticket_id"]
        self.log(ticket, self.tick, "assigned", agent_id=agent["agent_id"])
        self.emit("ticket_assigned", ticket_id=ticket["ticket_id"], agent_id=agent["agent_id"])

    def _cmd_start_work(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        if ticket["status"] != "assigned":
            raise SupportError("ticket_not_assigned", ticket_id=ticket["ticket_id"], status=ticket["status"])
        if self.needs_visit(ticket):
            raise SupportError("visit_required", ticket_id=ticket["ticket_id"])
        ticket["status"] = "in_progress"
        self.log(ticket, self.tick, "work_started", agent_id=ticket["agent_id"])
        self.emit("work_started", ticket_id=ticket["ticket_id"], agent_id=ticket["agent_id"])

    def release_agent(self, ticket: Dict[str, Any]) -> None:
        if ticket.get("agent_id"):
            agent = self.agent(ticket["agent_id"])
            if agent.get("ticket_id") == ticket["ticket_id"]:
                agent["ticket_id"] = None
        ticket["agent_id"] = None

    def _cmd_escalate(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        if ticket["status"] not in ("triaged", "assigned", "in_progress"):
            raise SupportError("ticket_busy", ticket_id=ticket["ticket_id"], status=ticket["status"])
        if ticket["solution_task_id"] is not None or self.mode.ticket_has_intervention(self, ticket):
            raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])
        target = payload["target_tier"]
        current_tier = self.agent(ticket["agent_id"])["tier"] if ticket["agent_id"] else ticket["min_tier"]
        if TIER_RANK[target] <= TIER_RANK[current_tier]:
            raise SupportError("escalation_not_higher", ticket_id=ticket["ticket_id"], current=current_tier)
        if not self.has_tier(target):
            raise SupportError("option_unavailable", option=target)
        case = CASES[ticket["case_id"]]
        needed = TIER_RANK[case.min_tier]
        # proven unnecessary escalation: the person holding it already had the required level
        adequate = TIER_RANK[current_tier] < needed or TIER_RANK[target] <= needed
        if not adequate:
            ticket["bad_escalations"] += 1
        from_agent = ticket["agent_id"]
        ticket["escalations"].append({"tick": self.tick, "from_agent": from_agent, "target_tier": target,
                                      "reason_id": payload["reason_id"]})
        ticket["min_tier"] = target
        self.release_agent(ticket)
        ticket["status"] = "triaged"
        self.log(ticket, self.tick, "escalated", target_tier=target, reason=payload["reason_id"], from_agent=from_agent)
        self.emit("escalated", ticket_id=ticket["ticket_id"], agent_id=from_agent, target_tier=target)

    def task_duration(self, agent: Dict[str, Any], base_ticks: int) -> int:
        """B03: below 20 energy a new task takes one extra tick (shown before confirming)."""
        if base_ticks <= 0:
            return base_ticks
        return base_ticks + (1 if agent["energy"] < TIRED_THRESHOLD else 0)

    def start_task(self, agent: Dict[str, Any], kind: str, ticks: int, **extra: Any) -> Dict[str, Any]:
        task = {
            "task_id": f"K-{self._next_id('task'):04d}",
            "kind": kind,
            "agent_id": agent["agent_id"],
            "start_tick": self.tick,
            "end_tick": self.tick + ticks,
            **extra,
        }
        self.data["tasks"].append(task)
        return task

    def offered_solutions(self, ticket: Dict[str, Any]) -> List[Dict[str, Any]]:
        if not ticket["category_declared"]:
            return []
        return [
            {"solution_id": s.solution_id, "min_tier": s.min_tier, "ticks": s.ticks, "onsite": s.onsite}
            for s in solutions_for_category(ticket["category_declared"])
        ]

    def _cmd_apply_solution(self, payload: Dict[str, Any]) -> None:
        ticket = self._open_ticket_or_fail(payload["ticket_id"])
        if ticket["status"] != "in_progress":
            raise SupportError("ticket_not_in_progress", ticket_id=ticket["ticket_id"], status=ticket["status"])
        if ticket["solution_task_id"] is not None:
            raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])
        solution = SOLUTIONS.get(payload["solution_id"])
        offered = {s["solution_id"] for s in self.offered_solutions(ticket)}
        if solution is None or solution.solution_id not in offered:
            raise SupportError("solution_not_offered", ticket_id=ticket["ticket_id"], solution_id=payload["solution_id"])
        agent = self.agent(ticket["agent_id"])
        if TIER_RANK[agent["tier"]] < TIER_RANK[solution.min_tier]:
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required=solution.min_tier)
        if self.agent_task(agent["agent_id"]) is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason="task")
        self.mode.validate_solution(self, ticket, agent, solution)
        ticks = self.task_duration(agent, solution.ticks)
        task = self.start_task(agent, "solution", ticks, ticket_id=ticket["ticket_id"], solution_id=solution.solution_id)
        ticket["solution_task_id"] = task["task_id"]
        ticket["attempts"] += 1
        ticket["last_solution_id"] = solution.solution_id
        self.log(ticket, self.tick, "solution_started", solution_id=solution.solution_id, agent_id=agent["agent_id"],
                 ends=task["end_tick"])
        self.emit("solution_started", ticket_id=ticket["ticket_id"], agent_id=agent["agent_id"],
                  solution_id=solution.solution_id, ends=task["end_tick"])

    def _cmd_schedule_break(self, payload: Dict[str, Any]) -> None:
        agent = self.agent(payload["agent_id"])
        reason = self.agent_busy_reason(agent)
        if reason is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=reason)
        if agent["energy"] >= ENERGY_MAX:
            raise SupportError("agent_rested", agent_id=agent["agent_id"])
        self.mode.validate_break(self, agent)
        task = self.start_task(agent, "break", BREAK_TICKS)
        self.emit("break_started", agent_id=agent["agent_id"], ends=task["end_tick"])

    def _cmd_abandon(self, payload: Dict[str, Any]) -> None:
        if payload.get("confirm") is not True:
            raise SupportError("confirmation_required", status=422)
        self.finish(outcome="abandoned")

    # ------------------------------------------------------------ scheduled internal events

    def schedule(self, tick: int, kind: str, **data: Any) -> None:
        self.data["scheduled"].append({"tick": tick, "seq": self._next_id("sched"), "kind": kind, **data})

    def _process_scheduled(self) -> None:
        due = sorted((s for s in self.data["scheduled"] if s["tick"] <= self.tick), key=lambda s: (s["tick"], s["seq"]))
        self.data["scheduled"] = [s for s in self.data["scheduled"] if s["tick"] > self.tick]
        for item in due:
            if item["kind"] == "answer":
                self._deliver_answer(item)
            elif item["kind"] == "confirm":
                self._confirm_resolution(item)
            else:
                self.mode.on_scheduled(self, item)

    def _deliver_answer(self, item: Dict[str, Any]) -> None:
        ticket = self.ticket(item["ticket_id"])
        pending = ticket["pending_question"]
        if not pending:
            return
        case = CASES[ticket["case_id"]]
        question = pending["question_id"]
        answer = self.mode.answer_for(self, ticket, case, question)
        ticket["answers"].append({"question_id": question, "answer_id": answer, "tick": self.tick})
        ticket["pending_question"] = None
        if question == case.useful_question:
            ticket["impact_known"] = True
        back = ticket["prev_status"] or "triaged"
        if back in ("assigned", "in_progress") and not ticket["agent_id"]:
            back = "triaged"
        ticket["status"] = back if back != "new" else "new"
        ticket["prev_status"] = None
        self.log(ticket, self.tick, "answered", question=question, answer=answer)
        self.emit("answer_received", ticket_id=ticket["ticket_id"], question=question, answer=answer)

    def _confirm_resolution(self, item: Dict[str, Any]) -> None:
        ticket = self.ticket(item["ticket_id"])
        if ticket["status"] != "resolved":
            return
        ticket["confirmations"] += 1
        accepted = self.mode.confirmation_accepted(self, ticket, item)
        if accepted:
            ticket["status"] = "closed"
            ticket["closed_tick"] = self.tick
            ticket["csat"] = metrics_mod.csat_score(ticket)
            # A collective recovery without a named technician stays in the team
            # total. Never infer ownership from an earlier, released assignment.
            if item.get("resolved_agent_id"):
                owner = self.agent(item["resolved_agent_id"])
                self._init_agent_counters(owner, self.tick)
                owner["closed_count"] += 1
                if not ticket["refusals"] and metrics_mod.response_met(ticket) and metrics_mod.resolution_met(ticket):
                    owner["quality_count"] += 1
            self.log(ticket, self.tick, "confirmed", csat=ticket["csat"])
            self.emit("confirmation_accepted", ticket_id=ticket["ticket_id"], agent_id=ticket["last_agent_id"],
                      csat=ticket["csat"])
            self.mode.on_ticket_closed(self, ticket)
        else:
            ticket["refusals"] += 1
            ticket["status"] = "triaged"
            ticket["resolved_tick"] = None
            self.log(ticket, self.tick, "refused", symptom=ticket["report_id"])
            self.emit("confirmation_refused", ticket_id=ticket["ticket_id"], agent_id=ticket["last_agent_id"])
            self.mode.on_ticket_refused(self, ticket)

    # ------------------------------------------------------------ clock

    def advance(self) -> None:
        """Advance exactly one tick in the B01 order. No-op once finished."""
        if self.finished or self.mode.holds(self):
            return
        self._fresh_events = []
        previous = self.tick
        self.data["tick"] = previous + 1
        self._account_interval(previous)
        self._complete_tasks()
        self._process_scheduled()
        self.mode.on_tick(self)
        self._emit_arrivals(self.tick)
        self._refresh_violations()
        if self.tick >= self.data["end_tick"] or self.mode.should_end(self):
            self.finish()
        self._fresh_events = []

    @staticmethod
    def _init_agent_counters(agent: Dict[str, Any], start: int) -> None:
        if "service_ticks" not in agent:
            agent.update(service_ticks=0, closed_count=0, quality_count=0, metrics_since_tick=start)

    def _account_interval(self, start: int) -> None:
        """Energy and worked time of the interval [start, start + 1)."""
        resting = {t["agent_id"] for t in self.data["tasks"]
                   if t["kind"] == "break" and t["start_tick"] <= start < t["end_tick"]}
        for agent in self.data["agents"]:
            self._init_agent_counters(agent, start)
            if agent.get("shift_state", "on_shift") == "on_shift" and agent["agent_id"] not in resting:
                agent["service_ticks"] += 1
        for task in self.data["tasks"]:
            if not (task["start_tick"] <= start < task["end_tick"]):
                continue
            agent = self.agent(task["agent_id"])
            if task["kind"] == "break":
                agent["energy"] = min(ENERGY_MAX, agent["energy"] + BREAK_RECOVERY_PER_TICK)
                continue
            agent["energy"] = max(0, agent["energy"] - 1)
            agent["worked_ticks"] = agent.get("worked_ticks", 0) + 1
            if task.get("ticket_id") and task.get("count_work", True):
                self.ticket(task["ticket_id"])["work_ticks"] += 1
            elif task.get("kind") in ("runbook", "hypothesis_review") and task.get("incident_id"):
                linked = [t for t in self.data["tickets"] if t["incident_id"] == task["incident_id"]
                          and t["status"] not in ("resolved", "closed")]
                for ticket in linked:
                    ticket["work_ticks"] += 1 / len(linked)

    def _complete_tasks(self) -> None:
        due = sorted((t for t in self.data["tasks"] if t["end_tick"] <= self.tick), key=lambda t: (t["end_tick"], t["task_id"]))
        self.data["tasks"] = [t for t in self.data["tasks"] if t["end_tick"] > self.tick]
        for task in due:
            if task["kind"] == "solution":
                self._finish_solution(task)
            elif task["kind"] == "break":
                self.emit("break_finished", agent_id=task["agent_id"])
            else:
                self.mode.on_task_complete(self, task)

    def _finish_solution(self, task: Dict[str, Any]) -> None:
        ticket = self.ticket(task["ticket_id"])
        ticket["solution_task_id"] = None
        self.mark_resolved(ticket, solution_id=task["solution_id"], agent_id=task["agent_id"])

    def mark_resolved(self, ticket: Dict[str, Any], *, solution_id: str, agent_id: Optional[str]) -> None:
        """Work finished: release the person, mark ``resolved`` and schedule the confirmation."""
        owner = agent_id or ticket.get("agent_id")
        self.release_agent(ticket)
        ticket["status"] = "resolved"
        ticket["resolved_tick"] = self.tick
        self.schedule(self.tick + 1, "confirm", ticket_id=ticket["ticket_id"], solution_id=solution_id,
                      resolved_agent_id=owner)
        self.log(ticket, self.tick, "resolved", solution_id=solution_id, agent_id=agent_id)
        self.emit("solution_finished", ticket_id=ticket["ticket_id"], agent_id=agent_id, solution_id=solution_id)

    def _refresh_violations(self) -> None:
        for ticket in self.data["tickets"]:
            if not ticket["response_violated"] and metrics_mod.response_violated(ticket, self.tick):
                ticket["response_violated"] = True
                self.log(ticket, self.tick, "response_breached")
                self.emit("violation_response", ticket_id=ticket["ticket_id"])
            if not ticket["resolution_violated"] and metrics_mod.resolution_violated(ticket, self.tick):
                ticket["resolution_violated"] = True
                self.log(ticket, self.tick, "resolution_breached")
                self.emit("violation_resolution", ticket_id=ticket["ticket_id"])

    # ------------------------------------------------------------ result

    def metrics(self) -> Dict[str, Any]:
        return metrics_mod.compute_metrics(self.mode.metric_tickets(self), self.tick)

    def finish(self, outcome: Optional[str] = None) -> None:
        if self.finished:
            return
        evaluation = self.mode.evaluate(self)
        if outcome == "abandoned":
            evaluation["outcome"] = "abandoned"
        self.data["phase"] = "finished"
        self.data["result"] = {
            "outcome": evaluation["outcome"],
            "finished_tick": self.tick,
            "objectives": evaluation["objectives"],
            "metrics": self.metrics(),
            "insights": evaluation.get("insights", []),
            "summary": evaluation.get("summary", {}),
            "decisions": len(self.data["decisions"]),
            "facts": self.mode.career_facts(self),
        }
        self.emit("run_finished", outcome=evaluation["outcome"])

    # ------------------------------------------------------------ projection

    def allowed_actions_for(self, ticket: Dict[str, Any]) -> List[str]:
        status = ticket["status"]
        actions: List[str] = []
        if self.finished or status == "closed":
            return actions
        allowed = self.mode.allowed_actions
        if status != "resolved" and "triage_ticket" in allowed:
            actions.append("triage_ticket")
        actions.append("publish_update")
        if (ticket["pending_question"] is None and status not in ("waiting_user", "resolved", "waiting_external")
                and ticket["solution_task_id"] is None and not self.mode.ticket_has_intervention(self, ticket)
                and len(ticket["asked"]) < len(self.mode.questions)):
            actions.append("ask_user")
        if status == "triaged":
            actions.append("assign_ticket")
        if status == "assigned" and not self.needs_visit(ticket):
            actions.append("start_work")
        current_tier = self.agent(ticket["agent_id"])["tier"] if ticket.get("agent_id") else ticket["min_tier"]
        if status in ("triaged", "assigned", "in_progress") and ticket["solution_task_id"] is None \
                and not self.mode.ticket_has_intervention(self, ticket) \
                and "escalate_ticket" in allowed \
                and any(TIER_RANK[a["tier"]] > TIER_RANK[current_tier] for a in self.data["agents"]):
            actions.append("escalate_ticket")
        if status == "in_progress" and ticket["solution_task_id"] is None and not self.needs_visit(ticket):
            actions.append("apply_solution")
        actions.extend(self.mode.extra_ticket_actions(self, ticket))
        return [a for a in actions if a in allowed]

    def public_ticket(self, ticket: Dict[str, Any]) -> Dict[str, Any]:
        public = {k: deepcopy(v) for k, v in ticket.items() if k not in ("case_id", "priority_effective", "tags")}
        public["impact"] = ticket["priority_effective"] if ticket["impact_known"] else None
        public["solutions"] = self.offered_solutions(ticket)
        public["allowed_actions"] = self.allowed_actions_for(ticket)
        public["breach_risk"] = self._breach_risk(ticket)
        public["hints"] = self.mode.hints(self, ticket)
        task = next((t for t in self.data["tasks"] if t["task_id"] == ticket["solution_task_id"]), None)
        public["task"] = None if task is None else {
            "task_id": task["task_id"], "kind": task["kind"], "start_tick": task["start_tick"], "end_tick": task["end_tick"],
            "agent_id": task["agent_id"],
        }
        public.update(self.mode.public_ticket_extra(self, ticket))
        return public

    def _breach_risk(self, ticket: Dict[str, Any]) -> Optional[int]:
        """Ticks left until the nearest pending deadline (negative once violated)."""
        if ticket["status"] == "closed":
            return None
        pending = []
        if ticket["first_response_tick"] is None:
            pending.append(ticket["response_due_tick"])
        pending.append(ticket["resolution_due_tick"])
        return min(pending) - self.tick

    def public_agent(self, agent: Dict[str, Any]) -> Dict[str, Any]:
        task = self.agent_task(agent["agent_id"])
        public = deepcopy(agent)
        self._init_agent_counters(public, self.tick)
        minutes = public["service_ticks"] * TICK_MINUTES
        closed = public["closed_count"]
        public["productivity_per_hour"] = 60 * closed / minutes if minutes else None
        public["quality_pct"] = 100 * public["quality_count"] / closed if closed else None
        public["busy_reason"] = self.agent_busy_reason(agent)
        public["task"] = None if task is None else {k: v for k, v in task.items() if k in (
            "task_id", "kind", "start_tick", "end_tick", "ticket_id", "solution_id", "phase", "destination")}
        public["tired"] = agent["energy"] < TIRED_THRESHOLD
        public.update(self.mode.public_agent_extra(self, agent))
        return public

    def queue_order(self) -> List[str]:
        """Stable queue order: nearest pending deadline, priority, arrival, id (B02 backlog)."""
        rank = {"P1": 1, "P2": 2, "P3": 3, "P4": 4}

        def key(t: Dict[str, Any]) -> Tuple:
            risk = self._breach_risk(t)
            declared = t["priority_declared"] or (t["priority_effective"] if t["impact_known"] else "P4")
            return (0 if t["status"] != "closed" else 1, risk if risk is not None else 10**6, rank[declared],
                    t["created_tick"], t["ticket_id"])

        return [t["ticket_id"] for t in sorted(self.data["tickets"], key=key)]

    def public_view(self) -> Dict[str, Any]:
        mode = self.mode
        return {
            "run_id": self.run_id,
            "mode_id": self.data["mode_id"],
            "variant": self.data["variant"],
            "rules_version": self.data["rules_version"],
            "difficulty": self.data["difficulty"],
            "seed": self.data["seed"] if self.data["variant"] == "standalone" else None,
            "mission_id": self.data.get("mission_id"),
            "challenge_id": self.data.get("challenge_id"),
            "daily_kind": self.data.get("daily_kind"),
            "events_enabled": self.params.get("events") is True,
            "revision": self.revision,
            "tick": self.tick,
            "end_tick": self.data["end_tick"],
            "shift_index": self.mode.shift_index(self),
            "shift_tick": self.mode.shift_tick(self),
            "shift_length": self.mode.shift_length(self),
            "clock_minute": clock_minute(self.tick - self.mode.clock_origin(self), self.data["start_minute"]),
            "start_minute": self.data["start_minute"],
            "clock_origin": self.mode.clock_origin(self),
            "phase": self.data["phase"],
            "tickets": [self.public_ticket(t) for t in self.data["tickets"]],
            "queue_order": self.queue_order(),
            "agents": [self.public_agent(a) for a in self.data["agents"]],
            "metrics": self.metrics(),
            "objectives": mode.objectives(self),
            "events": deepcopy(self.data["events"][-30:]),
            "allowed_actions": sorted(mode.allowed_actions),
            "questions": list(mode.questions),
            "mode_state": mode.public_state(self),
            "result": deepcopy(self.data["result"]),
        }
