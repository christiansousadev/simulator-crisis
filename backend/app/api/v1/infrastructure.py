from typing import Any, Dict, List

from fastapi import APIRouter

from app.engine.infrastructure import INFRASTRUCTURE_CATALOG

router = APIRouter(tags=["infrastructure"])


@router.get("/api/infrastructure/catalog")
async def get_infrastructure_catalog() -> List[Dict[str, Any]]:
    """Return metadata for modules that can still appear in older saves."""
    return INFRASTRUCTURE_CATALOG
