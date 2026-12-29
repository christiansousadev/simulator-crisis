from fastapi import (
    APIRouter,
    Depends,  # noqa: E402
)

from app.api.deps import require_classic  # noqa: E402
from app.api.v1 import (
    achievements,
    audits,
    career,
    cosmetics,
    dilemmas,
    incidents,
    infrastructure,
    mitigations,
    saves,
    scenarios,
    services,
    sessions,
    staff,
    support,
    tutorial,
    upgrades,
    ws,
)

api_router = APIRouter()
classic_only = [Depends(require_classic)]

# aggregate every domain router under the main application
api_router.include_router(sessions.router)
api_router.include_router(saves.router)
api_router.include_router(services.router, dependencies=classic_only)
api_router.include_router(incidents.router, dependencies=classic_only)
api_router.include_router(mitigations.router, dependencies=classic_only)
api_router.include_router(audits.router)
api_router.include_router(upgrades.router, dependencies=classic_only)
api_router.include_router(dilemmas.router, dependencies=classic_only)
api_router.include_router(staff.router, dependencies=classic_only)
api_router.include_router(scenarios.router)
api_router.include_router(infrastructure.router, dependencies=classic_only)
api_router.include_router(tutorial.router, dependencies=classic_only)
api_router.include_router(achievements.router)
api_router.include_router(cosmetics.router)
api_router.include_router(career.router)
api_router.include_router(support.router)
api_router.include_router(ws.router)
