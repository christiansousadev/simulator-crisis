"""Install private resources before pytest imports any test or application module."""

import os
import shutil
import sys
import tempfile
from pathlib import Path

import pytest

if "app.core.database" in sys.modules or "app.core.config" in sys.modules:
    raise RuntimeError("Start pytest in a fresh process before importing the application.")

_sandbox = tempfile.TemporaryDirectory(prefix="incidentzero-tests-", ignore_cleanup_errors=True)
_root = Path(_sandbox.name).resolve()
_database = _root / "simulation.db"
_templates = Path(__file__).resolve().parents[2] / "audits" / "templates"
shutil.copytree(_templates, _root / "audits" / "templates")
os.environ.update(
    DATABASE_URL=f"sqlite:///{_database.as_posix()}",
    AUDITS_DIR=str(_root / "audits"),
    LLM_API_KEY="",
    LLM_API_BASE_URL="",
)

from app.core.database import engine  # noqa: E402
from app.main import run_database_migrations  # noqa: E402

if Path(engine.url.database).resolve() != _database:
    raise RuntimeError("Refusing to run tests with a non-temporary database.")
run_database_migrations()


@pytest.fixture(scope="session", autouse=True)
def isolated_application():
    yield
    engine.dispose()
    _sandbox.cleanup()
