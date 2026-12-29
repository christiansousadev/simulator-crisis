import os

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """APPLICATION ENVIRONMENT SETTINGS"""
    model_config = SettingsConfigDict(case_sensitive=True)

    PROJECT_NAME: str = "IncidentZero"
    PORT: int = int(os.getenv("PORT", 8000))
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./incidentzero.db")
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # optional ai auditor interview integration, left blank disables the feature
    LLM_API_BASE_URL: str = os.getenv("LLM_API_BASE_URL", "")
    LLM_API_KEY: str = os.getenv("LLM_API_KEY", "")
    LLM_MODEL_ID: str = os.getenv("LLM_MODEL_ID", "claude-sonnet-5")

    # fixed server-side seed of career attempts for acceptance runs (M11 uses 1111). Ignored in
    # production, where the server always draws the seed.
    SUPPORT_FIXTURE_SEED: str = os.getenv("SUPPORT_FIXTURE_SEED", "")
    # browser captures of month-long games (M05/M07) replay hundreds of shifts' ticks: a shorter
    # real-time support tick for the test server only. Ignored in production.
    SUPPORT_TICK_SECONDS_OVERRIDE: str = os.getenv("SUPPORT_TICK_SECONDS_OVERRIDE", "")
    # M12: a fixed UTC date (YYYY-MM-DD) for the daily challenge in tests. Ignored in production.
    DAILY_FIXED_DATE: str = os.getenv("DAILY_FIXED_DATE", "")


settings = Settings()
