"""B04 - correlation of tickets: investigations, links, individual confirmation, precision/coverage.

Shared by every support game that groups reports under a common cause (M02 first, then M04, M06,
M08, M10). The true cause is private; an investigation's public ``incident_id`` never reveals it.
Links never close a ticket by themselves: recovery schedules an individual confirmation per ticket.
"""

from typing import Any, Dict, List, Optional

from app.engine.support.run import SupportError

SUGGESTION_MIN_TICKETS = 3
SUGGESTION_WINDOW_TICKS = 6


def investigations(run) -> List[Dict[str, Any]]:
    return run.mode_state.setdefault("investigations", [])


def investigation(run, incident_id: str) -> Dict[str, Any]:
    for inv in investigations(run):
        if inv["incident_id"] == incident_id:
            return inv
    raise SupportError("unknown_incident", incident_id=incident_id)


def open_investigation(run, *, cause_id: str, wave: Optional[int] = None, service: Optional[str] = None,
                       origin: str = "wave") -> Dict[str, Any]:
    seq = run.mode_state.get("inv_seq", 0) + 1
    run.mode_state["inv_seq"] = seq
    inv = {
        "incident_id": f"INV-{seq:02d}", "cause_id": cause_id, "wave": wave, "service": service, "origin": origin,
        "status": "open", "links": [], "evidence": [], "hypothesis": None, "lead_agent_id": None,
        "runbook_task_id": None, "runbook_attempts": [], "recovered_tick": None, "opened_tick": run.tick,
        "linked_ever": [],
    }
    investigations(run).append(inv)
    run.emit("investigation_opened", incident=inv["incident_id"], wave=wave)
    return inv


def link(run, ticket: Dict[str, Any], inv: Dict[str, Any], *, on_recovered=None) -> None:
    if ticket["status"] == "closed":
        raise SupportError("ticket_closed", ticket_id=ticket["ticket_id"])
    if ticket.get("incident_id"):
        raise SupportError("already_linked", ticket_id=ticket["ticket_id"], incident_id=ticket["incident_id"])
    if ticket["status"] == "resolved":
        raise SupportError("ticket_awaiting_confirmation", ticket_id=ticket["ticket_id"])
    ticket["incident_id"] = inv["incident_id"]
    inv["links"].append(ticket["ticket_id"])
    if ticket["ticket_id"] not in inv["linked_ever"]:
        inv["linked_ever"].append(ticket["ticket_id"])
    run.log(ticket, run.tick, "linked", incident_id=inv["incident_id"])
    run.emit("ticket_linked", ticket_id=ticket["ticket_id"], incident=inv["incident_id"])
    if inv["status"] == "recovered" and on_recovered is not None:
        # a report associated after the recovery only needs a one-tick retest, not a new fix
        on_recovered(ticket, inv)


def unlink(run, ticket: Dict[str, Any], *, reason: str = "player") -> Dict[str, Any]:
    if not ticket.get("incident_id"):
        raise SupportError("not_linked", ticket_id=ticket["ticket_id"])
    inv = investigation(run, ticket["incident_id"])
    if reason == "player" and inv["runbook_task_id"] is not None:
        raise SupportError("intervention_in_progress", ticket_id=ticket["ticket_id"])
    if reason == "player" and inv["status"] == "recovered":
        raise SupportError("incident_recovered", incident_id=inv["incident_id"])
    inv["links"].remove(ticket["ticket_id"])
    ticket["incident_id"] = None
    run.log(ticket, run.tick, "unlinked", incident_id=inv["incident_id"], reason=reason)
    run.emit("ticket_unlinked", ticket_id=ticket["ticket_id"], incident=inv["incident_id"])
    return inv


def link_quality(run, inv: Dict[str, Any], related: List[str]) -> Dict[str, Any]:
    """Precision = correct links / linked; coverage = correct links / truly related (None if empty)."""
    linked = set(inv["linked_ever"])
    truly = set(related)
    correct = linked & truly
    return {
        "linked": len(linked), "related": len(truly), "correct": len(correct),
        "wrong": sorted(linked - truly), "missing": sorted(truly - linked),
        "precision": (100.0 * len(correct) / len(linked)) if linked else None,
        "coverage": (100.0 * len(correct) / len(truly)) if truly else None,
    }


def suggestions(run, compatible) -> List[Dict[str, Any]]:
    """B04 rule 2: suggest investigating together when at least three open, unlinked reports with a
    compatible symptom arrived within six ticks. ``compatible(ticket)`` returns a public key (e.g.
    the report id); the reasons are exposed so the player sees why."""
    groups: Dict[str, List[Dict[str, Any]]] = {}
    for t in run.data["tickets"]:
        if t["status"] == "closed" or t.get("incident_id"):
            continue
        key = compatible(t)
        if key:
            groups.setdefault(key, []).append(t)
    out = []
    for key, items in groups.items():
        items.sort(key=lambda t: t["created_tick"])
        window = [t for t in items if t["created_tick"] >= items[-1]["created_tick"] - SUGGESTION_WINDOW_TICKS]
        if len(window) >= SUGGESTION_MIN_TICKETS:
            out.append({"key": key, "tickets": [t["ticket_id"] for t in window], "reason": "same_symptom_recent"})
    return out
