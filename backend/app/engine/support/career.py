"""IT career track over the support games (implementacoes/modos/11-carreira.md).

Pure rules, no SQL: the rank ladder, the promotion missions, the XP table and the settlement of
one finished career attempt. The engine calls :func:`settle` inside the same database
transaction that writes the run's permanent result, so a result is either settled exactly once
together with its receipt or not at all.

Each row of :data:`RANKS` is the condition to **enter** that rank. XP is cumulative and never
spent. A promotion needs the rank's XP floor plus every requirement of its mission, each met by
a victory of a finished career attempt played after reaching the previous rank. A requirement
already met is kept while the player chases the others, and the profile rises at most one rank
per result.
"""

from copy import deepcopy
from typing import Any, Callable, Dict, List, Optional, Tuple

CAREER_RULES_VERSION = "career-1"

# victory XP per difficulty; a finished defeat teaches 20 XP once per mission and difficulty
# while the player holds the current rank. Abandon, lessons, training, daily challenge,
# standalone games and replays of a result grant nothing.
VICTORY_XP = {"intern": 100, "standard": 125, "chaos": 150}
LEARNING_XP = 20


def _fcr_closures(result: Dict[str, Any]) -> int:
    return int(((result.get("metrics") or {}).get("fcr") or {}).get("numerator") or 0)


def _fact(name: str) -> Callable[[Dict[str, Any]], int]:
    return lambda result: int((result.get("facts") or {}).get(name) or 0)


# requirement = one victory of ``mode_id`` whose result passes ``minimum`` on ``measure``
REQUIREMENTS: Dict[str, Dict[str, Any]] = {
    "help_desk_win": {"mode_id": "help_desk", "measure": None, "minimum": 0},
    "help_desk_fcr5": {"mode_id": "help_desk", "measure": "first_contact_closures", "minimum": 5},
    "field_first_visits3": {"mode_id": "field_support", "measure": "first_time_visits", "minimum": 3},
    "investigation_first_hypothesis": {"mode_id": "technical_investigation", "measure": "first_try_hypotheses",
                                       "minimum": 1},
    # complete delivery (needs games that are not validated yet)
    "isp_north_fiber": {"mode_id": "isp_support", "measure": "north_fiber_restored", "minimum": 1},
    "night_handover": {"mode_id": "night_shift", "measure": "valid_handover", "minimum": 1},
    "time_attack_win": {"mode_id": "time_attack", "measure": None, "minimum": 0},
    "it_management_cash": {"mode_id": "it_management", "measure": "positive_cash", "minimum": 1},
    "company_win": {"mode_id": "managed_services", "measure": None, "minimum": 0},
    "crisis_room_win": {"mode_id": "crisis_room", "measure": None, "minimum": 0},
    "survival_retreat": {"mode_id": "survival", "measure": "voluntary_retreat_after_two_shifts", "minimum": 1},
}

MEASURES: Dict[str, Callable[[Dict[str, Any]], int]] = {
    "first_contact_closures": _fcr_closures,
    "first_time_visits": _fact("first_time_visits"),
    "first_try_hypotheses": _fact("first_try_hypotheses"),
    "north_fiber_restored": _fact("north_fiber_restored"),
    "valid_handover": _fact("valid_handover"),
    "positive_cash": _fact("positive_cash"),
    "voluntary_retreat_after_two_shifts": _fact("voluntary_retreat_after_two_shifts"),
}

# rank ladder; ``mission`` is the promotion INTO that rank. ``stage`` separates the initial
# delivery (up to Analyst N3) from the complete one.
RANKS: List[Dict[str, Any]] = [
    {"rank_id": "intern", "xp": 0, "mission": None, "rewards": ["badge_provisional", "triage_guide"], "stage": "initial"},
    {"rank_id": "support_technician", "xp": 100, "mission": "career_technician",
     "rewards": ["badge_technician", "service_history"], "stage": "initial"},
    {"rank_id": "analyst_n1", "xp": 200, "mission": "career_n1", "rewards": ["service_insignia", "quality_sheet"],
     "stage": "initial"},
    {"rank_id": "analyst_n2", "xp": 300, "mission": "career_n2", "rewards": ["toolcase_finish"], "stage": "initial"},
    {"rank_id": "analyst_n3", "xp": 400, "mission": "career_n3", "rewards": ["diagnosis_badge", "incident_compare"],
     "stage": "initial"},
    {"rank_id": "network_specialist", "xp": 500, "mission": "career_network", "rewards": ["network_emblem",
                                                                                          "regional_timeline"],
     "stage": "complete"},
    {"rank_id": "it_coordinator", "xp": 700, "mission": "career_coordinator",
     "rewards": ["coordination_id", "shift_history"], "stage": "complete"},
    {"rank_id": "it_manager", "xp": 800, "mission": "career_manager", "rewards": ["management_badge",
                                                                                 "monthly_compare"],
     "stage": "complete"},
    {"rank_id": "technology_director", "xp": 1000, "mission": "career_director",
     "rewards": ["executive_emblem", "client_gallery"], "stage": "complete"},
    {"rank_id": "cto", "xp": 1100, "mission": "career_cto", "rewards": ["final_badge", "retrospective"],
     "stage": "complete"},
]

