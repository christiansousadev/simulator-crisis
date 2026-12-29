"""Support career (M11): one profile row per player and one receipt per original attempt.

Additive only. The classic hall of fame (career_records) and the per-engineer progression stay
untouched; a classic profile without a row simply has not opened the support career yet.
"""

import sqlalchemy as sa

from alembic import op

revision = "b2c3d4e5f6a7"
down_revision = "a9c1d2e3f4b5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "support_career_profiles",
        sa.Column("player_id", sa.String(64), primary_key=True),
        sa.Column("rank_id", sa.String(40), nullable=False),
        sa.Column("xp", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("state_json", sa.Text(), nullable=False),
        sa.Column("rules_version", sa.String(20), nullable=False),
        sa.Column("started_at", sa.DateTime()),
        sa.Column("updated_at", sa.DateTime()),
    )
    op.create_table(
        "support_career_receipts",
        sa.Column("run_id", sa.String(36), primary_key=True),
        sa.Column("player_id", sa.String(64), nullable=False),
        sa.Column("mission_id", sa.String(60), nullable=False),
        sa.Column("mode_id", sa.String(40), nullable=False),
        sa.Column("difficulty", sa.String(20), nullable=False),
        sa.Column("outcome", sa.String(20), nullable=False),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("rank_before", sa.String(40), nullable=False),
        sa.Column("rank_after", sa.String(40), nullable=False),
        sa.Column("promoted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("receipt_json", sa.Text(), nullable=False),
        sa.Column("rules_version", sa.String(20), nullable=False),
        sa.Column("acknowledged", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("recorded_at", sa.DateTime()),
    )
    op.create_index("ix_support_career_receipts_player", "support_career_receipts", ["player_id", "recorded_at"])


def downgrade() -> None:
    op.drop_index("ix_support_career_receipts_player", table_name="support_career_receipts")
    op.drop_table("support_career_receipts")
    op.drop_table("support_career_profiles")
