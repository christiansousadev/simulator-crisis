"""B05 - Support Academy: three short practice lessons built on the validated games.

Audits B05 (Academy) and B04 (database lesson) cover the shared rules.
Each lesson is a normal support run of its parent game with a fixed, tiny plan:

* ``academy_triage`` (Help Desk rules): four tickets in the first 20 minutes; the lesson checks that
  each one was triaged right the FIRST time (category and real priority), closed, and never refused.
* ``academy_diagnosis`` (Technical Investigation rules): five differently worded complaints between
  ticks 0 and 4 hide one shared dependency, the database. In the second round (ticks 36-40) the
  payroll complaint is replaced by one person's wrong permission, which must stay out of the group.
* ``academy_visit`` (Field Support rules): one station visit and one reception visit; the lesson
  checks that each one was solved by its only trip.

Lessons have a single level, end as soon as everything is closed, never pay career XP (no career
mission names them) and keep the usual permanent result record.
"""

from typing import Any, Dict, List

from app.engine.support.cases import CASES
from app.engine.support.modes.field_support import FIELD_CASES, SERVICES, FieldSupportMode
from app.engine.support.modes.help_desk import GROUP_ACTIONS, HelpDeskMode
from app.engine.support.modes.technical_investigation import TechnicalInvestigationMode

ACADEMY_RULES = "academy-1"


def _first_triage(ticket: Dict[str, Any]) -> Dict[str, Any] | None:
    return next((h for h in ticket["history"] if h["kind"] == "triaged"), None)


def _all_closed(run) -> bool:
    return not run.data["arrivals"] and bool(run.data["tickets"]) and all(t["status"] == "closed" for t in run.data["tickets"])


