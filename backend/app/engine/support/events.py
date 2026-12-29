"""B04 - deck of unexpected events: a deterministic agenda chosen by the run's seed.

Each card has a warning tick, a start tick, options with one automatic default, a single effect
and an end condition. The deck and its cursor are persisted in ``mode_state["deck"]``. Cards that
need systems a game does not have are discarded before the draw; if nothing fits, the queue stays
as planned. A mode opts in by calling ``build_deck`` in setup and ``tick_deck`` in on_tick.
"""

from typing import Any, Callable, Dict, List, Optional

from app.engine.support.run import SupportError

CANDIDATE_TICKS = (0, 24, 48)
WARNING_TICKS = 2
DECISION_TICKS = 3
CARDS_PER_LEVEL = {"intern": 1, "standard": 2, "chaos": 3}

# card -> options (first one is the automatic choice when the player does not answer) and the
# capabilities it needs; cards for field visits, contracts or ISP outages wait for those games
CARDS: Dict[str, Dict[str, Any]] = {
    "monday_rush": {"options": ("keep_queue", "prepare_triage"), "needs": ()},
    "back_from_vacation": {"options": ("individual", "group_notice"), "needs": ()},
    "sick_leave": {"options": ("redistribute",), "needs": ("breaks",)},
    "power_outage": {"options": ("wait_power", "switch_backup"), "needs": ()},
    "new_hires": {"options": ("individual", "onboarding"), "needs": ()},
    "erp_update": {"options": ("postpone", "update_now"), "needs": ()},
    "director_urgent": {"options": ("explain_deadline", "divert_agent"), "needs": ()},
    "month_close": {"options": ("watch_batch", "run_investigation"), "needs": ()},
    "office_move": {"options": ("separate_visits", "single_route"), "needs": ("visits",)},
    "equipment_end_of_life": {"options": ("schedule_visit", "reserve_part"), "needs": ("visits", "stock")},
    "client_threatens_cancel": {"options": ("offer_credit", "prioritize"), "needs": ("contracts",)},
    "internet_down": {"options": ("regional_check",), "needs": ("isp",)},
}


def build_deck(run, capabilities, *, count: Optional[int] = None, fixed: Optional[List[str]] = None) -> None:
    """Draw the shift's cards (fixed list for daily challenges). Persisted with its cursor."""
    eligible = [c for c, spec in CARDS.items() if all(n in capabilities for n in spec["needs"])]
    if fixed is not None:
        chosen = [c for c in fixed if c in eligible]
    else:
        pool = list(eligible)
        run.rng.shuffle(pool)
        chosen = pool[: count if count is not None else CARDS_PER_LEVEL.get(run.data["difficulty"], 1)]
    deck = []
    for index, card in enumerate(chosen):
        start = CANDIDATE_TICKS[index % len(CANDIDATE_TICKS)] + 6  # first decision never at the opening tick
        deck.append({"event_id": f"E-{index + 1:02d}", "code": card, "warning_tick": max(0, start - WARNING_TICKS),
                     "start_tick": start, "deadline_tick": start + DECISION_TICKS, "options": list(CARDS[card]["options"]),
                     "default_option": CARDS[card]["options"][0], "status": "scheduled", "choice": None,
                     "auto": False, "effect": None, "until_tick": None})
    run.mode_state["deck"] = deck


def deck(run) -> List[Dict[str, Any]]:
    return run.mode_state.get("deck", [])


def respond(run, payload: Dict[str, Any], apply_effect: Callable) -> None:
    event = next((e for e in deck(run) if e["event_id"] == payload["event_id"]), None)
    if event is None:
        raise SupportError("unknown_event", event_id=payload["event_id"])
    if event["status"] != "open":
        raise SupportError("event_not_open", event_id=event["event_id"], status=event["status"])
    if payload["option_id"] not in event["options"]:
        raise SupportError("unknown_option", status=422, option_id=payload["option_id"])
    _resolve(run, event, payload["option_id"], False, apply_effect)


def _resolve(run, event, option: str, auto: bool, apply_effect: Callable) -> None:
    event.update(status="resolved", choice=option, auto=auto)
    event["effect"] = apply_effect(run, event, option)
    run.emit("event_resolved", event_id=event["event_id"], code=event["code"], option=option, auto=auto)


def tick_deck(run, apply_effect: Callable) -> None:
    for event in deck(run):
        if event["status"] == "scheduled" and run.tick >= event["warning_tick"]:
            event["status"] = "warned"
            run.emit("event_warning", event_id=event["event_id"], code=event["code"], start=event["start_tick"])
        if event["status"] == "warned" and run.tick >= event["start_tick"]:
            event["status"] = "open"
            run.emit("event_started", event_id=event["event_id"], code=event["code"], deadline=event["deadline_tick"])
        if event["status"] == "open" and run.tick >= event["deadline_tick"]:
            _resolve(run, event, event["default_option"], True, apply_effect)


def public_deck(run) -> List[Dict[str, Any]]:
    return [{k: v for k, v in e.items()} for e in deck(run) if e["status"] != "scheduled"]
