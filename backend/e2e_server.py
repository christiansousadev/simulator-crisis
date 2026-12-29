"""Disposable, loopback-only Playwright server. Configure storage before importing the app."""

import asyncio
import json
import os
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from uuid import uuid4

import uvicorn


async def prepare_operation_checkpoints():
    """Stage real saves in the disposable DB only, with no test endpoints in the app.

    Replaying 5,760 ticks over HTTP *per language* otherwise exceeds the CI budget.
    Execute every decision on the real engine and have the browser resume just
    before each scene, including the last tick of each campaign.
    """
    from app.api.v1.saves import SaveRequest, save
    from app.main import app, lifespan

    fixtures = Path(__file__).resolve().parent.parent / "frontend" / "e2e" / "fixtures"
    async with lifespan(app):
        engine = app.state.engine
        for name, stops, owner, events in (
            ("it-management-505-standard", (107, 479, 1919), "gallery-itm", False),
            ("managed-services-707-standard", (383, 479, 3839), "gallery-ms", False),
            # A separate optional training run stops just before the first client alert.
            ("managed-services-707-standard", (383,), "alert-ms", True),
        ):
            fixture = json.loads((fixtures / f"{name}.json").read_text(encoding="utf-8"))
            for lang in ("en", "pt-BR"):
                player = f"{owner}-{lang}"
                run = engine.start_support_mode(
                    mode_id=fixture["mode_id"], seed=fixture["seed"],
                    difficulty=fixture["difficulty"], player_id=player,
                    params_override={"events": True} if events else None,
                )
                actions = iter(fixture["decisions"])
                decision = next(actions, None)
                for tick in range(fixture["final_tick"]):
                    if run.finished or run.tick != tick:
                        raise RuntimeError(f"{name}: replay stopped at {run.tick}, expected {tick}")
                    if tick in stops:
                        await save(stops.index(tick) + 1, SaveRequest(player_id=player, name=f"{name} {tick}"),
                                   SimpleNamespace(app=app))
                        if events:
                            break
                    while decision and decision["tick"] == tick:
                        run.command(command_id=uuid4().hex, run_id=run.run_id, expected_revision=run.revision,
                                    action=decision["action"], payload=decision["payload"])
                        decision = next(actions, None)
                    run.advance()
                    engine.current_tick = run.tick
                if not events and (decision or not run.finished or run.data["result"]["outcome"] != fixture["outcome"]):
                    raise RuntimeError(f"{name}: unexpected outcome or unused decisions")
        engine.reset()
        engine.pause()


if __name__ == "__main__":
    with TemporaryDirectory(prefix="incidentzero-browser-", ignore_cleanup_errors=True) as directory:
        root = Path(directory)
        shutil.copytree(Path(__file__).resolve().parent.parent / "audits" / "templates", root / "audits" / "templates")
        os.environ.update(
            DATABASE_URL=f"sqlite:///{(root / 'game.db').as_posix()}",
            AUDITS_DIR=str(root / "audits"),
            LLM_API_KEY="",
            LLM_API_BASE_URL="",
        )
        if os.environ.get("E2E_OPERATION_SAVES") == "1":
            asyncio.run(prepare_operation_checkpoints())
        uvicorn.run("app.main:app", host="127.0.0.1", port=int(sys.argv[1]))
