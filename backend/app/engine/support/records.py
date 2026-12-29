"""Personal support records. The mode settles the score and all tie-breakers once."""

import json
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import defer

from app.engine.support.modes import MODE_REGISTRY, crisis_room, survival, time_attack
from app.models.support_record import SupportRunRecord as Record

SCRIPTS = {
    "crisis_room": crisis_room.SCRIPT_VERSION,
    "time_attack": time_attack.SCRIPT_VERSION,
    "survival": survival.SCRIPT_VERSION,
}


def score(result: dict) -> int | None:
    # Older snapshots only have the settled breakdown in summary.
    return (result.get("summary", {}).get("score") or {}).get("total", result.get("score"))


def _comparison(row: Record, result: dict) -> tuple[tuple, tuple] | None:
    if row.variant == "daily_challenge" or row.outcome == "abandoned":
        return None
    group = (row.mode_id, row.rules_version, row.difficulty)
    if row.mode_id not in SCRIPTS:
        return group, (row.outcome == "victory", row.closed, row.sla or 0)
    if row.mode_id != "survival" and row.outcome != "victory":
        return None
    summary = result.get("summary", {})
    key = summary.get("ranking_key")
    script = summary.get("script_version")
    if not key or not script:
        return None  # a legacy result without its tie-breakers is still readable, but unranked
    group += (script,)
    if row.mode_id != "crisis_room":
        group += (row.seed,)
    if row.mode_id == "survival":
        group += (row.outcome,)
    return group, tuple(key)


def _candidates(db, player_id: str, modes=None):
    query = select(Record).options(defer(Record.decisions_json)).where(
        Record.player_id == player_id, Record.variant != "daily_challenge", Record.outcome != "abandoned"
    )
    if modes is not None:
        query = query.where(Record.mode_id.in_(modes))
    query = query.order_by(Record.recorded_at.desc(), Record.id.desc()).execution_options(yield_per=100)
    for row in db.scalars(query):
        result = json.loads(row.result_json) if row.mode_id in SCRIPTS else {}
        comparison = _comparison(row, result)
        if comparison:
            yield row, result, *comparison


def catalog_bests(db, player_id: str) -> dict:
    """One preview per difficulty, within its most recently played eligible group."""
    best = {}
    winners = {}
    for row, result, group, key in _candidates(db, player_id):
        mode = MODE_REGISTRY.get(row.mode_id)
        if mode is None or mode.rules_version != row.rules_version:
            continue
        if row.mode_id in SCRIPTS and result["summary"]["script_version"] != SCRIPTS[row.mode_id]:
            continue
        slot = (row.mode_id, row.difficulty)
        current = winners.get(slot)
        if current and (current[0] != group or current[1] >= key):
            continue
        winners[slot] = (group, key)
        best.setdefault(row.mode_id, {})[row.difficulty] = {
            "run_id": row.id, "mode_id": row.mode_id, "difficulty": row.difficulty,
            "rules_version": row.rules_version, "seed": row.seed, "score": score(result),
            "outcome": row.outcome, "closed": row.closed,
            "sla": float(row.sla) if row.sla is not None else None,
            "csat": float(row.csat) if row.csat is not None else None,
        }
    return best


def positions(db, player_id: str, page: list[Record]) -> dict[str, int]:
    """Rank visible runs against their entire group, independent of the history page size."""
    visible = {row.id for row in page}
    modes = {row.mode_id for row in page if row.mode_id in SCRIPTS and row.variant != "daily_challenge"}
    if not modes:
        return {}
    groups = defaultdict(list)
    for row, _, group, key in _candidates(db, player_id, modes):
        groups[group].append((key, row.id))
    ranks = {}
    for entries in groups.values():
        previous = None
        for index, (key, run_id) in enumerate(sorted(entries, reverse=True), start=1):
            if key != previous:
                position, previous = index, key
            if run_id in visible:
                ranks[run_id] = position
    return ranks


def previous_survival_best(db, run: dict) -> dict | None:
    """Best earlier defeat under this exact ruleset, captured before the current result is written."""
    query = select(Record.result_json).where(
        Record.player_id == run["player_id"], Record.mode_id == "survival", Record.id != run["run_id"],
        Record.difficulty == run["difficulty"], Record.rules_version == run["rules_version"],
        Record.seed == run["seed"], Record.outcome == "defeat", Record.variant != "daily_challenge",
    )
    script = run["result"]["summary"]["script_version"]
    best = None
    for raw in db.scalars(query.execution_options(yield_per=100)):
        summary = json.loads(raw).get("summary", {})
        key = summary.get("ranking_key")
        if summary.get("script_version") == script and key and (best is None or key > best):
            best = key
    if best is None:
        return None
    return {"shifts_complete": best[0], "total": best[1], "reopenings": -best[2]}
