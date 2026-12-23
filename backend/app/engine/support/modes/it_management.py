"""M05 - IT management (``it_management``): run the internal IT desk for a month of 20 working shifts.

Audit: audits/reports/implementacoes/M05/README.md

Composes the validated games instead of copying them: the M01 queue and confirmations, the M03 visits
and parts shelf (delegated to :class:`FieldSupportMode`) and, for the ERP failure of shift 12, the
M02 cycle of the authentication configuration (delegated to :class:`TechnicalInvestigationMode`).
What is new: one budget in BRL cents with a stable ledger key per expense, the daily payroll,
hiring, training, relief staff, prevention, the automatic dispatch policy, team morale, the
reproducible month events, a summary that holds the clock between shifts and the month result.
Closed tickets are archived at each closing (indicators keep counting them).
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.engine.support import correlation as corr
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES, FIELD_PARTS
from app.engine.support.commands import AgentId, _Payload
from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode
from app.engine.support.modes.field_support import FIELD_CASES, FieldSupportMode
from app.engine.support.modes.technical_investigation import TechnicalInvestigationMode
from app.engine.support.run import SupportError

SCRIPT_VERSION = "itm-1"
SHIFT_TICKS = 96
MONTH_SHIFTS = 20
WAGE = {"N1": 9000, "N2": 15000, "N3": 22000}  # cents per shift
OPERATIONS = 15000
HIRE_COST = {"N1": 60000, "N2": 90000, "N3": 120000}
TRAIN_COST = 50000
TRAIN_TICKS = 12
RELIEF_COST = {"N1": 18000, "N2": 30000}
PREVENTION_COST = 100000
MAX_STAFF = 6
SERIES = ("field_reception_printer", "account_access", "erp_profile", "finance_network")
SERIES_PRIORITY = {"field_reception_printer": "P3"}
ONBOARDING_SHIFTS = (1, 6, 11, 16)
ABSENCE_SHIFT = 6
ERP_P1_SHIFT = 12
MOVE_SHIFT = 19
PREVENTION = {"printer": "field_reception_printer", "erp": "erp_profile"}
POLICIES = ("manual", "deadline", "severity")
NAMES = ("Rafa Lima", "Bia Santos", "Theo Araujo", "Lia Campos", "Caio Freitas", "Duda Moura", "Igor Pires",
         "Vera Lins", "Nora Dias", "Otto Reis", "Luan Prado", "Sara Melo")


class HirePayload(_Payload):
    level: Literal["N1", "N2", "N3"]


class TrainPayload(_Payload):
    agent_id: AgentId


class ReliefPayload(_Payload):
    level: Literal["N1", "N2"]


class PreventionPayload(_Payload):
    category: Literal["printer", "erp"]


class PolicyPayload(_Payload):
    policy: Literal[POLICIES]  # type: ignore[valid-type]


class ContinuePayload(_Payload):
    shift_index: int = Field(ge=2, le=MONTH_SHIFTS)


def brl(cents: int) -> float:
    return cents / 100


class ITManagementMode(SupportMode):
    mode_id = "it_management"
    group = "operations"
    rules_version = "1.0.0"
    reference_seed = 505
    exposed = True
    duration_ticks = SHIFT_TICKS * MONTH_SHIFTS
    capabilities = ("triage", "contact", "assignment", "escalation", "breaks", "visits", "stock", "evidence",
                    "hypothesis", "runbooks", "budget", "hiring", "training", "relief", "prevention", "dispatch_policy",
                    "morale")
    allowed_actions = COMMON_ACTIONS | {
        "dispatch_visit", "recall_visit", "order_part", "collect_evidence", "link_incident", "unlink_incident",
        "submit_hypothesis", "apply_runbook", "hire_technician", "train_technician", "book_relief", "fund_prevention",
        "set_dispatch_policy", "it_continue",
    }
    DIFFICULTY_TABLE = {
        "intern": {"budget": 2_700_000, "tickets": 8, "min_sla": 75, "min_csat": 70, "min_morale": 50,
                   "min_reserve": 200_000, "stock_per_part": 3, "restock_ticks": 3, "context_lines": 2, "hints": True,
                   "end_tick": SHIFT_TICKS * MONTH_SHIFTS},
        "standard": {"budget": 2_400_000, "tickets": 12, "min_sla": 85, "min_csat": 75, "min_morale": 60,
                     "min_reserve": 300_000, "stock_per_part": 2, "restock_ticks": 4, "context_lines": 5, "hints": False,
                     "end_tick": SHIFT_TICKS * MONTH_SHIFTS},
        "chaos": {"budget": 2_100_000, "tickets": 16, "min_sla": 90, "min_csat": 80, "min_morale": 65,
                  "min_reserve": 350_000, "stock_per_part": 1, "restock_ticks": 6, "context_lines": 9, "hints": False,
                  "end_tick": SHIFT_TICKS * MONTH_SHIFTS},
    }

    # M07 reuses the staff rules without the M05 month events (absence of the N2)
    month_events = True
    total_shifts = MONTH_SHIFTS

    def __init__(self) -> None:
        self.field = FieldSupportMode()
        self.inv = TechnicalInvestigationMode()

    def public_difficulty(self, difficulty: str) -> Dict[str, Any]:
        return {k: v for k, v in super().public_difficulty(difficulty).items() if k != "end_tick"}

    def catalog_entry(self) -> Dict[str, Any]:
        entry = super().catalog_entry()
        entry["real_seconds_1x"] = SHIFT_TICKS * 6
        return entry

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        for index, tier in enumerate(("N1", "N1", "N2", "N3")):
            run.data["agents"].append(self._person(index + 1, tier, "staff"))
        stock = {p: {"free": params["stock_per_part"], "reserved": 0, "consumed": 0, "capacity": params["stock_per_part"]}
                 for p in FIELD_PARTS}
        run.mode_state.update({
            "script_version": SCRIPT_VERSION,
            # M03 keys
            "stock": stock, "orders": [], "visits": [], "seq": 0, "destinations": {},
            # M02 keys (one single-ticket investigation in shift 12)
            "waves": [], "observations": {}, "obs_by_source": {}, "obs_seq": 0, "investigations": [], "inv_seq": 0,
            "wrong_actions": [],
            # management
            "shift": 0, "phase": "summary", "origin": 0, "balance": params["budget"], "ledger": [], "morale": 75,
            "morale_log": [], "dispatch_policy": "manual", "prevention": {}, "avoided": 0, "hires": [],
            "trainings": [], "promoted": [], "relief": None, "relief_used": [], "absences": [],
            "p1_breached": [], "shift_reports": [], "archive": [], "generated": 0, "next_person": 5,
            "end_reason": None, "result_parts": None,
        })
        self._open_shift(run, 1)

    def validate_state(self, run) -> None:
        state = run.mode_state
        if state.get("script_version") != SCRIPT_VERSION or state.get("phase") not in ("active", "summary"):
            raise ValueError("it_management state")
        self.field.validate_state(run)

    @staticmethod
    def _person(number: int, tier: str, role: str) -> Dict[str, Any]:
        return {"agent_id": f"A-{number:02d}", "name": NAMES[(number - 1) % len(NAMES)], "tier": tier, "role": role,
                "specialties": [], "work_mode": "onsite", "shift_state": "on_shift", "energy": 100, "ticket_id": None,
                "worked_ticks": 0, "seat": (number - 1) % 6}

    # ------------------------------------------------------------ shifts
    def local_tick(self, run) -> int:
        return run.tick - run.mode_state["origin"]

    def shift_index(self, run) -> int:
        return max(1, run.mode_state["shift"])

    def shift_tick(self, run) -> int:
        return self.local_tick(run)

    def shift_length(self, run) -> int:
        return SHIFT_TICKS

    def clock_origin(self, run) -> int:
        return run.mode_state["origin"]

    def holds(self, run) -> bool:
        return run.mode_state["phase"] == "summary"

    SUMMARY_ACTIONS = frozenset({"it_continue", "abandon_run", "hire_technician", "fund_prevention", "set_dispatch_policy"})

    def guard_command(self, run, action: str) -> None:
        if run.mode_state["phase"] == "summary" and action not in self.SUMMARY_ACTIONS:
            raise SupportError("shift_summary_open", shift=run.mode_state["shift"])

    def staff(self, run) -> List[Dict[str, Any]]:
        return [a for a in run.data["agents"] if a["role"] == "staff"]

    def payroll(self, run) -> int:
        # The shift's wage is fixed at opening, even after a midday promotion.
        return sum(r["cents"] for r in run.mode_state["roster"]) + OPERATIONS

    def _charge(self, run, key: str, cents: int, kind: str, **data: Any) -> None:
        state = run.mode_state
        if any(entry["key"] == key for entry in state["ledger"]):
            return
        state["balance"] -= cents
        state["ledger"].append({"key": key, "tick": run.tick, "shift": state["shift"], "kind": kind,
                                "cents": -cents, "balance": state["balance"], **data})
        run.emit("expense", expense=kind, cents=cents, balance=state["balance"], key=key)

    def _open_shift(self, run, index: int) -> None:
        self._open_staff(run, index)
        self._open_agenda(run, index)
        run.emit("shift_started", shift=index, payroll=self.payroll(run), balance=run.mode_state["balance"])

    def _open_staff(self, run, index: int) -> None:
        state = run.mode_state
        origin = SHIFT_TICKS * (index - 1)
        state.update(shift=index, phase="active", origin=origin)
        if index > 1 and (index - 1) % MONTH_SHIFTS == 0:
            state["promoted"] = []
        # people rest overnight; hires join and trainings were within their own shift
        for agent in run.data["agents"]:
            if agent["role"] == "staff":
                agent["energy"] = 100
                agent["shift_state"] = "on_shift"
        for hire in state["hires"]:
            if hire["shift"] == index:
                agent = self._person(hire["number"], hire["level"], "staff")
                run.data["agents"].append(agent)
                hire["agent_id"] = agent["agent_id"]
                run.emit("technician_joined", agent_id=agent["agent_id"], level=hire["level"])
        if index == ABSENCE_SHIFT and self.month_events:
            n2 = next((a for a in self.staff(run) if a["agent_id"] == "A-03"), None)
            if n2 is not None:
                self._return_work(run, n2)
                n2["shift_state"] = "absent"
                state["absences"].append({"agent_id": "A-03", "shift": index})
                run.emit("technician_absent", agent_id="A-03", shift=index)
        # the day's payroll is registered at the opening with its composition and debited at the closing
        state["roster"] = [{"agent_id": a["agent_id"], "tier": a["tier"], "cents": WAGE[a["tier"]]} for a in self.staff(run)]

    def _open_agenda(self, run, index: int) -> None:
        params = run.params
        state = run.mode_state
        origin = state["origin"]
        # the base series, with prevention removing the first ordinary occurrence of a category
        total = params["tickets"]
        plan = [SERIES[i % len(SERIES)] for i in range(total)]
        suppressed = {case for cat, info in state["prevention"].items() if info["from_shift"] <= index
                      for case in [PREVENTION[cat]]}
        for i, case in enumerate(plan):
            tick = origin + 1 + (72 * i) // total
            extra: Dict[str, Any] = {"tags": [f"shift:{index}"]}
            # The move replaces the first printer job. Prevent the next ordinary job.
            if case in suppressed and not (index == MOVE_SHIFT and i == 0):
                suppressed.discard(case)
                state["avoided"] += 1
                run.emit("prevented", case=case, shift=index)
                continue
            if index == ERP_P1_SHIFT and i == 3:
                # the ERP failure after an update: M02's authentication configuration, a P1 for the desk
                wave = len(state["waves"])
                state["waves"].append({"index": wave, "tick": tick, "scenario": "session_loss", "incident_id": None})
                run.add_arrival(tick, "inv_session_shared", priority="P1", tags=[f"shift:{index}", f"wave:{wave}", "erp_p1"])
                state["generated"] += 1
                continue
            if index == MOVE_SHIFT and i == 0:
                case = "field_station_monitor"
                extra["priority"] = "P2"
                extra["tags"].append("sector_move")
            if case in FIELD_CASES:
                spec = FIELD_CASES[case]
                service = run.rng.choice(("srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify")) \
                    if spec["location"] != "reception" else None
                extra["tags"] += [f"loc:{spec['location']}", f"svc:{service or ''}"]
                if case in SERIES_PRIORITY and "priority" not in extra:
                    extra["priority"] = SERIES_PRIORITY[case]
            run.add_arrival(tick, case, **extra)
            state["generated"] += 1
        if index in ONBOARDING_SHIFTS:
            for _ in range(3):
                run.add_arrival(origin + 2, "account_access", priority="P3", tags=[f"shift:{index}", "onboarding"])
                state["generated"] += 1

    def _return_work(self, run, agent) -> None:
        """A temporary or absent technician cannot keep working off shift."""
        task = run.agent_task(agent["agent_id"])
        if task:
            run.data["tasks"].remove(task)
            if task["kind"] == "visit":
                # Also settle the reservation and vacate the physical destination.
                visit = next(v for v in self.field.visits(run) if v["visit_id"] == task["visit_id"])
                if visit["phase"] in ("outbound", "inspect", "repair"):
                    visit.update(carrying_back=True, outcome="recalled", recalled=True)
                self.field.on_task_complete(run, task)
            elif task["kind"] == "runbook":
                corr.investigation(run, task["incident_id"])["runbook_task_id"] = None
            elif task["kind"] == "solution":
                run.ticket(task["ticket_id"])["solution_task_id"] = None
        if agent.get("ticket_id"):
            held = run.ticket(agent["ticket_id"])
            run.release_agent(held)
            if held["status"] in ("assigned", "in_progress"):
                held["status"] = "triaged"
            run.log(held, run.tick, "returned_to_queue", agent_id=agent["agent_id"])

    def _close_shift(self, run) -> None:
        state = run.mode_state
        index = state["shift"]
        roster = state["roster"]
        self._charge(run, f"payroll/{index}", sum(r["cents"] for r in roster) + OPERATIONS, "payroll", shift=index,
                     composition=roster, operations=OPERATIONS)
        before = state["morale"]
        changes: List[Dict[str, Any]] = []
        present = [a for a in self.staff(run) if a["shift_state"] == "on_shift"]
        if present and all(a["energy"] >= 40 for a in present):
            changes.append({"reason": "rested_team", "points": 2})
        for agent in present:
            if agent["energy"] < 20:
                changes.append({"reason": "exhausted", "points": -4, "agent_id": agent["agent_id"]})
        for ticket in run.data["tickets"]:
            breached = ticket["response_violated"] or ticket["resolution_violated"]
            if ticket["priority_effective"] == "P1" and breached and ticket["ticket_id"] not in state["p1_breached"]:
                state["p1_breached"].append(ticket["ticket_id"])
                changes.append({"reason": "p1_breached", "points": -3, "ticket_id": ticket["ticket_id"]})
        state["morale"] = max(0, min(100, before + sum(c["points"] for c in changes)))
        state["morale_log"].append({"shift": index, "morale": state["morale"]})
        # temporary relief leaves; pending work returns to the queue with deadlines and history
        relief = state["relief"]
        if relief:
            agent = run.agent(relief["agent_id"])
            self._return_work(run, agent)
            agent["shift_state"] = "gone"
            state["relief"] = None
        for agent in self.staff(run):
            if agent["shift_state"] == "absent":
                agent["shift_state"] = "on_shift"
        report = {"shift": index, "tick": run.tick, "morale_before": before, "morale": state["morale"], "changes": changes,
                  "payroll": self.payroll(run),
                  "open": [t["ticket_id"] for t in run.data["tickets"] if t["status"] != "closed"],
                  "announce": "n2_absence" if self.month_events and index == ABSENCE_SHIFT - 1 else None}
        self._after_close(run, index, report)
        # M07 bills clients and settles cancellations in _after_close.
        report.update(balance=state["balance"], projection=self.projection(run, from_shift=index + 1))
        state["shift_reports"].append(report)
        del state["shift_reports"][:-8]
        self._archive(run)
        state["phase"] = "summary"
        run.emit("shift_closed", shift=index, morale=state["morale"], balance=state["balance"])

    def _after_close(self, run, index: int, report: Dict[str, Any]) -> None:
        """M07 adds revenue, client reviews and reputation here (before the archive)."""

    def _archive(self, run) -> None:
        state = run.mode_state
        keep = []
        travelling = {v["ticket_id"] for v in state["visits"] if v["phase"] != "done"}
        for ticket in run.data["tickets"]:
            if ticket["status"] == "closed" and not ticket.get("incident_id") and ticket["ticket_id"] not in travelling:
                state["archive"].append({**ticket, "history": [], "answers": [], "updates": list(ticket["updates"])[:1]})
            else:
                keep.append(ticket)
        run.data["tickets"] = keep
        alive = {t["ticket_id"] for t in keep}
        state["visits"] = [v for v in state["visits"] if v["ticket_id"] in alive]
        state["destinations"] = {k: v for k, v in state["destinations"].items() if k in alive}

    def metric_tickets(self, run) -> List[Dict[str, Any]]:
        return run.mode_state["archive"] + run.data["tickets"]

    def projection(self, run, *, from_shift: Optional[int] = None) -> Dict[str, Any]:
        """Apply today's frozen wages and each committed change starting on its effective day."""
        state = run.mode_state
        start = from_shift if from_shift is not None else state["shift"] + 1
        remaining = max(0, self.total_shifts - start + 1)
        next_payroll = OPERATIONS + sum(WAGE[a["tier"]] for a in self.staff(run))
        for job in state["trainings"]:
            if not job["done"]:
                new_level = "N2" if job["from"] == "N1" else "N3"
                next_payroll += WAGE[new_level] - WAGE[job["from"]]
        pending_hires = sum(WAGE[h["level"]] * max(0, self.total_shifts - h["shift"] + 1)
                            for h in state["hires"] if h["shift"] >= start)
        future_payroll = next_payroll * remaining + pending_hires
        if state["phase"] == "active" and from_shift is None:
            remaining += 1
            future_payroll += self.payroll(run)
        return {"remaining_shifts": remaining, "future_payroll": future_payroll,
                "final_balance": state["balance"] - future_payroll}

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        own = {"hire_technician": self._hire, "train_technician": self._train, "book_relief": self._relief,
               "fund_prevention": self._prevent, "set_dispatch_policy": self._policy, "it_continue": self._continue}
        if action in own:
            return own[action]
        if action in ("dispatch_visit", "recall_visit", "order_part"):
            return self.field.command_handler(action)
        if action in ("collect_evidence", "link_incident", "unlink_incident", "submit_hypothesis", "apply_runbook"):
            inner = self.inv.command_handler(action)
            if action == "apply_runbook":
                return lambda run, payload: (self._require_directors_update(run, payload), inner(run, payload))
            if action in ("collect_evidence", "link_incident"):
                return lambda run, payload: (self._require_erp_case(run, payload), inner(run, payload))
            return inner
        return None

    def payload_models(self) -> Dict[str, Any]:
        return {**self.field.payload_models(), **self.inv.payload_models(), "hire_technician": HirePayload,
                "train_technician": TrainPayload, "book_relief": ReliefPayload, "fund_prevention": PreventionPayload,
                "set_dispatch_policy": PolicyPayload, "it_continue": ContinuePayload}

    def _spend(self, run, cents: int) -> None:
        if cents > run.mode_state["balance"]:
            raise SupportError("insufficient_funds", balance=run.mode_state["balance"], cost=cents)

    def _hire(self, run, payload) -> None:
        state = run.mode_state
        level = payload["level"]
        join = state["shift"] + 1
        if join > self.total_shifts:
            raise SupportError("month_ending")
        if len(self.staff(run)) + sum(1 for h in state["hires"] if "agent_id" not in h) >= MAX_STAFF:
            raise SupportError("no_vacancy", maximum=MAX_STAFF)
        self._spend(run, HIRE_COST[level])
        number = state["next_person"]
        state["next_person"] += 1
        state["hires"].append({"number": number, "level": level, "shift": join, "tick": run.tick})
        self._charge(run, f"hire/{number}", HIRE_COST[level], "hire", level=level, joins=join)
        run.emit("technician_hired", level=level, joins=join, balance=state["balance"])

    def _train(self, run, payload) -> None:
        state = run.mode_state
        agent = run.agent(payload["agent_id"])
        if agent["role"] != "staff" or agent["tier"] not in ("N1", "N2"):
            raise SupportError("not_trainable", agent_id=agent["agent_id"])
        if run.agent_busy_reason(agent) is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=run.agent_busy_reason(agent))
        if agent["agent_id"] in state["promoted"] or any(t["agent_id"] == agent["agent_id"] and not t["done"] for t in state["trainings"]):
            raise SupportError("already_trained", agent_id=agent["agent_id"])
        if self.local_tick(run) + TRAIN_TICKS > SHIFT_TICKS:
            raise SupportError("training_does_not_fit", ends=run.tick + TRAIN_TICKS)
        self._spend(run, TRAIN_COST)
        task = run.start_task(agent, "training", TRAIN_TICKS, count_work=False)
        state["trainings"].append({"agent_id": agent["agent_id"], "task_id": task["task_id"], "from": agent["tier"],
                                   "start": run.tick, "end": task["end_tick"], "done": False})
        month = 1 + (state["shift"] - 1) // MONTH_SHIFTS
        key = f"training/{agent['agent_id']}" + (f"/{month}" if month > 1 else "")
        self._charge(run, key, TRAIN_COST, "training", agent_id=agent["agent_id"])
        run.emit("training_started", agent_id=agent["agent_id"], ends=task["end_tick"])

    def _relief(self, run, payload) -> None:
        state = run.mode_state
        if state["relief"] is not None or state["shift"] in state["relief_used"]:
            raise SupportError("relief_already_booked", shift=state["shift"])
        level = payload["level"]
        self._spend(run, RELIEF_COST[level])
        number = state["next_person"]
        state["next_person"] += 1
        agent = self._person(number, level, "relief")
        run.data["agents"].append(agent)
        state["relief"] = {"agent_id": agent["agent_id"], "level": level, "shift": state["shift"]}
        state["relief_used"].append(state["shift"])
        self._charge(run, f"relief/{state['shift']}", RELIEF_COST[level], "relief", level=level)
        run.emit("relief_booked", agent_id=agent["agent_id"], level=level, balance=state["balance"])

    def _prevent(self, run, payload) -> None:
        state = run.mode_state
        category = payload["category"]
        if category in state["prevention"]:
            raise SupportError("prevention_already_funded", category=category)
        self._spend(run, PREVENTION_COST)
        start = state["shift"] + 1
        state["prevention"][category] = {"tick": run.tick, "from_shift": start}
        self._charge(run, f"prevention/{category}", PREVENTION_COST, "prevention", category=category)
        run.emit("prevention_funded", category=category, from_shift=start)

    def _policy(self, run, payload) -> None:
        run.mode_state["dispatch_policy"] = payload["policy"]
        run.emit("dispatch_policy", policy=payload["policy"])

    def _continue(self, run, payload) -> None:
        state = run.mode_state
        if state["phase"] != "summary":
            raise SupportError("shift_in_progress", shift=state["shift"])
        if payload["shift_index"] != state["shift"] + 1:
            raise SupportError("wrong_shift", expected=state["shift"] + 1)
        self._open_shift(run, state["shift"] + 1)
        run._emit_arrivals(run.tick)

    def _require_directors_update(self, run, payload) -> None:
        inv = corr.investigation(run, payload["incident_id"])
        for tid in inv["links"]:
            ticket = run.ticket(tid)
            if "erp_p1" in ticket["tags"] and not set(ticket["updates"]) & {"investigating", "eta"}:
                raise SupportError("directors_update_required", ticket_id=tid)

    def _require_erp_case(self, run, payload) -> None:
        if not any(t.startswith("wave:") for t in run.ticket(payload["ticket_id"])["tags"]):
            raise SupportError("not_in_investigation", ticket_id=payload["ticket_id"])

    # ------------------------------------------------------------ routing of ticket kinds
    @staticmethod
    def is_field(ticket) -> bool:
        return any(t.startswith("loc:") for t in ticket.get("tags", []))

    @staticmethod
    def is_wave(ticket) -> bool:
        return any(t.startswith("wave:") for t in ticket.get("tags", []))

    def on_ticket_opened(self, run, ticket) -> None:
        if self.is_field(ticket):
            self.field.on_ticket_opened(run, ticket)
        elif self.is_wave(ticket):
            self.inv.on_ticket_opened(run, ticket)

    def on_task_complete(self, run, task) -> None:
        if task["kind"] == "visit":
            self.field.on_task_complete(run, task)
        elif task["kind"] in ("collect", "runbook"):
            self.inv.on_task_complete(run, task)
        elif task["kind"] == "training":
            self._finish_training(run, task)

    def _finish_training(self, run, task) -> None:
        state = run.mode_state
        job = next(t for t in state["trainings"] if t["task_id"] == task["task_id"])
        agent = run.agent(task["agent_id"])
        agent["tier"] = "N2" if agent["tier"] == "N1" else "N3"
        job.update(done=True, to=agent["tier"])
        state["promoted"].append(agent["agent_id"])
        run.emit("technician_promoted", agent_id=agent["agent_id"], tier=agent["tier"])

    def validate_assignment(self, run, ticket, agent) -> None:
        pass

    def validate_solution(self, run, ticket, agent, solution) -> None:
        if self.is_field(ticket):
            raise SupportError("visit_required", ticket_id=ticket["ticket_id"])
        if self.is_wave(ticket):
            raise SupportError("crisis_needs_recovery", ticket_id=ticket["ticket_id"])

    def agent_unavailable_reason(self, run, agent) -> Optional[str]:
        return None

    def confirmation_accepted(self, run, ticket, item) -> bool:
        if item.get("solution_id") == "field_visit":
            return self.is_field(ticket)
        if item.get("solution_id") == "investigation":
            return self.is_wave(ticket)
        return item.get("solution_id") == CASES[ticket["case_id"]].solution_id

    def on_ticket_refused(self, run, ticket) -> None:
        if ticket.get("incident_id"):
            corr.unlink(run, ticket, reason="refused")

    def ticket_has_intervention(self, run, ticket) -> bool:
        if self.is_field(ticket):
            return self.field.ticket_has_intervention(run, ticket)
        if ticket.get("incident_id"):
            return self.inv.ticket_has_intervention(run, ticket)
        return False

    def on_scheduled(self, run, item) -> None:
        pass

    # ------------------------------------------------------------ clock
    def on_tick(self, run) -> None:
        self.field.on_tick(run)
        self._auto_dispatch(run)
        if self.local_tick(run) >= SHIFT_TICKS:
            self._close_shift(run)

    def _auto_dispatch(self, run) -> None:
        policy = run.mode_state["dispatch_policy"]
        if policy == "manual":
            return
        rank = {"P1": 1, "P2": 2, "P3": 3, "P4": 4}
        waiting = [t for t in run.data["tickets"] if t["status"] == "triaged" and not t.get("incident_id")]
        if policy == "deadline":
            waiting.sort(key=lambda t: (t["response_due_tick"] if t["first_response_tick"] is None else t["resolution_due_tick"],
                                        t["created_tick"], t["ticket_id"]))
        else:
            waiting.sort(key=lambda t: (rank[t["priority_declared"] or t["priority_effective"]], t["created_tick"], t["ticket_id"]))
        for ticket in waiting:
            required = "N2" if self.is_wave(ticket) else CASES[ticket["case_id"]].min_tier
            minimum = max(TIER_RANK[ticket["min_tier"]], TIER_RANK[required])
            free = sorted((a for a in run.data["agents"] if a["shift_state"] == "on_shift" and run.agent_busy_reason(a) is None
                           and TIER_RANK[a["tier"]] >= minimum),
                          key=lambda a: (TIER_RANK[a["tier"]], a["agent_id"]))
            if not free:
                continue
            agent = free[0]
            run._cmd_assign({"ticket_id": ticket["ticket_id"], "agent_id": agent["agent_id"]})
            if not self.is_field(ticket):
                run._cmd_start_work({"ticket_id": ticket["ticket_id"]})

    def should_end(self, run) -> bool:
        state = run.mode_state
        if state["phase"] != "summary":
            return False
        if state["balance"] < 0 or state["morale"] <= 0:
            state["end_reason"] = "bankrupt" if state["balance"] < 0 else "morale"
            return True
        if state["shift"] >= self.total_shifts:
            state["end_reason"] = "month_closed"
            return True
        return False

    # ------------------------------------------------------------ projection
    def extra_ticket_actions(self, run, ticket) -> List[str]:
        actions: List[str] = []
        if self.is_field(ticket):
            actions.extend(self.field.extra_ticket_actions(run, ticket))
        if self.is_wave(ticket):
            actions.extend(self.inv.extra_ticket_actions(run, ticket))
        return actions

    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        extra: Dict[str, Any] = {"onboarding": "onboarding" in ticket["tags"], "erp_p1": "erp_p1" in ticket["tags"],
                                 "sector_move": "sector_move" in ticket["tags"]}
        if self.is_field(ticket):
            extra.update(self.field.public_ticket_extra(run, ticket))
        if self.is_wave(ticket):
            extra.update(self.inv.public_ticket_extra(run, ticket))
        return extra

    def hints(self, run, ticket) -> Dict[str, Any]:
        if self.is_field(ticket):
            return self.field.hints(run, ticket)
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        case = CASES[ticket["case_id"]]
        return {"useful_question": case.useful_question} if case.useful_question not in ticket["asked"] else {}

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        state = run.mode_state
        training = next((t for t in state["trainings"] if t["agent_id"] == agent["agent_id"] and not t["done"]), None)
        extra = {"role": agent["role"], "wage": WAGE.get(agent["tier"], 0) if agent["role"] == "staff" else 0,
                 "training_end": training["end"] if training else None, "promoted": agent["agent_id"] in state["promoted"],
                 "absent": agent["shift_state"] == "absent", "off": agent["shift_state"] == "gone"}
        extra.update(self.field.public_agent_extra(run, agent))
        return extra

    def public_state(self, run) -> Dict[str, Any]:
        state = run.mode_state
        field = self.field.public_state(run)
        inv = self.inv.public_state(run)
        return {
            **field, **inv,
            "script_version": SCRIPT_VERSION, "shift": state["shift"], "month_shifts": MONTH_SHIFTS, "phase": state["phase"],
            "local_tick": self.local_tick(run), "origin": state["origin"], "balance": state["balance"],
            "budget": run.params.get("budget", run.params.get("cash")), "payroll": self.payroll(run), "operations": OPERATIONS,
            "ledger": state["ledger"][-30:], "morale": state["morale"], "morale_log": state["morale_log"][-20:],
            "dispatch_policy": state["dispatch_policy"], "policies": list(POLICIES), "prevention": dict(state["prevention"]),
            "avoided": state["avoided"], "hires": list(state["hires"]), "trainings": list(state["trainings"]),
            "relief": state["relief"], "relief_used": state["shift"] in state["relief_used"],
            "absences": list(state["absences"]), "shift_reports": list(state["shift_reports"]),
            "projection": self.projection(run), "generated": state["generated"],
            "prices": {"hire": HIRE_COST, "train": TRAIN_COST, "relief": RELIEF_COST, "prevention": PREVENTION_COST,
                       "wage": WAGE},
            "max_staff": MAX_STAFF, "goals": {k: run.params[k] for k in ("min_sla", "min_csat", "min_morale", "min_reserve") if k in run.params},
            "result_parts": state["result_parts"], "end_reason": state["end_reason"],
            "next_shift_events": self._upcoming(state["shift"] + 1), "roster": list(state.get("roster", [])),
        }

    @staticmethod
    def _upcoming(index: int) -> List[str]:
        out = []
        if index in ONBOARDING_SHIFTS:
            out.append("onboarding")
        if index == ABSENCE_SHIFT:
            out.append("n2_absence")
        return out

    # ------------------------------------------------------------ result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        state = run.mode_state
        m = run.metrics()
        all_tickets = self.metric_tickets(run)
        closed = sum(1 for t in all_tickets if t["status"] == "closed")
        generated = max(1, state["generated"])
        open_high = [t["ticket_id"] for t in run.data["tickets"] if t["status"] != "closed" and t["priority_effective"] in ("P1", "P2")]
        return [
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"], "numerator": m["sla"]["numerator"],
             "denominator": m["sla"]["denominator"], "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
            {"id": "csat", "target": params["min_csat"], "value": m["csat"]["value"], "denominator": m["csat"]["denominator"],
             "met": metrics_mod.meets_minimum(m["csat"], params["min_csat"])},
            {"id": "morale", "target": params["min_morale"], "value": state["morale"], "met": state["morale"] >= params["min_morale"]},
            {"id": "reserve", "target": brl(params["min_reserve"]), "value": brl(state["balance"]),
             "met": state["balance"] >= params["min_reserve"]},
            {"id": "no_open_p1_p2", "target": 0, "value": len(open_high), "tickets": open_high, "met": not open_high},
            {"id": "closed_share", "target": 95, "value": round(100 * closed / generated, 1), "numerator": closed,
             "denominator": state["generated"], "met": closed * 100 >= 95 * state["generated"]},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        return {"positive_cash": int(run.mode_state["balance"] >= run.params["min_reserve"])}

    def _delay_reasons(self, run) -> List[Dict[str, Any]]:
        reasons: Dict[str, int] = {}
        for t in self.metric_tickets(run):
            if t["response_violated"] or t["resolution_violated"]:
                key = "field" if self.is_field(t) else "onboarding" if "onboarding" in t["tags"] else \
                    "erp_p1" if "erp_p1" in t["tags"] else CASES[t["case_id"]].category
                reasons[key] = reasons.get(key, 0) + 1
        return [{"reason": k, "count": v} for k, v in sorted(reasons.items(), key=lambda kv: -kv[1])[:3]]

    def evaluate(self, run) -> Dict[str, Any]:
        state = run.mode_state
        objectives = self.objectives(run)
        if state["end_reason"] is None and state["phase"] == "summary":
            # the month can end on the last tick before should_end runs: decide the reason here
            state["end_reason"] = ("bankrupt" if state["balance"] < 0 else "morale" if state["morale"] <= 0
                                   else "month_closed" if state["shift"] >= MONTH_SHIFTS else None)
        reason = state["end_reason"] or "stopped"
        month_done = state["shift"] >= MONTH_SHIFTS and state["phase"] == "summary"
        victory = month_done and reason == "month_closed" and all(o["met"] for o in objectives)
        spent = {}
        for entry in state["ledger"]:
            spent[entry["kind"]] = spent.get(entry["kind"], 0) - entry["cents"]
        parts = {"budget": run.params["budget"], "spent": spent, "balance": state["balance"], "avoided": state["avoided"],
                 "morale": state["morale"], "delays": self._delay_reasons(run)}
        state["result_parts"] = parts
        insights: List[Dict[str, Any]] = []
        missed = [o for o in objectives if not o["met"]]
        if reason == "bankrupt":
            insights.append({"id": "bankrupt", "count": -state["balance"] // 100, "effect": "defeat", "try": "watch_projection"})
        if reason == "morale":
            insights.append({"id": "morale_zero", "count": 0, "effect": "defeat", "try": "rest_the_team"})
        for o in missed[:3]:
            insights.append({"id": f"goal_{o['id']}", "count": o["value"] if isinstance(o["value"], int) else 0,
                             "tickets": o.get("tickets", []), "effect": "defeat", "try": "plan_the_month"})
        for d in parts["delays"]:
            insights.append({"id": "delay_reason", "reason": d["reason"], "count": d["count"], "tickets": [d["reason"]], "effect": "sla",
                             "try": "staff_for_peaks"})
        if victory and not insights:
            insights.append({"id": "clean_month", "count": MONTH_SHIFTS, "effect": "none", "try": "raise_difficulty"})
        return {"outcome": "victory" if victory else "defeat", "objectives": objectives, "insights": insights,
                "summary": {"result_parts": parts, "end_reason": reason, "script_version": SCRIPT_VERSION,
                            "decisive": missed[0]["id"] if missed else None}}
