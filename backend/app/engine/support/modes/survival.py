"""M10 - Survival (``survival``): a 24-hour operation, shift after shift, until the player retires.

Audit: audits/reports/implementacoes/M10/README.md

Built on the validated rules instead of copies: the M01 queue and work times, the M02 technical
cycle and the M08 crisis coordination (lead, staged updates, two healthy ticks, individual
confirmations) through :class:`CrisisRoomMode`, plus the night on-call of M04 in a compact form.
What is new here: three teams in rotation (08:00, 16:00, 00:00), growing waves, reserve tokens, the
hand-off with tasks transferred at the boundary, a shift summary that holds the clock, operational
stability with one debit per id and reason, the queue limit, voluntary retirement and the score.
Closed tickets and restored incidents are archived at each boundary after their counters are
consolidated, so a run of a hundred shifts keeps a bounded active state.
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.engine.support import correlation as corr
from app.engine.support.cases import CASES, REQUESTER_NAMES
from app.engine.support.commands import AgentId, TicketId, _Payload
from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.base import COMMON_ACTIONS
from app.engine.support.modes.crisis_room import (
    CAUSES,
    P1_DEADLINES,
    PLAN,
    RUNBOOKS,
    STAGE_ORDER,
    CrisisRoomMode,
)
from app.engine.support.modes.technical_investigation import SCENARIO, TechnicalInvestigationMode
from app.engine.support.run import SupportError

SCRIPT_VERSION = "sv-1"
SHIFT_TICKS = 96
WAVE_TICKS = (0, 22, 46, 72)
CRISIS_TICKS = (12, 60)
HANDOFF_OPEN_LOCAL = 84
COMMON_CASES = ("print_queue", "sales_terminal", "account_access", "slow_device", "erp_profile", "finance_network")
SHIFT_KINDS = ("day", "evening", "night")  # 08:00, 16:00, 00:00
RESERVE_ID = "A-14"
RESERVE_TICKS = 12
MAX_TOKENS = 3
COVERAGE_TICKS = 12
SUMMARY_LIMIT = 7
DEBIT = {"P1": 8, "P2": 4, "P3": 2, "P4": 2}
FIRST_UPDATE_DEBIT = 5
RESTORE_DEBIT = 10
SATURATION_DEBIT = 10
HANDOFF_DEBIT = 5
CLEAN_SHIFT_BONUS = 5
HANDOFF_ACTIONS = ("retest", "contact_requester", "continue_diagnosis", "confirm_resolution")
PAGE_REASONS = ("investigation", "critical_incident", "preventive_warning", "field_backup")
# the three teams: ids, tiers and who may lead; the night keeps one N1 and one N2 on site and the
# N3 on call from home (M04)
TEAMS = {
    "day": (("A-01", "N1"), ("A-02", "N1"), ("A-03", "N2"), ("A-04", "N2"), ("A-05", "N3")),
    "evening": (("A-06", "N1"), ("A-07", "N1"), ("A-08", "N2"), ("A-09", "N2"), ("A-10", "N3")),
    "night": (("A-11", "N1"), ("A-12", "N2"), ("A-13", "N3")),
}
NAMES = ("Rafa Lima", "Bia Santos", "Theo Araujo", "Lia Campos", "Caio Freitas", "Duda Moura", "Igor Pires", "Vera Lins",
         "Nora Dias", "Otto Reis", "Luan Prado", "Sara Melo", "Davi Costa", "Ivo Ramos")
ARCHIVE_KEEP_INVESTIGATIONS = 4


class ReservePayload(_Payload):
    agent_id: AgentId


class RetirePayload(_Payload):
    shift_index: int = Field(ge=1, le=100_000)


class ContinuePayload(_Payload):
    shift_index: int = Field(ge=1, le=100_000)


class PagePayload(_Payload):
    reason_id: Literal[PAGE_REASONS]  # type: ignore[valid-type]


class SurvivalHandoffEntry(_Payload):
    ticket_id: TicketId
    next_owner_id: AgentId
    next_action_id: Literal[HANDOFF_ACTIONS]  # type: ignore[valid-type]
    follow_up_tick: int = Field(ge=0, le=10_000_000)


class SurvivalHandoffPayload(_Payload):
    entries: List[SurvivalHandoffEntry] = Field(min_length=1, max_length=60)


def shift_kind(index: int) -> str:
    return SHIFT_KINDS[(index - 1) % 3]


class SurvivalMode(CrisisRoomMode):
    mode_id = "survival"
    group = "crisis"
    rules_version = "1.0.0"
    reference_seed = 1010
    exposed = True
    duration_ticks = SHIFT_TICKS
    capabilities = ("triage", "contact", "assignment", "escalation", "breaks", "evidence", "correlation", "hypothesis",
                    "runbooks", "leads", "status_updates", "reserve", "handoff", "stability", "endless")
    allowed_actions = COMMON_ACTIONS | {"collect_evidence", "link_incident", "unlink_incident", "submit_hypothesis",
                                        "apply_runbook", "crisis_assign_lead", "survival_call_reserve", "survival_retire",
                                        "survival_continue", "page_specialist", "handoff_shift"}
    DIFFICULTY_TABLE = {
        "intern": {"initial_wave": 2, "wave_cap": 4, "second_crisis_shift": 5, "tokens": 3, "queue_limit": 24,
                   "first_update_ticks": 3, "restore_ticks": 24, "context_lines": 2, "night_energy": 60, "n3_wait": 1,
                   "pages": 4, "end_tick": SHIFT_TICKS * 100_000, "hints": True},
        "standard": {"initial_wave": 3, "wave_cap": 5, "second_crisis_shift": 3, "tokens": 2, "queue_limit": 20,
                     "first_update_ticks": 3, "restore_ticks": 24, "context_lines": 5, "night_energy": 40, "n3_wait": 2,
                     "pages": 3, "end_tick": SHIFT_TICKS * 100_000, "hints": False},
        "chaos": {"initial_wave": 4, "wave_cap": 6, "second_crisis_shift": 2, "tokens": 1, "queue_limit": 16,
                  "first_update_ticks": 3, "restore_ticks": 24, "context_lines": 9, "night_energy": 25, "n3_wait": 3,
                  "pages": 2, "end_tick": SHIFT_TICKS * 100_000, "hints": False, "hide_ambiguous_impact": True},
    }

    def catalog_entry(self) -> Dict[str, Any]:
        entry = super().catalog_entry()
        entry["duration_ticks"] = SHIFT_TICKS
        entry["real_seconds_1x"] = SHIFT_TICKS * 6
        return entry

    def public_difficulty(self, difficulty: str) -> Dict[str, Any]:
        return {k: v for k, v in super().public_difficulty(difficulty).items() if k != "end_tick"}

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        seat = 0
        for kind, team in TEAMS.items():
            for agent_id, tier in team:
                run.data["agents"].append({
                    "agent_id": agent_id, "name": NAMES[int(agent_id[2:]) - 1], "tier": tier, "role": "agent",
                    "specialties": [], "work_mode": "onsite", "shift_state": "off", "energy": 100, "ticket_id": None,
                    "worked_ticks": 0, "seat": seat % 5, "team": kind, "lead_enabled": tier == "N2",
                })
                seat += 1
        run.data["agents"].append({
            "agent_id": RESERVE_ID, "name": NAMES[13], "tier": "N2", "role": "reserve", "specialties": [],
            "work_mode": "onsite", "shift_state": "reserve", "energy": 100, "ticket_id": None, "worked_ticks": 0,
            "seat": 5, "team": "reserve", "lead_enabled": False,
        })
        run.mode_state.update({
            "script_version": SCRIPT_VERSION, "waves": [], "observations": {}, "obs_by_source": {}, "obs_seq": 0,
            "investigations": [], "inv_seq": 0, "wrong_actions": [], "relapsing": [], "losses": [],
            "confidence": 0, "end_reason": None, "score": None,
            "shift": 0, "phase": "summary", "origin": 0, "stability": 100, "tokens": params["tokens"],
            "reserve": {"status": "available", "arrival_tick": None, "accept_until": None},
            "service_cursor": 0, "debits": [], "debited": [], "summaries": [], "suspended": [],
            "handoff": {"open": False, "entries": {}, "versions": 0, "saved_tick": None},
            "specialist": None, "counters": {"closed": 0, "closed_in_sla": 0, "reopenings": 0, "crises": 0,
                                             "crises_on_time": 0, "archived_tickets": 0, "archived_incidents": 0,
                                             "decisions_archived": 0, "shifts_complete": 0},
            "shift_sla_delays": 0, "retired": False, "collapse": None, "stability_log": [],
        })
        self._open_shift(run, 1)

    def validate_state(self, run) -> None:
        TechnicalInvestigationMode.validate_state(self, run)
        state = run.mode_state
        if state.get("script_version") != SCRIPT_VERSION or state.get("phase") not in ("active", "summary"):
            raise ValueError("survival state")

    # ------------------------------------------------------------ shifts
    def team(self, run, kind: Optional[str] = None) -> List[Dict[str, Any]]:
        kind = kind or shift_kind(run.mode_state["shift"])
        return [a for a in run.data["agents"] if a.get("team") == kind]

    def _open_shift(self, run, index: int) -> None:
        """Generate only this shift: four waves, the crisis entries and the team on duty."""
        params = run.params
        state = run.mode_state
        origin = SHIFT_TICKS * (index - 1)
        state.update(shift=index, phase="active", origin=origin, shift_sla_delays=0,
                     handoff={"open": False, "entries": {}, "versions": 0, "saved_tick": None})
        size = min(params["wave_cap"], params["initial_wave"] + (index - 1) // 2)
        for local in WAVE_TICKS:
            cases = list(COMMON_CASES)
            run.rng.shuffle(cases)
            for case_id in cases[:size]:
                run.add_arrival(origin + local, case_id, tags=[f"shift:{index}"])
        crises = [CRISIS_TICKS[0]] + ([CRISIS_TICKS[1]] if index >= params["second_crisis_shift"] else [])
        kind = shift_kind(index)
        for local in crises:
            run.schedule(origin + local, "crisis_entry", shift=index)
            if kind == "night":
                run.schedule(origin + local - 4, "crisis_warning", shift=index, entry=origin + local)
        for agent in self.team(run, kind):
            agent["shift_state"] = "on_shift"
            agent["energy"] = params["night_energy"] if kind == "night" else 100
        state["specialist"] = None
        if kind == "night":
            n3 = next(a for a in self.team(run, "night") if a["tier"] == "N3")
            n3.update(shift_state="on_call", work_mode="remote", energy=80)
            state["specialist"] = {"agent_id": n3["agent_id"], "status": "on_call", "wait": params["n3_wait"],
                                   "pages_left": params["pages"], "arrival_tick": None, "coverage_end": None, "pages": []}
        run.emit("shift_started", shift=index, shift_kind=kind, wave_size=size, crises=len(crises))

    def holds(self, run) -> bool:
        return run.mode_state["phase"] == "summary"

    def local_tick(self, run) -> int:
        return run.tick - run.mode_state["origin"]

    def shift_index(self, run) -> int:
        return max(1, run.mode_state["shift"])

    def shift_tick(self, run) -> int:
        return self.local_tick(run)

    def shift_length(self, run) -> int:
        return SHIFT_TICKS

    # ------------------------------------------------------------ stability
    def _debit(self, run, key: str, points: int, reason: str, **data: Any) -> None:
        state = run.mode_state
        if key in state["debited"]:
            return
        state["debited"].append(key)
        state["stability"] = max(0, state["stability"] - points)
        entry = {"tick": run.tick, "key": key, "reason": reason, "points": -points, **data}
        state["debits"].append(entry)
        del state["debits"][:-40]
        run.emit("stability_changed", reason=reason, points=-points, stability=state["stability"], **data)

    def _lose(self, run, inv, points: int, kind: str) -> None:
        # M08 losses become stability debits with the survival values (confidence is off here)
        value = FIRST_UPDATE_DEBIT if kind == "first_update" else RESTORE_DEBIT
        inv["penalties"].append({"tick": run.tick, "incident_id": inv["incident_id"], "kind": kind, "points": value})
        self._debit(run, f"{inv['incident_id']}:{kind}", value, kind, incident_id=inv["incident_id"])

    def _sla_debits(self, run) -> None:
        for ticket in run.data["tickets"]:
            if ticket["response_violated"] or ticket["resolution_violated"]:
                key = f"{ticket['ticket_id']}:sla"
                if key not in run.mode_state["debited"]:
                    run.mode_state["shift_sla_delays"] += 1
                    self._debit(run, key, DEBIT[ticket["priority_effective"]], "sla", ticket_id=ticket["ticket_id"])

    # ------------------------------------------------------------ crises
    def on_scheduled(self, run, item) -> None:
        kind = item["kind"]
        if kind == "crisis_entry":
            self._crisis_entry(run)
        elif kind == "crisis_warning":
            run.emit("crisis_warning", entry=item["entry"])
        elif kind == "reserve_arrival":
            reserve = run.agent(RESERVE_ID)
            reserve["shift_state"] = "on_shift"
            state = run.mode_state["reserve"]
            state.update(status="active", accept_until=run.tick + RESERVE_TICKS - 1)
            run.emit("reserve_arrived", agent_id=RESERVE_ID, until=state["accept_until"])
        elif kind == "n3_arrival":
            spec = run.mode_state["specialist"]
            if spec is None:
                return
            agent = run.agent(spec["agent_id"])
            agent["shift_state"] = "on_shift"
            spec.update(status="covering", coverage_end=run.tick + COVERAGE_TICKS)
            run.emit("specialist_online", agent_id=agent["agent_id"], until=spec["coverage_end"])

    def _crisis_entry(self, run) -> None:
        state = run.mode_state
        active = {i["service"] for i in corr.investigations(run) if i["status"] != "recovered"}
        for step in range(len(PLAN)):
            row = PLAN[(state["service_cursor"] + step) % len(PLAN)]
            if row["service"] not in active:
                state["service_cursor"] = (state["service_cursor"] + step + 1) % len(PLAN)
                break
        else:
            self._debit(run, f"saturation:{run.tick}", SATURATION_DEBIT, "saturation")
            run.emit("crisis_saturated", tick=run.tick)
            return
        index = len(state["waves"]) + state["counters"]["archived_incidents"]
        state["waves"].append({"index": index, "tick": run.tick, "scenario": row["scenario"], "incident_id": None,
                               "service": row["service"]})
        for order in range(3):
            priority = ("P1", "P2", "P3")[order]
            extra: Dict[str, Any] = {"priority": priority, "tags": [f"wave:{index}", f"svc:{row['service']}",
                                                                     f"shift:{state['shift']}"],
                                     "requester": {"name": run.rng.choice(REQUESTER_NAMES), "sector": row["sectors"][order]}}
            if priority == "P1":
                extra["deadlines"] = P1_DEADLINES
            run.add_arrival(run.tick + max(0, order - 1), row["case"], **extra)

    def _wave(self, run, index: int) -> Dict[str, Any]:
        return next(w for w in run.mode_state["waves"] if w["index"] == index)

    def is_crisis(self, ticket) -> bool:
        return any(t.startswith("wave:") for t in ticket.get("tags", []))

    def on_ticket_opened(self, run, ticket) -> None:
        if not self.is_crisis(ticket):
            return
        wave = self._wave(run, self.wave_of(ticket))
        if wave["incident_id"] is None:
            spec = SCENARIO[wave["scenario"]]
            inv = corr.open_investigation(run, cause_id=spec["cause"], wave=wave["index"], service=spec["service"],
                                          origin="survival")
            row = next(r for r in PLAN if r["service"] == spec["service"])
            inv.update({
                "signal": row["signal"], "lead": None, "ack_tick": None, "stages": {},
                "first_update_due": run.tick + run.params["first_update_ticks"],
                "restore_due": run.tick + run.params["restore_ticks"], "healthy": 0, "mitigation_tick": None,
                "fixed_tick": None, "relapse_pending": False, "relapses": 0, "penalties": [], "lead_history": [],
            })
            wave["incident_id"] = inv["incident_id"]
            run.mode_state["counters"]["crises"] += 1

    def _record_observation(self, run, task) -> None:
        wave = self._wave(run, task["wave"])
        spec = SCENARIO[wave["scenario"]]
        run.mode_state["obs_seq"] += 1
        obs_id = f"OBS-{run.mode_state['obs_seq']:03d}"
        from app.engine.support.modes.technical_investigation import CONTEXT_LINES

        lines = run.rng.sample(CONTEXT_LINES, min(run.params["context_lines"], len(CONTEXT_LINES)))
        obs = {"obs_id": obs_id, "source": task["source_id"], "wave": task["wave"], "service": spec["service"],
               "signal": spec["signals"][task["source_id"]], "lines": lines, "tick": run.tick}
        run.mode_state["observations"][obs_id] = obs
        run.mode_state["obs_by_source"][f"{task['wave']}:{task['source_id']}"] = obs_id
        inv = corr.investigation(run, wave["incident_id"])
        inv["evidence"].append(obs_id)
        inv["lead_agent_id"] = task["agent_id"]
        ticket = run.ticket(task["ticket_id"])
        run.log(ticket, run.tick, "evidence", observation=obs_id, source=task["source_id"])
        run.emit("evidence_collected", ticket_id=ticket["ticket_id"], observation=obs_id, source=task["source_id"])

    def _finish_runbook(self, run, task) -> None:
        inv = corr.investigation(run, task["incident_id"])
        inv["runbook_task_id"] = None
        spec = SCENARIO[self._wave(run, inv["wave"])["scenario"]]
        ok = task["runbook_id"] == spec["runbook"]
        inv["runbook_attempts"].append({"runbook_id": task["runbook_id"], "tick": run.tick, "ok": ok})
        if not ok:
            run.mode_state["wrong_actions"].append({"tick": run.tick, "kind": "runbook", "incident": inv["incident_id"],
                                                    "ticks": 3})
            run.emit("runbook_failed", incident=inv["incident_id"], signal=spec["persist"])
            return
        inv.update(status="stabilizing", fixed_tick=run.tick, healthy=0)
        run.emit("service_stabilizing", incident=inv["incident_id"], service=spec["service"], agent_id=task["agent_id"])

    def _restore(self, run, inv) -> None:
        super()._restore(run, inv)
        if inv["recovered_tick"] <= inv["restore_due"]:
            run.mode_state["counters"]["crises_on_time"] += 1

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        handlers = {"survival_call_reserve": self._call_reserve, "survival_retire": self._retire,
                    "survival_continue": self._continue, "page_specialist": self._page, "handoff_shift": self._handoff}
        if action in handlers:
            return handlers[action]
        return super().command_handler(action)

    def payload_models(self) -> Dict[str, Any]:
        return {**super().payload_models(), "survival_call_reserve": ReservePayload, "survival_retire": RetirePayload,
                "survival_continue": ContinuePayload, "page_specialist": PagePayload, "handoff_shift": SurvivalHandoffPayload}

    # between shifts only the summary decisions are accepted (the clock is held)
    SUMMARY_ACTIONS = frozenset({"survival_continue", "survival_retire", "abandon_run"})

    def guard_command(self, run, action: str) -> None:
        if run.mode_state["phase"] == "summary" and action not in self.SUMMARY_ACTIONS:
            raise SupportError("shift_summary_open", shift=run.mode_state["shift"])

    def _require_active(self, run) -> None:
        if run.mode_state["phase"] != "active":
            raise SupportError("shift_summary_open", shift=run.mode_state["shift"])

    def _call_reserve(self, run, payload) -> None:
        self._require_active(run)
        state = run.mode_state
        if payload["agent_id"] != RESERVE_ID:
            raise SupportError("not_the_reserve", agent_id=payload["agent_id"])
        if state["reserve"]["status"] != "available":
            raise SupportError("reserve_busy", status=state["reserve"]["status"])
        if state["tokens"] < 1:
            raise SupportError("no_tokens")
        state["tokens"] -= 1
        arrival = run.tick + 1
        state["reserve"] = {"status": "en_route", "arrival_tick": arrival, "accept_until": None}
        run.agent(RESERVE_ID)["shift_state"] = "en_route"
        run.schedule(arrival, "reserve_arrival")
        run.emit("reserve_called", agent_id=RESERVE_ID, arrival=arrival, tokens=state["tokens"])

    def retire_blockers(self, run) -> List[str]:
        state = run.mode_state
        blockers = []
        if state["phase"] != "summary" or state["counters"]["shifts_complete"] < 1:
            blockers.append("no_summary")
        if state["stability"] <= 0:
            blockers.append("stability")
        if any(t["priority_effective"] == "P1" and t["status"] != "closed" for t in run.data["tickets"]):
            blockers.append("open_p1")
        if any(i["status"] != "recovered" for i in corr.investigations(run)):
            blockers.append("active_crisis")
        return blockers

    def _retire(self, run, payload) -> None:
        state = run.mode_state
        if payload["shift_index"] != state["counters"]["shifts_complete"] or state["phase"] != "summary":
            raise SupportError("not_at_summary", shift=state["counters"]["shifts_complete"])
        blockers = self.retire_blockers(run)
        if blockers:
            raise SupportError("retire_blocked", reasons=blockers)
        state["retired"] = True
        run.finish()

    def _continue(self, run, payload) -> None:
        state = run.mode_state
        if state["phase"] != "summary":
            raise SupportError("shift_in_progress", shift=state["shift"])
        if payload["shift_index"] != state["shift"] + 1:
            raise SupportError("wrong_shift", expected=state["shift"] + 1)
        self._open_shift(run, state["shift"] + 1)
        # the boundary tick was already processed: the 0-tick wave of the new shift arrives now
        run._emit_arrivals(run.tick)

    # --- night on-call (M04, compact)
    def _page(self, run, payload) -> None:
        self._require_active(run)
        spec = run.mode_state["specialist"]
        if spec is None:
            raise SupportError("not_night_shift")
        if spec["status"] != "on_call":
            raise SupportError("specialist_already_paged", status=spec["status"], arrival=spec["arrival_tick"],
                               coverage_end=spec["coverage_end"])
        if spec["pages_left"] < 1:
            raise SupportError("no_pages_left")
        arrival = run.tick + spec["wait"]
        spec.update(status="paged", pages_left=spec["pages_left"] - 1, arrival_tick=arrival, coverage_end=None)
        spec["pages"].append({"tick": run.tick, "reason_id": payload["reason_id"], "arrival_tick": arrival})
        run.schedule(arrival, "n3_arrival")
        run.emit("specialist_paged", agent_id=spec["agent_id"], reason=payload["reason_id"], arrival=arrival)

    # --- hand-off (M04 rules over the next team)
    def next_team(self, run) -> List[Dict[str, Any]]:
        return self.team(run, shift_kind(run.mode_state["shift"] + 1))

    @staticmethod
    def required_owner_tier(ticket) -> str:
        if ticket["priority_declared"] == "P1":
            return "N3"
        return ticket["min_tier"]

    def follow_window(self, run) -> List[int]:
        start = SHIFT_TICKS * run.mode_state["shift"]
        return [start, start + 12]

    def _handoff(self, run, payload) -> None:
        self._require_active(run)
        state = run.mode_state
        if not state["handoff"]["open"]:
            raise SupportError("handoff_not_open", opens=state["origin"] + HANDOFF_OPEN_LOCAL)
        owners = {a["agent_id"]: a for a in self.next_team(run)}
        low, high = self.follow_window(run)
        seen = set()
        for entry in payload["entries"]:
            tid = entry["ticket_id"]
            if tid in seen:
                raise SupportError("duplicate_entry", status=422, ticket_id=tid)
            seen.add(tid)
            ticket = run.ticket(tid)
            if ticket["status"] == "closed":
                raise SupportError("ticket_closed", ticket_id=tid)
            owner = owners.get(entry["next_owner_id"])
            if owner is None:
                raise SupportError("unknown_owner", status=422, owner_id=entry["next_owner_id"])
            required = self.required_owner_tier(ticket)
            if TIER_RANK[owner["tier"]] < TIER_RANK[required]:
                raise SupportError("owner_tier_too_low", ticket_id=tid, required=required)
            resolved = ticket["status"] == "resolved"
            if resolved != (entry["next_action_id"] in ("confirm_resolution", "retest")) and entry["next_action_id"] != "retest":
                raise SupportError("handoff_action_incompatible", ticket_id=tid, action=entry["next_action_id"])
            if not low <= entry["follow_up_tick"] <= high:
                raise SupportError("follow_up_out_of_window", ticket_id=tid, low=low, high=high)
            due = ticket["resolution_due_tick"]
            if low <= due <= high and entry["follow_up_tick"] > due:
                raise SupportError("follow_up_after_deadline", ticket_id=tid, due=due)
        handoff = state["handoff"]
        for entry in payload["entries"]:
            handoff["entries"][entry["ticket_id"]] = {**entry, "stamp": self._stamp(run.ticket(entry["ticket_id"]))}
        handoff["versions"] += 1
        handoff["saved_tick"] = run.tick
        run.emit("handoff_saved", version=handoff["versions"], entries=len(payload["entries"]))

    @staticmethod
    def _stamp(ticket) -> str:
        return f"{ticket['refusals']}:{ticket['last_agent_id'] or '-'}"

    def handoff_status(self, run) -> Dict[str, Any]:
        entries = run.mode_state["handoff"]["entries"]
        required = [t["ticket_id"] for t in run.data["tickets"] if t["status"] != "closed"]
        missing = [tid for tid in required if tid not in entries]
        stale = [tid for tid in required if tid in entries and entries[tid]["stamp"] != self._stamp(run.ticket(tid))]
        return {"required": required, "missing": missing, "stale": stale, "complete": not missing and not stale}

    # ------------------------------------------------------------ rules hooks
    def validate_assignment(self, run, ticket, agent) -> None:
        super().validate_assignment(run, ticket, agent)
        spec = run.mode_state["specialist"]
        if spec and agent["agent_id"] == spec["agent_id"] and (spec["coverage_end"] is None or run.tick >= spec["coverage_end"]):
            raise SupportError("coverage_ended", agent_id=agent["agent_id"])

    def validate_solution(self, run, ticket, agent, solution) -> None:
        if self.is_crisis(ticket):
            raise SupportError("crisis_needs_recovery", ticket_id=ticket["ticket_id"])
        self.validate_assignment(run, ticket, agent)

    def agent_unavailable_reason(self, run, agent) -> Optional[str]:
        reserve = run.mode_state["reserve"]
        if agent["agent_id"] == RESERVE_ID and reserve["status"] == "active" and run.tick > reserve["accept_until"]:
            return "reserve_ended"
        spec = run.mode_state["specialist"]
        if spec and agent["agent_id"] == spec["agent_id"] and spec["coverage_end"] is not None and run.tick >= spec["coverage_end"]:
            return "coverage_ended"
        return None

    def validate_break(self, run, agent) -> None:
        if agent.get("work_mode") == "remote":
            raise SupportError("remote_no_break", agent_id=agent["agent_id"])
        super().validate_break(run, agent)

    def confirmation_accepted(self, run, ticket, item) -> bool:
        if self.is_crisis(ticket):
            return super().confirmation_accepted(run, ticket, item)
        if item.get("solution_id") == "investigation":
            return False
        return item.get("solution_id") == CASES[ticket["case_id"]].solution_id

    def on_ticket_refused(self, run, ticket) -> None:
        ticket["resolved_by"] = None
        if ticket.get("incident_id"):
            corr.unlink(run, ticket, reason="refused")

    def _collect(self, run, payload) -> None:
        if not self.is_crisis(run.ticket(payload["ticket_id"])):
            raise SupportError("not_in_investigation", ticket_id=payload["ticket_id"])
        super()._collect(run, payload)

    # ------------------------------------------------------------ clock
    def on_tick(self, run) -> None:
        state = run.mode_state
        run._refresh_violations()
        self._sla_debits(run)
        super().on_tick(run)  # M08 first update / late restore / stability checks
        tick = run.tick
        local = self.local_tick(run)
        # reserve: last assignment window, then leave after the work in progress
        reserve = state["reserve"]
        if reserve["status"] == "active" and tick > reserve["accept_until"]:
            agent = run.agent(RESERVE_ID)
            if run.agent_task(RESERVE_ID) is None:
                if agent.get("ticket_id"):
                    held = run.ticket(agent["ticket_id"])
                    run.release_agent(held)
                    if held["status"] in ("assigned", "in_progress"):
                        held["status"] = "triaged"
                    run.log(held, tick, "returned_to_queue", agent_id=RESERVE_ID)
                agent["shift_state"] = "reserve"
                state["reserve"] = {"status": "available", "arrival_tick": None, "accept_until": None}
                run.emit("reserve_left", agent_id=RESERVE_ID)
        # night specialist coverage
        spec = state["specialist"]
        if spec and spec["status"] == "covering" and tick >= spec["coverage_end"]:
            agent = run.agent(spec["agent_id"])
            if run.agent_task(agent["agent_id"]) is None:
                if agent.get("ticket_id"):
                    held = run.ticket(agent["ticket_id"])
                    run.release_agent(held)
                    if held["status"] in ("assigned", "in_progress"):
                        held["status"] = "triaged"
                agent["shift_state"] = "on_call"
                spec.update(status="on_call", arrival_tick=None, coverage_end=None)
                run.emit("specialist_offline", agent_id=agent["agent_id"])
        self._resume_suspended(run)
        if local == HANDOFF_OPEN_LOCAL and not state["handoff"]["open"]:
            state["handoff"]["open"] = True
            run.emit("handoff_opened", shift=state["shift"])
        if local >= SHIFT_TICKS:
            self._close_shift(run)

    def _close_shift(self, run) -> None:
        """The boundary: debits first, then the change of team, then the summary (once)."""
        state = run.mode_state
        index = state["shift"]
        status = self.handoff_status(run)
        if status["required"] and not status["complete"]:
            self._debit(run, f"handoff:{index}", HANDOFF_DEBIT, "handoff", shift=index,
                        missing=status["missing"] + status["stale"])
        if state["stability"] <= 0:
            return  # collapse: should_end settles the defeat without counting this shift
        open_p1 = [t["ticket_id"] for t in run.data["tickets"] if t["priority_effective"] == "P1" and t["status"] != "closed"]
        bonus = 0
        if state["shift_sla_delays"] == 0 and not open_p1:
            bonus = CLEAN_SHIFT_BONUS
            state["stability"] = min(100, state["stability"] + bonus)
        refill = 0
        if state["shift_sla_delays"] == 0 and state["tokens"] < MAX_TOKENS:
            state["tokens"] += 1
            refill = 1
        self._change_team(run)
        state["counters"]["shifts_complete"] = index
        summary = {"shift": index, "kind": shift_kind(index), "tick": run.tick, "stability": state["stability"],
                   "bonus": bonus, "token_refill": refill, "tokens": state["tokens"], "sla_delays": state["shift_sla_delays"],
                   "open": [t["ticket_id"] for t in run.data["tickets"] if t["status"] != "closed"], "open_p1": open_p1,
                   "handoff_complete": status["complete"], "next_wave_tick": run.tick,
                   "next_kind": shift_kind(index + 1)}
        state["summaries"].append(summary)
        del state["summaries"][:-SUMMARY_LIMIT]
        state["stability_log"].append({"shift": index, "stability": state["stability"]})
        del state["stability_log"][:-200]
        self._archive(run)
        state["phase"] = "summary"
        run.emit("shift_summary", shift=index, stability=state["stability"], bonus=bonus)

    def _change_team(self, run) -> None:
        """Outgoing people hand their work to compatible colleagues of the next team for the remaining
        time; without one the task waits (its SLA keeps running) until someone qualified is free."""
        state = run.mode_state
        outgoing = self.team(run)
        incoming = self.next_team(run)
        incoming_kind = shift_kind(state["shift"] + 1)
        for agent in incoming:
            agent["shift_state"] = "on_shift"
            agent["work_mode"] = "onsite"
        if incoming_kind == "night":
            n3 = next(a for a in incoming if a["tier"] == "N3")
            n3.update(shift_state="on_call", work_mode="remote")

        def substitute(tier: str, lead: bool = False):
            for cand in sorted(incoming, key=lambda a: (TIER_RANK[a["tier"]], a["agent_id"])):
                if cand["shift_state"] != "on_shift" or cand.get("ticket_id") or run.agent_task(cand["agent_id"]):
                    continue
                if TIER_RANK[cand["tier"]] >= TIER_RANK[tier] and (not lead or cand.get("lead_enabled")):
                    return cand
            return None

        for agent in outgoing:
            task = run.agent_task(agent["agent_id"])
            if task is not None and task["kind"] == "break":
                run.data["tasks"].remove(task)
                task = None
            held = run.ticket(agent["ticket_id"]) if agent.get("ticket_id") else None
            need = "N3" if task and task["kind"] == "runbook" else agent["tier"] if task else "N1"
            if held:
                need = max(need, held["min_tier"], key=lambda t: TIER_RANK[t])
            sub = substitute(need) if (task or held) else None
            if sub is not None:
                if task:
                    task["agent_id"] = sub["agent_id"]
                if held:
                    held["agent_id"] = sub["agent_id"]
                    held["last_agent_id"] = sub["agent_id"]
                    sub["ticket_id"] = held["ticket_id"]
                    agent["ticket_id"] = None
                    run.log(held, run.tick, "handed_over", agent_id=sub["agent_id"], previous=agent["agent_id"])
                run.emit("work_handed_over", agent_id=sub["agent_id"], previous=agent["agent_id"],
                         ticket_id=held["ticket_id"] if held else None)
            else:
                if task:
                    run.data["tasks"].remove(task)
                    remaining = max(1, task["end_tick"] - run.tick)
                    state["suspended"].append({**task, "remaining": remaining, "need": need})
                    # Keep the intervention IDs reserved until the replacement
                    # takes over. Clearing them lets a second solution/runbook
                    # start while the original one still has time remaining.
                    if held and task.get("ticket_id") == held["ticket_id"]:
                        run.release_agent(held)
                    run.emit("task_suspended", task_id=task["task_id"], ticket_id=task.get("ticket_id"))
                if held and not task:
                    run.release_agent(held)
                    if held["status"] in ("assigned", "in_progress"):
                        held["status"] = "triaged"
                    run.log(held, run.tick, "returned_to_queue", agent_id=agent["agent_id"])
            agent["shift_state"] = "off"
            agent["work_mode"] = "onsite"
        # leads of active incidents move to a free lead of the next team (acknowledgement kept)
        for inv in corr.investigations(run):
            if inv["status"] == "recovered" or not inv.get("lead"):
                continue
            if any(a["agent_id"] == inv["lead"] for a in incoming):
                continue
            new = next((a for a in incoming if a.get("lead_enabled") and a["shift_state"] == "on_shift"
                        and self.lead_of(run, a["agent_id"]) is None), None)
            inv["lead_history"].append({"tick": run.tick, "agent_id": new["agent_id"] if new else None, "previous": inv["lead"]})
            inv["lead"] = new["agent_id"] if new else None

    def _resume_suspended(self, run) -> None:
        state = run.mode_state
        for item in list(state["suspended"]):
            free = [a for a in run.data["agents"] if a["shift_state"] == "on_shift" and TIER_RANK[a["tier"]] >= TIER_RANK[item["need"]]
                    and run.agent_task(a["agent_id"]) is None and run.agent_busy_reason(a) in (None, "assigned")
                    and (not a.get("ticket_id") or a["ticket_id"] == item.get("ticket_id"))]
            if not free:
                continue
            agent = free[0]
            task = run.start_task(agent, item["kind"], item["remaining"],
                                  **{k: v for k, v in item.items() if k not in ("task_id", "kind", "agent_id", "start_tick",
                                                                               "end_tick", "remaining", "need")})
            if item.get("ticket_id"):
                ticket = run.ticket(item["ticket_id"])
                if item["kind"] == "solution":
                    ticket["solution_task_id"] = task["task_id"]
                if ticket.get("agent_id") != agent["agent_id"]:
                    if ticket.get("agent_id"):
                        prev = run.agent(ticket["agent_id"])
                        if prev.get("ticket_id") == ticket["ticket_id"]:
                            prev["ticket_id"] = None
                    ticket["agent_id"] = agent["agent_id"]
                    ticket["last_agent_id"] = agent["agent_id"]
                    agent["ticket_id"] = ticket["ticket_id"]
            if item.get("incident_id") and item["kind"] == "runbook":
                corr.investigation(run, item["incident_id"])["runbook_task_id"] = task["task_id"]
            state["suspended"].remove(item)
            run.emit("task_resumed", task_id=task["task_id"], agent_id=agent["agent_id"])

    def _archive(self, run) -> None:
        """Consolidate counters, then drop finished records from the active state."""
        state = run.mode_state
        counters = state["counters"]
        keep, archived = [], []
        for ticket in run.data["tickets"]:
            (archived if ticket["status"] == "closed" else keep).append(ticket)
        for ticket in archived:
            counters["closed"] += 1
            counters["closed_in_sla"] += 0 if ticket["resolution_violated"] or ticket["response_violated"] else 1
            counters["reopenings"] += int(ticket["refusals"])
        counters["archived_tickets"] += len(archived)
        gone = {t["ticket_id"] for t in archived}
        run.data["tickets"] = keep
        state["debited"] = [k for k in state["debited"] if k.split(":")[0] not in gone]
        invs = corr.investigations(run)
        done = [i for i in invs if i["status"] == "recovered" and not any(t.get("incident_id") == i["incident_id"] for t in keep)]
        drop = done[:max(0, len(done) - ARCHIVE_KEEP_INVESTIGATIONS)]
        for inv in drop:
            invs.remove(inv)
            state["waves"] = [w for w in state["waves"] if w["incident_id"] != inv["incident_id"]]
            for obs_id in list(state["observations"]):
                if obs_id in inv["evidence"]:
                    state["observations"].pop(obs_id)
            state["obs_by_source"] = {k: v for k, v in state["obs_by_source"].items() if v in state["observations"]}
            counters["archived_incidents"] += 1
        state["debited"] = [k for k in state["debited"] if not any(k.startswith(f"{i['incident_id']}:") for i in drop)]
        decisions = run.data["decisions"]
        if len(decisions) > 400:
            counters["decisions_archived"] += len(decisions) - 400
            del decisions[:-400]

    def should_end(self, run) -> bool:
        state = run.mode_state
        if state["stability"] <= 0:
            state["collapse"] = state["collapse"] or {"reason": "stability", "tick": run.tick}
            return True
        open_count = sum(1 for t in run.data["tickets"] if t["status"] != "closed")
        if open_count > run.params["queue_limit"]:
            state["collapse"] = state["collapse"] or {"reason": "queue", "tick": run.tick, "open": open_count,
                                                      "limit": run.params["queue_limit"]}
            return True
        return False

    # ------------------------------------------------------------ projection
    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        extra: Dict[str, Any] = {"resolved_by": ticket.get("resolved_by"), "crisis": self.is_crisis(ticket),
                                 "clue_refs": [f"CLUE-{ticket['ticket_id']}-{a['question_id']}" for a in ticket["answers"]]}
        if self.is_crisis(ticket):
            extra["wave"] = self.wave_of(ticket)
        entry = run.mode_state["handoff"]["entries"].get(ticket["ticket_id"])
        extra["handoff_min_tier"] = self.required_owner_tier(ticket)
        extra["handoff_entry"] = entry
        return extra

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        if self.is_crisis(ticket):
            return {"useful_question": "scope"} if "scope" not in ticket["asked"] else {}
        case = CASES[ticket["case_id"]]
        return {"useful_question": case.useful_question} if case.useful_question not in ticket["asked"] else {}

    def extra_ticket_actions(self, run, ticket) -> List[str]:
        actions = TechnicalInvestigationMode.extra_ticket_actions(self, run, ticket)
        if not self.is_crisis(ticket):
            actions = [a for a in actions if a != "collect_evidence"]
        return actions

    def public_agent_extra(self, run, agent) -> Dict[str, Any]:
        extra = super().public_agent_extra(run, agent)
        extra.update(team=agent.get("team"), off=agent["shift_state"] in ("off", "reserve"),
                     remote=agent.get("work_mode") == "remote")
        if agent["agent_id"] == RESERVE_ID:
            extra["reserve"] = dict(run.mode_state["reserve"])
        return extra

    def public_state(self, run) -> Dict[str, Any]:
        base = TechnicalInvestigationMode.public_state(self, run)
        state = run.mode_state
        open_count = sum(1 for t in run.data["tickets"] if t["status"] != "closed")
        local = self.local_tick(run)
        next_wave = next((state["origin"] + t for t in WAVE_TICKS if t > local), None) if state["phase"] == "active" else None
        base.update({
            "script_version": SCRIPT_VERSION, "causes": list(CAUSES), "runbooks": list(RUNBOOKS),
            "stages": list(STAGE_ORDER),
            "shift": state["shift"], "kind": shift_kind(max(1, state["shift"])), "phase": state["phase"],
            "origin": state["origin"], "local_tick": local, "day": 1 + (run.data["start_minute"] + 5 * run.tick) // 1440,
            "stability": state["stability"], "debits": list(state["debits"][-12:]), "tokens": state["tokens"],
            "max_tokens": MAX_TOKENS, "reserve": dict(state["reserve"]), "reserve_id": RESERVE_ID,
            "queue": {"open": open_count, "limit": run.params["queue_limit"]},
            "next_wave_tick": next_wave, "wave_size": min(run.params["wave_cap"], run.params["initial_wave"] + (max(1, state["shift"]) - 1) // 2),
            "handoff": {"open": state["handoff"]["open"], "versions": state["handoff"]["versions"],
                        "opens_tick": state["origin"] + HANDOFF_OPEN_LOCAL,
                        "saved_tick": state["handoff"]["saved_tick"], "window": self.follow_window(run),
                        "next_team": [{"owner_id": a["agent_id"], "name": a["name"], "tier": a["tier"]} for a in self.next_team(run)],
                        "actions": list(HANDOFF_ACTIONS), **self.handoff_status(run)},
            "specialist": dict(state["specialist"]) if state["specialist"] else None,
            "page_reasons": list(PAGE_REASONS),
            "summaries": list(state["summaries"]), "retire_blockers": self.retire_blockers(run),
            "counters": dict(state["counters"]), "collapse": state["collapse"],
            "estimate": self.score_parts(run), "score": state["score"], "end_reason": state["end_reason"],
            "leads": [a["agent_id"] for a in self.team(run) if a.get("lead_enabled")] if state["shift"] else [],
            "service_status": {inv["service"]: ("degraded" if inv["status"] == "stabilizing" else "down")
                               for inv in corr.investigations(run) if inv["status"] != "recovered"},
            "investigations": [self.public_investigation(run, i) for i in corr.investigations(run)],
            "waves": [{"index": w["index"], "tick": w["tick"], "incident_id": w["incident_id"]} for w in state["waves"]],
        })
        return base

    # ------------------------------------------------------------ result
    def score_parts(self, run) -> Dict[str, Any]:
        state = run.mode_state
        counters = state["counters"]
        live_in_sla = sum(1 for t in run.data["tickets"] if t["status"] == "closed"
                          and not t["resolution_violated"] and not t["response_violated"])
        in_sla = counters["closed_in_sla"] + live_in_sla
        shifts = counters["shifts_complete"]
        crises = counters["crises_on_time"]
        stability = state["stability"]
        reopenings = counters["reopenings"] + sum(int(t["refusals"]) for t in run.data["tickets"])
        return {"shifts_complete": shifts, "closed_in_sla": in_sla, "crises_on_time": crises, "stability": stability,
                "reopenings": reopenings, "total": 500 * shifts + 10 * in_sla + 50 * crises + stability}

    def objectives(self, run) -> List[Dict[str, Any]]:
        state = run.mode_state
        open_count = sum(1 for t in run.data["tickets"] if t["status"] != "closed")
        return [
            {"id": "stability", "target": 1, "value": state["stability"], "met": state["stability"] > 0},
            {"id": "queue_limit", "target": run.params["queue_limit"], "value": open_count,
             "met": open_count <= run.params["queue_limit"]},
            {"id": "shifts_complete", "target": 1, "value": state["counters"]["shifts_complete"],
             "met": state["counters"]["shifts_complete"] >= 1},
            {"id": "no_open_p1", "target": 0, "value": sum(1 for t in run.data["tickets"] if t["priority_effective"] == "P1"
                                                          and t["status"] != "closed"),
             "met": not any(t["priority_effective"] == "P1" and t["status"] != "closed" for t in run.data["tickets"])},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        """M11 CTO mission: a voluntary retirement after at least two complete shifts."""
        shifts = run.mode_state["counters"]["shifts_complete"]
        return {"shifts_complete": shifts,
                "voluntary_retreat_after_two_shifts": int(bool(run.mode_state["retired"]) and shifts >= 2)}

    def evaluate(self, run) -> Dict[str, Any]:
        state = run.mode_state
        victory = bool(state["retired"])
        score = self.score_parts(run)
        state["score"] = score
        reason = "retired" if victory else (state["collapse"] or {}).get("reason", "stopped")
        state["end_reason"] = reason
        insights: List[Dict[str, Any]] = []
        collapse = state["collapse"]
        if collapse and collapse["reason"] == "queue":
            insights.append({"id": "queue_collapse", "count": collapse["open"], "limit": collapse["limit"],
                             "effect": "defeat", "try": "call_reserve_early"})
        if collapse and collapse["reason"] == "stability":
            insights.append({"id": "stability_collapse", "count": len(state["debits"]), "effect": "defeat",
                             "try": "protect_deadlines"})
        reasons: Dict[str, int] = {}
        for d in state["debits"]:
            reasons[d["reason"]] = reasons.get(d["reason"], 0) - d["points"]
        for reason_id, points in sorted(reasons.items(), key=lambda kv: -kv[1])[:3]:
            insights.append({"id": f"debit_{reason_id}", "count": points, "effect": "stability", "try": "read_the_debits"})
        if victory and not insights:
            insights.append({"id": "clean_survival", "count": score["shifts_complete"], "effect": "none", "try": "go_further"})
        objectives = self.objectives(run)
        return {"outcome": "victory" if victory else "defeat", "objectives": objectives, "insights": insights,
                "summary": {"score": score, "end_reason": reason, "collapse": collapse,
                            "summaries": list(state["summaries"]), "stability_log": list(state["stability_log"]),
                            "script_version": SCRIPT_VERSION,
                            "ranking_key": [score["shifts_complete"], score["total"], -score["reopenings"]]}}
