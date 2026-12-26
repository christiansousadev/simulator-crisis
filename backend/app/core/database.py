from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.runtime import current_game

# sqlite connection configuration with multithread support for async ticks
connect_args = {"check_same_thread": False} if "sqlite" in settings.DATABASE_URL else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)


class GameSession(Session):
    def get_bind(self, *args, **kwargs):
        game = current_game.get()
        if game is not None:
            return game.database
        return super().get_bind(*args, **kwargs)


SessionLocal = sessionmaker(class_=GameSession, autocommit=False, autoflush=False, bind=engine)

def get_db():
    """YIELD DATABASE SESSION PER REQUEST CONTEXT"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