MISSIONS: Dict[str, Dict[str, Any]] = {
    "career_technician": {"rank_id": "support_technician", "requirements": ["help_desk_win"]},
    "career_n1": {"rank_id": "analyst_n1", "requirements": ["help_desk_fcr5"]},
    "career_n2": {"rank_id": "analyst_n2", "requirements": ["field_first_visits3"]},
    "career_n3": {"rank_id": "analyst_n3", "requirements": ["investigation_first_hypothesis"]},
    "career_network": {"rank_id": "network_specialist", "requirements": ["isp_north_fiber"]},
    # two victories in distinct games: the first one is kept while the player chases the second
    "career_coordinator": {"rank_id": "it_coordinator", "requirements": ["night_handover", "time_attack_win"]},
    "career_manager": {"rank_id": "it_manager", "requirements": ["it_management_cash"]},
    "career_director": {"rank_id": "technology_director", "requirements": ["company_win", "crisis_room_win"]},
    "career_cto": {"rank_id": "cto", "requirements": ["survival_retreat"]},
}

RANK_INDEX = {rank["rank_id"]: index for index, rank in enumerate(RANKS)}


class CareerError(Exception):
    def __init__(self, code: str, status: int = 409, **params: Any):
        super().__init__(code)
        self.code = code
        self.status = status
        self.params = params

    def detail(self) -> Dict[str, Any]:
        return {"code": self.code, "params": self.params}


# ---------------------------------------------------------------- profile state


def new_state() -> Dict[str, Any]:
    """A profile that just opened the desk presentation: intern, zero XP."""
    return {
        "rank_id": "intern",
        "xp": 0,
        "milestones": [{"kind": "rank", "rank_id": "intern", "run_id": None}],
        "rewards": list(RANKS[0]["rewards"]),
        # requirement ids already met for the CURRENT next mission
        "progress": [],
        # "mission:difficulty" keys whose learning XP was paid during the current rank
        "learning": [],
        "intros_seen": [],
        "rules_version": CAREER_RULES_VERSION,
    }


def next_rank(rank_id: str) -> Optional[Dict[str, Any]]:
    index = RANK_INDEX[rank_id] + 1
    return RANKS[index] if index < len(RANKS) else None


def requirement_value(requirement_id: str, result: Dict[str, Any]) -> Optional[int]:
    measure = REQUIREMENTS[requirement_id]["measure"]
    return None if measure is None else MEASURES[measure](result)


def requirement_met(requirement_id: str, mode_id: str, result: Dict[str, Any]) -> bool:
    req = REQUIREMENTS[requirement_id]
    if req["mode_id"] != mode_id or result.get("outcome") != "victory":
        return False
    value = requirement_value(requirement_id, result)
    return value is None or value >= req["minimum"]


