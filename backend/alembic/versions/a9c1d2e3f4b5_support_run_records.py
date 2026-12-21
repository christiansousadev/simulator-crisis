"""Support games: permanent per-run results (B01).

Additive only. Classic tables and save slots are untouched; the in-progress support game lives
in game_sessions.runtime_json["support"], which needs no column change.
"""

import sqlalchemy as sa

from alembic import op

revision = "a9c1d2e3f4b5"
down_revision = "f7a8b9c0d1e2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "support_run_records",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("player_id", sa.String(64), nullable=False),
        sa.Column("mode_id", sa.String(40), nullable=False),
        sa.Column("variant", sa.String(20), nullable=False, server_default="standalone"),
        sa.Column("difficulty", sa.String(20), nullable=False),
        sa.Column("rules_version", sa.String(20), nullable=False),
        sa.Column("seed", sa.Integer(), nullable=False),
        sa.Column("mission_id", sa.String(60)),
        sa.Column("challenge_id", sa.String(60)),
        sa.Column("outcome", sa.String(20), nullable=False),
        sa.Column("finished_tick", sa.Integer(), nullable=False),
        sa.Column("closed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("sla", sa.Numeric(7, 3)),
        sa.Column("csat", sa.Numeric(7, 3)),
        sa.Column("score", sa.Integer()),
        sa.Column("result_json", sa.Text(), nullable=False),
        sa.Column("decisions_json", sa.Text()),
        sa.Column("recorded_at", sa.DateTime()),
    )
    op.create_index("ix_support_run_records_player_mode", "support_run_records", ["player_id", "mode_id"])


def downgrade() -> None:
    op.drop_index("ix_support_run_records_player_mode", table_name="support_run_records")
    op.drop_table("support_run_records")
