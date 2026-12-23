"""M03 - Field support (``field_support``): send technicians with the right part, in person.

Audit: audits/reports/implementacoes/M03/README.md

A visit is one server task for the technician covering the whole trip (energy is spent on every
tick of it: way out, inspection, repair, test and way back). Its phases are computed when it is
dispatched and advanced by the clock; the browser never sends coordinates or durations.
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.engine.support import events as deck_mod
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES, FIELD_PARTS, LOCATION_PARTS
from app.engine.support.commands import AgentId, TicketId, _Payload
from app.engine.support.constants import TIER_RANK, TIRED_THRESHOLD
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode, arrival_ticks
from app.engine.support.run import SupportError

SERVICES = ("srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify")

# case -> (location kind, correct part, way out in ticks, repair ticks) -- table of the spec
FIELD_CASES: Dict[str, Dict[str, Any]] = {
    "field_reception_printer": {"location": "reception", "part": "cartridge", "travel": 2, "repair": 2},
    "field_station_monitor": {"location": "station", "part": "video_cable", "travel": 1, "repair": 2},
    "field_counter_reader": {"location": "reception", "part": "spare_reader", "travel": 2, "repair": 3},
    "field_rack_link": {"location": "rack", "part": "network_cable", "travel": 3, "repair": 3},
}
ACTIVE_PHASES = ("outbound", "inspect", "repair", "test")
BASE_NODE = "hall-bay"
FIELD_CARDS = ("office_move", "equipment_end_of_life")


def destination_node(location: str, service: Optional[str]) -> str:
    if location == "reception":
        return "reception-front"
    if location == "station":
        return f"seat-front-{service}"
    return f"rack-front-{service}"


PartId = Literal[FIELD_PARTS]  # type: ignore[valid-type]


class DispatchPayload(_Payload):
    ticket_id: TicketId
    agent_id: AgentId
    part_id: PartId


class RecallPayload(_Payload):
    visit_id: str = Field(pattern=r"^V-\d{3,4}$")


class OrderPayload(_Payload):
    part_id: PartId


class FieldEventPayload(_Payload):
    event_id: str = Field(pattern=r"^E-[0-9]{2}$")
    option_id: Literal["separate_visits", "single_route", "schedule_visit", "reserve_part"]


class FieldSupportMode(SupportMode):
    mode_id = "field_support"
    group = "support"
    rules_version = "1.0.0"
    reference_seed = 303
    exposed = True
    capabilities = ("triage", "contact", "visits", "stock", "breaks", "events")
    allowed_actions = (COMMON_ACTIONS - {"apply_solution"}) | {"dispatch_visit", "recall_visit", "order_part", "respond_event"}
    DIFFICULTY_TABLE = {
        "intern": {"tickets": 8, "staff": ["N1", "N2"], "stock_per_part": 3, "restock_ticks": 3, "min_closed": 6,
                   "min_sla": 70, "hints": True},
        "standard": {"tickets": 12, "staff": ["N1", "N2"], "stock_per_part": 2, "restock_ticks": 4, "min_closed": 10,
                     "min_sla": 80, "hints": False},
        "chaos": {"tickets": 16, "staff": ["N1", "N2"], "stock_per_part": 1, "restock_ticks": 6, "min_closed": 13,
                  "min_sla": 85, "hints": False},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        total = params["tickets"]
        ticks = arrival_ticks(total)
        plan: List[str] = ["field_reception_printer", "field_station_monitor"]
        block: List[str] = []
        while len(plan) < total:
            if not block:
                block = list(FIELD_CASES)
                run.rng.shuffle(block)
            plan.append(block.pop())
        for tick, case_id in zip(ticks, plan, strict=True):
            spec = FIELD_CASES[case_id]
            service = run.rng.choice(SERVICES) if spec["location"] != "reception" else None
            run.add_arrival(tick, case_id, tags=[f"loc:{spec['location']}", f"svc:{service or ''}"])
        stock = {p: {"free": params["stock_per_part"], "reserved": 0, "consumed": 0, "capacity": params["stock_per_part"]}
                 for p in FIELD_PARTS}
        run.mode_state.update({"stock": stock, "orders": [], "visits": [], "seq": 0, "destinations": {}})
        if params.get("events") is True and run.data["variant"] == "standalone":
            cards = list(FIELD_CARDS)
            run.rng.shuffle(cards)
            count = deck_mod.CARDS_PER_LEVEL[run.data["difficulty"]]
            deck_mod.build_deck(run, self.capabilities, fixed=(cards * 2)[:count])

    def validate_state(self, run) -> None:
        state = run.mode_state
        if not isinstance(state.get("stock"), dict) or set(state["stock"]) != set(FIELD_PARTS):
            raise ValueError("field_support stock")
        for part in state["stock"].values():
            if min(part["free"], part["reserved"]) < 0:
                raise ValueError("negative stock")
        tickets = {t["ticket_id"]: t for t in run.data["tickets"]}
        for visit in state.get("visits", []):
            if visit["ticket_id"] not in tickets:
                raise ValueError("broken visit")
        if run.data["mode_id"] == "field_support" and state.get("deck"):
            reserved = {part: 0 for part in FIELD_PARTS}
            for card in state["deck"]:
                ids = card.get("ticket_ids", [])
                if card["code"] not in FIELD_CARDS or any(tid not in tickets for tid in ids) or len(ids) != len(set(ids)):
                    raise ValueError("broken field event")
            for ticket in tickets.values():
                if ticket.get("reserved_part"):
                    if ticket["reserved_part"] != "video_cable" or ticket["case_id"] != "field_station_monitor":
                        raise ValueError("invalid field reservation")
                    reserved["video_cable"] += 1
            for visit in state["visits"]:
                if visit.get("next_ticket") and visit["phase"] in ACTIVE_PHASES:
                    queued = tickets.get(visit["next_ticket"])
                    if (not queued or queued["status"] != "waiting_external"
                            or queued.get("reserved_part") != "video_cable"):
                        raise ValueError("broken route")
                if visit["phase"] in ("outbound", "inspect", "repair") or visit["carrying_back"]:
                    reserved[visit["part_id"]] += 1
                if visit.get("return_extra_part"):
                    reserved[visit["return_extra_part"]] += 1
            if any(state["stock"][p]["reserved"] != n for p, n in reserved.items()):
                raise ValueError("unbalanced field reservations")

    def on_ticket_opened(self, run, ticket) -> None:
        location = next(t[4:] for t in ticket["tags"] if t.startswith("loc:"))
        service = next(t[4:] for t in ticket["tags"] if t.startswith("svc:")) or None
        run.mode_state["destinations"][ticket["ticket_id"]] = {
            "location": location, "service": service, "node": destination_node(location, service),
        }

    # ------------------------------------------------------------ helpers
    @staticmethod
    def visits(run) -> List[Dict[str, Any]]:
        return run.mode_state["visits"]

    def active_visit_at(self, run, node: str) -> Optional[Dict[str, Any]]:
        for visit in self.visits(run):
            if visit["phase"] not in ACTIVE_PHASES:
                continue
            if visit["destination"] == node:
                return visit
            if visit.get("next_destination") == node:
                return {"ticket_id": visit["next_ticket"], "frees_at": visit["next_frees_at"]}
        return None

    def ticket_visit(self, run, ticket_id: str) -> Optional[Dict[str, Any]]:
        return next((v for v in self.visits(run) if v["ticket_id"] == ticket_id and v["phase"] in ACTIVE_PHASES), None)

    def _incoming(self, run, part: str) -> int:
        return sum(1 for o in run.mode_state["orders"] if o["part_id"] == part)

    # ------------------------------------------------------------ optional field events
    @staticmethod
    def _open_card(run, card) -> None:
        # Reuse planned P3 requests. Never remove a rack (P2), create extra demand
        # or invent a destination outside the existing office.
        cases = ["field_station_monitor"]
        if card["code"] == "office_move":
            cases.insert(0, "field_reception_printer")
        else:
            card["part"] = "video_cable"
        arrivals = run.data["arrivals"]
        targets = [a for a in arrivals if a["case_id"] != "field_rack_link" and a["tick"] > run.tick]
        card["ticket_ids"] = []
        for case, arrival in zip(cases, targets, strict=False):
            arrivals.remove(arrival)
            location = FIELD_CASES[case]["location"]
            service = run.rng.choice(SERVICES) if location == "station" else ""
            arrival.update(case_id=case, tick=run.tick, tags=[f"loc:{location}", f"svc:{service}"])
            ticket = run.open_ticket(arrival)
            card["ticket_ids"].append(ticket["ticket_id"])

    def _route_agent(self, run, card):
        ids = card.get("ticket_ids", [])
        if len(ids) != 2:
            return None
        for tid in ids:
            ticket = run.ticket(tid)
            part = FIELD_CASES[ticket["case_id"]]["part"]
            node = run.mode_state["destinations"][tid]["node"]
            if (ticket["status"] not in ("new", "triaged") or self.active_visit_at(run, node)
                    or run.mode_state["stock"][part]["free"] < 1):
                return None
        minimum = max(TIER_RANK[run.ticket(tid)["min_tier"]] for tid in ids)
        return next((a for a in run.data["agents"] if TIER_RANK[a["tier"]] >= minimum
                     and run.agent_busy_reason(a) is None), None)

    @staticmethod
    def _can_reserve(run, card) -> bool:
        ids = card.get("ticket_ids", [])
        return bool(ids and run.ticket(ids[0])["status"] not in ("in_progress", "resolved", "closed")
                    and run.mode_state["stock"][card["part"]]["free"] > 0)

    def _respond(self, run, payload):
        card = next((c for c in deck_mod.deck(run) if c["event_id"] == payload["event_id"]), None)
        option = payload["option_id"]
        if card and card["status"] == "open" and option in card["options"]:
            if option == "single_route" and self._route_agent(run, card) is None:
                raise SupportError("option_unavailable", option=option)
            if option == "reserve_part" and not self._can_reserve(run, card):
                raise SupportError("part_unavailable", part_id=card["part"])
        deck_mod.respond(run, payload, self._apply_card)

    @staticmethod
    def _reserve_part(run, ticket, part):
        stock = run.mode_state["stock"][part]
        stock["free"] -= 1
        stock["reserved"] += 1
        ticket["reserved_part"] = part

    def _delivery(self, run, part):
        stock = run.mode_state["stock"][part]
        if stock["free"] + stock["reserved"] < stock["capacity"] and not self._incoming(run, part):
            self._order(run, {"part_id": part})
        return next((o["due_tick"] for o in run.mode_state["orders"] if o["part_id"] == part), None)

    def _apply_card(self, run, card, option):
        ids = card["ticket_ids"]
        effect = {"tickets": ids}
        if not ids or option == "separate_visits":
            return effect
        first = run.ticket(ids[0])
        if option == "single_route":
            agent = self._route_agent(run, card)
            second = run.ticket(ids[1])
            for ticket in (first, second):
                tid = ticket["ticket_id"]
                if ticket["status"] == "new":
                    run._cmd_triage({"ticket_id": tid, "category_id": CASES[ticket["case_id"]].category, "priority": "P3"})
                run._cmd_publish_update({"ticket_id": tid, "template_id": "acknowledge"})
            # One technician leaves with both parts. The second stop is locked until
            # the first test succeeds, or until the outbound route is cancelled.
            self._send_stop(run, first, agent)
            visit = self.visits(run)[-1]
            self._reserve_part(run, second, "video_cable")
            second["status"] = "waiting_external"
            duration = visit["test_end"] - run.tick
            tired = agent["energy"] - duration < TIRED_THRESHOLD
            next_spec = FIELD_CASES[second["case_id"]]
            visit.update(next_ticket=ids[1], next_destination=run.mode_state["destinations"][ids[1]]["node"],
                         next_frees_at=visit["test_end"] + next_spec["travel"] + next_spec["repair"] + 2 + int(tired))
            return {**effect, "route": ids, "agent_id": agent["agent_id"]}
        part = card["part"]
        if option == "reserve_part":
            self._reserve_part(run, first, part)
            return {**effect, "reserved": True, "part": part}
        if first["status"] not in ("in_progress", "resolved", "closed"):
            due = self._delivery(run, part) or run.tick + run.params["restock_ticks"]
            first["scheduled_visit_tick"] = due
            return {**effect, "part": part, "due_tick": due}
        return effect

    def _send_stop(self, run, ticket, agent):
        target = {"ticket_id": ticket["ticket_id"], "agent_id": agent["agent_id"]}
        run._cmd_assign(target)
        self._dispatch(run, {**target, "part_id": FIELD_CASES[ticket["case_id"]]["part"]})

    def _tick_cards(self, run):
        deck_mod.tick_deck(run, self._apply_card)
        for card in deck_mod.deck(run):
            if card["status"] == "open" and "ticket_ids" not in card:
                self._open_card(run, card)
        for ticket in run.data["tickets"]:
            if "scheduled_visit_tick" not in ticket:
                continue
            part = "video_cable"
            if run.tick >= ticket["scheduled_visit_tick"] and run.mode_state["stock"][part]["free"] > 0:
                self._reserve_part(run, ticket, part)
                del ticket["scheduled_visit_tick"]
            elif due := self._delivery(run, part):
                ticket["scheduled_visit_tick"] = due

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        return {"dispatch_visit": self._dispatch, "recall_visit": self._recall, "order_part": self._order,
                "respond_event": self._respond}.get(action)

    def payload_models(self) -> Dict[str, Any]:
        return {"dispatch_visit": DispatchPayload, "recall_visit": RecallPayload, "order_part": OrderPayload,
                "respond_event": FieldEventPayload}

    def _dispatch(self, run, payload: Dict[str, Any]) -> None:
        ticket = run.ticket(payload["ticket_id"])
        agent = run.agent(payload["agent_id"])
        part = payload["part_id"]
        if part not in FIELD_PARTS:
            raise SupportError("unknown_part", status=422, part_id=part)
        if ticket["status"] != "assigned" or ticket["agent_id"] != agent["agent_id"]:
            raise SupportError("ticket_not_assigned", ticket_id=ticket["ticket_id"], status=ticket["status"])
        if run.agent_task(agent["agent_id"]) is not None:
            raise SupportError("agent_not_at_base", agent_id=agent["agent_id"])
        case = CASES[ticket["case_id"]]
        if TIER_RANK[agent["tier"]] < TIER_RANK[case.min_tier]:
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required=case.min_tier)
        dest = run.mode_state["destinations"][ticket["ticket_id"]]
        if part not in LOCATION_PARTS[dest["location"]]:
            raise SupportError("part_not_compatible", part_id=part, location=dest["location"])
        stock = run.mode_state["stock"][part]
        held = ticket.get("reserved_part")
        if held != part and stock["free"] < 1:
            raise SupportError("part_unavailable", part_id=part)
        busy = self.active_visit_at(run, dest["node"])
        if busy is not None:
            raise SupportError("destination_busy", until=busy["frees_at"], ticket_id=busy["ticket_id"])
        spec = FIELD_CASES[ticket["case_id"]]
        correct = part == spec["part"]
        repair = spec["repair"] + (1 if agent["energy"] < TIRED_THRESHOLD else 0)
        now = run.tick
        arrive = now + spec["travel"]
        inspect_end = arrive + 1
        if correct:
            repair_end = inspect_end + repair
            test_end = repair_end + 1
            frees_at = test_end
            return_end = test_end + spec["travel"]
        else:
            repair_end = test_end = None
            frees_at = inspect_end
            return_end = inspect_end + spec["travel"]
        run.mode_state["seq"] += 1
        visit = {
            "visit_id": f"V-{run.mode_state['seq']:03d}", "ticket_id": ticket["ticket_id"], "agent_id": agent["agent_id"],
            "part_id": part, "destination": dest["node"], "location": dest["location"], "phase": "outbound",
            "depart_tick": now, "arrive_tick": arrive, "inspect_end": inspect_end, "repair_end": repair_end,
            "test_end": test_end, "return_end": return_end, "frees_at": frees_at, "travel": spec["travel"],
            "correct": correct, "outcome": None, "carrying_back": not correct, "recalled": False,
        }
        self.visits(run).append(visit)
        ticket.pop("scheduled_visit_tick", None)
        ticket.pop("reserved_part", None)
        if held != part:
            if held:
                previous = run.mode_state["stock"][held]
                previous["reserved"] -= 1
                previous["free"] += 1
            stock["free"] -= 1
            stock["reserved"] += 1
        task = run.start_task(agent, "visit", return_end - now, ticket_id=ticket["ticket_id"], visit_id=visit["visit_id"],
                              phase="outbound", destination=dest["node"])
        visit["task_id"] = task["task_id"]
        ticket["status"] = "in_progress"
        ticket["attempts"] += 1
        run.log(ticket, now, "visit_dispatched", agent_id=agent["agent_id"], part_id=part, arrive=arrive,
                destination=dest["node"])
        run.emit("visit_dispatched", ticket_id=ticket["ticket_id"], agent_id=agent["agent_id"], part_id=part,
                 destination=dest["node"], arrive=arrive)

    def _recall(self, run, payload: Dict[str, Any]) -> None:
        visit = next((v for v in self.visits(run) if v["visit_id"] == payload["visit_id"]), None)
        if visit is None:
            raise SupportError("unknown_visit", visit_id=payload["visit_id"])
        if visit["phase"] != "outbound":
            raise SupportError("visit_not_recallable", visit_id=visit["visit_id"], phase=visit["phase"])
        # A second leg starts at reception. Recalling it at departure still
        # requires the technician to carry the unused cable back to base.
        travelled = run.tick - visit["depart_tick"] + visit.get("origin_distance", 0)
        ticket = run.ticket(visit["ticket_id"])
        if visit.get("next_ticket"):
            queued = run.ticket(visit["next_ticket"])
            queued["status"] = "triaged"
            visit["return_extra_part"] = queued.pop("reserved_part")
        task = next(t for t in run.data["tasks"] if t["task_id"] == visit["task_id"])
        visit.update(phase="return", recalled=True, carrying_back=True, outcome="recalled", frees_at=run.tick,
                     return_end=run.tick + travelled)
        task.update(end_tick=run.tick + travelled, phase="return", count_work=False)
        run.release_agent(ticket)
        ticket["status"] = "triaged"
        run.log(ticket, run.tick, "visit_recalled", agent_id=visit["agent_id"], back=visit["return_end"])
        run.emit("visit_recalled", ticket_id=ticket["ticket_id"], agent_id=visit["agent_id"], back=visit["return_end"])
        if travelled == 0:
            run.data["tasks"].remove(task)
            self._back_at_base(run, visit)

    def _order(self, run, payload: Dict[str, Any]) -> None:
        part = payload["part_id"]
        if part not in FIELD_PARTS:
            raise SupportError("unknown_part", status=422, part_id=part)
        stock = run.mode_state["stock"][part]
        if self._incoming(run, part) >= 1:
            raise SupportError("order_pending", part_id=part)
        if stock["free"] + stock["reserved"] + self._incoming(run, part) >= stock["capacity"]:
            raise SupportError("stock_full", part_id=part)
        due = run.tick + run.params["restock_ticks"]
        run.mode_state["orders"].append({"part_id": part, "due_tick": due})
        run.emit("part_ordered", part_id=part, due=due)

    # ------------------------------------------------------------ clock
    def on_tick(self, run) -> None:
        tick = run.tick
        for order in [o for o in run.mode_state["orders"] if o["due_tick"] <= tick]:
            run.mode_state["orders"].remove(order)
            run.mode_state["stock"][order["part_id"]]["free"] += 1
            run.emit("part_delivered", part_id=order["part_id"])
        for visit in self.visits(run):
            ticket = run.ticket(visit["ticket_id"])
            task = next((t for t in run.data["tasks"] if t.get("visit_id") == visit["visit_id"]), None)
            if visit["phase"] == "outbound" and tick >= visit["arrive_tick"]:
                visit["phase"] = "inspect"
                self._task_phase(task, "inspect")
                run.log(ticket, tick, "visit_arrived", agent_id=visit["agent_id"])
                run.emit("visit_arrived", ticket_id=ticket["ticket_id"], agent_id=visit["agent_id"])
            if visit["phase"] == "inspect" and tick >= visit["inspect_end"]:
                if visit["correct"]:
                    visit["phase"] = "repair"
                    self._task_phase(task, "repair")
                    run.log(ticket, tick, "inspection_ok", part_id=visit["part_id"])
                    run.emit("inspection_ok", ticket_id=ticket["ticket_id"], agent_id=visit["agent_id"])
                else:
                    clue = CASES[ticket["case_id"]].clue_id
                    visit.update(phase="return", outcome="wrong_part")
                    self._task_phase(task, "return", count_work=False)
                    if not any(a["answer_id"] == clue for a in ticket["answers"]):
                        ticket["answers"].append({"question_id": "inspection", "answer_id": clue, "tick": tick})
                    run.release_agent(ticket)
                    ticket["status"] = "triaged"
                    run.log(ticket, tick, "inspection_failed", part_id=visit["part_id"], clue=clue)
                    run.emit("inspection_failed", ticket_id=ticket["ticket_id"], agent_id=visit["agent_id"])
            if visit["phase"] == "repair" and tick >= visit["repair_end"]:
                visit["phase"] = "test"
                self._task_phase(task, "test")
                stock = run.mode_state["stock"][visit["part_id"]]
                stock["reserved"] -= 1
                stock["consumed"] += 1
                visit["carrying_back"] = False
                run.emit("repair_done", ticket_id=ticket["ticket_id"], agent_id=visit["agent_id"])
            if visit["phase"] == "test" and tick >= visit["test_end"]:
                visit.update(phase="return", outcome="fixed")
                self._task_phase(task, "return", count_work=False)
                run.mark_resolved(ticket, solution_id="field_visit", agent_id=visit["agent_id"])
                if visit.get("next_ticket"):
                    # Leave the first stop directly for the second. The requester
                    # still confirms on the next tick, independently of the route.
                    run.data["tasks"].remove(task)
                    visit.update(phase="done", return_end=tick)
                    queued = run.ticket(visit["next_ticket"])
                    queued["status"] = "triaged"
                    self._send_stop(run, queued, run.agent(visit["agent_id"]))
                    self.visits(run)[-1]["origin_distance"] = visit["travel"]
        if run.data["mode_id"] == "field_support" and run.mode_state.get("deck"):
            self._tick_cards(run)

    @staticmethod
    def _task_phase(task, phase: str, count_work: Optional[bool] = None) -> None:
        if task is None:
            return
        task["phase"] = phase
        if count_work is not None:
            task["count_work"] = count_work

    def on_task_complete(self, run, task) -> None:
        if task["kind"] != "visit":
            return
        visit = next(v for v in self.visits(run) if v["visit_id"] == task["visit_id"])
        self._back_at_base(run, visit)

    def _back_at_base(self, run, visit) -> None:
        if extra := visit.pop("return_extra_part", None):
            stock = run.mode_state["stock"][extra]
            stock["reserved"] -= 1
            stock["free"] += 1
        if visit["carrying_back"]:
            stock = run.mode_state["stock"][visit["part_id"]]
            stock["reserved"] -= 1
            stock["free"] += 1
            visit["carrying_back"] = False
        visit["phase"] = "done"
        visit["back_tick"] = run.tick
        run.emit("visit_back", ticket_id=visit["ticket_id"], agent_id=visit["agent_id"])

    def confirmation_accepted(self, run, ticket, item) -> bool:
        # only a tested repair with the right part reaches the requester's confirmation
        return True

    def ticket_has_intervention(self, run, ticket) -> bool:
        return self.ticket_visit(run, ticket["ticket_id"]) is not None

    # ------------------------------------------------------------ projection
    def extra_ticket_actions(self, run, ticket) -> List[str]:
        actions: List[str] = []
        if ticket["status"] == "assigned":
            actions.append("dispatch_visit")
        visit = self.ticket_visit(run, ticket["ticket_id"])
        if visit and visit["phase"] == "outbound":
            actions.append("recall_visit")
        return actions

    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        dest = run.mode_state["destinations"].get(ticket["ticket_id"])
        visit = self.ticket_visit(run, ticket["ticket_id"])
        busy = self.active_visit_at(run, dest["node"]) if dest else None
        return {
            "destination": dest,
            **{k: ticket[k] for k in ("reserved_part", "scheduled_visit_tick") if k in ticket},
            "compatible_parts": list(LOCATION_PARTS[dest["location"]]) if dest else [],
            "travel_ticks": FIELD_CASES[ticket["case_id"]]["travel"],
            "visit_id": visit["visit_id"] if visit else None,
            "destination_busy_until": busy["frees_at"] if busy and busy["ticket_id"] != ticket["ticket_id"] else None,
            "visits": sum(1 for v in self.visits(run) if v["ticket_id"] == ticket["ticket_id"]),
        }

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        case = CASES[ticket["case_id"]]
        hint: Dict[str, Any] = {"recommended_part": FIELD_CASES[ticket["case_id"]]["part"]}
        if case.useful_question not in ticket["asked"]:
            hint["useful_question"] = case.useful_question
        return hint

    def public_visit(self, visit: Dict[str, Any]) -> Dict[str, Any]:
        public = {k: v for k, v in visit.items() if k not in ("correct", "carrying_back", "repair_end", "test_end")}
        # repair and test times are only known once the inspection confirmed the part
        if visit["phase"] in ("repair", "test") or visit["outcome"] == "fixed":
            public.update(repair_end=visit["repair_end"], test_end=visit["test_end"])
        if visit["phase"] in ("outbound", "inspect"):
            public["return_end"] = None
        return public

    def public_state(self, run) -> Dict[str, Any]:
        state = {
            "base_node": BASE_NODE,
            "stock": run.mode_state["stock"],
            "orders": run.mode_state["orders"],
            "restock_ticks": run.params["restock_ticks"],
            "visits": [self.public_visit(v) for v in self.visits(run)][-30:],
            "parts": list(FIELD_PARTS),
        }
        if run.data["mode_id"] == "field_support" and run.mode_state.get("deck"):
            state["events"] = deck_mod.public_deck(run)
            for card in state["events"]:
                if card["status"] != "open":
                    continue
                if card["code"] == "office_move":
                    card["route_available"] = self._route_agent(run, card) is not None
                else:
                    card["part_available"] = self._can_reserve(run, card)
        return state

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        visit = next((v for v in self.visits(run) if v["agent_id"] == agent["agent_id"] and v["phase"] != "done"), None)
        return {"visit": self.public_visit(visit) if visit else None, "at_base": visit is None}

    # ------------------------------------------------------------ result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        m = run.metrics()
        open_p2 = [t["ticket_id"] for t in run.data["tickets"] if t["priority_effective"] == "P2" and t["status"] != "closed"]
        return [
            {"id": "closed", "target": params["min_closed"], "value": m["closed"], "met": m["closed"] >= params["min_closed"]},
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"], "numerator": m["sla"]["numerator"],
             "denominator": m["sla"]["denominator"], "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
            {"id": "no_open_p2", "target": 0, "value": len(open_p2), "tickets": open_p2, "met": not open_p2},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        """Closed tickets solved by their only visit (M11 Analyst N2)."""
        visits = self.visits(run)
        first = 0
        for ticket in run.data["tickets"]:
            own = [v for v in visits if v["ticket_id"] == ticket["ticket_id"]]
            if ticket["status"] == "closed" and len(own) == 1 and own[0]["outcome"] == "fixed":
                first += 1
        return {"first_time_visits": first}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        visits = self.visits(run)
        stock = run.mode_state["stock"]
        tickets = run.data["tickets"]
        second = sorted({v["ticket_id"] for v in visits if sum(1 for w in visits if w["ticket_id"] == v["ticket_id"]) > 1})
        wrong = [v["ticket_id"] for v in visits if v["outcome"] == "wrong_part"]
        late = [t["ticket_id"] for t in tickets if t["resolution_violated"]]
        insights: List[Dict[str, Any]] = [
            {"id": "field_trips", "count": len(visits), "effect": "none", "try": "ask_before_leaving",
             "consumed": sum(p["consumed"] for p in stock.values())},
        ]
        if wrong:
            insights.append({"id": "wrong_parts", "count": len(wrong), "tickets": wrong[:6], "effect": "lost_trips",
                             "try": "ask_before_leaving"})
        if second:
            insights.append({"id": "second_visits", "count": len(second), "tickets": second[:6], "effect": "lost_trips",
                             "try": "ask_before_leaving"})
        if late:
            insights.append({"id": "late_closures", "count": len(late), "tickets": late[:6], "effect": "sla",
                             "try": "prioritize_by_deadline"})
        if any(o["id"] == "no_open_p2" and not o["met"] for o in objectives):
            insights.append({"id": "p2_open", "count": len(objectives[2]["tickets"]), "tickets": objectives[2]["tickets"],
                             "effect": "defeat", "try": "send_n2_to_racks"})
        return {"outcome": "victory" if all(o["met"] for o in objectives) else "defeat", "objectives": objectives,
                "insights": insights}
