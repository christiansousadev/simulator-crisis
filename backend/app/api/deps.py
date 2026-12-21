"""Shared route dependencies."""

from fastapi import HTTPException, Request


def require_classic(request: Request) -> None:
    """Classic-only mutations (incidents, runbooks, hiring, upgrades...) are blocked while a
    support game owns the session (B01), including direct calls that bypass the interface."""
    engine = request.app.state.engine
    if getattr(engine, "support", None) is not None and request.method != "GET":
        raise HTTPException(status_code=409, detail={"code": "support_mode_active", "params": {}})
