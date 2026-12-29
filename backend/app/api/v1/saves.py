"""Three named checkpoints per local profile. Career and permanent purchases stay live."""

import json
import math
from contextlib import ExitStack
from datetime import datetime, timezone
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Path, Query, Request
from pydantic import BaseModel, StringConstraints
from sqlalchemy import DateTime, select
from sqlalchemy.exc import StatementError

from app.api.v1.audits import interview_paths
from app.core.database import SessionLocal
from app.core.runtime import current_rng
from app.engine.simulator import SimulationEngine
from app.engine.support import receipt_store
from app.engine.support.constants import clock_minute
from app.engine.support.run import SupportError, SupportRun
from app.models import (
    AuditLog,
    DilemmaEvent,
    Engineer,
    GameSession,
    Incident,
    InfrastructureNode,
    PurchasedUpgrade,
    SaveSlot,
    Service,
)
from app.models.session import CURRENT_SCHEMA_VERSION

router = APIRouter(prefix="/api/saves", tags=["saves"])
Player = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]+$", max_length=64)]
Slot = Annotated[int, Path(ge=1, le=3)]
# Dependency order matters. Never take arbitrary table names or a snapshot from a client.
CHILDREN = [model.__table__ for model in (
    Service, Incident, Engineer, InfrastructureNode, PurchasedUpgrade, DilemmaEvent, AuditLog,
)]
SESSION = GameSession.__table__


class Owner(BaseModel):
    player_id: Player


class SaveRequest(Owner):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)]


def _decode(saved):
    try:
        doc = json.loads(saved.payload)
        session = doc["session"]
        if (doc["format"] != 1 or session["schema_version"] != CURRENT_SCHEMA_VERSION
                or session["player_id"] != saved.player_id or session["status"] in ("bankrupted", "victory")
                or session["current_tick"] < 1 or not doc["services"]
                or not math.isfinite(float(session["budget"]))
                or not isinstance(json.loads(session["runtime_json"] or "{}"), dict)):
            raise ValueError
        # support games: validate the whole block before anything is replaced (B01)
        support = json.loads(session["runtime_json"] or "{}").get("support")
        if support is not None:
            run = SupportRun.from_dict(support)
            if (run.finished or run.data["variant"] == "daily_challenge" or run.data.get("player_id") != saved.player_id
                    or run.run_id != session["run_id"] or run.tick != session["current_tick"]
                    or run.data["difficulty"] != session["difficulty"]):
                raise ValueError
            # Listing a damaged slot must not break the other two. Exercise the projection
            # needed for its objective summary before declaring this checkpoint compatible.
            run.mode.objectives(run)
        for table in [SESSION, *CHILDREN]:
            records = [session] if table is SESSION else doc[table.name]
            if not isinstance(records, list):
                raise ValueError
            for row in records:
                if row.keys() != set(table.c.keys()) or row.get("session_id", session["id"]) != session["id"]:
                    raise ValueError
                for column in table.columns:
                    if isinstance(column.type, DateTime) and row[column.name]:
                        row[column.name] = datetime.fromisoformat(row[column.name])
        incident_ids = {row["id"] for row in doc[Incident.__tablename__]}
        for incident_id, pair in doc.get("interviews", {}).items():
            if incident_id not in incident_ids or not isinstance(pair, list) or len(pair) != 2:
                raise ValueError
            interview_paths(incident_id)
            for content, kind in zip(pair, (list, dict), strict=True):
                if content is not None and not isinstance(content, kind):
                    raise ValueError
        return doc
    except (TypeError, KeyError, ValueError, AttributeError, OverflowError, IndexError, SupportError) as exc:
        raise HTTPException(409, "Incompatible checkpoint") from exc


def _summary(saved, *, listing=False):
    metadata = {"slot": saved.slot, "name": saved.name, "saved_at": saved.saved_at.replace(tzinfo=timezone.utc)}
    try:
        session = _decode(saved)["session"]
    except HTTPException as exc:
        if listing and exc.status_code == 409:
            return {**metadata, "incompatible": True}
        raise
    summary = {
        **metadata,
        "tick": session["current_tick"], "scenario_id": session["scenario_id"],
        "difficulty": session["difficulty"], "budget": float(session["budget"]),
        "game_mode": "classic", "mode_id": "classic",
    }
    support = json.loads(session["runtime_json"] or "{}").get("support")
    if support is not None:
        run = SupportRun.from_dict(support)
        pending = [o["id"] for o in run.mode.objectives(run) if not o["met"]]
        summary.update({
            "game_mode": "support", "mode_id": run.data["mode_id"], "variant": run.data["variant"],
            "difficulty": run.data["difficulty"], "shift_index": run.mode.shift_index(run),
            "shift_tick": run.mode.shift_tick(run), "end_tick": run.data["end_tick"],
            "clock_minute": clock_minute(run.tick - run.mode.clock_origin(run), run.data["start_minute"]),
            "pending_objectives": pending, "budget": None,
        })
    return summary


