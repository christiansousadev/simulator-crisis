"""HTTP contract of the support games (implementacoes/base/01-motor-e-persistencia.md).

``/api/modes`` lists and starts games; ``/api/support/commands`` is the single entry point of
every decision. Session start/pause/speed reuse the classic routes. Hosted mode reaches these
routes through the same per-account dispatcher as every other route, so the account scope (own
database, own engine, own random generator) is resolved before this module runs.
"""

import hashlib
import json
import secrets
from typing import Annotated, Any, Dict, List, Literal, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError
from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.engine.support import career_store, daily_store
from app.engine.support import daily as daily_rules
from app.engine.support.career import CareerError, validate_start
from app.engine.support.commands import validate_payload
from app.engine.support.constants import DIFFICULTIES, SUPPORT_TICK_SECONDS
from app.engine.support.modes import MODE_REGISTRY, exposed_modes
from app.engine.support.run import SupportError
from app.models.support_record import SupportRunRecord

router = APIRouter(tags=["support"])

PlayerId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]+$", max_length=64)]
Uuid = Annotated[str, StringConstraints(pattern=r"^[0-9a-fA-F-]{32,36}$")]
RunId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")]


def _error(exc: SupportError) -> HTTPException:
    return HTTPException(status_code=exc.status, detail=exc.detail())


def _conflict(code: str, **params: Any) -> HTTPException:
    return HTTPException(status_code=409, detail={"code": code, "params": params})


class StartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: Uuid
    mode_id: Annotated[str, StringConstraints(pattern=r"^[a-z_]{3,40}$")]
    difficulty: Literal["intern", "standard", "chaos"]
    player_id: PlayerId
    variant: Literal["standalone", "career", "daily_challenge"] = "standalone"
    seed: Optional[int] = Field(default=None, ge=0, le=2**31 - 1)
    mission_id: Optional[Annotated[str, StringConstraints(pattern=r"^[a-z0-9_-]{1,60}$")]] = None
    challenge_id: Optional[Annotated[str, StringConstraints(pattern=r"^[a-z0-9_-]{1,60}$")]] = None
    # identifier of the session the player saw and agreed to replace (UI confirmation)
    replace_run_id: Optional[RunId] = None
    # training options of a standalone game (B04: unexpected events)
    options: Optional["StartOptions"] = None


class StartOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    events: bool = False


StartRequest.model_rebuild()


class CommandEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    command_id: Uuid
    run_id: RunId
    expected_revision: int = Field(ge=1, le=10**9)
    action: Annotated[str, StringConstraints(pattern=r"^[a-z_]{3,40}$")]
    payload: Dict[str, Any] = Field(default_factory=dict)


def _classic_entry() -> Dict[str, Any]:
    """M13: the classic campaign, sandbox and custom scenarios keep their own routes."""
    return {
        "mode_id": "classic",
        "group": "classic",
        "rules_version": "classic",
        "duration_ticks": None,
        "real_seconds_1x": None,
        "difficulties": {d: {} for d in DIFFICULTIES},
        "capabilities": ["campaign", "sandbox", "custom"],
    }


def _best_records(player_id: Optional[str]) -> Dict[str, Dict[str, Any]]:
    if not player_id:
        return {}
    best: Dict[str, Dict[str, Any]] = {}
    with SessionLocal() as db:
        rows = db.scalars(select(SupportRunRecord).where(SupportRunRecord.player_id == player_id)).all()
    for row in rows:
        key = f"{row.mode_id}:{row.difficulty}"
        rank = (1 if row.outcome == "victory" else 0, row.closed, float(row.sla or 0))
        current = best.get(key)
        if current is None or rank > current["_rank"]:
            best[key] = {"_rank": rank, "run_id": row.id, "outcome": row.outcome, "closed": row.closed,
                         "sla": float(row.sla) if row.sla is not None else None,
                         "csat": float(row.csat) if row.csat is not None else None, "mode_id": row.mode_id,
                         "difficulty": row.difficulty}
    return best


@router.get("/api/modes")
async def list_modes(player_id: Annotated[Optional[PlayerId], Query()] = None) -> Dict[str, Any]:
    """Only games that are implemented and validated are listed (B05: no inactive promises)."""
    best = _best_records(player_id)
    modes: List[Dict[str, Any]] = [_classic_entry()]
    for mode in exposed_modes():
        entry = mode.catalog_entry()
        entry["best"] = {
            d: {k: v for k, v in best[f"{mode.mode_id}:{d}"].items() if not k.startswith("_")}
            for d in entry["difficulties"] if f"{mode.mode_id}:{d}" in best
        }
        modes.append(entry)
    return {"tick_seconds_1x": SUPPORT_TICK_SECONDS, "modes": modes}


