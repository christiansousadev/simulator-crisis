from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Index, Integer, String, Text

from app.models.base import Base


class SupportCareerProfile(Base):
    """IT career of one profile (M11). Outside the save slots: restoring a slot, renaming the
    company or deleting a game never lowers XP or replays a badge. Hosted accounts keep their own
    database, so the account scope is the database itself and the key is the profile in use."""

    __tablename__ = "support_career_profiles"

    player_id = Column(String(64), primary_key=True)
    rank_id = Column(String(40), nullable=False)
    xp = Column(Integer, nullable=False, default=0)
    state_json = Column(Text, nullable=False)
    rules_version = Column(String(20), nullable=False)
    started_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class SupportCareerReceipt(Base):
    """One settlement per original attempt (primary key = run id). Re-reaching the same end from
    a restored slot or a second tab finds the receipt and never pays again."""

    __tablename__ = "support_career_receipts"
    __table_args__ = (Index("ix_support_career_receipts_player", "player_id", "recorded_at"),)

    run_id = Column(String(36), primary_key=True)
    player_id = Column(String(64), nullable=False)
    mission_id = Column(String(60), nullable=False)
    mode_id = Column(String(40), nullable=False)
    difficulty = Column(String(20), nullable=False)
    outcome = Column(String(20), nullable=False)
    xp_awarded = Column(Integer, nullable=False, default=0)
    rank_before = Column(String(40), nullable=False)
    rank_after = Column(String(40), nullable=False)
    promoted = Column(Boolean, nullable=False, default=False)
    receipt_json = Column(Text, nullable=False)
    rules_version = Column(String(20), nullable=False)
    acknowledged = Column(Boolean, nullable=False, default=False)
    recorded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