def mission_view(state: Dict[str, Any], available_modes: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """The next promotion: XP needed, every requirement with its game, reward and block reason."""
    target = next_rank(state["rank_id"])
    if target is None:
        return None
    mission_id = target["mission"]
    requirements = []
    for req_id in MISSIONS[mission_id]["requirements"]:
        req = REQUIREMENTS[req_id]
        requirements.append({
            "requirement_id": req_id, "mode_id": req["mode_id"], "measure": req["measure"], "minimum": req["minimum"],
            "met": req_id in state["progress"], "available": req["mode_id"] in available_modes,
        })
    pending = [r for r in requirements if not r["met"]]
    playable = [r for r in pending if r["available"]]
    blocked_reason = None
    if pending and not playable:
        blocked_reason = "version_limit"
    return {
        "mission_id": mission_id,
        "rank_id": target["rank_id"],
        "xp_required": target["xp"],
        "xp_missing": max(0, target["xp"] - state["xp"]),
        "requirements": requirements,
        "rewards": list(target["rewards"]),
        "available": bool(playable),
        "blocked_reason": blocked_reason,
    }


def validate_start(state: Optional[Dict[str, Any]], mission_id: str, mode_id: str, available_modes) -> None:
    """A career attempt must target a pending requirement of the current next mission."""
    if state is None:
        raise CareerError("career_not_started")
    view = mission_view(state, available_modes)
    if view is None:
        raise CareerError("career_complete")
    if mission_id != view["mission_id"]:
        raise CareerError("mission_not_current", status=422, mission_id=mission_id, current=view["mission_id"])
    pending_modes = {r["mode_id"] for r in view["requirements"] if not r["met"] and r["available"]}
    if mode_id not in pending_modes:
        raise CareerError("mission_mode_mismatch", status=422, mission_id=mission_id, mode_id=mode_id)


# ---------------------------------------------------------------- settlement


def settle(state: Dict[str, Any], attempt: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Apply one finished attempt. Returns ``(new_state, receipt)``; never mutates ``state``.

    ``attempt``: run_id, mission_id, mode_id, difficulty, outcome and the run's ``result``.
    """
    new = deepcopy(state)
    rank_before = new["rank_id"]
    xp_before = new["xp"]
    target = next_rank(rank_before)
    mission_id = attempt["mission_id"]
    outcome = attempt["outcome"]
    result = attempt.get("result") or {}
    conditions: List[Dict[str, Any]] = []
    reason = None
    xp_award = 0
    current = target is not None and target["mission"] == mission_id
    if not current:
        # e.g. a slot of an older mission restored after the promotion: nothing to pay twice
        reason = "mission_outdated"
    elif outcome == "victory":
        xp_award = VICTORY_XP[attempt["difficulty"]]
    elif outcome == "defeat":
        key = f"{mission_id}:{attempt['difficulty']}"
        if key in new["learning"]:
            reason = "learning_already_paid"
        else:
            new["learning"].append(key)
            xp_award = LEARNING_XP
    else:
        reason = "abandoned"

    if current:
        for req_id in MISSIONS[mission_id]["requirements"]:
            req = REQUIREMENTS[req_id]
            if req["mode_id"] != attempt["mode_id"]:
                continue
            met = requirement_met(req_id, attempt["mode_id"], result)
            conditions.append({"requirement_id": req_id, "measure": req["measure"], "minimum": req["minimum"],
                               "value": requirement_value(req_id, result), "victory": outcome == "victory", "met": met})
            if met and req_id not in new["progress"]:
                new["progress"].append(req_id)
                new["milestones"].append({"kind": "requirement", "requirement_id": req_id,
                                          "mission_id": mission_id, "run_id": attempt["run_id"]})

    new["xp"] += xp_award
    promoted = False
    rewards: List[str] = []
    if current:
        complete = all(r in new["progress"] for r in MISSIONS[mission_id]["requirements"])
        if complete and new["xp"] >= target["xp"]:
            promoted = True
            new["rank_id"] = target["rank_id"]
            new["progress"] = []
            new["learning"] = []
            rewards = [r for r in target["rewards"] if r not in new["rewards"]]
            new["rewards"].extend(rewards)
            new["milestones"].append({"kind": "rank", "rank_id": target["rank_id"], "run_id": attempt["run_id"]})
        elif complete:
            reason = reason or "xp_short"
        elif outcome == "victory":
            reason = reason or "condition_missing"

    receipt = {
        "run_id": attempt["run_id"],
        "mission_id": mission_id,
        "mode_id": attempt["mode_id"],
        "difficulty": attempt["difficulty"],
        "outcome": outcome,
        "xp_before": xp_before,
        "xp_awarded": xp_award,
        "xp_after": new["xp"],
        "rank_before": rank_before,
        "rank_after": new["rank_id"],
        "promoted": promoted,
        "rewards": rewards,
        "conditions": conditions,
        "reason": reason,
        "rules_version": CAREER_RULES_VERSION,
    }
    return new, receipt
