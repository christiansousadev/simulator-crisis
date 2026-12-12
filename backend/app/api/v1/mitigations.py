from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException, Request

from app.engine.formulas import MITIGATION_CATALOG
from app.schemas.mitigation import MitigationExecuteRequest

router = APIRouter(tags=["mitigations"])


@router.get("/api/mitigations/catalog")
async def get_catalog() -> List[Dict[str, Any]]:
    """RETRIEVE THE FULL SRE RUNBOOK MITIGATION CATALOG"""
    return MITIGATION_CATALOG


@router.post("/api/mitigations/execute")
async def execute_mitigation(payload: MitigationExecuteRequest, request: Request) -> Dict[str, Any]:
    """INVOKE SRE RUNBOOK ACTION ON TARGET SERVICE"""
    engine = request.app.state.engine
    target_id = next((
        inc["id"] for inc in engine.incidents if inc["service_id"] == payload.service_id
        and inc["status"] in ("active", "acknowledged")
    ), None)
    if payload.incident_id is not None and target_id != payload.incident_id:
        raise HTTPException(status_code=409, detail="This incident is no longer active on this service")
    result = engine.apply_mitigation(payload.action_id, payload.service_id)
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("error", "Mitigation failed"))
    return result