class AcademyTriageMode(HelpDeskMode):
    mode_id = "academy_triage"
    group = "academy"
    rules_version = "1.0.0"
    duration_ticks = 36
    reference_seed = 1
    exposed = True
    capabilities = ("triage", "contact", "assignment")
    allowed_actions = HelpDeskMode.allowed_actions - {"respond_event"} - set(GROUP_ACTIONS)
    PLAN = ((0, "print_queue"), (1, "sales_terminal"), (2, "erp_profile"), (4, "account_access"))
    DIFFICULTY_TABLE = {
        "intern": {"tickets": len(PLAN), "staff": ["N1", "N1", "N2"], "min_closed": len(PLAN), "hints": True,
                   "hide_ambiguous_impact": False, "lesson": "triage", "end_tick": 36},
    }

    def setup(self, run) -> None:
        self.build_agents(run, run.params["staff"])
        for tick, case_id in self.PLAN:
            run.add_arrival(tick, case_id)
        run.mode_state.update({"explained_categories": [], "planned_tickets": len(self.PLAN), "collective_tick": None,
                               "blocked_until": None, "academy": ACADEMY_RULES})

    def should_end(self, run) -> bool:
        return _all_closed(run)

    def _triage_review(self, run) -> List[Dict[str, Any]]:
        review = []
        for t in run.data["tickets"]:
            first = _first_triage(t)
            case = CASES[t["case_id"]]
            review.append({"ticket_id": t["ticket_id"], "triaged": first is not None,
                           "category_ok": bool(first) and first["category"] == case.category,
                           "priority_ok": bool(first) and first["priority"] == t["priority_effective"]})
        return review

    def objectives(self, run) -> List[Dict[str, Any]]:
        review = self._triage_review(run)
        right = [r for r in review if r["category_ok"] and r["priority_ok"]]
        wrong = [r["ticket_id"] for r in review if not (r["category_ok"] and r["priority_ok"])]
        refused = [t["ticket_id"] for t in run.data["tickets"] if t.get("refusals", 0) > 0]
        closed = sum(1 for t in run.data["tickets"] if t["status"] == "closed")
        total = len(self.PLAN)
        return [
            {"id": "triage_correct", "target": total, "value": len(right), "tickets": wrong, "met": len(right) == total},
            {"id": "closed", "target": total, "value": closed, "met": closed == total},
            {"id": "no_refusals", "target": 0, "value": len(refused), "tickets": refused, "met": not refused},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        return {}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        insights: List[Dict[str, Any]] = []
        if objectives[0]["tickets"]:
            insights.append({"id": "triage_mismatch", "count": len(objectives[0]["tickets"]), "tickets": objectives[0]["tickets"],
                             "effect": "wrong_queue", "try": "ask_scope_first"})
        if objectives[2]["tickets"]:
            insights.append({"id": "lesson_refused", "count": len(objectives[2]["tickets"]), "tickets": objectives[2]["tickets"],
                             "effect": "reopenings", "try": "read_the_clue"})
        if not insights:
            insights.append({"id": "lesson_clean", "count": len(self.PLAN), "effect": "none", "try": "next_lesson"})
        return {"outcome": "victory" if all(o["met"] for o in objectives) else "defeat", "objectives": objectives,
                "insights": insights, "summary": {"lesson": "triage", "review": self._triage_review(run)}}


# the database lesson: five complaints in other words, one shared dependency (B04 "Academia")
DB_SHARED = ("academy_erp_slow", "academy_orders_missing", "academy_payroll", "academy_reports_empty", "academy_sales_app")
DB_LOCAL = "academy_payroll_permission"


class AcademyDiagnosisMode(TechnicalInvestigationMode):
    mode_id = "academy_diagnosis"
    group = "academy"
    rules_version = "1.0.0"
    duration_ticks = 72
    reference_seed = 2
    exposed = True
    DIFFICULTY_TABLE = {
        "intern": {"waves": [0, 36], "context_lines": 2, "staff": ["N1", "N2", "N3"], "min_closed": 10, "tickets": 10,
                   "min_sla": 0, "hints": True, "lesson": "diagnosis", "end_tick": 72},
    }

    def setup(self, run) -> None:
        self.build_agents(run, run.params["staff"])
        # round 1: the five reports at ticks 0-4, all from the database; round 2: payroll becomes a
        # single person's permission (a look-alike that must not be grouped)
        for i, case_id in enumerate(DB_SHARED):
            run.add_arrival(i, case_id, tags=["wave:0", "scenario:database_dependency"])
        second = [c if c != "academy_payroll" else DB_LOCAL for c in DB_SHARED]
        for i, case_id in enumerate(second):
            run.add_arrival(36 + i, case_id, tags=["wave:1", "scenario:database_dependency"])
        run.mode_state.update({"waves": [{"index": i, "tick": t, "scenario": "database_dependency", "incident_id": None}
                                         for i, t in enumerate((0, 36))],
                               "observations": {}, "obs_by_source": {}, "obs_seq": 0, "investigations": [],
                               "inv_seq": 0, "wrong_actions": [], "academy": ACADEMY_RULES})

    def should_end(self, run) -> bool:
        return _all_closed(run)

    def objectives(self, run) -> List[Dict[str, Any]]:
        # a lesson has no service level target: every report closed, both rounds recovered, no local case open
        return [o for o in super().objectives(run) if o["id"] != "sla"]

    def career_facts(self, run) -> Dict[str, int]:
        return {}

    def evaluate(self, run) -> Dict[str, Any]:
        out = super().evaluate(run)
        out.setdefault("summary", {})["lesson"] = "diagnosis"
        local = [t for t in run.data["tickets"] if t["case_id"] == DB_LOCAL]
        grouped = [t["ticket_id"] for t in local if t.get("refusals", 0) > 0]
        if grouped:
            out["insights"].append({"id": "lesson_lookalike", "count": len(grouped), "tickets": grouped,
                                    "effect": "reopenings", "try": "compare_other_station"})
        if out["outcome"] == "victory" and not any(i["id"] in ("wrong_actions", "lesson_lookalike") for i in out["insights"]):
            out["insights"].append({"id": "lesson_clean", "count": len(run.data["tickets"]), "effect": "none",
                                    "try": "next_lesson"})
        return out


class AcademyVisitMode(FieldSupportMode):
    mode_id = "academy_visit"
    group = "academy"
    capabilities = tuple(c for c in FieldSupportMode.capabilities if c != "events")
    allowed_actions = FieldSupportMode.allowed_actions - {"respond_event"}
    rules_version = "1.0.0"
    duration_ticks = 36
    reference_seed = 3
    exposed = True
    PLAN = ((0, "field_station_monitor"), (2, "field_reception_printer"))
    DIFFICULTY_TABLE = {
        "intern": {"tickets": len(PLAN), "staff": ["N1", "N2"], "stock_per_part": 2, "restock_ticks": 3,
                   "min_closed": len(PLAN), "min_sla": 0, "hints": True, "lesson": "visit", "end_tick": 36},
    }

    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        for tick, case_id in self.PLAN:
            spec = FIELD_CASES[case_id]
            service = SERVICES[0] if spec["location"] != "reception" else None
            run.add_arrival(tick, case_id, tags=[f"loc:{spec['location']}", f"svc:{service or ''}"])
        from app.engine.support.cases import FIELD_PARTS

        stock = {p: {"free": params["stock_per_part"], "reserved": 0, "consumed": 0, "capacity": params["stock_per_part"]}
                 for p in FIELD_PARTS}
        run.mode_state.update({"stock": stock, "orders": [], "visits": [], "seq": 0, "destinations": {},
                               "academy": ACADEMY_RULES})

    def should_end(self, run) -> bool:
        return _all_closed(run)

    def objectives(self, run) -> List[Dict[str, Any]]:
        first = FieldSupportMode.career_facts(self, run)["first_time_visits"]
        closed = sum(1 for t in run.data["tickets"] if t["status"] == "closed")
        total = len(self.PLAN)
        return [
            {"id": "first_visit", "target": total, "value": first, "met": first == total},
            {"id": "closed", "target": total, "value": closed, "met": closed == total},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        return {}

    def evaluate(self, run) -> Dict[str, Any]:
        out = super().evaluate(run)
        objectives = self.objectives(run)
        out["objectives"] = objectives
        out["outcome"] = "victory" if all(o["met"] for o in objectives) else "defeat"
        out.setdefault("summary", {})["lesson"] = "visit"
        if out["outcome"] == "victory":
            out["insights"] = [i for i in out.get("insights", []) if i.get("effect") != "none"] + [
                {"id": "lesson_clean", "count": _total_closed(run), "effect": "none", "try": "next_lesson"}]
        return out


def _total_closed(run) -> int:
    return sum(1 for t in run.data["tickets"] if t["status"] == "closed")