@router.get("")
async def list_slots(player_id: Annotated[Player, Query()]):
    with SessionLocal() as db:
        return [_summary(saved, listing=True) for saved in db.scalars(
            select(SaveSlot).where(SaveSlot.player_id == player_id).order_by(SaveSlot.slot)
        )]


@router.put("/{slot}")
async def save(slot: Slot, payload: SaveRequest, request: Request):
    engine = request.app.state.engine
    if engine.is_running or engine.status in ("bankrupted", "victory") or engine.current_tick < 1 or (
        engine.support is not None and engine.support.finished
    ):
        raise HTTPException(409, "Pause an active operation after the first tick")
    if payload.player_id != engine.player_id:
        raise HTTPException(409, "This operation belongs to a different local profile")
    if engine.support is not None and engine.support.data.get("variant") == "daily_challenge":
        # M12: one official timeline per attempt; manual slots stay untouched
        raise HTTPException(409, detail={"code": "daily_no_slots", "params": {}})
    engine._persist_snapshot()
    with engine._db_write_lock, SessionLocal.begin() as db:
        sid = engine.session_id
        session = db.execute(select(SESSION).where(SESSION.c.id == sid)).mappings().one()
        doc = {"format": 1, "session": dict(session)}
        for table in CHILDREN:
            rows = db.execute(select(table).where(table.c.session_id == sid)).mappings()
            doc[table.name] = [dict(row) for row in rows]
        # Interview sidecars are mutable, so capture their contents at this tick.
        doc["interviews"] = {}
        for incident in doc[Incident.__tablename__]:
            iid = incident["id"]
            paths = interview_paths(iid, engine.interview_revision)
            try:
                files = [json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None for path in paths]
            except (ValueError, OSError) as exc:
                raise HTTPException(409, "Cannot save interview history") from exc
            if any(item is not None for item in files):
                doc["interviews"][iid] = files
        saved = SaveSlot(
            slot=slot, player_id=payload.player_id, name=payload.name,
            saved_at=datetime.now(timezone.utc), payload=json.dumps(doc, default=str),
        )
        summary = _summary(saved)
        db.merge(saved)
    return summary


@router.post("/{slot}/load")
async def load(slot: Slot, payload: Owner, request: Request):
    previous = request.app.state.engine
    if previous.is_running:
        raise HTTPException(409, "Pause before loading a checkpoint")
    current = previous.support
    if current is not None and current.data.get("variant") == "daily_challenge" and not current.finished:
        # M12: loading a slot over a running daily attempt would rewind it; abandon it first
        raise HTTPException(409, detail={"code": "daily_no_slots", "params": {}})
    with SessionLocal() as db:
        saved = db.get(SaveSlot, (payload.player_id, slot))
        if not saved:
            raise HTTPException(404, "Empty checkpoint")
        doc = _decode(saved)
    sid = previous.session_id
    if doc["session"]["id"] != sid:
        raise HTTPException(409, "Checkpoint belongs to another installation")
    # A new revision also isolates saves made before the first interview of an incident.
    # A rollback removes only files created exclusively by this attempt.
    revision = uuid4().hex
    runtime = json.loads(doc["session"]["runtime_json"] or "{}")
    with previous._db_write_lock, ExitStack() as rollback:
        rollback.callback(current_rng().setstate, current_rng().getstate())
        try:
            with SessionLocal.begin() as db:
                if runtime.get("support"):
                    receipt_store.next_timeline(db, runtime["support"], current.revision if current else 0)
                doc["session"]["runtime_json"] = json.dumps({**runtime, "interview_revision": revision})
                previous._archive_session_ledger(db)
                db.flush()
                for table in reversed(CHILDREN):
                    db.execute(table.delete().where(table.c.session_id == sid))
                db.execute(SESSION.update().where(SESSION.c.id == sid).values(**doc["session"]))
                for table in CHILDREN:
                    if doc[table.name]:
                        db.execute(table.insert(), doc[table.name])
                db.expire_all()
                restored = SimulationEngine(session_id=sid, player_id=payload.player_id, restore_db=db)
                state = restored.get_state_payload()
                # Reject a non-finite or otherwise unserializable frame before committing.
                json.dumps(state, allow_nan=False)
                for iid, files in doc.get("interviews", {}).items():
                    for path, content in zip(interview_paths(iid, revision), files, strict=True):
                        if content is None:
                            continue
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with path.open("x", encoding="utf-8") as stream:
                            rollback.callback(path.unlink, missing_ok=True)
                            json.dump(content, stream, allow_nan=False)
        except (ValueError, KeyError, TypeError, AttributeError, IndexError, OverflowError, StatementError, SupportError) as exc:
            raise HTTPException(409, "Incompatible checkpoint") from exc
        except OSError as exc:
            raise HTTPException(500, "Cannot restore interview history") from exc
        rollback.pop_all()
        previous._revision += 1
        restored.active_websockets = previous.active_websockets
        request.app.state.engine = restored
    return state
