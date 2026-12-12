from sqlalchemy import Column, DateTime, Integer, String, Text

from app.models.base import Base


class SaveSlot(Base):
    __tablename__ = "save_slots"

    player_id = Column(String(64), primary_key=True)
    slot = Column(Integer, primary_key=True)
    name = Column(String(48), nullable=False)
    saved_at = Column(DateTime, nullable=False)
    payload = Column(Text, nullable=False)
