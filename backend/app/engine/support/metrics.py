"""Ticket indicators of contract B02, computed on the server from the set of unique ticket ids.

Fractions are compared without rounding. ``None`` means "no sample" and never satisfies a minimum.
Every ratio is returned with its numerator and denominator so the interface can always show both.
"""

from math import fsum
from typing import Any, Dict, Iterable, List, Optional

from app.engine.support.constants import (
    CSAT_BAD_ESCALATION,
    CSAT_LATE_CLOSURE,
    CSAT_LATE_RESPONSE,
    CSAT_REFUSAL,
    TICK_MINUTES,
)


def response_met(ticket: Dict[str, Any]) -> bool:
    first = ticket.get("first_response_tick")
    return first is not None and first <= ticket["response_due_tick"]


def resolution_met(ticket: Dict[str, Any]) -> bool:
    closed = ticket.get("closed_tick")
    return closed is not None and closed <= ticket["resolution_due_tick"]


def response_violated(ticket: Dict[str, Any], tick: int) -> bool:
    """A violation exists once the counter passes the limit without a valid first response.
    The deadline tick itself still counts as met (inclusive)."""
    first = ticket.get("first_response_tick")
    if first is not None:
        return first > ticket["response_due_tick"]
    return tick > ticket["response_due_tick"]


def resolution_violated(ticket: Dict[str, Any], tick: int) -> bool:
    closed = ticket.get("closed_tick")
    if closed is not None:
        return closed > ticket["resolution_due_tick"]
    return tick > ticket["resolution_due_tick"]


def csat_score(ticket: Dict[str, Any]) -> int:
    """Satisfaction given by a positive confirmation (B02). Explains satisfaction only; SLA fines
    are a separate mechanism and are never repeated here."""
    score = 100
    if not response_met(ticket):
        score -= CSAT_LATE_RESPONSE
    if not resolution_met(ticket):
        score -= CSAT_LATE_CLOSURE
    score -= CSAT_REFUSAL * int(ticket.get("refusals", 0))
    score -= CSAT_BAD_ESCALATION * int(ticket.get("bad_escalations", 0))
    return max(0, min(100, score))


def _ratio(numerator: float, denominator: int, scale: float = 100.0) -> Dict[str, Any]:
    value: Optional[float] = None if denominator == 0 else scale * numerator / denominator
    return {"value": value, "numerator": numerator, "denominator": denominator}


def compute_metrics(tickets: Iterable[Dict[str, Any]], tick: int) -> Dict[str, Any]:
    """Indicators of a turn (or of the declared slice) at ``tick``."""
    tickets = list(tickets)
    closed = [t for t in tickets if t["status"] == "closed"]
    open_ = [t for t in tickets if t["status"] != "closed"]

    sla_ok = sum(1 for t in closed if response_met(t) and resolution_met(t))
    open_violated = [t for t in open_ if response_violated(t, tick) or resolution_violated(t, tick)]
    sla = _ratio(sla_ok, len(closed) + len(open_violated))

    csat_values: List[int] = [int(t["csat"]) for t in closed if t.get("csat") is not None]
    csat = {
        "value": (sum(csat_values) / len(csat_values)) if csat_values else None,
        "numerator": sum(csat_values),
        "denominator": len(csat_values),
    }

    responded = [t for t in tickets if t.get("first_response_tick") is not None]
    tme_sum = sum(t["first_response_tick"] - t["created_tick"] for t in responded)
    tme = {
        "value": (TICK_MINUTES * tme_sum / len(responded)) if responded else None,
        "numerator": TICK_MINUTES * tme_sum,
        "denominator": len(responded),
    }
    # A shared intervention contributes a fraction of each tick to each linked ticket.
    work = fsum(t.get("work_ticks", 0) for t in closed)
    tma = {
        "value": (TICK_MINUTES * work / len(closed)) if closed else None,
        "numerator": TICK_MINUTES * work,
        "denominator": len(closed),
    }
    total_wait = sum(t["closed_tick"] - t["created_tick"] for t in closed)
    lead_time = {
        "value": (TICK_MINUTES * total_wait / len(closed)) if closed else None,
        "numerator": TICK_MINUTES * total_wait,
        "denominator": len(closed),
    }
    fcr_ok = sum(
        1
        for t in closed
        if not t.get("escalations") and int(t.get("attempts", 0)) <= 1 and int(t.get("refusals", 0)) == 0
        and not t.get("transfers")
    )
    fcr = _ratio(fcr_ok, len(closed))
    confirmed_any = [t for t in tickets if int(t.get("confirmations", 0)) > 0]
    refused = sum(1 for t in confirmed_any if int(t.get("refusals", 0)) > 0)
    reopen = _ratio(refused, len(confirmed_any))

    overdue = [t for t in open_ if response_violated(t, tick) or resolution_violated(t, tick)]
    oldest = min(open_, key=lambda t: (t["created_tick"], t["ticket_id"]), default=None)
    by_priority = {p: sum(1 for t in open_ if t["priority_effective"] == p) for p in ("P1", "P2", "P3", "P4")}

    return {
        "tick": tick,
        "tickets_total": len(tickets),
        "closed": len(closed),
        "sla": sla,
        "csat": csat,
        "tme_minutes": tme,
        "tma_minutes": tma,
        "lead_time_minutes": lead_time,
        "fcr": fcr,
        "reopen_rate": reopen,
        "refusals_total": sum(int(t.get("refusals", 0)) for t in tickets),
        "backlog": {
            "open": len(open_),
            "overdue": len(overdue),
            "oldest_ticket_id": oldest["ticket_id"] if oldest else None,
            "by_priority": by_priority,
        },
    }


def meets_minimum(metric: Dict[str, Any], minimum: float) -> bool:
    """Inclusive comparison of an unrounded ratio. No sample never satisfies a minimum."""
    value = metric.get("value")
    return value is not None and value >= minimum
