"""M09 - Time attack (``time_attack``): the 08:00-12:00 morning in four fixed waves, scored once.

Audit: audits/reports/implementacoes/M09/README.md

The mode reuses the M01 catalog, tiers, work times, simulated answers and confirmations. What is
new: four fixed waves (2/3/4 cases per wave by difficulty) whose content is only revealed when they
arrive, an early end when every released case is closed after the last wave, and a points total
computed once on the server (service by effective priority, half when late, minus 15 per confirmed
reopening, plus a time bonus only in a victory with everything closed). The browser clock never
counts: everything is measured in ticks.
"""

from typing import Any, Dict, List

from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode
from app.engine.support.modes.help_desk import HelpDeskMode

SCRIPT_VERSION = "ta-1"
DURATION_TICKS = 48
FINAL_MINUTES_TICKS = 6
# tick of each wave and its four columns of cases (M01 ids). Difficulty takes the first 2/3/4.
WAVES = (
    (0, ("sales_terminal", "print_queue", "erp_profile", "account_access")),
    (10, ("sales_outage", "slow_device", "finance_network", "print_queue")),
    (22, ("finance_network", "account_access", "company_network", "slow_device")),
    (34, ("sales_terminal", "erp_profile", "print_queue", "sales_outage")),
)
POINTS = {"P1": 120, "P2": 80, "P3": 50, "P4": 30}
REOPEN_PENALTY = 15
TIME_BONUS_PER_TICK = 10


def wave_of(ticket: Dict[str, Any]) -> int:
    for tag in ticket.get("tags", []):
        if tag.startswith("wave:"):
            return int(tag.split(":", 1)[1])
    return -1


def ticket_points(ticket: Dict[str, Any]) -> int:
    """Full value closed on time, half when closed late, zero while open (effective priority)."""
    if ticket["status"] != "closed":
        return 0
    value = POINTS[ticket["priority_effective"]]
    return value if not ticket["resolution_violated"] else value // 2


