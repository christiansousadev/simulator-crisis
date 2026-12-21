from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Index, Integer, Numeric, String, Text

from app.models.base import Base


class SupportRunRecord(Base):
    """Permanent result of one finished support game (statistics, records, career credit).

    Outside the restorable content of the save slots (B01): reloading an older checkpoint and
    reaching the same end again never writes a second row, because the primary key is the run id.
    """

    __tablename__ = "support_run_records"
    __table_args__ = (Index("ix_support_run_records_player_mode", "player_id", "mode_id"),)

    id = Column(String(36), primary_key=True)
    player_id = Column(String(64), nullable=False)
    mode_id = Column(String(40), nullable=False)
    variant = Column(String(20), nullable=False, default="standalone")
    difficulty = Column(String(20), nullable=False)
    rules_version = Column(String(20), nullable=False)
    seed = Column(Integer, nullable=False)
    mission_id = Column(String(60), nullable=True)
    challenge_id = Column(String(60), nullable=True)
    outcome = Column(String(20), nullable=False)
    finished_tick = Column(Integer, nullable=False)
    closed = Column(Integer, nullable=False, default=0)
    sla = Column(Numeric(7, 3), nullable=True)
    csat = Column(Numeric(7, 3), nullable=True)
    score = Column(Integer, nullable=True)
    result_json = Column(Text, nullable=False)
    decisions_json = Column(Text, nullable=True)
    recorded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
