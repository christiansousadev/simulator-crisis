"""Synthetic support cases shared by the support games (catalog of M01, reused by M02-M10).

Everything here is fictitious. The rule data (effective priority, minimum tier, correct solution,
useful question) stays on the server. The client only receives ids of the report, of revealed
answers and of the solutions offered for the category the player chose; all wording is localized
in the frontend (``frontend/src/i18n/support*``).
"""

from dataclasses import dataclass, field
from typing import Dict, Mapping, Optional, Tuple

CATEGORIES = ("printing", "access", "workstation", "sales", "erp", "network")
FIELD_CATEGORY = "field"

# question ids the desk can ask any requester (``ask_user``)
QUESTIONS = ("scope", "workaround", "other_device", "recent_change", "identity", "error_message")


@dataclass(frozen=True)
class Solution:
    solution_id: str
    category: str
    min_tier: str
    ticks: int
    # the person must be physically at the device (field visits of M03); help desk work is remote
    onsite: bool = False


SOLUTIONS: Dict[str, Solution] = {
    s.solution_id: s
    for s in (
        Solution("redirect_print_queue", "printing", "N1", 2),
        Solution("replace_toner", "printing", "N1", 2),
        Solution("access_recovery", "access", "N1", 2),
        Solution("unlock_account", "access", "N1", 1),
        Solution("end_stuck_task", "workstation", "N1", 3),
        Solution("reimage_workstation", "workstation", "N2", 6),
        Solution("recover_terminal_session", "sales", "N1", 3),
        Solution("reinstall_pos_app", "sales", "N1", 4),
        Solution("sales_continuity", "sales", "N3", 3),
        Solution("sync_erp_profile", "erp", "N2", 4),
        Solution("clear_erp_cache", "erp", "N1", 2),
        Solution("sector_contingency", "network", "N2", 4),
        Solution("activate_backup_link", "network", "N3", 3),
        # field support (M03): the fix is a visit with the right part, never a remote solution
        Solution("field_visit", "field", "N1", 0, onsite=True),
        # M06 internet provider (fictitious network): individual guidance and the area recovery
        Solution("guide_wifi", "network", "N1", 2),
        Solution("guide_power_check", "network", "N1", 2),
        Solution("fix_registration", "access", "N2", 3),
        Solution("explain_invoice", "erp", "N1", 2),
        Solution("isp_recovery", "isp", "N1", 0),
        # technical investigation (M02): shared causes are fixed by a runbook on the investigation
        Solution("investigation", "investigation", "N1", 0),
    )
}


@dataclass(frozen=True)
class CaseTemplate:
    case_id: str
    # id of the opening report (what the requester says) -- describes the symptom, not the cause
    report_id: str
    category: str
    priority: str
    min_tier: str
    solution_id: str
    useful_question: str
    clue_id: str
    sector: Optional[str] = None
    # in ``chaos`` the reach of an ambiguous case is only shown after asking the useful question
    ambiguous: bool = False
    # answer id for every other question (consistent, never contradicts the clue)
    answers: Mapping[str, str] = field(default_factory=dict)

    def answer_for(self, question_id: str) -> str:
        if question_id == self.useful_question:
            return self.clue_id
        return self.answers.get(question_id, f"generic_{question_id}")

    @property
    def solution(self) -> Solution:
        return SOLUTIONS[self.solution_id]


