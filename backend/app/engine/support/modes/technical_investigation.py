"""M02 - Technical investigation (``technical_investigation``): tell a shared outage from a local
look-alike, back a hypothesis with evidence, run the right procedure and confirm each person.

Audit: audits/reports/implementacoes/M02/README.md (correlation rules in audit B04)
"""

from typing import Any, Dict, List, Literal

from pydantic import Field

from app.engine.support import correlation as corr
from app.engine.support import metrics as metrics_mod
from app.engine.support.cases import CASES
from app.engine.support.commands import AgentId, InvestigationId, TicketId, _Payload
from app.engine.support.constants import TIER_RANK
from app.engine.support.modes.base import COMMON_ACTIONS, SupportMode
from app.engine.support.run import SupportError

SCENARIOS = ("session_loss", "payment_capacity", "search_dependency")
SCENARIO = {
    "session_loss": {"shared": "inv_session_shared", "local": "inv_session_local", "cause": "auth_config_regression",
                     "service": "srv-auth", "runbook": "restore_previous_config", "persist": "auth_errors_persist",
                     "signals": {"change_history": "auth_config_changed_before_failures", "metrics": "auth_errors_spike",
                                 "logs": "auth_rejects_new_config_tokens"}},
    "payment_capacity": {"shared": "inv_payment_shared", "local": "inv_payment_local", "cause": "payment_capacity",
                         "service": "srv-payment", "runbook": "scale_replicas", "persist": "payment_queue_still_growing",
                         "signals": {"change_history": "payment_version_stable_no_change", "metrics": "payment_queue_grows_with_traffic",
                                     "logs": "payment_workers_saturated"}},
    "search_dependency": {"shared": "inv_search_shared", "local": "inv_search_local", "cause": "search_dependency_slow",
                          "service": "srv-search", "runbook": "isolate_search", "persist": "search_waits_persist",
                          "signals": {"change_history": "no_change_on_search", "metrics": "gateway_waits_concentrated_on_search",
                                      "logs": "search_timeouts_from_gateway"}},
    # B05 academy only (never drawn by M02): five complaints in other words over the database; the
    # second round swaps payroll for one person's permission. The room has five fixed racks and no
    # database rack, so the API gateway rack (where the ERP and the reports pass) shows the diagnosis.
    "database_dependency": {"shared": "academy_erp_slow", "local": "academy_payroll_permission", "cause": "database_lock",
                            "service": "srv-api-gw", "runbook": "failover_database", "persist": "database_locks_persist",
                            "signals": {"change_history": "no_change_on_database", "metrics": "database_lock_waits_grow",
                                        "logs": "database_lock_timeouts"}},
    # M08 crisis room only (never drawn by M02): the portal behind the API gateway and stalled notices
    "gateway_dependency": {"shared": "crisis_gateway", "local": None, "cause": "search_dependency_slow",
                           "service": "srv-api-gw", "runbook": "isolate_search", "persist": "search_waits_persist",
                           "signals": {"change_history": "no_change_on_search", "metrics": "gateway_waits_concentrated_on_search",
                                       "logs": "search_timeouts_from_gateway"}},
    "notify_stalled": {"shared": "crisis_notify", "local": None, "cause": "notify_processing_stalled",
                       "service": "srv-notify", "runbook": "restart_service", "persist": "notify_queue_still_growing",
                       "signals": {"change_history": "no_change_on_notify", "metrics": "notify_queue_grows_no_sends",
                                   "logs": "notify_accepted_never_dispatched"}},
}
CAUSES = ("auth_config_regression", "payment_capacity", "search_dependency_slow", "network_partition", "database_lock")
CONTRADICTION = {
    "auth_config_regression": "no_auth_change_recorded", "payment_capacity": "payment_queue_normal",
    "search_dependency_slow": "search_latency_normal", "network_partition": "network_traffic_normal",
    "database_lock": "database_locks_normal",
    "notify_processing_stalled": "notify_queue_draining",
}
RUNBOOKS = ("restore_previous_config", "scale_replicas", "isolate_search", "restart_service", "failover_database")
SOURCES = ("change_history", "metrics", "logs")
CONTEXT_LINES = ("ctx_healthcheck_ok", "ctx_cache_hit_ratio_steady", "ctx_disk_usage_normal", "ctx_cron_job_finished",
                 "ctx_tls_certificate_valid", "ctx_backup_completed", "ctx_dns_resolution_ok", "ctx_cpu_within_range",
                 "ctx_queue_consumer_online", "ctx_config_reload_skipped", "ctx_session_cleanup_ran", "ctx_mail_relay_ok")
