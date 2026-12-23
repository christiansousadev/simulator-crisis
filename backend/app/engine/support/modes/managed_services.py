"""M07 - Support company (``managed_services``): run a managed IT services provider for two months.

Audit: audits/reports/implementacoes/M07/README.md

Built on :class:`ITManagementMode` (M05): staff, payroll registered at the opening and debited at
the closing, energy, morale, hiring, training, relief staff, the dispatch policy, the summary that
holds the clock and the archive of closed tickets. Replaced here: the single budget by a client
portfolio with contracts, the agenda by per-client volumes in catalog rotation, and the month goals
by a two-month campaign of 40 shifts with daily revenue, a daily review per client, the at-risk /
cancellation machine, one service credit per contract, reputation and two monthly statements.
Every amount is BRL in integer cents; nothing touches the classic US$ budget.
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.engine.support import events as deck_mod
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import FIELD_PARTS
from app.engine.support.commands import _Payload
from app.engine.support.modes.help_desk import RespondEventPayload
from app.engine.support.modes.it_management import SHIFT_TICKS, ITManagementMode
from app.engine.support.run import SupportError

CATALOG_VERSION = "ms-1"
CAMPAIGN_SHIFTS = 40
MONTH = 20
# client id -> users, monthly fee (cents), base volume per shift, contract SLA, min reputation, min staff, cases
CATALOG = (
    {"client_id": "accounting", "users": 15, "monthly": 150_000, "volume": 1, "sla": 75, "reputation": 0, "staff": 2,
     "cases": ("print_queue", "account_access")},
    {"client_id": "market", "users": 40, "monthly": 400_000, "volume": 2, "sla": 80, "reputation": 0, "staff": 3,
     "cases": ("sales_terminal", "print_queue")},
    {"client_id": "clinic", "users": 80, "monthly": 800_000, "volume": 3, "sla": 85, "reputation": 65, "staff": 4,
     "cases": ("account_access", "erp_profile")},
    {"client_id": "college", "users": 250, "monthly": 2_000_000, "volume": 4, "sla": 85, "reputation": 72, "staff": 4,
     "cases": ("finance_network", "slow_device")},
    {"client_id": "industry", "users": 500, "monthly": 4_500_000, "volume": 5, "sla": 90, "reputation": 78, "staff": 5,
     "cases": ("erp_profile", "slow_device")},
    {"client_id": "hospitals", "users": 1500, "monthly": 12_000_000, "volume": 7, "sla": 95, "reputation": 85, "staff": 6,
     "cases": ("finance_network", "erp_profile")},
)
CLIENTS = {c["client_id"]: c for c in CATALOG}
EXTRA_CASES = {"P2": "finance_network", "P3": "erp_profile"}
GOOD_CSAT = 70
FEE_RATE = 10  # % of the monthly fee at signing
CREDIT_RATE = 5  # % of the monthly fee per service credit


class SignPayload(_Payload):
    client_id: Literal[tuple(CLIENTS)]  # type: ignore[valid-type]
    offer_id: str = Field(pattern=r"^offer-[a-z]+$")


class CreditPayload(_Payload):
    contract_id: str = Field(pattern=r"^C-\d{2}$")


class ContinueCampaignPayload(_Payload):
    shift_index: int = Field(ge=2, le=CAMPAIGN_SHIFTS)


class ManagedServicesMode(ITManagementMode):
    mode_id = "managed_services"
    group = "operations"
    rules_version = "1.0.0"
    reference_seed = 707
    exposed = True
    month_events = False
    total_shifts = CAMPAIGN_SHIFTS
    duration_ticks = SHIFT_TICKS * CAMPAIGN_SHIFTS
    capabilities = ("triage", "contact", "assignment", "escalation", "breaks", "contracts", "reputation",
                    "evidence", "hypothesis", "runbooks", "events",
                    "hiring", "training", "relief", "dispatch_policy", "morale")
    allowed_actions = (ITManagementMode.allowed_actions - {"fund_prevention"}) | {
        "sign_contract", "offer_service_credit", "respond_event",
    }
    SUMMARY_ACTIONS = ITManagementMode.SUMMARY_ACTIONS | {
        "sign_contract", "offer_service_credit", "train_technician", "respond_event",
    }
    DIFFICULTY_TABLE = {
        "intern": {"cash": 1_800_000, "reputation": 75, "extras": [], "min_clients": 3, "min_monthly": 1_350_000,
                   "min_csat": 70, "stock_per_part": 3, "restock_ticks": 3, "context_lines": 2, "hints": True,
                   "end_tick": SHIFT_TICKS * CAMPAIGN_SHIFTS},
        "standard": {"cash": 1_400_000, "reputation": 70, "extras": ["P3"], "min_clients": 4, "min_monthly": 3_350_000,
                     "min_csat": 75, "stock_per_part": 2, "restock_ticks": 4, "context_lines": 5, "hints": False,
                     "end_tick": SHIFT_TICKS * CAMPAIGN_SHIFTS},
        "chaos": {"cash": 1_100_000, "reputation": 65, "extras": ["P2", "P3"], "min_clients": 5, "min_monthly": 7_850_000,
                  "min_csat": 80, "stock_per_part": 1, "restock_ticks": 6, "context_lines": 9, "hints": False,
                  "end_tick": SHIFT_TICKS * CAMPAIGN_SHIFTS},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        for index, tier in enumerate(("N1", "N1", "N2", "N3")):
            run.data["agents"].append(self._person(index + 1, tier, "staff"))
        stock = {p: {"free": params["stock_per_part"], "reserved": 0, "consumed": 0, "capacity": params["stock_per_part"]}
                 for p in FIELD_PARTS}
        contracts = []
        for number, client in enumerate(("accounting", "market"), start=1):
            contracts.append(self._contract(number, client, signed=0, start=1))
        run.mode_state.update({
            "script_version": "itm-1", "catalog_version": CATALOG_VERSION,
            "stock": stock, "orders": [], "visits": [], "seq": 0, "destinations": {},
            "waves": [], "observations": {}, "obs_by_source": {}, "obs_seq": 0, "investigations": [], "inv_seq": 0,
            "wrong_actions": [],
            "shift": 0, "phase": "summary", "origin": 0, "balance": params["cash"], "ledger": [], "morale": 75,
            "morale_log": [], "dispatch_policy": "manual", "prevention": {}, "avoided": 0, "hires": [],
            "trainings": [], "promoted": [], "relief": None, "relief_used": [], "absences": [],
            "p1_breached": [], "shift_reports": [], "archive": [], "generated": 0, "next_person": 5,
            "end_reason": None, "result_parts": None,
            # the provider
            "contracts": contracts, "contract_seq": 2, "reputation": params["reputation"], "signed_shifts": [],
            "service_credits": [], "daily_reviews": [], "monthly_reports": [], "extra_volume_cursor": 0,
            "opening_contract_ids": [], "revenue_total": 0, "expense_total": 0, "rep_log": [],
        })
        self._open_shift(run, 1)

    def validate_state(self, run) -> None:
        super().validate_state(run)
        if run.mode_state.get("catalog_version") != CATALOG_VERSION or not isinstance(run.mode_state.get("contracts"), list):
            raise ValueError("managed_services state")

    @staticmethod
    def _contract(number: int, client_id: str, *, signed: int, start: int) -> Dict[str, Any]:
        client = CLIENTS[client_id]
        return {"contract_id": f"C-{number:02d}", "client_id": client_id, "monthly": client["monthly"],
                "daily": client["monthly"] // 20, "sla": client["sla"], "signed_shift": signed, "start_shift": start,
                "status": "pending" if start > 1 else "active", "streak": 0, "reason": None, "ended_shift": None,
                "last_billed_shift": None, "billed": 0, "credit_used": False}

    def contracts(self, run, *statuses: str) -> List[Dict[str, Any]]:
        return [c for c in run.mode_state["contracts"] if not statuses or c["status"] in statuses]

    def contract(self, run, contract_id: str) -> Dict[str, Any]:
        found = next((c for c in run.mode_state["contracts"] if c["contract_id"] == contract_id), None)
        if found is None:
            raise SupportError("unknown_contract", contract_id=contract_id)
        return found

    # ------------------------------------------------------------ shifts
    def wave_of(self, ticket) -> int:
        return self.inv.wave_of(ticket)

    def _open_agenda(self, run, index: int) -> None:
        state = run.mode_state
        origin = state["origin"]
        # Only an accepted it_continue reaches this point. The summary blocks time, so
        # advancing the day settles an unanswered card before the tick-zero arrivals.
        if state.get("deck"):
            deck_mod.tick_deck(run, self._threat_effect)
        for c in self.contracts(run, "pending"):
            if c["start_shift"] == index:
                c["status"] = "active"
                run.emit("contract_activated", contract=c["contract_id"], client=c["client_id"])
        serving = self.contracts(run, "active", "at_risk")
        state["opening_contract_ids"] = [c["contract_id"] for c in serving]
        # volumes in catalog order, one occurrence per client per round, skipping exhausted volumes
        order = [c for client in CATALOG for c in serving if c["client_id"] == client["client_id"]]
        left = {c["contract_id"]: CLIENTS[c["client_id"]]["volume"] for c in order}
        plan: List[Dict[str, Any]] = []
        while any(left.values()):
            for c in order:
                if left[c["contract_id"]]:
                    left[c["contract_id"]] -= 1
                    plan.append({"contract": c, "priority": None})
        for priority in run.params["extras"]:
            if not order:
                break
            c = order[state["extra_volume_cursor"] % len(order)]
            state["extra_volume_cursor"] += 1
            plan.append({"contract": c, "priority": priority, "case": EXTRA_CASES[priority]})
        # events that replace or add occurrences (5, 18 and 35)
        by_client = {c["client_id"]: c for c in serving}
        replaced: Dict[str, Dict[str, Any]] = {}
        if index == 5 and "market" in by_client:
            replaced["market"] = {"case": "sales_outage", "priority": "P1", "tag": "sales_stop", "tick": 0}
        if index == 5 and "clinic" in by_client:
            replaced["clinic"] = {"case": "account_access", "priority": "P2", "tag": "reception_agenda", "tick": 0}
        n = len(plan)
        for i, item in enumerate(plan):
            c = item["contract"]
            tick = origin + (72 * i) // max(1, n)
            case = item.get("case") or run.rng.choice(CLIENTS[c["client_id"]]["cases"])
            extra: Dict[str, Any] = {"tags": [f"shift:{index}", f"client:{c['client_id']}", f"contract:{c['contract_id']}"]}
            if item["priority"]:
                extra["priority"] = item["priority"]
            swap = replaced.pop(c["client_id"], None)
            if swap is not None:
                case = swap["case"]
                extra["priority"] = swap["priority"]
                extra["tags"].append(swap["tag"])
                tick = origin + swap.get("tick", (72 * i) // max(1, n))
            run.add_arrival(tick, case, **extra)
            state["generated"] += 1
        if index == 18 and {"college", "industry"} <= set(by_client):
            # The two clients share an ERP dependency, but their contacts and
            # confirmations are individual. Reuse the Academy's database scenario.
            wave = len(state["waves"])
            state["waves"].append({"index": wave, "tick": origin + 36, "scenario": "database_dependency",
                                   "incident_id": None})
            for client in ("college", "industry"):
                c = by_client[client]
                run.add_arrival(origin + 36, "academy_erp_slow", priority="P2",
                                tags=[f"shift:{index}", f"client:{client}", f"contract:{c['contract_id']}",
                                      f"wave:{wave}", "shared:erp_vendor"])
                state["generated"] += 1
        if index == 35 and "hospitals" in by_client:
            c = by_client["hospitals"]
            run.add_arrival(origin + 24, "company_network", priority="P1",
                            tags=[f"shift:{index}", "client:hospitals", f"contract:{c['contract_id']}", "units_link"])
            state["generated"] += 1

    @staticmethod
    def contract_of(ticket) -> Optional[str]:
        return next((t[9:] for t in ticket.get("tags", []) if t.startswith("contract:")), None)

    def _shift_tickets(self, run, contract_id: str, index: int) -> List[Dict[str, Any]]:
        return [t for t in run.data["tickets"] if self.contract_of(t) == contract_id
                and (f"shift:{index}" in t["tags"] or (t["closed_tick"] is not None and t["closed_tick"] > run.tick - SHIFT_TICKS)
                     or t["status"] != "closed")]

    def _review(self, run, contract: Dict[str, Any], index: int) -> Dict[str, Any]:
        tickets = [t for t in run.data["tickets"] if self.contract_of(t) == contract["contract_id"]]
        origin = run.mode_state["origin"]
        closed_today = [t for t in tickets if t["status"] == "closed" and t["closed_tick"] is not None and t["closed_tick"] > origin]
        overdue_open = [t for t in tickets if t["status"] != "closed"
                        and (metrics_mod.response_violated(t, run.tick) or metrics_mod.resolution_violated(t, run.tick))]
        on_time = sum(1 for t in closed_today if metrics_mod.response_met(t) and metrics_mod.resolution_met(t))
        sla_den = len(closed_today) + len(overdue_open)
        sla = (100.0 * on_time / sla_den) if sla_den else None
        scores = [t["csat"] for t in closed_today if t.get("csat") is not None]
        csat = (sum(scores) / len(scores)) if scores else None
        p1_overdue = [t["ticket_id"] for t in overdue_open if t["priority_effective"] == "P1"]
        bad_reasons = []
        if sla is not None and sla < contract["sla"]:
            bad_reasons.append("sla")
        if csat is not None and csat < GOOD_CSAT:
            bad_reasons.append("csat")
        if p1_overdue:
            bad_reasons.append("p1_overdue")
        if bad_reasons:
            verdict = "bad"
        elif sla is not None and csat is not None:
            verdict = "good"
        else:
            verdict = "neutral"
        return {"shift": index, "contract_id": contract["contract_id"], "client_id": contract["client_id"], "sla": sla,
                "sla_sample": sla_den, "csat": csat, "csat_sample": len(scores), "p1_overdue": p1_overdue,
                "verdict": verdict, "reasons": bad_reasons}

    def _after_close(self, run, index: int, report: Dict[str, Any]) -> None:
        state = run.mode_state
        reviews = []
        revenue = 0
        for c in self.contracts(run):
            if c["contract_id"] not in state["opening_contract_ids"]:
                continue
            # revenue first: a day actually served is billed, even the last one before a cancellation
            key = f"revenue/{c['contract_id']}/{index}"
            if not any(e["key"] == key for e in state["ledger"]):
                state["balance"] += c["daily"]
                state["revenue_total"] += c["daily"]
                c["billed"] += c["daily"]
                c["last_billed_shift"] = index
                state["ledger"].append({"key": key, "tick": run.tick, "shift": index, "kind": "revenue", "cents": c["daily"],
                                        "balance": state["balance"], "client": c["client_id"], "contract": c["contract_id"]})
                revenue += c["daily"]
            if c["status"] not in ("active", "at_risk"):
                continue
            review = self._review(run, c, index)
            reviews.append(review)
            if review["verdict"] == "bad":
                c["streak"] += 1
                c["reason"] = review["reasons"]
                if c["streak"] >= 2:
                    c.update(status="cancelled", ended_shift=index)
                    run.emit("contract_cancelled", contract=c["contract_id"], client=c["client_id"], reasons=review["reasons"])
                else:
                    c["status"] = "at_risk"
                    run.emit("contract_at_risk", contract=c["contract_id"], client=c["client_id"], reasons=review["reasons"])
            elif review["verdict"] == "good":
                c.update(status="active", streak=0, reason=None)
            else:
                c["streak"] = 0
        rep_before = state["reputation"]
        delta = 0
        if reviews and all(r["verdict"] == "good" for r in reviews):
            delta += 1
        delta -= 2 * sum(1 for r in reviews if r["verdict"] == "bad")
        delta -= 5 * sum(1 for c in self.contracts(run, "cancelled") if c["ended_shift"] == index)
        state["reputation"] = max(0, min(100, rep_before + delta))
        state["rep_log"].append({"shift": index, "reputation": state["reputation"]})
        state["daily_reviews"].append({"shift": index, "reviews": reviews})
        del state["daily_reviews"][:-6]
        # Closing and the next opening share the same tick. Attribute expenses by
        # shift, falling back to timestamps for snapshots from before this field.
        spent_today = -sum(e["cents"] for e in state["ledger"] if e["cents"] < 0 and (
            e["shift"] == index if "shift" in e else state["origin"] <= e["tick"] <= run.tick
        ))
        report.update(revenue=revenue, reviews=reviews, reputation=state["reputation"], reputation_delta=delta,
                      profit=self.profit(run), monthly=self.monthly(run), spent=spent_today)
        if (run.params.get("events") is True and index < CAMPAIGN_SHIFTS and state["balance"] >= 0
                and state["morale"] > 0 and state["reputation"] > 0):
            self._open_threat(run, reviews)
        if index % MONTH == 0:
            month = index // MONTH
            state["monthly_reports"].append({
                "month": month, "shift": index, "balance": state["balance"], "profit": self.profit(run),
                "revenue": state["revenue_total"], "monthly": self.monthly(run),
                "contracts": [{"contract_id": c["contract_id"], "client_id": c["client_id"], "status": c["status"],
                               "billed": c["billed"]} for c in self.contracts(run)],
                "at_risk": [c["contract_id"] for c in self.contracts(run, "at_risk")],
            })

    # ------------------------------------------------------------ B04: one account asking for help
    def _open_threat(self, run, reviews) -> None:
        bad = {r["contract_id"] for r in reviews if r["verdict"] == "bad"}
        at_risk = [c for c in self.contracts(run, "at_risk") if c["contract_id"] in bad]
        if not at_risk:
            return
        # Focus on the largest monthly exposure. The other accounts keep their usual controls.
        client = max(at_risk, key=lambda c: c["monthly"])
        history = deck_mod.deck(run)
        deck_mod.build_deck(run, self.capabilities, fixed=["client_threatens_cancel"])
        card = deck_mod.deck(run)[0]
        cost = client["monthly"] * CREDIT_RATE // 100
        # The risk becomes known at the review. Open the decision now and make continuing
        # the explicit deadline. Never spend company money automatically.
        card.update(event_id=f"E-{len(history) + 1:02d}", client_id=client["client_id"], contract_id=client["contract_id"],
                    credit_cents=cost, target_shift=run.mode_state["shift"] + 1, default_option="prioritize",
                    warning_tick=run.tick, start_tick=run.tick, deadline_tick=run.tick, status="open")
        if client["credit_used"] or run.mode_state["balance"] < cost:
            card["options"] = ["prioritize"]
        run.mode_state["deck"] = [*history, card]
        run.emit("event_started", event_id=card["event_id"], code=card["code"], deadline=run.tick)

    @staticmethod
    def _threat_effect(run, event, option):
        effect = {"contract_id": event["contract_id"]}
        if option == "offer_credit":
            effect["credit_cents"] = event["credit_cents"]
        else:
            effect["shift"] = event["target_shift"]
        return effect

    def _respond_event(self, run, payload):
        # Validate and debit through the ordinary credit command before resolving the card.
        # Failed payments leave the decision open and its free alternative available.
        event = next((e for e in deck_mod.deck(run) if e["event_id"] == payload["event_id"]), None)
        if (event and event["status"] == "open" and payload["option_id"] == "offer_credit"
                and "offer_credit" in event["options"]):
            self._credit(run, {"contract_id": event["contract_id"]})
            return
        deck_mod.respond(run, payload, self._threat_effect)

    def on_ticket_opened(self, run, ticket) -> None:
        super().on_ticket_opened(run, ticket)
        cards = deck_mod.deck(run)
        if not cards:
            return
        event = cards[-1]
        if (event["choice"] == "prioritize" and event["target_shift"] == run.mode_state["shift"]
                and event["contract_id"] == self.contract_of(ticket) and "ticket_id" not in event["effect"]):
            # One immediate callback when the account next contacts the desk. Retain the
            # real priority, the original deadlines and the individual confirmation.
            run._cmd_publish_update({"ticket_id": ticket["ticket_id"], "template_id": "acknowledge"})
            event["effect"]["ticket_id"] = ticket["ticket_id"]

    # ------------------------------------------------------------ money
    def profit(self, run) -> int:
        return run.mode_state["balance"] - run.params["cash"]

    def monthly(self, run) -> int:
        return sum(c["monthly"] for c in self.contracts(run, "active", "at_risk"))

    def projection(self, run, *, from_shift: Optional[int] = None) -> Dict[str, Any]:
        forecast = super().projection(run, from_shift=from_shift)
        first = self.total_shifts - forecast["remaining_shifts"] + 1
        revenue = sum(c["daily"] * max(0, self.total_shifts - max(first, c["start_shift"]) + 1)
                      for c in self.contracts(run, "active", "at_risk", "pending"))
        return {**forecast, "future_revenue": revenue, "final_balance": forecast["final_balance"] + revenue}

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        if action == "respond_event":
            return self._respond_event
        if action == "sign_contract":
            return self._sign
        if action == "offer_service_credit":
            return self._credit
        return super().command_handler(action)

    def payload_models(self) -> Dict[str, Any]:
        return {**super().payload_models(), "sign_contract": SignPayload, "offer_service_credit": CreditPayload,
                "it_continue": ContinueCampaignPayload, "respond_event": RespondEventPayload}

    def offers(self, run) -> List[Dict[str, Any]]:
        state = run.mode_state
        taken = {c["client_id"] for c in state["contracts"]}
        effective = sum(1 for a in self.staff(run) if a["shift_state"] in ("on_shift", "absent"))
        out = []
        for client in CATALOG:
            if client["client_id"] in taken:
                continue
            missing = []
            if state["reputation"] < client["reputation"]:
                missing.append("reputation")
            if effective < client["staff"]:
                missing.append("staff")
            fee = client["monthly"] * FEE_RATE // 100
            if state["balance"] < fee:
                missing.append("cash")
            if state["shift"] >= CAMPAIGN_SHIFTS:
                missing.append("no_future_shift")
            if state["shift"] in state["signed_shifts"]:
                missing.append("one_per_shift")
            out.append({"offer_id": f"offer-{client['client_id']}", "client_id": client["client_id"], "users": client["users"],
                        "monthly": client["monthly"], "daily": client["monthly"] // 20, "fee": fee,
                        "volume": client["volume"], "sla": client["sla"], "min_reputation": client["reputation"],
                        "min_staff": client["staff"], "missing": missing, "starts": state["shift"] + 1})
        return out

    def _sign(self, run, payload) -> None:
        state = run.mode_state
        client_id = payload["client_id"]
        if payload["offer_id"] != f"offer-{client_id}":
            raise SupportError("unknown_offer", offer_id=payload["offer_id"])
        if any(c["client_id"] == client_id for c in state["contracts"]):
            raise SupportError("client_not_available", client_id=client_id)
        offer = next(o for o in self.offers(run) if o["client_id"] == client_id)
        if offer["missing"]:
            raise SupportError("offer_requirements", client_id=client_id, missing=offer["missing"])
        state["contract_seq"] += 1
        contract = self._contract(state["contract_seq"], client_id, signed=state["shift"], start=state["shift"] + 1)
        state["contracts"].append(contract)
        state["signed_shifts"].append(state["shift"])
        self._charge(run, f"acquisition/{contract['contract_id']}", offer["fee"], "acquisition", client=client_id,
                     contract=contract["contract_id"])
        run.emit("contract_signed", contract=contract["contract_id"], client=client_id, starts=contract["start_shift"])

    def _credit(self, run, payload) -> None:
        contract = self.contract(run, payload["contract_id"])
        if contract["status"] != "at_risk":
            raise SupportError("contract_not_at_risk", contract_id=contract["contract_id"], status=contract["status"])
        if contract["credit_used"]:
            raise SupportError("credit_already_used", contract_id=contract["contract_id"])
        if run.mode_state["phase"] == "summary":
            for event in deck_mod.deck(run):
                if (event["contract_id"] == contract["contract_id"] and event["choice"] == "prioritize"
                        and event["target_shift"] == run.mode_state["shift"] + 1):
                    raise SupportError("event_not_open", event_id=event["event_id"], status=event["status"])
        cost = contract["monthly"] * CREDIT_RATE // 100
        self._spend(run, cost)
        contract.update(credit_used=True, streak=0)
        run.mode_state["service_credits"].append({"contract_id": contract["contract_id"], "tick": run.tick, "cents": cost})
        self._charge(run, f"credit/{contract['contract_id']}", cost, "service_credit", client=contract["client_id"],
                     contract=contract["contract_id"])
        run.emit("service_credit", contract=contract["contract_id"], client=contract["client_id"], cents=cost)
        for event in deck_mod.deck(run):
            if event["contract_id"] == contract["contract_id"] and event["status"] == "open":
                deck_mod.respond(run, {"event_id": event["event_id"], "option_id": "offer_credit"}, self._threat_effect)
                break

    # ------------------------------------------------------------ rules
    def validate_assignment(self, run, ticket, agent) -> None:
        pass

    def should_end(self, run) -> bool:
        state = run.mode_state
        if state["phase"] != "summary":
            return False
        if state["balance"] < 0:
            state["end_reason"] = "bankrupt"
        elif state["morale"] <= 0:
            state["end_reason"] = "morale"
        elif state["reputation"] <= 0:
            state["end_reason"] = "reputation"
        elif not self.contracts(run, "active", "at_risk", "pending"):
            state["end_reason"] = "no_clients"
        elif state["shift"] >= CAMPAIGN_SHIFTS:
            state["end_reason"] = "campaign_closed"
        else:
            return False
        return True

    def _upcoming(self, index: int) -> List[str]:
        return [e for e, at in (("sales_stop", 5), ("shared_erp", 18), ("monthly_review", 21), ("units_link", 35)) if at == index]

    # ------------------------------------------------------------ projection
    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        extra = super().public_ticket_extra(run, ticket)
        contract = self.contract_of(ticket)
        extra["contract_id"] = contract
        extra["client_id"] = next((t[7:] for t in ticket["tags"] if t.startswith("client:")), None)
        extra["shared"] = "shared:erp_vendor" in ticket["tags"]
        return extra

    def public_state(self, run) -> Dict[str, Any]:
        state = run.mode_state
        base = super().public_state(run)
        base.update({
            "events": deck_mod.public_deck(run),
            "catalog_version": CATALOG_VERSION, "month_shifts": CAMPAIGN_SHIFTS, "month": 1 + (max(1, state["shift"]) - 1) // MONTH,
            "contracts": [dict(c) for c in state["contracts"]], "offers": self.offers(run), "reputation": state["reputation"],
            "rep_log": state["rep_log"][-20:], "daily_reviews": state["daily_reviews"][-3:],
            "monthly_reports": list(state["monthly_reports"]), "monthly": self.monthly(run), "profit": self.profit(run),
            "revenue_total": state["revenue_total"], "signed_this_shift": state["shift"] in state["signed_shifts"],
            "goals": {k: run.params[k] for k in ("min_clients", "min_monthly", "min_csat")},
            "next_shift_events": self._upcoming(state["shift"] + 1), "budget": run.params["cash"],
        })
        return base

    # ------------------------------------------------------------ result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        m = run.metrics()
        serving = self.contracts(run, "active", "at_risk")
        per_client = []
        for c in serving:
            tickets = [t for t in self.metric_tickets(run) if self.contract_of(t) == c["contract_id"]]
            sla = metrics_mod.compute_metrics(tickets, run.tick)["sla"]
            per_client.append({"contract_id": c["contract_id"], "client_id": c["client_id"], "sla": sla["value"],
                               "target": c["sla"], "met": metrics_mod.meets_minimum(sla, c["sla"])})
        open_p1 = [t["ticket_id"] for t in run.data["tickets"] if t["status"] != "closed" and t["priority_effective"] == "P1"]
        return [
            {"id": "active_clients", "target": params["min_clients"], "value": len(serving), "met": len(serving) >= params["min_clients"]},
            {"id": "monthly_revenue", "target": params["min_monthly"] / 100, "value": self.monthly(run) / 100,
             "met": self.monthly(run) >= params["min_monthly"]},
            {"id": "csat", "target": params["min_csat"], "value": m["csat"]["value"], "denominator": m["csat"]["denominator"],
             "met": metrics_mod.meets_minimum(m["csat"], params["min_csat"])},
            {"id": "profit", "target": 0.01, "value": self.profit(run) / 100, "met": self.profit(run) > 0},
            {"id": "contracts_healthy", "target": 0, "value": len(self.contracts(run, "at_risk")),
             "tickets": [c["contract_id"] for c in self.contracts(run, "at_risk")], "met": not self.contracts(run, "at_risk")},
            {"id": "no_open_p1", "target": 0, "value": len(open_p1), "tickets": open_p1, "met": not open_p1},
            {"id": "client_sla", "target": len(per_client), "value": sum(1 for p in per_client if p["met"]),
             "clients": per_client, "met": bool(per_client) and all(p["met"] for p in per_client)},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        return {"profit_positive": int(self.profit(run) > 0)}

    def evaluate(self, run) -> Dict[str, Any]:
        state = run.mode_state
        objectives = self.objectives(run)
        if state["end_reason"] is None and state["phase"] == "summary" and state["shift"] >= CAMPAIGN_SHIFTS:
            self.should_end(run)
        reason = state["end_reason"] or "stopped"
        victory = reason == "campaign_closed" and all(o["met"] for o in objectives)
        expenses: Dict[str, int] = {}
        for entry in state["ledger"]:
            if entry["cents"] < 0:
                expenses[entry["kind"]] = expenses.get(entry["kind"], 0) - entry["cents"]
        cancelled = [{"contract_id": c["contract_id"], "client_id": c["client_id"], "ended_shift": c["ended_shift"],
                      "monthly_lost": c["monthly"], "reasons": c["reason"]} for c in self.contracts(run, "cancelled")]
        parts = {"cash": run.params["cash"], "revenue": state["revenue_total"], "expenses": expenses, "profit": self.profit(run),
                 "balance": state["balance"], "monthly": self.monthly(run), "cancelled": cancelled,
                 "months": list(state["monthly_reports"]), "reputation": state["reputation"]}
        state["result_parts"] = parts
        missed = [o for o in objectives if not o["met"]]
        insights: List[Dict[str, Any]] = []
        if reason in ("bankrupt", "morale", "reputation", "no_clients"):
            insights.append({"id": f"end_{reason}", "count": 0, "effect": "defeat", "try": "grow_with_capacity"})
        for c in cancelled[:3]:
            insights.append({"id": "contract_lost", "count": c["monthly_lost"] // 100, "tickets": [c["contract_id"]],
                             "client": c["client_id"], "effect": "revenue", "try": "use_service_credit"})
        for o in missed[:3]:
            insights.append({"id": f"goal_{o['id']}", "count": 0, "tickets": o.get("tickets", []), "effect": "defeat",
                             "try": "grow_with_capacity"})
        if victory and not insights:
            insights.append({"id": "clean_campaign", "count": len(self.contracts(run, "active")), "effect": "none",
                             "try": "raise_difficulty"})
        return {"outcome": "victory" if victory else "defeat", "objectives": objectives, "insights": insights,
                "summary": {"result_parts": parts, "end_reason": reason, "catalog_version": CATALOG_VERSION,
                            "decisive": missed[0]["id"] if missed else None}}
