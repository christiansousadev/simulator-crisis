"""Base class of a support game. Each mode is a thin rule set over the shared SupportRun core.

A mode builds its roster and arrival plan in ``setup``, may add its own commands and timed
phases, and decides objectives and the final result. Hooks have safe defaults so a mode only
overrides what it changes. No network or SQL here.
"""

from typing import TYPE_CHECKING, Any, Callable, Dict, List, Optional

from app.engine.support.cases import CASES, QUESTIONS
from app.engine.support.constants import DIFFICULTIES

if TYPE_CHECKING:  # pragma: no cover
    from app.engine.support.run import SupportRun

COMMON_ACTIONS = frozenset({
    "triage_ticket", "publish_update", "ask_user", "assign_ticket", "start_work", "escalate_ticket",
    "apply_solution", "schedule_break", "abandon_run",
})


def arrival_ticks(total: int, window: int = 72) -> List[int]:
    """Two tickets at 0, the remaining ``total - 2`` at floor(window * i / (total - 2))."""
    rest = total - 2
    return [0, 0] + [(window * i) // rest for i in range(1, rest + 1)]


class SupportMode:
    mode_id: str = ""
    group: str = "support"
    rules_version: str = "1.0.0"
    duration_ticks: int = 96
    # standalone games listed in GET /api/modes. A mode stays unexposed until validated.
    exposed: bool = False
    seeds: Dict[str, int] = {}
    reference_seed: int = 0
    questions = QUESTIONS
    allowed_actions = COMMON_ACTIONS
    capabilities: tuple = ()
    DIFFICULTY_TABLE: Dict[str, Dict[str, Any]] = {}

    # ------------------------------------------------------------ catalog
    def difficulty_params(self, difficulty: str) -> Dict[str, Any]:
        if difficulty not in DIFFICULTIES or difficulty not in self.DIFFICULTY_TABLE:
            raise ValueError(difficulty)
        return dict(self.DIFFICULTY_TABLE[difficulty])

    def catalog_entry(self) -> Dict[str, Any]:
        return {
            "mode_id": self.mode_id,
            "group": self.group,
            "rules_version": self.rules_version,
            "duration_ticks": self.duration_ticks,
            "real_seconds_1x": int(self.duration_ticks * 6),
            "difficulties": {d: self.public_difficulty(d) for d in DIFFICULTIES if d in self.DIFFICULTY_TABLE},
            "capabilities": list(self.capabilities),
            "reference_seed": self.reference_seed,
        }

    def public_difficulty(self, difficulty: str) -> Dict[str, Any]:
        return {k: v for k, v in self.DIFFICULTY_TABLE[difficulty].items() if not k.startswith("_")}

    # ------------------------------------------------------------ lifecycle hooks
    def setup(self, run: "SupportRun") -> None:  # pragma: no cover - abstract
        raise NotImplementedError

    def validate_state(self, run: "SupportRun") -> None:
        """Extra integrity checks of ``mode_state`` on restore. Raise ValueError when broken."""

    def on_tick(self, run: "SupportRun") -> None:
        """Mode-specific work after completions and scheduled events of the tick."""

    def should_end(self, run: "SupportRun") -> bool:
        return False

    def guard_command(self, run: "SupportRun", action: str) -> None:
        """Reject a whole family of actions in a phase (M10 summary). Raise SupportError."""

    def holds(self, run: "SupportRun") -> bool:
        """True while the game waits for the player between phases (M10 shift summary): the clock
        keeps running in the session but no support tick is processed."""
        return False

    def on_ticket_opened(self, run: "SupportRun", ticket: Dict[str, Any]) -> None:
        pass

    def on_triaged(self, run: "SupportRun", ticket: Dict[str, Any]) -> None:
        pass

    def on_ticket_closed(self, run: "SupportRun", ticket: Dict[str, Any]) -> None:
        pass

    def on_ticket_refused(self, run: "SupportRun", ticket: Dict[str, Any]) -> None:
        pass

    def on_task_complete(self, run: "SupportRun", task: Dict[str, Any]) -> None:
        pass

    def on_scheduled(self, run: "SupportRun", item: Dict[str, Any]) -> None:
        pass

    # ------------------------------------------------------------ rules hooks
    def command_handler(self, action: str) -> Optional[Callable[["SupportRun", Dict[str, Any]], None]]:
        return None

    def payload_models(self) -> Dict[str, Any]:
        return {}

    def validate_assignment(self, run, ticket, agent) -> None:
        pass

    def validate_solution(self, run, ticket, agent, solution) -> None:
        pass

    def validate_break(self, run: "SupportRun", agent: Dict[str, Any]) -> None:
        """Default coverage rule: someone else must stay on duty and not resting."""
        from app.engine.support.run import SupportError

        others = [
            a for a in run.data["agents"]
            if a["agent_id"] != agent["agent_id"] and a.get("shift_state", "on_shift") == "on_shift"
            and (run.agent_task(a["agent_id"]) or {}).get("kind") != "break"
        ]
        if not others:
            raise SupportError("coverage_required", agent_id=agent["agent_id"])

    def agent_unavailable_reason(self, run, agent) -> Optional[str]:
        return None

    def ticket_has_intervention(self, run, ticket) -> bool:
        return False

    def answer_for(self, run, ticket, case, question_id: str) -> str:
        return case.answer_for(question_id)

    def confirmation_accepted(self, run, ticket, item: Dict[str, Any]) -> bool:
        return item.get("solution_id") == CASES[ticket["case_id"]].solution_id

    # ------------------------------------------------------------ projection hooks
    def hints(self, run, ticket) -> Dict[str, Any]:
        return {}

    def extra_ticket_actions(self, run, ticket) -> List[str]:
        return []

    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        return {}

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        return {}

    def public_state(self, run: "SupportRun") -> Dict[str, Any]:
        return {}

    def shift_index(self, run: "SupportRun") -> int:
        return 1

    def shift_tick(self, run: "SupportRun") -> int:
        return run.tick

    def shift_length(self, run: "SupportRun") -> int:
        """Ticks in the current shift (the time left on screen is shift_length - shift_tick)."""
        return run.data["end_tick"]

    def clock_origin(self, run: "SupportRun") -> int:
        """Tick at which the wall clock shows ``start_minute`` (M05: every working day starts at 08:00)."""
        return 0

    def objectives(self, run: "SupportRun") -> List[Dict[str, Any]]:
        return []

    def evaluate(self, run: "SupportRun") -> Dict[str, Any]:
        objectives = self.objectives(run)
        victory = all(o["met"] for o in objectives)
        return {"outcome": "victory" if victory else "defeat", "objectives": objectives}

    def metric_tickets(self, run: "SupportRun") -> List[Dict[str, Any]]:
        """Tickets the indicators are computed over (M05 adds the archived ones of earlier shifts)."""
        return run.data["tickets"]

    def career_facts(self, run: "SupportRun") -> Dict[str, int]:
        """Counts measured on the server that career missions (M11) may require."""
        return {}

    # ------------------------------------------------------------ roster helper
    @staticmethod
    def build_agents(run: "SupportRun", tiers: List[str], *, energy: int = 100, extra: Optional[Dict[str, Any]] = None) -> None:
        from app.engine.support.cases import AGENT_NAMES

        specialties = {"N1": ["access", "workstations"], "N2": ["networks", "applications"], "N3": ["infrastructure"]}
        for index, tier in enumerate(tiers):
            agent = {
                "agent_id": f"A-{index + 1:02d}",
                "name": AGENT_NAMES[index % len(AGENT_NAMES)],
                "tier": tier,
                "role": "agent",
                "specialties": specialties[tier],
                "work_mode": "onsite",
                "shift_state": "on_shift",
                "energy": energy,
                "ticket_id": None,
                "worked_ticks": 0,
                "seat": index,
            }
            if extra:
                agent.update(extra)
            run.data["agents"].append(agent)
