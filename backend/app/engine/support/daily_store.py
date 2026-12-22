"""M12 daily challenge persistence (SQL only; the rules live in ``daily.py``)."""

import json
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.engine.support import daily as rules
from app.models.support_daily import SupportDailyAttempt, SupportDailyOfficial


def now_utc() -> datetime:
    """The server's UTC clock. Outside production a fixed date can be set for browser tests."""
    fixed = settings.DAILY_FIXED_DATE.strip()
    if fixed and settings.ENVIRONMENT != "production":
        try:
            day = date.fromisoformat(fixed)
            return datetime(day.year, day.month, day.day, 12, 0, tzinfo=timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def today() -> date:
    return now_utc().date()


def official(db: Session, player_id: str, challenge_id: str) -> Optional[SupportDailyOfficial]:
    return db.get(SupportDailyOfficial, (player_id, challenge_id))


def reserve(db: Session, player_id: str, ed: Dict[str, Any], run_id: str) -> str:
    """Create the attempt; the first one of an owner for the edition is the official one (atomic)."""
    kind = "practice"
    if official(db, player_id, ed["challenge_id"]) is None:
        try:
            with db.begin_nested():
                db.add(SupportDailyOfficial(player_id=player_id, challenge_id=ed["challenge_id"], run_id=run_id))
            kind = "official"
        except IntegrityError:
            kind = "practice"
    db.add(SupportDailyAttempt(run_id=run_id, player_id=player_id, challenge_id=ed["challenge_id"], edition_date=ed["date"],
                               mode_id=ed["mode_id"], rules_version=ed["rules_version"], kind=kind, status="running"))
    return kind


def settle(db: Session, run_id: str, ed: Dict[str, Any], result: Dict[str, Any], tickets: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Write the attempt's result once (a repeated end or a restored slot changes nothing)."""
    row = db.get(SupportDailyAttempt, run_id)
    if row is None or row.status != "running":
        return None
    outcome = rules.settle(ed, result, tickets)
    row.status = "abandoned" if result.get("outcome") == "abandoned" else ("victory" if outcome["challenge_won"] else "defeat")
    row.base_outcome = outcome["base_outcome"]
    row.extra_met = outcome["extra_met"]
    row.challenge_won = outcome["challenge_won"] and row.status != "abandoned"
    row.points = outcome["points"]
    row.closed_in_sla = outcome["closed_in_sla"]
    row.closed_late = outcome["closed_late"]
    row.reopenings = outcome["reopenings"]
    row.final_tick = outcome["final_tick"]
    row.detail_json = json.dumps(outcome)
    row.finished_at = datetime.now(timezone.utc)
    return {**outcome, "kind": row.kind, "status": row.status}


def attempt(db: Session, run_id: str) -> Optional[Dict[str, Any]]:
    row = db.get(SupportDailyAttempt, run_id)
    return _row(row) if row else None


def _row(row: SupportDailyAttempt) -> Dict[str, Any]:
    return {"run_id": row.run_id, "challenge_id": row.challenge_id, "date": row.edition_date, "mode_id": row.mode_id,
            "rules_version": row.rules_version, "kind": row.kind, "status": row.status, "base_outcome": row.base_outcome,
            "extra_met": row.extra_met, "challenge_won": row.challenge_won, "points": row.points,
            "closed_in_sla": row.closed_in_sla, "closed_late": row.closed_late, "reopenings": row.reopenings,
            "final_tick": row.final_tick, "detail": json.loads(row.detail_json) if row.detail_json else None}


def view(db: Session, player_id: str) -> Dict[str, Any]:
    now = now_utc()
    ed = rules.edition(now.date())
    rows = (db.query(SupportDailyAttempt).filter_by(player_id=player_id)
            .order_by(SupportDailyAttempt.created_at.desc()).limit(60).all())
    history = [_row(r) for r in rows]
    mine = official(db, player_id, ed["challenge_id"])
    official_rows = [h for h in history if h["kind"] == "official"]
    today_official = next((h for h in official_rows if h["challenge_id"] == ed["challenge_id"]), None)
    best = {}
    for h in history:
        if h["status"] == "running":
            continue
        key = f"{h['mode_id']}:{h['rules_version']}"
        if key not in best or rules.ranking_key(h) < rules.ranking_key(best[key]):
            best[key] = h
    return {
        "server_time": now.isoformat(), "next_change": rules.next_change(now).isoformat(), "edition": ed,
        "official_available": mine is None, "official_attempt": today_official,
        "streak": rules.streak(official_rows, now.date()), "history": history[:30],
        "best": sorted(best.values(), key=rules.ranking_key)[:8],
        # only this owner's results: a shared ranking needs an explicit opt-in that is not part of this build
        "board": "mine",
    }