CASES: Dict[str, CaseTemplate] = {
    c.case_id: c
    for c in (
        CaseTemplate(
            "print_queue", "printer_stopped", "printing", "P4", "N1", "redirect_print_queue",
            "workaround", "another_printer_available",
            answers={"scope": "only_me_printing", "error_message": "job_stuck_in_queue"},
        ),
        CaseTemplate(
            "sales_terminal", "cannot_sell", "sales", "P2", "N1", "recover_terminal_session",
            "scope", "only_sales_station_locked", sector="sales", ambiguous=True,
            answers={"error_message": "session_expired_on_terminal", "workaround": "no_other_terminal"},
        ),
        CaseTemplate(
            "account_access", "forgot_password", "access", "P4", "N1", "access_recovery",
            "identity", "identity_validated",
            answers={"workaround": "can_use_colleague_computer_later", "scope": "only_me_access"},
        ),
        CaseTemplate(
            "slow_device", "computer_frozen", "workstation", "P3", "N1", "end_stuck_task",
            "other_device", "only_this_device_slow",
            answers={"scope": "only_me_device", "workaround": "no_spare_computer"},
        ),
        CaseTemplate(
            "erp_profile", "erp_denied", "erp", "P3", "N2", "sync_erp_profile",
            "recent_change", "permission_approved_not_applied",
            answers={"scope": "only_me_erp", "error_message": "erp_access_denied_screen"},
        ),
        CaseTemplate(
            "finance_network", "finance_offline", "network", "P2", "N2", "sector_contingency",
            "scope", "only_finance_isolated", sector="finance", ambiguous=True,
            answers={"workaround": "no_offline_option", "error_message": "no_network_icon"},
        ),
        CaseTemplate(
            "sales_outage", "stores_down", "sales", "P1", "N3", "sales_continuity",
            "scope", "all_stores_payments_down", sector="sales", ambiguous=True,
            answers={"workaround": "cash_only_queue", "error_message": "payment_declined_everywhere"},
        ),
        CaseTemplate(
            "company_network", "network_down", "network", "P1", "N3", "activate_backup_link",
            "scope", "no_route_all_areas", sector="operations", ambiguous=True,
            answers={"workaround": "no_offline_option", "error_message": "no_network_icon"},
        ),
        # M03 field support: the reports are deliberately ambiguous about the part needed; asking
        # what is happening ("error_message") reveals it
        CaseTemplate(
            "field_reception_printer", "reception_counter_down", "printing", "P3", "N1", "field_visit",
            "error_message", "printer_cartridge_empty", sector="reception",
            answers={"scope": "only_reception_counter", "workaround": "customers_waiting_at_counter"},
        ),
        CaseTemplate(
            "field_station_monitor", "workstation_dark", "workstation", "P3", "N1", "field_visit",
            "error_message", "monitor_no_signal_cable", answers={"scope": "only_my_desk", "other_device": "laptop_screen_ok"},
        ),
        CaseTemplate(
            "field_counter_reader", "reception_counter_down", "sales", "P3", "N1", "field_visit",
            "error_message", "reader_beeps_intermittently", sector="reception",
            answers={"scope": "only_reception_counter", "workaround": "typing_codes_by_hand"},
        ),
        CaseTemplate(
            "field_rack_link", "rack_link_unstable", "network", "P2", "N2", "field_visit",
            "error_message", "rack_port_link_flapping", sector="operations",
            answers={"scope": "service_dropping_for_everyone", "recent_change": "nothing_changed_in_rack"},
        ),
        # B05 academy, database lesson: five complaints in other words with one shared dependency, and
        # the payroll look-alike of the second round (one person's permission)
        CaseTemplate(
            "academy_erp_slow", "erp_slow", "erp", "P2", "N1", "investigation",
            "other_device", "same_on_other_station", answers={"scope": "whole_team_slow"},
        ),
        CaseTemplate(
            "academy_orders_missing", "orders_missing", "sales", "P2", "N1", "investigation",
            "scope", "colleagues_missing_orders_too", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "academy_payroll", "payroll_unavailable", "erp", "P3", "N1", "investigation",
            "other_device", "same_on_other_station", answers={"scope": "hr_team_all_affected"},
        ),
        CaseTemplate(
            "academy_reports_empty", "reports_empty", "erp", "P3", "N1", "investigation",
            "recent_change", "reports_empty_since_nine", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "academy_sales_app", "sales_app_stopped", "sales", "P2", "N1", "investigation",
            "scope", "sales_app_down_for_team", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "academy_payroll_permission", "payroll_unavailable", "erp", "P3", "N2", "sync_erp_profile",
            "other_device", "colleague_login_works", answers={"scope": "only_me_it_seems"},
        ),
        # M02 technical investigation: four shared reports and one local look-alike per wave. The
        # report text is the same; only asking whether it happens on another station tells them apart.
        CaseTemplate(
            "inv_session_shared", "session_dropped", "access", "P2", "N1", "investigation",
            "other_device", "error_follows_account", answers={"scope": "colleagues_also_logged_out"},
        ),
        CaseTemplate(
            "inv_session_local", "session_dropped", "erp", "P3", "N2", "sync_erp_profile",
            "other_device", "works_on_other_station", answers={"scope": "only_me_it_seems"},
        ),
        CaseTemplate(
            "inv_payment_shared", "payments_slow", "sales", "P2", "N1", "investigation",
            "scope", "catalog_ok_payments_slow", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "inv_payment_local", "payments_slow", "erp", "P3", "N2", "sync_erp_profile",
            "other_device", "works_on_other_station", answers={"scope": "only_me_it_seems"},
        ),
        CaseTemplate(
            "inv_search_shared", "search_hangs", "network", "P2", "N1", "investigation",
            "scope", "other_services_fine_search_hangs", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "inv_search_local", "search_hangs", "erp", "P3", "N2", "sync_erp_profile",
            "other_device", "works_on_other_station", answers={"scope": "only_me_it_seems"},
        ),
        # M06 internet provider: individual cases keep their link; area cases close through the recovery.
        # The device case (event B) says the same as an area case until someone asks what is on the device.
        CaseTemplate(
            "isp_wifi", "wifi_unstable", "network", "P3", "N1", "guide_wifi",
            "other_device", "only_my_wifi_drops", answers={"scope": "neighbours_fine", "error_message": "wifi_light_blinking"},
        ),
        CaseTemplate(
            "isp_registration", "registration_pending", "access", "P3", "N2", "fix_registration",
            "identity", "contract_signed_not_activated", answers={"scope": "only_my_contract"},
        ),
        CaseTemplate(
            "isp_billing", "invoice_doubt", "erp", "P4", "N1", "explain_invoice",
            "recent_change", "plan_changed_this_month", answers={"scope": "only_my_invoice"},
        ),
        CaseTemplate(
            "isp_area", "no_internet", "network", "P2", "N1", "isp_recovery",
            "scope", "neighbours_also_offline", answers={"error_message": "router_lights_normal_no_link"},
        ),
        CaseTemplate(
            "isp_device", "no_internet", "network", "P3", "N1", "guide_power_check",
            "error_message", "equipment_lights_off", answers={"scope": "neighbours_also_offline"},
        ),
        # M08 crisis room: one report per affected service; priority comes from the order of arrival
        # inside the incident (P1, P2, then P3), never from the template
        CaseTemplate(
            "crisis_auth", "login_failing", "access", "P3", "N1", "investigation",
            "scope", "login_fails_for_everyone_since_change", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "crisis_payment", "payments_unconfirmed", "sales", "P3", "N1", "investigation",
            "scope", "payments_pending_in_every_store", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "crisis_gateway", "portal_intermittent", "network", "P3", "N1", "investigation",
            "scope", "portal_drops_for_partners_too", answers={"other_device": "same_on_other_station"},
        ),
        CaseTemplate(
            "crisis_notify", "notices_not_arriving", "erp", "P3", "N1", "investigation",
            "scope", "notices_accepted_never_sent", answers={"other_device": "same_on_other_station"},
        ),
    )
}

