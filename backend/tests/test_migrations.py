"""integration test for the alembic migration path itself, independent of the api layer"""

from pathlib import Path

import pytest
from sqlalchemy import create_engine, inspect, text

EXPECTED_TABLES = {
    "game_sessions",
    "save_slots",
    "services",
    "incidents",
    "audit_logs",
    "mitigation_actions",
    "purchased_upgrades",
    "dilemma_events",
    "engineers",
    "infrastructure_nodes",
    "achievements",
    "unlocked_cosmetics",
    "career_records",
    "archived_audit_ledgers",
    "support_command_receipts",
    "alembic_version",
}


def _run_upgrade_head(revision="head"):
    from alembic.config import Config

    from alembic import command

    backend_root = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_root / "alembic.ini"))
    command.upgrade(alembic_cfg, revision)


@pytest.fixture()
def migrated_db_url(tmp_path, monkeypatch):
    url = f"sqlite:///{(tmp_path / 'migrations.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", url)
    _run_upgrade_head()
    return url


def test_migration_creates_every_expected_table(migrated_db_url):
    engine = create_engine(migrated_db_url)
    tables = set(inspect(engine).get_table_names())
    engine.dispose()
    assert EXPECTED_TABLES <= tables


def test_migration_is_idempotent(migrated_db_url):
    """running upgrade head twice against an up-to-date db must not raise"""
    _run_upgrade_head()  # second run, should be a no-op


def test_command_receipts_upgrade_preserves_daily_reservations(tmp_path, monkeypatch):
    url = f"sqlite:///{(tmp_path / 'pre-receipts.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", url)
    _run_upgrade_head("c3d4e5f6a7b8")
    engine = create_engine(url)
    try:
        with engine.begin() as db:
            db.execute(text("INSERT INTO support_daily_official (player_id, challenge_id, run_id) "
                            "VALUES ('qa', 'edition', 'original')"))
        _run_upgrade_head()
        with engine.begin() as db:
            assert db.scalar(text("SELECT run_id FROM support_daily_official WHERE player_id='qa'")) == "original"
            assert db.scalar(text("SELECT count(*) FROM support_command_receipts")) == 0
    finally:
        engine.dispose()


def test_new_columns_present_on_previously_existing_tables(migrated_db_url):
    """regression guard for the exact bug this migration setup fixes: columns added to
    tables that existed since before alembic was introduced must be present after a
    fresh migration run"""
    engine = create_engine(migrated_db_url)
    inspector = inspect(engine)

    achievement_cols = {c["name"] for c in inspector.get_columns("achievements")}
    assert "player_id" in achievement_cols

    cosmetic_cols = {c["name"] for c in inspector.get_columns("unlocked_cosmetics")}
    assert "player_id" in cosmetic_cols

    session_cols = {c["name"] for c in inspector.get_columns("game_sessions")}
    assert {"prestige_points", "run_id", "player_id", "runtime_json", "run_prestige", "next_dilemma_tick"} <= session_cols

    incident_cols = {c["name"] for c in inspector.get_columns("incidents")}
    assert {"triage_solved", "throttled_until_tick", "status_page_rank"} <= incident_cols

    engine.dispose()
