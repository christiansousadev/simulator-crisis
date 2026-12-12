"""Keep ownership, timing, and per-run rewards across restarts."""

import sqlalchemy as sa

from alembic import op

revision = "f7a8b9c0d1e2"
down_revision = "e6f7a8b9c0d1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "save_slots",
        sa.Column("player_id", sa.String(64), primary_key=True),
        sa.Column("slot", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(48), nullable=False),
        sa.Column("saved_at", sa.DateTime(), nullable=False),
        sa.Column("payload", sa.Text(), nullable=False),
    )
    op.add_column("game_sessions", sa.Column("player_id", sa.String(64), nullable=False, server_default="local-player"))
    op.add_column("game_sessions", sa.Column("run_id", sa.String(36)))
    op.add_column("game_sessions", sa.Column("next_dilemma_tick", sa.Integer()))
    op.add_column("game_sessions", sa.Column("run_prestige", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("game_sessions", sa.Column("runtime_json", sa.Text()))
    op.add_column("incidents", sa.Column("throttled_until_tick", sa.Integer()))
    op.add_column("incidents", sa.Column("status_page_rank", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_table("save_slots")
    for name in ("status_page_rank", "throttled_until_tick"):
        op.drop_column("incidents", name)
    for name in ("runtime_json", "run_prestige", "next_dilemma_tick", "run_id", "player_id"):
        op.drop_column("game_sessions", name)