# M03: parts carried on a visit (one unit per trip) and which locations each one fits
FIELD_PARTS = ("cartridge", "video_cable", "spare_reader", "network_cable")
LOCATION_PARTS = {
    "reception": ("cartridge", "spare_reader"),
    "station": ("video_cable", "network_cable"),
    "rack": ("network_cable",),
}

# sectors a requester may belong to when the case does not impose one
SECTORS = ("reception", "sales", "finance", "hr", "logistics", "marketing", "operations")
# extra requester sectors of the M08 crisis room (affected areas listed per service in the spec)
CRISIS_SECTORS = ("customer_service", "directors", "store", "cashier", "billing", "audit", "partners", "purchasing",
                  "support", "deliveries", "commercial", "management")
CHANNELS = ("phone", "chat", "email", "walk_in")

# fictitious requesters (names are not translated)
REQUESTER_NAMES: Tuple[str, ...] = (
    "Ana Ribeiro", "Bruno Costa", "Carla Mendes", "Diego Alves", "Elisa Faria", "Fabio Nunes",
    "Gabriela Rocha", "Hugo Martins", "Ines Prado", "Joao Teixeira", "Karen Lopes", "Lucas Moreira",
    "Marina Souza", "Nina Barros", "Otavio Reis", "Paula Duarte", "Rita Gomes", "Samuel Viana",
)

# fictitious support staff (stable per index so the same seat always has the same person)
AGENT_NAMES: Tuple[str, ...] = (
    "Rafa Lima", "Bia Santos", "Theo Araujo", "Lia Campos", "Caio Freitas", "Duda Moura",
    "Igor Pires", "Vera Lins",
)

# escalation reasons accepted by ``escalate_ticket``
ESCALATION_REASONS = ("needs_tier", "needs_access", "needs_specialist", "second_opinion")

# templates accepted by ``publish_update``
UPDATE_TEMPLATES = ("acknowledge", "investigating", "workaround", "eta", "resolved_check")


def solutions_for_category(category: str) -> Tuple[Solution, ...]:
    return tuple(s for s in SOLUTIONS.values() if s.category == category)
