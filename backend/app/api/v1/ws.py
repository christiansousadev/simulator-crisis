from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.origins import EXTRA_ORIGINS, LOCAL_ORIGIN

router = APIRouter(tags=["telemetry"])


@router.websocket("/ws/telemetry")
async def websocket_telemetry_endpoint(websocket: WebSocket):
    """REAL-TIME WEBSOCKET SUBSCRIPTION FOR TELEMETRY AND ALERTS"""
    origin = websocket.headers.get("origin")
    if origin and origin != getattr(websocket.app.state, "origin", None) and not LOCAL_ORIGIN.fullmatch(origin) and origin not in EXTRA_ORIGINS:
        await websocket.close(code=1008)
        return
    engine = websocket.app.state.engine
    # Subscribing to LiveOps or reconnecting must never transfer the player's career.
    try:
        await engine.connect_client(websocket)
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        engine.disconnect_client(websocket)
