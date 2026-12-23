"""aggregate model imports so Base.metadata is aware of every table"""

from app.models.achievement import Achievement
from app.models.archived_ledger import ArchivedAuditLedger
from app.models.audit import AuditLog
from app.models.base import Base
from app.models.career import CareerRecord
from app.models.cosmetic import UnlockedCosmetic
from app.models.dilemma import DilemmaEvent
from app.models.engineer import Engineer
from app.models.incident import Incident
from app.models.infrastructure import InfrastructureNode
from app.models.mitigation import MitigationAction
from app.models.save_slot import SaveSlot
from app.models.service import Service
from app.models.session import GameSession
from app.models.support_career import SupportCareerProfile, SupportCareerReceipt
from app.models.support_daily import SupportDailyAttempt, SupportDailyOfficial  # noqa: F401
from app.models.support_record import SupportCommandReceipt, SupportRunRecord
from app.models.upgrade import PurchasedUpgrade

__all__ = [
    "Base",
    "GameSession",
    "Service",
    "SaveSlot",
    "Incident",
    "MitigationAction",
    "AuditLog",
    "ArchivedAuditLedger",
    "PurchasedUpgrade",
    "DilemmaEvent",
    "Engineer",
    "InfrastructureNode",
    "Achievement",
    "UnlockedCosmetic",
    "CareerRecord",
    "SupportRunRecord",
    "SupportCommandReceipt",
    "SupportCareerProfile",
    "SupportCareerReceipt",
]
