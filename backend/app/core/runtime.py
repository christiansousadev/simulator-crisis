"""Per-account resources inherited by asyncio tasks and asyncio.to_thread workers."""
import random
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from pathlib import Path

from sqlalchemy import Engine


@dataclass
class GameResources:
    root: Path
    database: Engine
    rng: random.Random = field(default_factory=random.Random)

    @contextmanager
    def activate(self):
        token = current_game.set(self)
        try:
            yield
        finally:
            current_game.reset(token)


current_game: ContextVar[GameResources | None] = ContextVar("game", default=None)


def current_rng():
    game = current_game.get()
    return game.rng if game else random


def account_path(default: Path) -> Path:
    game = current_game.get()
    return game.root / default.name if game else default


def account_key(key: str) -> str:
    game = current_game.get()
    return f"{game.root.name}:{key}" if game else key