class TimeAttackMode(SupportMode):
    mode_id = "time_attack"
    group = "crisis"
    rules_version = "1.0.0"
    duration_ticks = DURATION_TICKS
    reference_seed = 909
    exposed = True
    capabilities = ("triage", "contact", "assignment", "escalation", "waves", "score")
    allowed_actions = COMMON_ACTIONS
    DIFFICULTY_TABLE = {
        "intern": {"per_wave": 2, "tickets": 8, "staff": ["N1", "N1", "N2", "N3"], "min_closed": 6, "min_sla": 70,
                   "end_tick": DURATION_TICKS, "hints": True, "estimate": "triage", "hide_ambiguous_impact": False},
        "standard": {"per_wave": 3, "tickets": 12, "staff": ["N1", "N2", "N3"], "min_closed": 10, "min_sla": 80,
                     "end_tick": DURATION_TICKS, "hints": False, "estimate": "triage", "hide_ambiguous_impact": False},
        "chaos": {"per_wave": 4, "tickets": 16, "staff": ["N1", "N2", "N3"], "min_closed": 14, "min_sla": 85,
                  "end_tick": DURATION_TICKS, "hints": False, "estimate": "first_contact", "hide_ambiguous_impact": True},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        per_wave = params["per_wave"]
        for index, (tick, cases) in enumerate(WAVES):
            chosen = list(cases[:per_wave])
            # the seed varies requesters and the order inside the wave, never the distribution or the times
            run.rng.shuffle(chosen)
            for case_id in chosen:
                run.add_arrival(tick, case_id, tags=[f"wave:{index}"])
        run.mode_state.update({
            "script_version": SCRIPT_VERSION,
            "duration": DURATION_TICKS,
            "goals": {"min_closed": params["min_closed"], "min_sla": params["min_sla"]},
            "wave_cursor": 0,
            "wave_ids": {},
            "final_tick": None,
            "end_reason": None,
            "score": None,
            "warned": False,
        })

    def validate_state(self, run) -> None:
        state = run.mode_state
        if state.get("script_version") != SCRIPT_VERSION or not isinstance(state.get("wave_ids"), dict):
            raise ValueError("time_attack mode_state")
        cursor = state.get("wave_cursor")
        if not isinstance(cursor, int) or not 0 <= cursor <= len(WAVES):
            raise ValueError("time_attack wave cursor")

    # ------------------------------------------------------------ waves
    def on_ticket_opened(self, run, ticket) -> None:
        index = wave_of(ticket)
        state = run.mode_state
        ids = state["wave_ids"].setdefault(str(index), [])
        ids.append(ticket["ticket_id"])
        if len(ids) == run.params["per_wave"]:
            state["wave_cursor"] = max(state["wave_cursor"], index + 1)
            run.emit("wave_released", wave=index, tickets=list(ids))

    def on_tick(self, run) -> None:
        left = run.data["end_tick"] - run.tick
        if left == FINAL_MINUTES_TICKS and not run.mode_state["warned"]:
            run.mode_state["warned"] = True
            run.emit("final_minutes", ticks_left=left, critical=self.open_p1(run))

    def should_end(self, run) -> bool:
        released_all = run.mode_state["wave_cursor"] >= len(WAVES)
        return released_all and all(t["status"] == "closed" for t in run.data["tickets"])

    # ------------------------------------------------------------ visibility (difficulty)
    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        case = CASES[ticket["case_id"]]
        extra: Dict[str, Any] = {"wave": wave_of(ticket), "estimate_ticks": None}
        if ticket["status"] == "closed":
            extra["points"] = ticket_points(ticket)
        when = run.params["estimate"]
        shown = ticket["category_declared"] is not None if when == "triage" else ticket["first_response_tick"] is not None
        if shown and ticket["status"] != "closed":
            extra["estimate_ticks"] = case.solution.ticks
        return extra

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        return {"suggested_tier": CASES[ticket["case_id"]].min_tier}

    # ------------------------------------------------------------ score
    @staticmethod
    def open_p1(run) -> List[str]:
        return [t["ticket_id"] for t in run.data["tickets"] if t["priority_effective"] == "P1" and t["status"] != "closed"]

    def score_parts(self, run, *, victory: bool = False) -> Dict[str, Any]:
        tickets = run.data["tickets"]
        service = sum(ticket_points(t) for t in tickets)
        reopenings = sum(int(t["refusals"]) for t in tickets)
        penalty = REOPEN_PENALTY * reopenings
        all_closed = run.mode_state["wave_cursor"] >= len(WAVES) and all(t["status"] == "closed" for t in tickets)
        bonus = TIME_BONUS_PER_TICK * (run.data["end_tick"] - run.tick) if victory and all_closed else 0
        return {
            "service": service,
            "reopenings": reopenings,
            "penalty": penalty,
            "time_bonus": bonus,
            "total": max(0, service - penalty + bonus),
            "closed_on_time": sum(1 for t in tickets if t["status"] == "closed" and not t["resolution_violated"]),
            "closed_late": sum(1 for t in tickets if t["status"] == "closed" and t["resolution_violated"]),
        }

    # ------------------------------------------------------------ projection
    def public_state(self, run) -> Dict[str, Any]:
        state = run.mode_state
        cursor = state["wave_cursor"]
        next_wave = None
        if cursor < len(WAVES):
            # only the time and the volume of a wave that did not arrive yet
            next_wave = {"index": cursor, "tick": WAVES[cursor][0], "count": run.params["per_wave"]}
        return {
            "script_version": SCRIPT_VERSION,
            "ticks_left": max(0, run.data["end_tick"] - run.tick),
            "final_minutes": run.data["end_tick"] - run.tick <= FINAL_MINUTES_TICKS,
            "waves": [{"index": i, "tick": tick, "count": run.params["per_wave"], "released": i < cursor,
                       "tickets": list(state["wave_ids"].get(str(i), []))} for i, (tick, _cases) in enumerate(WAVES)],
            "next_wave": next_wave,
            "released": sum(len(v) for v in state["wave_ids"].values()),
            "total": run.params["tickets"],
            "goals": dict(state["goals"]),
            "open_p1": self.open_p1(run),
            "estimate": self.score_parts(run) if state["score"] is None else None,
            "score": state["score"],
            "final_tick": state["final_tick"],
            "end_reason": state["end_reason"],
        }

    # ------------------------------------------------------------ objectives and result
    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        m = run.metrics()
        open_p1 = self.open_p1(run)
        return [
            {"id": "closed", "target": params["min_closed"], "value": m["closed"], "met": m["closed"] >= params["min_closed"]},
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"],
             "numerator": m["sla"]["numerator"], "denominator": m["sla"]["denominator"],
             "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
            {"id": "no_open_p1", "target": 0, "value": len(open_p1), "tickets": open_p1, "met": not open_p1},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        """M12 sprint: every P1 closed within both of its deadlines (1 when there was at least one P1)."""
        p1 = [t for t in run.data["tickets"] if t["priority_effective"] == "P1"]
        ok = bool(p1) and all(t["status"] == "closed" and not t["response_violated"] and not t["resolution_violated"] for t in p1)
        return {"p1_all_on_time": int(ok)}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        victory = all(o["met"] for o in objectives)
        all_closed = run.mode_state["wave_cursor"] >= len(WAVES) and all(t["status"] == "closed" for t in run.data["tickets"])
        score = self.score_parts(run, victory=victory)
        state = run.mode_state
        state["score"] = score
        state["final_tick"] = run.tick
        state["end_reason"] = "all_closed" if all_closed and run.tick < run.data["end_tick"] else "time_up"
        insights = HelpDeskMode.insights(run, objectives)
        if victory and not score["time_bonus"]:
            insights.insert(0, {"id": "no_time_bonus", "count": len(run.data["tickets"]) - run.metrics()["closed"],
                                "effect": "score", "try": "close_everything"})
        if not victory and score["total"] >= 500:
            insights.insert(0, {"id": "high_score_defeat", "count": score["total"], "effect": "defeat",
                                "try": "meet_goals_first"})
        return {
            "outcome": "victory" if victory else "defeat",
            "objectives": objectives,
            "insights": insights,
            "summary": {"score": score, "final_tick": run.tick, "end_reason": state["end_reason"],
                        "script_version": SCRIPT_VERSION, "ranking_key": [
                            score["total"], score["closed_on_time"], -score["reopenings"], -run.tick]},
        }
