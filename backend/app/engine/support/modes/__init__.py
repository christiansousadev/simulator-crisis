"""Registry of support games. Explicit imports only: never load a module from client text."""

from typing import Dict

from app.engine.support.modes.academy import AcademyDiagnosisMode, AcademyTriageMode, AcademyVisitMode
from app.engine.support.modes.base import SupportMode
from app.engine.support.modes.crisis_room import CrisisRoomMode
from app.engine.support.modes.field_support import FieldSupportMode
from app.engine.support.modes.help_desk import HelpDeskMode
from app.engine.support.modes.isp_support import IspSupportMode
from app.engine.support.modes.it_management import ITManagementMode
from app.engine.support.modes.managed_services import ManagedServicesMode
from app.engine.support.modes.night_shift import NightShiftMode
from app.engine.support.modes.survival import SurvivalMode
from app.engine.support.modes.technical_investigation import TechnicalInvestigationMode
from app.engine.support.modes.time_attack import TimeAttackMode

MODE_REGISTRY: Dict[str, SupportMode] = {
    mode.mode_id: mode
    for mode in (
        HelpDeskMode(),
        FieldSupportMode(),
        TechnicalInvestigationMode(),
        NightShiftMode(),
        TimeAttackMode(),
        CrisisRoomMode(),
        SurvivalMode(),
        ITManagementMode(),
        ManagedServicesMode(),
        IspSupportMode(),
        AcademyTriageMode(),
        AcademyDiagnosisMode(),
        AcademyVisitMode(),
    )
}


def get_mode(mode_id: str) -> SupportMode:
    try:
        return MODE_REGISTRY[mode_id]
    except KeyError as exc:
        raise ValueError(f"Unknown support mode {mode_id!r}") from exc


def exposed_modes():
    return [mode for mode in MODE_REGISTRY.values() if mode.exposed]