TICKETS_PER_WAVE = 5


class CollectPayload(_Payload):
    ticket_id: TicketId
    source_id: Literal[SOURCES]  # type: ignore[valid-type]


class LinkPayload(_Payload):
    ticket_id: TicketId
    incident_id: InvestigationId


class UnlinkPayload(_Payload):
    ticket_id: TicketId


class HypothesisPayload(_Payload):
    incident_id: InvestigationId
    cause_id: Literal[CAUSES]  # type: ignore[valid-type]
    evidence_ids: List[str] = Field(min_length=1, max_length=8)


class RunbookPayload(_Payload):
    incident_id: InvestigationId
    agent_id: AgentId
    runbook_id: Literal[RUNBOOKS]  # type: ignore[valid-type]


class TechnicalInvestigationMode(SupportMode):
    mode_id = "technical_investigation"
    group = "support"
    rules_version = "1.0.0"
    reference_seed = 202
    exposed = True
    capabilities = ("triage", "contact", "evidence", "correlation", "hypothesis", "runbooks")
    allowed_actions = COMMON_ACTIONS | {"collect_evidence", "link_incident", "unlink_incident", "submit_hypothesis",
                                        "apply_runbook"}
    DIFFICULTY_TABLE = {
        "intern": {"waves": [0, 42], "context_lines": 2, "staff": ["N1", "N2", "N3"], "min_closed": 8, "tickets": 10,
                   "min_sla": 70, "hints": True},
        "standard": {"waves": [0, 30, 60], "context_lines": 5, "staff": ["N1", "N2", "N3"], "min_closed": 13,
                     "tickets": 15, "min_sla": 80, "hints": False},
        "chaos": {"waves": [0, 20, 40, 60], "context_lines": 9, "staff": ["N1", "N2", "N3"], "min_closed": 18,
                  "tickets": 20, "min_sla": 85, "hints": False},
    }

    # ------------------------------------------------------------ setup
    def setup(self, run) -> None:
        params = run.params
        self.build_agents(run, params["staff"])
        order: List[str] = []
        pool: List[str] = []
        for wave_index, _tick in enumerate(params["waves"]):
            if not pool:
                pool = list(SCENARIOS)
                run.rng.shuffle(pool)
                # the reference seed opens on the first row of the spec table (session loss)
                if wave_index == 0 and run.data["seed"] == self.reference_seed and pool[-1] != "session_loss":
                    pool.remove("session_loss")
                    pool.append("session_loss")
            order.append(pool.pop())
        for wave_index, (tick, scenario) in enumerate(zip(params["waves"], order, strict=True)):
            spec = SCENARIO[scenario]
            cases = [spec["shared"]] * 4 + [spec["local"]]
            run.rng.shuffle(cases)
            for case_id in cases:
                run.add_arrival(tick, case_id, tags=[f"wave:{wave_index}", f"scenario:{scenario}"])
        run.mode_state.update({"waves": [{"index": i, "tick": t, "scenario": s, "incident_id": None}
                                         for i, (t, s) in enumerate(zip(params["waves"], order, strict=True))],
                               "observations": {}, "obs_by_source": {}, "obs_seq": 0, "investigations": [],
                               "inv_seq": 0, "wrong_actions": []})

    def validate_state(self, run) -> None:
        if not isinstance(run.mode_state.get("waves"), list) or not isinstance(run.mode_state.get("observations"), dict):
            raise ValueError("technical_investigation state")

    @staticmethod
    def _tag(ticket, prefix: str) -> str:
        return next(t[len(prefix):] for t in ticket["tags"] if t.startswith(prefix))

    def wave_of(self, ticket) -> int:
        return int(self._tag(ticket, "wave:"))

    def on_ticket_opened(self, run, ticket) -> None:
        wave = run.mode_state["waves"][self.wave_of(ticket)]
        if wave["incident_id"] is None:
            spec = SCENARIO[wave["scenario"]]
            inv = corr.open_investigation(run, cause_id=spec["cause"], wave=wave["index"], service=spec["service"])
            wave["incident_id"] = inv["incident_id"]

    def is_shared(self, ticket) -> bool:
        return CASES[ticket["case_id"]].solution_id == "investigation"

    # ------------------------------------------------------------ commands
    def command_handler(self, action: str):
        return {"collect_evidence": self._collect, "link_incident": self._link, "unlink_incident": self._unlink,
                "submit_hypothesis": self._hypothesis, "apply_runbook": self._runbook}.get(action)

    def payload_models(self) -> Dict[str, Any]:
        return {"collect_evidence": CollectPayload, "link_incident": LinkPayload, "unlink_incident": UnlinkPayload,
                "submit_hypothesis": HypothesisPayload, "apply_runbook": RunbookPayload}

    def _collect(self, run, payload: Dict[str, Any]) -> None:
        ticket = run.ticket(payload["ticket_id"])
        source = payload["source_id"]
        wave = self.wave_of(ticket)
        key = f"{wave}:{source}"
        existing = run.mode_state["obs_by_source"].get(key)
        if existing is not None:
            # frozen per source and wave: the same reading again, no cost
            run.emit("evidence_recalled", ticket_id=ticket["ticket_id"], observation=existing)
            return
        if ticket["status"] not in ("assigned", "in_progress") or not ticket["agent_id"]:
            raise SupportError("ticket_not_assigned", ticket_id=ticket["ticket_id"], status=ticket["status"])
        agent = run.agent(ticket["agent_id"])
        if TIER_RANK[agent["tier"]] < TIER_RANK["N2"]:
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required="N2")
        if run.agent_task(agent["agent_id"]) is not None:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason="task")
        run.start_task(agent, "collect", run.task_duration(agent, 1), ticket_id=ticket["ticket_id"], source_id=source,
                       wave=wave)
        run.log(ticket, run.tick, "evidence_requested", source=source)
        run.emit("evidence_requested", ticket_id=ticket["ticket_id"], agent_id=agent["agent_id"], source=source)

    def on_task_complete(self, run, task) -> None:
        if task["kind"] == "collect":
            self._record_observation(run, task)
        elif task["kind"] == "runbook":
            self._finish_runbook(run, task)

    def _record_observation(self, run, task) -> None:
        wave = run.mode_state["waves"][task["wave"]]
        spec = SCENARIO[wave["scenario"]]
        run.mode_state["obs_seq"] += 1
        obs_id = f"OBS-{run.mode_state['obs_seq']:03d}"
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

    def _retest(self, run, ticket, inv) -> None:
        run.mark_resolved(ticket, solution_id="investigation", agent_id=ticket.get("agent_id"))

    def _link(self, run, payload: Dict[str, Any]) -> None:
        ticket = run.ticket(payload["ticket_id"])
        inv = corr.investigation(run, payload["incident_id"])
        # A previous recovery only retests its own wave. Keep the local look-alike eligible
        # within that wave. Crisis and survival have their own service-based confirmations.
        if inv.get("origin") == "wave" and f"wave:{inv['wave']}" not in ticket["tags"]:
            raise SupportError("not_in_investigation", ticket_id=ticket["ticket_id"])
        corr.link(run, ticket, inv, on_recovered=lambda t, i: self._retest(run, t, i))

    def _unlink(self, run, payload: Dict[str, Any]) -> None:
        corr.unlink(run, run.ticket(payload["ticket_id"]))

    def _client_clues(self, run, inv) -> Dict[str, str]:
        clues = {}
        for tid in inv["links"]:
            for answer in run.ticket(tid)["answers"]:
                clues[f"CLUE-{tid}-{answer['question_id']}"] = answer["answer_id"]
        return clues

    def _hypothesis(self, run, payload: Dict[str, Any]) -> None:
        inv = corr.investigation(run, payload["incident_id"])
        evidence = payload["evidence_ids"]
        if len(set(evidence)) != len(evidence):
            raise SupportError("duplicate_evidence", status=422)
        if inv["status"] == "recovered":
            raise SupportError("incident_recovered", incident_id=inv["incident_id"])
        clues = self._client_clues(run, inv)
        observations = run.mode_state["observations"]
        for eid in evidence:
            if eid not in clues and (eid not in observations or observations[eid]["wave"] != inv["wave"]):
                raise SupportError("invalid_evidence", status=422, evidence_id=eid)
        if not any(e in clues for e in evidence):
            raise SupportError("needs_requester_clue", incident_id=inv["incident_id"])
        if not any(e in observations for e in evidence):
            raise SupportError("needs_technical_evidence", incident_id=inv["incident_id"])
        if payload["cause_id"] == inv["cause_id"]:
            inv["hypothesis"] = {"cause_id": payload["cause_id"], "evidence_ids": evidence, "status": "sustained",
                                 "tick": run.tick}
            run.emit("hypothesis_sustained", incident=inv["incident_id"], cause=payload["cause_id"])
            return
        contradiction = CONTRADICTION[payload["cause_id"]]
        inv["hypothesis"] = {"cause_id": payload["cause_id"], "evidence_ids": evidence, "status": "contradicted",
                             "contradiction": contradiction, "tick": run.tick}
        run.mode_state["wrong_actions"].append({"tick": run.tick, "kind": "hypothesis", "incident": inv["incident_id"],
                                                "ticks": 2})
        lead = inv["lead_agent_id"]
        if lead and run.agent_task(lead) is None:
            run.start_task(run.agent(lead), "hypothesis_review", 2, incident_id=inv["incident_id"])
        run.emit("hypothesis_contradicted", incident=inv["incident_id"], contradiction=contradiction)

    def _runbook(self, run, payload: Dict[str, Any]) -> None:
        inv = corr.investigation(run, payload["incident_id"])
        agent = run.agent(payload["agent_id"])
        if inv["status"] == "recovered":
            raise SupportError("incident_recovered", incident_id=inv["incident_id"])
        if agent["tier"] != "N3":
            raise SupportError("tier_too_low", agent_id=agent["agent_id"], required="N3")
        reason = run.agent_busy_reason(agent)
        # "free N3": no task and no other work; holding a report of this same investigation counts as free
        holds_linked = reason == "assigned" and agent.get("ticket_id") in inv["links"]
        if reason is not None and not holds_linked:
            raise SupportError("agent_unavailable", agent_id=agent["agent_id"], reason=reason)
        if not inv["hypothesis"] or inv["hypothesis"]["status"] != "sustained":
            raise SupportError("hypothesis_required", incident_id=inv["incident_id"])
        if not inv["links"]:
            raise SupportError("needs_linked_report", incident_id=inv["incident_id"])
        if inv["runbook_task_id"] is not None:
            raise SupportError("intervention_in_progress", incident_id=inv["incident_id"])
        task = run.start_task(agent, "runbook", run.task_duration(agent, 3), incident_id=inv["incident_id"],
                              runbook_id=payload["runbook_id"], count_work=False)
        inv["runbook_task_id"] = task["task_id"]
        run.emit("runbook_started", incident=inv["incident_id"], agent_id=agent["agent_id"], runbook=payload["runbook_id"],
                 ends=task["end_tick"])

    def _finish_runbook(self, run, task) -> None:
        inv = corr.investigation(run, task["incident_id"])
        inv["runbook_task_id"] = None
        wave = run.mode_state["waves"][inv["wave"]]
        spec = SCENARIO[wave["scenario"]]
        ok = task["runbook_id"] == spec["runbook"]
        inv["runbook_attempts"].append({"runbook_id": task["runbook_id"], "tick": run.tick, "ok": ok})
        if not ok:
            run.mode_state["wrong_actions"].append({"tick": run.tick, "kind": "runbook", "incident": inv["incident_id"],
                                                    "ticks": 3})
            run.emit("runbook_failed", incident=inv["incident_id"], signal=spec["persist"])
            return
        inv["status"] = "recovered"
        inv["recovered_tick"] = run.tick
        run.emit("service_recovered", incident=inv["incident_id"], service=spec["service"], agent_id=task["agent_id"])
        for tid in list(inv["links"]):
            ticket = run.ticket(tid)
            if ticket["status"] not in ("closed", "resolved"):
                run.mark_resolved(ticket, solution_id="investigation", agent_id=ticket.get("agent_id"))

    def confirmation_accepted(self, run, ticket, item) -> bool:
        if item.get("solution_id") == "investigation":
            return self.is_shared(ticket)
        return item.get("solution_id") == CASES[ticket["case_id"]].solution_id

    def on_ticket_refused(self, run, ticket) -> None:
        # a local case wrongly grouped refuses the shared fix and loses its link
        if ticket.get("incident_id"):
            corr.unlink(run, ticket, reason="refused")

    def ticket_has_intervention(self, run, ticket) -> bool:
        if ticket.get("incident_id"):
            inv = corr.investigation(run, ticket["incident_id"])
            return inv["runbook_task_id"] is not None
        return False

    # ------------------------------------------------------------ projection
    def extra_ticket_actions(self, run, ticket) -> List[str]:
        actions = []
        if ticket["status"] not in ("closed", "resolved"):
            actions.append("unlink_incident" if ticket.get("incident_id") else "link_incident")
        if ticket["status"] in ("assigned", "in_progress") and ticket["agent_id"] \
                and TIER_RANK[run.agent(ticket["agent_id"])["tier"]] >= 2:
            actions.append("collect_evidence")
        return actions

    def public_ticket_extra(self, run, ticket) -> Dict[str, Any]:
        return {"wave": self.wave_of(ticket),
                "clue_refs": [f"CLUE-{ticket['ticket_id']}-{a['question_id']}" for a in ticket["answers"]]}

    def hints(self, run, ticket) -> Dict[str, Any]:
        if not run.params.get("hints") or ticket["status"] == "closed":
            return {}
        hint: Dict[str, Any] = {}
        if "other_device" not in ticket["asked"]:
            hint["useful_question"] = "other_device"
        hint["compare_sources"] = ["change_history", "metrics"]
        return hint

    def public_investigation(self, run, inv) -> Dict[str, Any]:
        public = {k: v for k, v in inv.items() if k not in ("cause_id", "service", "linked_ever")}
        if inv["status"] == "recovered":
            public["service"] = inv["service"]
        return public

    def public_state(self, run) -> Dict[str, Any]:
        obs = run.mode_state["observations"]
        return {
            "investigations": [self.public_investigation(run, i) for i in corr.investigations(run)],
            "observations": list(obs.values()),
            "waves": [{"index": w["index"], "tick": w["tick"], "incident_id": w["incident_id"]}
                      for w in run.mode_state["waves"] if w["tick"] <= run.tick],
            "causes": list(CAUSES), "runbooks": list(RUNBOOKS), "sources": list(SOURCES),
            "suggestions": corr.suggestions(run, lambda t: t["report_id"]),
            # the affected rack shows the confirmed diagnosis and goes back to normal on recovery
            "service_status": {inv["service"]: "degraded" for inv in corr.investigations(run)
                               if inv["status"] == "open" and inv["hypothesis"] and inv["hypothesis"]["status"] == "sustained"},
        }

    # ------------------------------------------------------------ result
    def _quality(self, run) -> List[Dict[str, Any]]:
        out = []
        for inv in corr.investigations(run):
            related = [t["ticket_id"] for t in run.data["tickets"]
                       if self.wave_of(t) == inv["wave"] and self.is_shared(t)]
            out.append({"incident_id": inv["incident_id"], **corr.link_quality(run, inv, related)})
        return out

    def objectives(self, run) -> List[Dict[str, Any]]:
        params = run.params
        m = run.metrics()
        started = [i for i in corr.investigations(run)]
        recovered = [i for i in started if i["status"] == "recovered"]
        local_open = [t["ticket_id"] for t in run.data["tickets"] if not self.is_shared(t) and t["status"] != "closed"]
        expected_waves = len([w for w in run.mode_state["waves"]])
        return [
            {"id": "closed", "target": params["min_closed"], "value": m["closed"], "met": m["closed"] >= params["min_closed"]},
            {"id": "sla", "target": params["min_sla"], "value": m["sla"]["value"], "numerator": m["sla"]["numerator"],
             "denominator": m["sla"]["denominator"], "met": metrics_mod.meets_minimum(m["sla"], params["min_sla"])},
            {"id": "causes_recovered", "target": expected_waves, "value": len(recovered),
             "met": len(recovered) == expected_waves},
            {"id": "local_cases_closed", "target": 0, "value": len(local_open), "tickets": local_open, "met": not local_open},
        ]

    def career_facts(self, run) -> Dict[str, int]:
        """Investigations whose first hypothesis was the sustained one (M11 Analyst N3)."""
        wrong = {w["incident"] for w in run.mode_state["wrong_actions"] if w["kind"] == "hypothesis"}
        first = sum(1 for inv in corr.investigations(run)
                    if inv["hypothesis"] and inv["hypothesis"]["status"] == "sustained" and inv["incident_id"] not in wrong)
        return {"first_try_hypotheses": first}

    def evaluate(self, run) -> Dict[str, Any]:
        objectives = self.objectives(run)
        quality = self._quality(run)
        wrong = run.mode_state["wrong_actions"]
        insights: List[Dict[str, Any]] = []
        for q in quality:
            insights.append({"id": "link_quality", "count": q["correct"], "incident": q["incident_id"],
                             "precision": q["precision"], "coverage": q["coverage"], "tickets": q["wrong"] + q["missing"],
                             "effect": "none" if not q["wrong"] and not q["missing"] else "refusals_or_retests",
                             "try": "compare_other_station"})
        if wrong:
            insights.append({"id": "wrong_actions", "count": len(wrong), "minutes": 5 * sum(w["ticks"] for w in wrong),
                             "effect": "lost_time", "try": "read_discriminant_signal"})
        missing = [o for o in objectives if not o["met"]]
        if any(o["id"] == "local_cases_closed" for o in missing):
            insights.append({"id": "local_open", "count": objectives[3]["value"], "tickets": objectives[3]["tickets"],
                             "effect": "defeat", "try": "fix_local_with_n2"})
        return {"outcome": "victory" if not missing else "defeat", "objectives": objectives, "insights": insights,
                "summary": {"quality": quality, "timeline": [
                    {"wave": w["index"], "tick": w["tick"], "incident_id": w["incident_id"],
                     "cause": SCENARIO[w["scenario"]]["cause"], "signals": SCENARIO[w["scenario"]]["signals"],
                     "recovered_tick": corr.investigation(run, w["incident_id"])["recovered_tick"] if w["incident_id"] else None}
                    for w in run.mode_state["waves"]]}}
