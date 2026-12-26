"""Support daily challenge (M12): attempts and one official reservation per owner and edition.

Additive only: the classic tables, saves and the support career stay untouched.
"""

import sqlalchemy as sa

from alembic import op

revision = "c3d4e5f6a7b8"
down_revision = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "support_daily_official",
        sa.Column("player_id", sa.String(64), primary_key=True),
        sa.Column("challenge_id", sa.String(80), primary_key=True),
        sa.Column("run_id", sa.String(36), nullable=False),
        sa.Column("created_at", sa.DateTime()),
    )
    op.create_table(
        "support_daily_attempts",
        sa.Column("run_id", sa.String(36), primary_key=True),
        sa.Column("player_id", sa.String(64), nullable=False),
        sa.Column("challenge_id", sa.String(80), nullable=False),
        sa.Column("edition_date", sa.String(10), nullable=False),
        sa.Column("mode_id", sa.String(40), nullable=False),
        sa.Column("rules_version", sa.String(20), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("base_outcome", sa.String(20)),
        sa.Column("extra_met", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("challenge_won", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("points", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("closed_in_sla", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("closed_late", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reopenings", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("final_tick", sa.Integer()),
        sa.Column("detail_json", sa.Text()),
        sa.Column("created_at", sa.DateTime()),
        sa.Column("finished_at", sa.DateTime()),
    )
    op.create_index("ix_support_daily_attempts_player", "support_daily_attempts", ["player_id", "challenge_id"])


def downgrade() -> None:
    op.drop_index("ix_support_daily_attempts_player", table_name="support_daily_attempts")
    op.drop_table("support_daily_attempts")
    op.drop_table("support_daily_official")
