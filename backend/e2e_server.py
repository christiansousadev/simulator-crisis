"""Disposable, loopback-only Playwright server. Configure storage before importing the app."""

import os
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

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
        uvicorn.run("app.main:app", host="127.0.0.1", port=int(sys.argv[1]))
