from contextlib import asynccontextmanager
from pathlib import Path

from alembic.config import Config
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import OperationalError

from alembic import command
from app.api.router import api_router
from app.core.origins import EXTRA_ORIGINS, LOCAL_ORIGIN
from app.core.state_push import PushStateAfterCommandMiddleware
from app.core.version import get_app_version
from app.engine.simulator import SimulationEngine

# repo layout: backend/app/main.py -> alembic.ini lives one level up, in backend/
ALEMBIC_INI_PATH = Path(__file__).resolve().parents[1] / "alembic.ini"


def run_database_migrations(url: str | None = None):
    """APPLY EVERY PENDING ALEMBIC MIGRATION SO THE SCHEMA ALWAYS MATCHES THE CURRENT MODELS"""
    alembic_cfg = Config(str(ALEMBIC_INI_PATH))
    if url:
        alembic_cfg.attributes["database_url"] = url
    try:
        command.upgrade(alembic_cfg, "head")
    except OperationalError as exc:
        if "already exists" in str(exc.orig).lower():
            raise RuntimeError(
                "Schema conflict during migration. Back up the database and inspect Alembic history "
                "before attempting to migrate this installation."
            ) from exc
        raise RuntimeError(
            "Database migration failed. Check storage, permissions and database locks. "
            "Preserve the database and inspect the original error before retrying."
        ) from exc


@asynccontextmanager
async def lifespan(app: FastAPI):
    """MANAGE APPLICATION LIFECYCLE AND BACKGROUND TICK RUNNER"""
    run_database_migrations()
    app.state.engine = SimulationEngine(session_id="incidentzero-alpha")
    # The player explicitly resumes the clock. Loading a backend must never spend runway.
    try:
        yield
    finally:
        engine = app.state.engine
        engine.pause()
        engine._persist_snapshot()


app = FastAPI(
    title="IncidentZero — IT Support & Operations Simulator API",
    version=get_app_version(),
    description="Real-time crisis management simulation engine and audit telemetry pipeline",
    lifespan=lifespan,
)

# configure cross origin resource sharing for frontend clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=EXTRA_ORIGINS,
    allow_origin_regex=LOCAL_ORIGIN.pattern,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    # lets the browser read the rate limiter's wait time across origins (dev: 5173 -> 8000)
    expose_headers=["Retry-After"],
)

# every successful state-changing command re-broadcasts the engine state, also while paused
app.add_middleware(PushStateAfterCommandMiddleware)

app.include_router(api_router)