def _available_mode_ids() -> set:
    return {mode.mode_id for mode in exposed_modes()}


def _career_seed() -> int:
    fixture = settings.SUPPORT_FIXTURE_SEED.strip()
    if fixture.isdigit() and settings.ENVIRONMENT != "production":
        return int(fixture)
    return secrets.randbelow(2**31 - 1)


def _start_hash(payload: StartRequest) -> str:
    content = payload.model_dump(exclude={"request_id"})
    return hashlib.sha256(json.dumps(content, sort_keys=True).encode("utf-8")).hexdigest()


def _has_active_session(engine) -> bool:
    if engine.support is not None:
        return not engine.support.finished
    return engine.current_tick > 0 and engine.status not in ("bankrupted", "victory")


@router.post("/api/modes/start")
async def start_mode(payload: StartRequest, request: Request) -> Dict[str, Any]:
    engine = request.app.state.engine
    digest = _start_hash(payload)
    previous = engine._support_start
    if previous and previous.get("request_id") == payload.request_id:
        if previous.get("hash") != digest:
            raise _conflict("request_conflict")
        if engine.support is not None and engine.support.run_id == previous.get("run_id"):
            return {"run_id": engine.run_id, "replayed": True, "state": engine.get_state_payload()}
        raise _conflict("request_superseded")
    mode = MODE_REGISTRY.get(payload.mode_id)
    if mode is None or not mode.exposed:
        raise HTTPException(status_code=404, detail={"code": "mode_unavailable", "params": {"mode_id": payload.mode_id}})
    daily_edition = None
    if payload.variant == "daily_challenge":
        # M12: the server decides the edition (UTC date), the seed and the difficulty
        if not payload.challenge_id or payload.mission_id or payload.seed is not None or payload.options:
            raise HTTPException(status_code=422, detail={"code": "variant_fields_not_allowed", "params": {}})
        daily_edition = daily_rules.edition_from_id(payload.challenge_id)
        if daily_edition is None or daily_edition["challenge_id"] != daily_rules.edition(daily_store.today())["challenge_id"]:
            raise HTTPException(status_code=409, detail={"code": "challenge_not_current",
                                                         "params": {"challenge_id": payload.challenge_id}})
        if daily_edition["mode_id"] != payload.mode_id or payload.difficulty != daily_edition["difficulty"]:
            raise HTTPException(status_code=422, detail={"code": "challenge_mismatch", "params": {"mode_id": payload.mode_id}})
    if payload.variant == "career":
        # M11: the server validates the mission against the profile and draws the seed
        if not payload.mission_id or payload.challenge_id or payload.seed is not None or payload.options:
            raise HTTPException(status_code=422, detail={"code": "variant_fields_not_allowed", "params": {}})
        with SessionLocal() as db:
            state = career_store.load_state(db, payload.player_id)
        try:
            validate_start(state, payload.mission_id, payload.mode_id, _available_mode_ids())
        except CareerError as exc:
            raise HTTPException(status_code=exc.status, detail=exc.detail()) from exc
    elif payload.variant != "daily_challenge" and (payload.mission_id or payload.challenge_id):
        raise HTTPException(status_code=422, detail={"code": "variant_fields_not_allowed", "params": {}})
    if _has_active_session(engine) and payload.replace_run_id != engine.run_id:
        raise _conflict(
            "active_session",
            run_id=engine.run_id,
            game_mode="support" if engine.support else "classic",
            mode_id=engine.support.data["mode_id"] if engine.support else None,
            tick=engine.current_tick,
        )
    override = None
    if payload.options and payload.options.events:
        if "events" not in mode.capabilities:
            raise HTTPException(status_code=422, detail={"code": "option_unavailable", "params": {"option": "events"}})
        override = {"events": True}
    seed = payload.seed if payload.seed is not None else secrets.randbelow(2**31 - 1)
    if payload.variant == "career":
        seed = _career_seed()
    if daily_edition is not None:
        seed = daily_edition["seed"]
    engine.start_support_mode(
        params_override=override,
        mode_id=payload.mode_id,
        difficulty=payload.difficulty,
        player_id=payload.player_id,
        seed=seed,
        variant=payload.variant,
        mission_id=payload.mission_id,
        challenge_id=payload.challenge_id if daily_edition is not None else None,
        start_request={"request_id": payload.request_id, "hash": digest},
    )
    daily_kind = None
    if daily_edition is not None:
        with SessionLocal() as db:
            daily_kind = daily_store.reserve(db, payload.player_id, daily_edition, engine.run_id)
            db.commit()
    return {"run_id": engine.run_id, "replayed": False, "daily_kind": daily_kind, "state": engine.get_state_payload()}


