from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings
from app.core.version import get_app_version
from app.engine.scenarios import SCENARIO_REGISTRY
from app.engine.simulator import DEFAULT_PLAYER_ID, DIFFICULTY_PRESETS

router = APIRouter(tags=["session"])


class SpeedRequest(BaseModel):
    # the UI only ever offers 1x/2x/5x (frontend/src/components/layout/Topbar.tsx's SPEED_OPTIONS);
    # le=10 covers that with headroom while blocking an arbitrarily large multiplier from driving
    # tick_rate_seconds (= 1.0/multiplier) toward zero and spinning the tick loop uncontrollably
    multiplier: float = Field(gt=0, le=10)


class SessionResetRequest(BaseModel):
    scenario_id: Optional[str] = None
    # bounded to the same shape frontend/src/utils/playerId.ts actually generates
    # (crypto.randomUUID(), or its "player-<ms>-<hex>" fallback) and to the DB column width
    # (models.career.CareerRecord.player_id is String(64)) -- this is a sanity/storage-abuse
    # guard. Hosted authentication selects the account database before profile handling.
    player_id: Optional[str] = Field(default=None, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    difficulty: Optional[Literal["intern", "standard", "chaos"]] = None

    @field_validator("scenario_id")
    @classmethod
    def _scenario_must_exist(cls, v: Optional[str]) -> Optional[str]:
        """REJECT AN UNRECOGNIZED scenario_id HERE, BEFORE THE ROUTE HANDLER EVER CALLS
        engine.reset() -- PREVIOUSLY, A TYPO'D/UNKNOWN scenario_id SILENTLY FELL BACK TO "NO
        SCENARIO" WITH NO ERROR, EVEN THOUGH THE RESPONSE STILL ECHOED IT BACK AS IF IT HAD
        WORKED. VALIDATING HERE MEANS THE CURRENT SESSION IS NEVER RESET FOR AN INVALID REQUEST."""
        if v not in (None, "custom") and v not in SCENARIO_REGISTRY:
            raise ValueError(f"Unknown scenario_id: {v!r}")
        return v


@router.get("/api/health")
async def health_check(request: Request) -> Dict[str, Any]:
    """SYSTEM HEALTHCHECK AND RUNTIME STATUS"""
    engine = request.app.state.engine
    if engine.loop_failed:
        raise HTTPException(status_code=503, detail="Simulation clock stopped unexpectedly")
    return {
        "status": "online",
        "version": get_app_version(),
        "engine_active": engine.is_running,
        "current_tick": engine.current_tick,
        "active_clients": len(engine.active_websockets),
    }


@router.get("/api/difficulty/presets")
async def get_difficulty_presets() -> List[Dict[str, Any]]:
    """LIST THE FORMAL DIFFICULTY PRESETS AND THEIR EXACT ENGINE IMPACT DIMENSIONS"""
    return [
        {
            "id": "intern",
            "name": "Intern",
            "starting_budget": 320000.0,
            "hazard_multiplier": 0.7,
            "budget_delta_label": "+$70,000 (+28%)",
            "incident_rate_label": "0.7x (-30%)",
            "cascade_severity": "Low",
            "description": "Starting runway: $320,000. Incident hazard rate: 0.7x (-30%). Forgiving operational environment for learning runbooks.",
        },
        {
            "id": "standard",
            "name": "Standard",
            "starting_budget": 250000.0,
            "hazard_multiplier": 1.0,
            "budget_delta_label": "$250,000 (Baseline)",
            "incident_rate_label": "1.0x (Baseline)",
            "cascade_severity": "Moderate",
            "description": "Starting runway: $250,000. Incident hazard rate: 1.0x. The canonical enterprise crisis simulation experience.",
        },
        {
            "id": "chaos",
            "name": "Chaos",
            "starting_budget": 180000.0,
            "hazard_multiplier": 1.4,
            "budget_delta_label": "-$70,000 (-28%)",
            "incident_rate_label": "1.4x (+40%)",
            "cascade_severity": "Severe",
            "description": "Starting runway: $180,000. Incident hazard rate: 1.4x (+40%). High cascading failure probability and strict cost limits.",
        },
    ]


@router.get("/api/session/state")
async def get_state(request: Request) -> Dict[str, Any]:
    """RETRIEVE COMPLETE SYSTEM TELEMETRY SNAPSHOT"""
    return request.app.state.engine.get_state_payload()


@router.post("/api/session/start")
async def start_simulation(
    request: Request,
    player_id: Optional[str] = Query(None, max_length=64, pattern=r"^[A-Za-z0-9_-]+$"),
    pause_at: Optional[int] = Query(None, ge=1, le=10_000_000),
) -> Dict[str, Any]:
    """RESUME SIMULATION TICK ADVANCEMENT"""
    engine = request.app.state.engine
    # browser tests replaying a recorded support game stop exactly on the next decision tick; outside
    # production only (the game itself never uses it). A start without pause_at (the page resuming the
    # clock) keeps a stop already requested by the test.
    if pause_at is not None and settings.ENVIRONMENT != "production":
        engine._support_pause_at = pause_at
    if player_id and engine.support is None and engine.player_id == DEFAULT_PLAYER_ID and engine.current_tick == 0 and not engine.is_running:
        engine.player_id = player_id
        engine._load_career_progress()
        engine._persist_snapshot()
    engine.start()
    return {"message": "Simulation started", "is_running": engine.is_running}


@router.post("/api/session/pause")
async def pause_simulation(request: Request) -> Dict[str, Any]:
    """PAUSE SIMULATION TICK ADVANCEMENT"""
    engine = request.app.state.engine
    engine.pause()
    return {"message": "Simulation paused", "is_running": engine.is_running}


@router.post("/api/session/speed")
async def set_speed(payload: SpeedRequest, request: Request) -> Dict[str, Any]:
    """UPDATE TICK SPEED FACTOR"""
    engine = request.app.state.engine
    engine.set_speed(payload.multiplier)
    return {"message": f"Speed factor set to {payload.multiplier}x", "multiplier": payload.multiplier}


@router.post("/api/session/reset")
async def reset_simulation(
    request: Request,
    # a shared default instance is safe here (unlike ruff's B008 concern about mutable-default
    # traps): every field is Optional[...]=None, nothing in this handler mutates `payload`, and
    # this lets a bare `POST /api/session/reset` with no body reset to the same defaults
    payload: SessionResetRequest = SessionResetRequest(),  # noqa: B008
) -> Dict[str, Any]:
    """RESTART THE SIMULATION FROM A CLEAN STATE, OPTIONALLY INTO A SCRIPTED SCENARIO"""
    engine = request.app.state.engine
    config = None
    difficulty = payload.difficulty
    if payload.scenario_id == "custom":
        active = engine.active_scenario
        if not active or active.scenario_id != "custom":
            raise HTTPException(status_code=409, detail="No custom scenario to replay")
        config = active.config
        difficulty = difficulty or engine.difficulty
        if config["budget_floor"] >= (config.get("starting_budget") or DIFFICULTY_PRESETS[difficulty]["starting_budget"]):
            raise HTTPException(status_code=422, detail="Budget floor must be below starting budget")
    engine.reset(scenario_id=payload.scenario_id, player_id=payload.player_id, difficulty=difficulty, custom_config=config)
    return {
        "message": "Simulation reset",
        "is_running": engine.is_running,
        "scenario_id": payload.scenario_id,
        "difficulty": engine.difficulty,
    }
