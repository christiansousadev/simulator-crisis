"""Single-worker, invite-only entrypoint. Local play uses app.main independently."""
import asyncio
import os
import re
import secrets
import time
from collections import deque
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import create_engine
from starlette.requests import HTTPConnection
from starlette.responses import JSONResponse

from app.api.router import api_router
from app.core.runtime import GameResources
from app.core.state_push import PushStateAfterCommandMiddleware
from app.engine.simulator import SimulationEngine
from app.invite import digest, read_accounts
from app.main import run_database_migrations

COOKIE = "__Host-iz"
SESSION_SECONDS = 8 * 3600


@dataclass
class World:
    resources: GameResources
    app: FastAPI

    @classmethod
    def open(cls, directory: Path, origin: str):
        directory.mkdir(parents=True, exist_ok=True)
        url = "sqlite:///" + (directory / "game.db").resolve().as_posix()
        run_database_migrations(url)
        resources = GameResources(directory, create_engine(url))
        child = FastAPI(openapi_url=None)
        child.add_middleware(PushStateAfterCommandMiddleware)
        child.include_router(api_router)
        child.state.origin = origin
        with resources.activate():
            child.state.engine = SimulationEngine(session_id="incidentzero-alpha")
        return cls(resources, child)

    def pause(self):
        with self.resources.activate():
            self.app.state.engine.pause()
            self.app.state.engine._persist_snapshot()


@dataclass
class Login:
    account: str
    binding: str
    expiration: asyncio.TimerHandle


class Invite(BaseModel):
    key: SecretStr = Field(max_length=64)


class Access:
    """One active login per account. Binding prevents stale tabs following a changed cookie."""

    def __init__(self, origin: str):
        self.origin = origin
        self.worlds: dict[str, World] = {}
        self.sessions: dict[str, Login] = {}
        self.failures: deque[float] = deque()

    def revoke(self, token: str):
        login = self.sessions.pop(token, None)
        if login:
            login.expiration.cancel()
            world = self.worlds[login.account]
            world.pause()
            engine = world.app.state.engine
            for socket in list(engine.active_websockets):
                engine.disconnect_client(socket)
                asyncio.create_task(socket.close(code=4001))

    async def dispatch(self, scope, receive, send):
        conn = HTTPConnection(scope)
        login = self.sessions.get(conn.cookies.get(COOKIE, ""))
        path = scope["path"]
        websocket = scope["type"] == "websocket"
        origin = conn.headers.get("origin")
        allowed = origin == self.origin or (not origin and not websocket and scope["method"] == "GET")
        prefix = f"/play/{login.binding}" if login else ""
        if not (allowed and login and path.startswith(prefix + ("/ws/" if websocket else "/api/"))):
            if websocket:
                await send({"type": "websocket.close", "code": 1008})
            else:
                await JSONResponse({"detail": "Access denied"}, status_code=401)(scope, receive, send)
            return
        world = self.worlds[login.account]
        child_path = path[len(prefix):]
        with world.resources.activate():
            await world.app({**scope, "path": child_path, "root_path": "", "raw_path": child_path.encode()},
                            receive, send)


def create_hosted():
    origin = os.environ["PUBLIC_ORIGIN"].removesuffix(":443")
    if not re.fullmatch(r"https://[a-z0-9.-]+(?::[0-9]{1,5})?", origin):
        raise ValueError("PUBLIC_ORIGIN must be an exact HTTPS origin")
    accounts = read_accounts(Path(os.getenv("ACCOUNTS_DIR", "/run/accounts")))
    root = Path(os.getenv("GAME_DATA_DIR", "/app/data"))
    access = Access(origin)

    @asynccontextmanager
    async def lifespan(app):
        try:
            for account in accounts.values():
                access.worlds[account] = World.open(root / account, origin)
            yield
        finally:
            for login in access.sessions.values():
                login.expiration.cancel()
            access.sessions.clear()
            for world in access.worlds.values():
                world.pause()
                world.resources.database.dispose()

    app = FastAPI(lifespan=lifespan, openapi_url=None)

    @app.get("/api/health")
    async def health():
        if any(w.app.state.engine.loop_failed for w in access.worlds.values()):
            raise HTTPException(503, "Simulation unavailable")
        return {"status": "ok"}

    @app.post("/auth/login")
    async def login(payload: Invite, request: Request, response: Response):
        if request.headers.get("origin") != origin:
            raise HTTPException(403)
        now = time.monotonic()
        while access.failures and access.failures[0] < now - 60:
            access.failures.popleft()
        account = accounts.get(digest(payload.key.get_secret_value()))
        if not account:
            if len(access.failures) >= 30:
                raise HTTPException(429, headers={"Retry-After": "60"})
            access.failures.append(now)
            raise HTTPException(401)
        access.revoke(request.cookies.get(COOKIE, ""))
        for token, previous in list(access.sessions.items()):
            if previous.account == account:
                access.revoke(token)
        token = secrets.token_urlsafe(32)
        timer = asyncio.get_running_loop().call_later(SESSION_SECONDS, access.revoke, token)
        access.sessions[token] = Login(account, secrets.token_hex(12), timer)
        response.set_cookie(COOKIE, token, secure=True, httponly=True, samesite="strict", max_age=SESSION_SECONDS)
        return {"ok": True}

    @app.get("/auth/session")
    async def session(request: Request):
        login = access.sessions.get(request.cookies.get(COOKIE, ""))
        if not login:
            raise HTTPException(401)
        return {"account": login.account, "binding": login.binding}

    @app.post("/auth/logout")
    async def logout(request: Request, response: Response):
        token = request.cookies.get(COOKIE, "")
        login = access.sessions.get(token)
        if request.headers.get("origin") != origin or not login or request.headers.get("x-binding") != login.binding:
            raise HTTPException(401)
        access.revoke(token)
        response.delete_cookie(COOKIE, secure=True, httponly=True, samesite="strict")
        return {"ok": True}

    app.mount("/play", access.dispatch)
    return app
