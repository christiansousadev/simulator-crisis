"""M12 daily challenge: one row per attempt and one official reservation per owner and edition."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Index, Integer, String, Text

from app.models.base import Base


class SupportDailyOfficial(Base):
    """The official attempt of an owner for an edition (the primary key makes it unique)."""

    __tablename__ = "support_daily_official"

    player_id = Column(String(64), primary_key=True)
    challenge_id = Column(String(80), primary_key=True)
    run_id = Column(String(36), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class SupportDailyAttempt(Base):
    __tablename__ = "support_daily_attempts"

    run_id = Column(String(36), primary_key=True)
    player_id = Column(String(64), nullable=False)
    challenge_id = Column(String(80), nullable=False)
    edition_date = Column(String(10), nullable=False)
    mode_id = Column(String(40), nullable=False)
    rules_version = Column(String(20), nullable=False)
    kind = Column(String(12), nullable=False)  # official | practice
    status = Column(String(20), nullable=False, default="running")
    base_outcome = Column(String(20))
    extra_met = Column(Boolean, nullable=False, default=False)
    challenge_won = Column(Boolean, nullable=False, default=False)
    points = Column(Integer, nullable=False, default=0)
    closed_in_sla = Column(Integer, nullable=False, default=0)
    closed_late = Column(Integer, nullable=False, default=0)
    reopenings = Column(Integer, nullable=False, default=0)
    final_tick = Column(Integer)
    detail_json = Column(Text)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    finished_at = Column(DateTime)

    __table_args__ = (Index("ix_support_daily_attempts_player", "player_id", "challenge_id"),)
