"""M01 - Help desk (``help_desk``): one 08:00-16:00 shift coordinating the service desk.

Spec: implementacoes/modos/01-central-de-suporte.md
"""

from typing import Any, Dict, List

from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES
from app.engine.support.modes.base import SupportMode, arrival_ticks

P1_CASES = ("sales_outage", "company_network")
ROUTINE_CASES = ("print_queue", "account_access", "slow_device", "erp_profile", "finance_network", "sales_terminal")


class HelpDeskMode(SupportMode):
    mode_id = "help_desk"
    group = "support"
    rules_version = "1.0.0"
    reference_seed = 101
    exposed = True
    capabilities = ("triage", "contact", "assignment", "escalation", "breaks")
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
        run.mode_state.update({"explained_categories": [], "planned_tickets": total, "collective_tick": ticks[midpoint_index]})

    def validate_state(self, run) -> None:
        if not isinstance(run.mode_state.get("explained_categories"), list):
            raise ValueError("help_desk mode_state")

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
