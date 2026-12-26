"""Persistence of the support career (M11) on top of the pure rules in ``career.py``.

Every function takes an open SQLAlchemy session so the caller decides the transaction. The
settlement runs inside the transaction that writes the run's permanent result: either the
result, the receipt and the profile change commit together or none of them does.
"""

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func, select

from app.engine.support import career as rules
from app.models.support_career import SupportCareerProfile, SupportCareerReceipt


def load_state(db, player_id: str) -> Optional[Dict[str, Any]]:
    row = db.get(SupportCareerProfile, player_id)
    return json.loads(row.state_json) if row else None


def _store_state(db, player_id: str, state: Dict[str, Any], row: Optional[SupportCareerProfile] = None) -> None:
    row = row or db.get(SupportCareerProfile, player_id)
    now = datetime.now(timezone.utc)
    if row is None:
        db.add(SupportCareerProfile(player_id=player_id, rank_id=state["rank_id"], xp=state["xp"],
                                    state_json=json.dumps(state), rules_version=rules.CAREER_RULES_VERSION,
                                    started_at=now, updated_at=now))
        return
    row.rank_id = state["rank_id"]
    row.xp = state["xp"]
    row.state_json = json.dumps(state)
    row.rules_version = rules.CAREER_RULES_VERSION
    row.updated_at = now


def begin(db, player_id: str) -> Dict[str, Any]:
    """Open the desk presentation: the profile becomes an intern. Idempotent."""
    state = load_state(db, player_id)
    if state is None:
        state = rules.new_state()
        _store_state(db, player_id, state)
    return state


def mark_intro(db, player_id: str, rank_id: str) -> Dict[str, Any]:
    state = load_state(db, player_id)
    if state is None:
        raise rules.CareerError("career_not_started")
    if rank_id != state["rank_id"]:
        raise rules.CareerError("intro_not_current", status=422, rank_id=rank_id)
    if rank_id not in state["intros_seen"]:
        state["intros_seen"].append(rank_id)
        _store_state(db, player_id, state)
    return state


def settle_run(db, player_id: str, attempt: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Settle one finished career attempt exactly once (receipt keyed by the original run id)."""
    existing = db.get(SupportCareerReceipt, attempt["run_id"])
    if existing is not None:
        return json.loads(existing.receipt_json)
    row = db.get(SupportCareerProfile, player_id)
    if row is None:
        # a career run is only started from an opened career; keep the result, pay nothing
        return None
    state = json.loads(row.state_json)
    new_state, receipt = rules.settle(state, attempt)
    db.add(SupportCareerReceipt(
        run_id=attempt["run_id"], player_id=player_id, mission_id=attempt["mission_id"], mode_id=attempt["mode_id"],
        difficulty=attempt["difficulty"], outcome=attempt["outcome"], xp_awarded=receipt["xp_awarded"],
        rank_before=receipt["rank_before"], rank_after=receipt["rank_after"], promoted=receipt["promoted"],
        receipt_json=json.dumps(receipt), rules_version=rules.CAREER_RULES_VERSION, acknowledged=False,
        recorded_at=datetime.now(timezone.utc),
    ))
    _store_state(db, player_id, new_state, row)
    return receipt


def acknowledge(db, player_id: str, run_id: str) -> bool:
    row = db.get(SupportCareerReceipt, run_id)
    if row is None or row.player_id != player_id:
        raise rules.CareerError("receipt_not_found", status=404)
    row.acknowledged = True
    return True


def _receipt_view(row: SupportCareerReceipt) -> Dict[str, Any]:
    body = json.loads(row.receipt_json)
    body["acknowledged"] = bool(row.acknowledged)
    body["recorded_at"] = row.recorded_at.isoformat() if row.recorded_at else None
    return body


def view(db, player_id: str, available_modes, *, page: int = 1, page_size: int = 10) -> Dict[str, Any]:
    """Everything the career panel shows. ``available_modes``: ids of the validated games."""
    state = load_state(db, player_id)
    ladder = [{"rank_id": r["rank_id"], "xp": r["xp"], "mission_id": r["mission"], "rewards": r["rewards"],
               "stage": r["stage"]} for r in rules.RANKS]
    if state is None:
        return {"started": False, "player_id": player_id, "ladder": ladder, "rules_version": rules.CAREER_RULES_VERSION,
                "victory_xp": rules.VICTORY_XP, "learning_xp": rules.LEARNING_XP}
    base = select(SupportCareerReceipt).where(SupportCareerReceipt.player_id == player_id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows: List[SupportCareerReceipt] = db.scalars(
        base.order_by(SupportCareerReceipt.recorded_at.desc(), SupportCareerReceipt.run_id)
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    pending = db.scalars(
        base.where(SupportCareerReceipt.acknowledged.is_(False)).order_by(SupportCareerReceipt.recorded_at.desc())
        .limit(1)
    ).first()
    mission = rules.mission_view(state, available_modes)
    retrospective = _retrospective(db, player_id, state) if mission is None else None
    return {
        "started": True,
        "player_id": player_id,
        "rank_id": state["rank_id"],
        "rank_index": rules.RANK_INDEX[state["rank_id"]],
        "xp": state["xp"],
        "milestones": state["milestones"],
        "rewards": state["rewards"],
        "progress": state["progress"],
        "intro_pending": state["rank_id"] not in state["intros_seen"],
        "next_mission": mission,
        "complete": mission is None,
        "ladder": ladder,
        "victory_xp": rules.VICTORY_XP,
        "learning_xp": rules.LEARNING_XP,
        "learning_paid": state["learning"],
        "pending_receipt": _receipt_view(pending) if pending else None,
        "history": {"page": page, "page_size": page_size, "total": total, "items": [_receipt_view(r) for r in rows]},
        "rules_version": rules.CAREER_RULES_VERSION,
        "retrospective": retrospective,
    }


def _retrospective(db, player_id: str, state: Dict[str, Any]) -> Dict[str, Any]:
    """The CTO's look back: every counted attempt, the wins per game and the date of each promotion.
    Read from the receipts only, so it never pays or changes anything."""
    rows: List[SupportCareerReceipt] = db.scalars(
        select(SupportCareerReceipt).where(SupportCareerReceipt.player_id == player_id)
        .order_by(SupportCareerReceipt.recorded_at, SupportCareerReceipt.run_id)
    ).all()
    by_mode: Dict[str, Dict[str, int]] = {}
    promotions = []
    for r in rows:
        slot = by_mode.setdefault(r.mode_id, {"attempts": 0, "victories": 0})
        slot["attempts"] += 1
        slot["victories"] += 1 if r.outcome == "victory" else 0
        if r.promoted:
            promotions.append({"rank_id": r.rank_after, "mode_id": r.mode_id, "difficulty": r.difficulty,
                               "recorded_at": r.recorded_at.isoformat() if r.recorded_at else None})
    return {
        "attempts": len(rows),
        "victories": sum(1 for r in rows if r.outcome == "victory"),
        "xp": state["xp"],
        "started_at": rows[0].recorded_at.isoformat() if rows and rows[0].recorded_at else None,
        "finished_at": promotions[-1]["recorded_at"] if promotions else None,
        "promotions": promotions,
        "by_mode": by_mode,
    }
