"""Persist support command receipts and checkpoint revision markers beyond the live cache."""

import sqlalchemy as sa

from alembic import op

revision = "d4e5f6a7b8c9"
down_revision = "c3d4e5f6a7b8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "support_command_receipts",
        sa.Column("player_id", sa.String(64), primary_key=True),
        sa.Column("run_id", sa.String(36), primary_key=True),
        sa.Column("revision", sa.Integer(), primary_key=True),
        sa.Column("command_id", sa.String(36)),
        sa.Column("receipt_json", sa.Text()),
        sa.UniqueConstraint("player_id", "run_id", "command_id", name="uq_support_command_id"),
    )


def downgrade() -> None:
    op.drop_table("support_command_receipts")