@router.post("/api/support/commands")
async def support_command(envelope: CommandEnvelope, request: Request) -> Dict[str, Any]:
    engine = request.app.state.engine
    support = engine.support
    if support is None or support.run_id != envelope.run_id:
        # never reveal whether another run exists
        raise _conflict("run_not_active")
    if envelope.action not in support.mode.allowed_actions:
        raise HTTPException(status_code=422, detail={"code": "unknown_action", "params": {"action": envelope.action}})
    try:
        payload = validate_payload(support.mode, envelope.action, envelope.payload)
    except (ValidationError, KeyError) as exc:
        raise HTTPException(status_code=422, detail={"code": "invalid_payload", "params": {"action": envelope.action}}) from exc
    try:
        receipt = engine.support_command(
            command_id=envelope.command_id,
            run_id=envelope.run_id,
            expected_revision=envelope.expected_revision,
            action=envelope.action,
            payload=payload,
        )
    except SupportError as exc:
        raise _error(exc) from exc
    return {"receipt": receipt, "support": engine.support.public_view()}


@router.get("/api/support/records")
async def support_records(
    player_id: Annotated[PlayerId, Query()],
    mode_id: Annotated[Optional[Annotated[str, StringConstraints(pattern=r"^[a-z_]{3,40}$")]], Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 30,
) -> List[Dict[str, Any]]:
    """History of finished support games of this profile (statistics and records)."""
    with SessionLocal() as db:
        query = select(SupportRunRecord).where(SupportRunRecord.player_id == player_id)
        if mode_id:
            query = query.where(SupportRunRecord.mode_id == mode_id)
        rows = db.scalars(query.order_by(SupportRunRecord.recorded_at.desc()).limit(limit)).all()
    return [
        {
            "run_id": row.id, "mode_id": row.mode_id, "variant": row.variant, "difficulty": row.difficulty,
            "rules_version": row.rules_version, "seed": row.seed, "outcome": row.outcome,
            "finished_tick": row.finished_tick, "closed": row.closed,
            "sla": float(row.sla) if row.sla is not None else None,
            "csat": float(row.csat) if row.csat is not None else None, "score": row.score,
            "mission_id": row.mission_id, "challenge_id": row.challenge_id,
            "recorded_at": row.recorded_at.isoformat() if row.recorded_at else None,
            "result": json.loads(row.result_json),
        }
        for row in rows
    ]


# ---------------------------------------------------------------- career (M11)


class CareerOwner(BaseModel):
    model_config = ConfigDict(extra="forbid")

    player_id: PlayerId


class CareerIntro(CareerOwner):
    rank_id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{2,40}$")]


def _career_call(fn):
    try:
        with SessionLocal.begin() as db:
            return fn(db)
    except CareerError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail()) from exc


def _settle_pending(request: Request) -> None:
    """Retry path: a finished game whose result write failed is recorded (and settled) now."""
    engine = request.app.state.engine
    if engine.support is not None and engine.support.finished:
        engine._record_support_result()


@router.get("/api/support/career")
async def career(
    request: Request,
    player_id: Annotated[PlayerId, Query()],
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 10,
) -> Dict[str, Any]:
    """Rank, confirmed XP, milestones, next mission, rewards and paged history of the profile."""
    _settle_pending(request)
    with SessionLocal() as db:
        return career_store.view(db, player_id, _available_mode_ids(), page=page, page_size=page_size)


@router.post("/api/support/career/begin")
async def career_begin(body: CareerOwner) -> Dict[str, Any]:
    """The player opened the desk presentation: the profile becomes an intern (idempotent)."""
    _career_call(lambda db: career_store.begin(db, body.player_id))
    with SessionLocal() as db:
        return career_store.view(db, body.player_id, _available_mode_ids())


@router.post("/api/support/career/intro")
async def career_intro(body: CareerIntro) -> Dict[str, Any]:
    """The colleague's short presentation of the current rank was shown (or skipped)."""
    _career_call(lambda db: career_store.mark_intro(db, body.player_id, body.rank_id))
    return {"ok": True}


@router.post("/api/support/career/receipts/{run_id}/ack")
async def career_ack(run_id: RunId, body: CareerOwner) -> Dict[str, Any]:
    """The result screen showed this receipt; reconnecting no longer brings it back."""
    _career_call(lambda db: career_store.acknowledge(db, body.player_id, run_id))
    return {"ok": True}


@router.get("/api/support/daily")
async def daily_view(player_id: Annotated[PlayerId, Query()]) -> Dict[str, Any]:
    """M12: today's edition (UTC), whether the official attempt is still available and my results."""
    with SessionLocal() as db:
        return daily_store.view(db, player_id)
