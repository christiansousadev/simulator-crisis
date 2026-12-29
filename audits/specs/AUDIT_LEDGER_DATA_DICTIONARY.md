# Audit Ledger Data Dictionary

**Document ID:** IZ-SPEC-01  
**Classification:** Technical Specification / Compliance Package Exhibit E  
**Status:** Implementado  
**Last updated** · 22 December 2026

**Source of Truth:** `backend/app/models/audit.py`, `backend/app/engine/simulator.py`, `backend/app/engine/scenarios/*.py`, `backend/app/api/v1/audits.py`, `backend/app/engine/formulas.py`  
**Verification note (Outubro 2026):** the event list was extracted by grepping every `event_type=` / `audit_event_type=` / `_log_audit_event(` call site under `backend/app/`; actor, compliance flag, trigger and payload keys of each row were then read against the emitting code. Payload examples in § 3 are illustrative values with the real key sets.

---

## Revisão de 22/12/2026 · Persistência das partidas de suporte

O livro de auditoria registra a abertura, a liquidação de carreira quando houver recibo e o desfecho das partidas de suporte. O [simulador](../../backend/app/engine/simulator.py) grava esses eventos em `audit_logs` com o ator `SUPPORT_DESK`. O catálogo reúne 39 tipos emitidos pelo código atual e dois tipos legados de infraestrutura. A revisão de outubro continha 38 tipos.

Para conciliar esses eventos com as demais tabelas da conta, use o `run_id` de `details_json`. Ele corresponde a `support_run_records.id`, `support_command_receipts.run_id`, `support_career_receipts.run_id` e `support_daily_attempts.run_id` quando aplicável. O mesmo `session_id` pode identificar partidas sucessivas. Os [testes de persistência](../../docs/TESTING.md#support-engine-career-and-daily-regression-checks) cobrem a restauração de partidas e a validação dos recibos.

## Revisão de 12/12/2026 — Eventos da partida e arquivos de auditoria

`audit_logs` contém os eventos da sessão ativa. `archived_audit_ledgers` guarda o resumo e o checksum SHA-256 dos eventos antes da substituição da sessão em um reinício ou carregamento. Uma posição de salvamento também contém os eventos na data em que foi gravada. Conciliar estes conjuntos exige separar a origem da cópia para evitar a dupla contagem de um mesmo evento.

O modelo `backend/app/models/audit.py` armazena detalhes em `details_json`. Para o relatório de um incidente, use os filtros `INCIDENT_SCOPED_EVENT_TYPES` e `SESSION_CONTEXT_EVENT_TYPES` de `api/v1/audits.py`. Um evento de comunicação `STATUS_PAGE_UPDATED` pode estar presente no livro de eventos sem integrar o recorte do dossiê.

---

## 1. Table Schema — `audit_logs`

| Column | Type (SQLAlchemy) | SQL Type | Nullable | Default | Notes |
|---|---|---|---|---|---|
| `id` | `String(36)` | `VARCHAR(36)` | No (PK) | — | [`generate_audit_id()`](../../backend/app/engine/event_generator.py) emits `aud-` followed by 24 hexadecimal characters. Older ledgers can contain shorter IDs. |
| `session_id` | `String(36)`, `ForeignKey("game_sessions.id", ondelete="CASCADE")` | `VARCHAR(36)` | No | — | Foreign key linking to the active or archived (quarantined) `game_sessions.id`. Rows are removed with their session by the ORM cascade on a session reset (SQLite's `foreign_keys` pragma is off). |
| `timestamp` | `DateTime` | `DATETIME` | Yes* | `datetime.now(timezone.utc)` | UTC insertion time. New in-memory entries include the UTC offset. SQLite may return a timestamp without the offset on restore. |
| `tick` | `Integer` | `INTEGER` | No | — | Current engine tick at event creation, including interview turns. The clock starts at zero for each run. |
| `event_type` | `String(50)` | `VARCHAR(50)` | No | — | Section 2 documents 41 values, including two legacy values. The database has no `CHECK` constraint on this field. |
| `actor` | `String(50)` | `VARCHAR(50)` | No | — | The ten actors are `AUDIT_SYSTEM`, `VP_OF_INFRA`, `AUTOMATED_MONITOR`, `BOARD_OF_DIRECTORS`, `PLATFORM`, `PLATFORM_TEAM`, `EXTERNAL_MONITOR`, `CI_PIPELINE`, `BORDER_FIREWALL` and `SUPPORT_DESK`. |
| `details_json` | `Text` | `TEXT` | No | — | Serialized JSON dictionary carrying event payload attributes. Financial events additionally carry `amount` (signed cash movement) and `balance_after`. |
| `compliance_flag` | `Boolean` | `BOOLEAN` | No | `True` | Interpret per event. A support career settlement uses the promotion flag. A support finish uses victory in the base game. |

\* Permitted `NULL` in ORM declaration, populated by column default on insert.

No secondary index is declared on `audit_logs`; only the primary key is indexed.

---

## 2. Event catalog · 39 current types and 2 legacy types

The table includes legacy entries so older ledgers remain interpretable. “Incident ID Ref” indicates whether the payload carries an `incident_id`. Section 4 describes the narrower set selected for an incident dossier.

| Event Type | Trigger Origin | Default Actor | Compliance Flag | Financial Impact | Incident ID Ref | Purpose & Description |
|---|---|---|---|---|---|---|
| `INCIDENT_RAISED` | Failure hazard roll, scenario/chaos injection, materialized pre-alert, or the tutorial incident | `AUTOMATED_MONITOR` | `True` | None directly (per-tick surcharge accrues without audit rows) | Yes | Failure detected; alert raised. |
| `INCIDENT_ACKNOWLEDGED` | Player acknowledges alert | `VP_OF_INFRA` | `True` | Halts unattended fine clock | Yes | Freezes MTTA clock. |
| `INVESTIGATION_STARTED` | First triage submission on an incident | `VP_OF_INFRA` | `True` | None | Yes | Records triage attempt initiation. |
| `ROOT_CAUSE_IDENTIFIED` | Correct root-cause match | `VP_OF_INFRA` | `True` | Forward runbook discount | Yes | Confirms diagnosis; unlocks discount. |
| `RUNBOOK_EXECUTED` | Mitigation runbook executed | `VP_OF_INFRA` | `True` | Direct deduction (`cost`) | Yes (null when no open incident matched) | Heals or only partially mitigates the service; tech debt delta. |
| `PROACTIVE_REFACTOR_CYCLE` | Every 20th consecutive incident-free tick while TDI > 0 | `PLATFORM_TEAM` | `True` | None (-1 TDI) | No | Ambient technical debt relief. |
| `UNATTENDED_ALERT_VIOLATION` | Effective MTTA of an `active` incident $\ge 12$ ticks (each tick) | `AUDIT_SYSTEM` | `False` | \$4,500 fine per tick | Yes | Regulatory sanction for alert negligence. |
| `SLA_BREACH_EMERGENCY_SANCTION` | Rolling window SLA < 99.00% (tick > 24); once per breach episode | `AUDIT_SYSTEM` | `False` | None (flips status to `breached`; no money is debited) | No | Regulatory breach emergency warning. |
| `FEATURE_FREEZE_ENGAGED` | Error budget exhausted ($\le 0$) | `AUDIT_SYSTEM` | `False` | Blocks risky actions | No | Freezes non-remedial change management. |
| `FEATURE_FREEZE_LIFTED` | Error budget replenished | `AUDIT_SYSTEM` | `True` | None | No | Restores full CAB change velocity. |
| `DILEMMA_OFFERED` | Periodic CAB trigger (every 40-60 ticks after the previous one) | `BOARD_OF_DIRECTORS` | `True` | None | No | Offers governance choice to player. |
| `DILEMMA_RESOLVED` | Player selects option, or the 30-tick window expires | `VP_OF_INFRA` (player) / `BOARD_OF_DIRECTORS` (auto-resolved) | Derived (`choice["tech_debt_delta"] <= 5`) | Direct delta (`budget_delta`) | No | Applies decision consequences and reputation delta. |
| `ELEVATED_RISK_WINDOW_OPENED` | A CAB choice carries a temporary hazard window | `AUDIT_SYSTEM` | `False` | None | No | Elevates failure risk window temporarily. |
| `ENGINEER_HIRED` | Engineer hired to roster | `VP_OF_INFRA` | `True` | Direct deduction (\$15,000) | No | Recruits on-call engineer to roster. |
| `SHIFT_ROTATED` | Engineer toggled on-duty/resting | `VP_OF_INFRA` | `True` | None | No | Rotates engineer on-call shift status. |
| `UPGRADE_PURCHASED` | Tech tree upgrade bought | `VP_OF_INFRA` | `True` | Direct deduction (`cost`) | No | Unlocks systemic operational capability. |
| `INFRASTRUCTURE_NODE_PLACED` | Legacy hardware placement | `VP_OF_INFRA` | `True` | Direct deduction (`cost`) | No | Historical purchase in an older save. The current room has a fixed layout. |
| `INFRASTRUCTURE_NODE_REMOVED` | Legacy hardware removal | `VP_OF_INFRA` | `True` | None (no refund) | No | Historical removal in an older save. |
| `AI_AUDITOR_INTERVIEW_TURN` | Defense turn completed (`.../interview`) | `AUDIT_SYSTEM` | `False` if verdict is NON_COMPLIANT, else `True` | Proposed only (no cash movement) | Yes | Records the verdict, proposed and eligible amounts, source and offline reason at the current simulation tick. |
| `AI_AUDITOR_VERDICT_APPLIED` | Player applies interview verdict (`.../interview/apply-verdict`) | `AUDIT_SYSTEM` | `False` if verdict is NON_COMPLIANT, else `True` | Clamped fine/credit | Yes | Applies backend-verified adjustment. |
| `CHAOS_STRIKE` | Chaos Engineering Drill injects a random fault (20% per tick) | `AUTOMATED_MONITOR` | `True` | None | No (`service_id` only; the paired `INCIDENT_RAISED` carries the id) | Chaos engineering failure injection. |
| `PATIENT_ZERO_IDENTIFIED` | Ransomware scenario starts | `AUTOMATED_MONITOR` | `False` | None | No (`service_id`) | Initial perimeter intrusion entry point. |
| `DDOS_ATTACK_DETECTED` | DDoS Global scenario starts | `BORDER_FIREWALL` | `True` | None | No | Volumetric attack detected at the perimeter (`attack_type`, `target_service`, `estimated_gbps`). |
| `DEPLOYMENT_REGRESSION_DETECTED` | Deployment Rollback scenario starts | `CI_PIPELINE` | `True` | None | No | Bad deploy identified (`commit_sha`, `affected_services`, `regression_type`, `deploy_environment`); `srv-auth` and `srv-search` start degraded. |
| `SECOND_REGRESSION_WAVE` | Deployment Rollback scenario, scenario tick 20, when no affected service has been triaged | `AUTOMATED_MONITOR` | `True` | None | No | Memory-pool exhaustion escalates error rates on both affected services. |
| `THIRD_PARTY_PROVIDER_OUTAGE` | Third-Party Outage scenario starts | `EXTERNAL_MONITOR` | `False` | None | No | Upstream vendor outage begins (adverse event). |
| `THIRD_PARTY_PROVIDER_RECOVERED` | Provider recovers (lottery from scenario tick 15, or the deadline tick 40) | `EXTERNAL_MONITOR` | `True` | None | No | Vendor back online; ends the run and triggers scoring. |
| `SCENARIO_CONCLUDED` | Scenario reaches its own end condition | `AUDIT_SYSTEM` | `outcome["compliant"]` | None | No | Records scenario outcome and victory status. |
| `MONTHLY_AUDIT_CYCLE_SURVIVED` | 720 ticks survived in sandbox with rolling SLA $\ge 99.00\%$ | `AUDIT_SYSTEM` | `True` | None | No | Successful monthly compliance survival. |
| `BANKRUPTCY_LIQUIDATION` | Budget reaches \$0.00 | `BOARD_OF_DIRECTORS` | `False` | Terminal halt | No | Financial liquidation and session end. |
| `SYSTEM_RESTORED` | Session restored from snapshot | `PLATFORM` | `True` | None | No | Crash recovery rehydration completed. |
| `SNAPSHOT_VERSION_MISMATCH` | Incompatible snapshot found | `PLATFORM` | `False` | None | No | Triggers isolation quarantine. |
| `ACHIEVEMENT_UNLOCKED` | Career milestone achieved | `AUDIT_SYSTEM` | `True` | Prestige points awarded | No | Records permanent career achievement. |
| `COSMETIC_UNLOCKED` | Player spends prestige on an office cosmetic | `VP_OF_INFRA` | `True` | Prestige points deducted | No | Unlocks visual office customization. |
| `SESSION_ARCHIVED_AND_PURGED` | `_persist_bootstrap()` replaces a session with ledger entries or elapsed ticks, including a classic reset or a new support game | `PLATFORM` | `True` | None | No | The new ledger references the summary in `archived_audit_ledgers` through `archive_id`, `purged_session_id`, `final_tick`, `final_status`, `final_budget`, `event_count`, `incident_count`, `events_by_type` and `ledger_checksum`. |
| `TRAFFIC_THROTTLED` | Player fires the emergency traffic throttle on a failing service (`POST /api/services/{id}/throttle`) | `VP_OF_INFRA` | `True` | Direct deduction (\$600) | Yes | Sheds ~50% of the service's requests for a short window; does **not** resolve the incident (`service_id`, `incident_id`, `cost`, `window_ticks`). |
| `STATUS_PAGE_UPDATED` | Player publishes a public status-page stage (`POST /api/incidents/{id}/status-update`) | `VP_OF_INFRA` | `False` when the announced stage is not backed by the incident record (misleading), else `True` | None (happiness `+2.0` when truthful; reputation `-3.0` when misleading) | Yes | Records `stage` (`investigating` / `identified` / `mitigating`), `truthful`, `happiness_delta`, `reputation_delta`. |
| `ENGINEER_LEVELED_UP` | An on-duty, competency-matched engineer's XP crosses a level threshold after a full resolution | `PLATFORM` | `True` | None | No | Records `engineer_id`, `level`, `xp`. |
| `SUPPORT_RUN_STARTED` | `start_support_mode()` creates a paused run | `SUPPORT_DESK` | `True` | None | No | Records `run_id`, `mode_id`, `difficulty`, `variant` and the base game's `rules_version`. |
| `SUPPORT_CAREER_SETTLED` | `_record_support_result()` receives a career receipt | `SUPPORT_DESK` | `receipt["promoted"]` | XP in the career receipt | No | Records `run_id`, `xp_awarded`, `rank_after`, `promoted` and the career `rules_version`. |
| `SUPPORT_RUN_FINISHED` | `_record_support_result()` records a new terminal result | `SUPPORT_DESK` | `outcome == "victory"` | None | No | Records `run_id`, base-game `outcome` and final `tick`. |

A full session reset still removes the prior session's `audit_logs` rows (ORM cascade), but it no longer does so silently: `SESSION_ARCHIVED_AND_PURGED` is written to the fresh ledger and a summary row with a SHA-256 content checksum of the purged ledger is kept in `archived_audit_ledgers` (see Document 03, § 2.1).

---

## 3. Representative JSON Payload Schemas

Every financial event (`RUNBOOK_EXECUTED`, `UNATTENDED_ALERT_VIOLATION`, `DILEMMA_RESOLVED`, `ENGINEER_HIRED`, `UPGRADE_PURCHASED`, `INFRASTRUCTURE_NODE_PLACED`, `TRAFFIC_THROTTLED`, `AI_AUDITOR_VERDICT_APPLIED`) also carries `amount` (signed: negative = debit) and `balance_after`.

### 3.1 `INCIDENT_RAISED`
```json
{
  "service_id": "srv-payment",
  "severity": "P1_CRITICAL",
  "incident_id": "inc-a1b2c3"
}
```

### 3.2 `INCIDENT_ACKNOWLEDGED`
```json
{
  "incident_id": "inc-a1b2c3",
  "mtta_ticks": 4
}
```

### 3.3 `INVESTIGATION_STARTED`
```json
{
  "incident_id": "inc-a1b2c3"
}
```

### 3.4 `ROOT_CAUSE_IDENTIFIED`
```json
{
  "incident_id": "inc-a1b2c3",
  "line_id": "log-7e41c0d2",
  "wrong_attempts": 1,
  "accuracy": 0.78
}
```

### 3.5 `RUNBOOK_EXECUTED`
```json
{
  "action": "Rollback Canary",
  "service_id": "srv-payment",
  "incident_id": "inc-a1b2c3",
  "cost": 900.0,
  "tech_debt_delta": -1,
  "tech_debt_after": 30,
  "resolved_incidents": 1,
  "cause_category": "deploy_regression",
  "effectiveness": 1.0,
  "fully_resolved": true,
  "amount": -900.0,
  "balance_after": 186442.55
}
```
(`cause_category` is `null` while a scripted scenario is active, since the effectiveness matrix is bypassed.)

### 3.6 `DILEMMA_RESOLVED`
```json
{
  "dilemma_id": "dil-7c1e92ab",
  "choice_id": "decline",
  "auto_resolved": false,
  "budget_delta": 0.0,
  "tech_debt_delta": 0,
  "tech_debt_after": 31,
  "happiness_delta": -1.0,
  "reputation_delta": 3,
  "reputation_after": 53.0,
  "amount": 0.0,
  "balance_after": 187342.55
}
```

### 3.7 `AI_AUDITOR_VERDICT_APPLIED`
```json
{
  "incident_id": "inc-a1b2c3",
  "verdict": "JUSTIFIED",
  "proposed_amount": -1500.0,
  "eligible_amount": -1500.0,
  "amount": 1500.0,
  "balance_after": 188842.55
}
```
(`amount` is the negation of `eligible_amount`: a fine is a debit, a credit a positive movement.)

### 3.8 `SYSTEM_RESTORED`
```json
{
  "restored_tick": 142,
  "resumed_incidents": 1,
  "resumed_upgrades": 3,
  "resumed_infrastructure_nodes": 2,
  "resumed_dilemma": false
}
```

### 3.9 Scenario events
```json
[
{ "event_type": "THIRD_PARTY_PROVIDER_OUTAGE",
  "details": { "provider": "PayStream Inc. / SMSRelay", "affected_services": ["srv-payment", "srv-notify"], "estimated_recovery": "unknown", "status_page": "https://status.paystream.example.com" } },
{ "event_type": "THIRD_PARTY_PROVIDER_RECOVERED", "details": { "recovered_at_tick": 23 } },
{ "event_type": "DDOS_ATTACK_DETECTED", "details": { "attack_type": "volumetric_syn_flood", "target_service": "srv-api-gw", "estimated_gbps": 142 } },
{ "event_type": "DEPLOYMENT_REGRESSION_DETECTED", "details": { "commit_sha": "c3f8a12", "affected_services": ["srv-auth", "srv-search"], "regression_type": "memory_leak", "deploy_environment": "production" } }
]
```
(`affected_services` is serialized from a Python set, so the order of its elements is not guaranteed.)

### 3.10 Support events in a career run

These illustrative payloads show the decoded `details_json` from a first Help Desk victory at intern difficulty. The selected fields of each event include the logical tick, actor and flag. All three records refer to the same fictitious run. The [Help Desk rules](../../backend/app/engine/support/modes/help_desk.py) and [career rules](../../backend/app/engine/support/career.py) have independent version identifiers.

```json
[
  {
    "event_type": "SUPPORT_RUN_STARTED",
    "actor": "SUPPORT_DESK",
    "tick": 0,
    "compliance_flag": true,
    "details": {
      "run_id": "18a0c340aa17425ab9514d9eef3576bc",
      "mode_id": "help_desk",
      "difficulty": "intern",
      "variant": "career",
      "rules_version": "1.0.0"
    }
  },
  {
    "event_type": "SUPPORT_CAREER_SETTLED",
    "actor": "SUPPORT_DESK",
    "tick": 96,
    "compliance_flag": true,
    "details": {
      "run_id": "18a0c340aa17425ab9514d9eef3576bc",
      "xp_awarded": 100,
      "rank_after": "support_technician",
      "promoted": true,
      "rules_version": "career-1"
    }
  },
  {
    "event_type": "SUPPORT_RUN_FINISHED",
    "actor": "SUPPORT_DESK",
    "tick": 96,
    "compliance_flag": true,
    "details": {
      "run_id": "18a0c340aa17425ab9514d9eef3576bc",
      "outcome": "victory",
      "tick": 96
    }
  }
]
```

Variants are `standalone`, `career` and `daily_challenge`. Only the career variant can produce a career settlement. A receipt can award XP with `promoted=false`. The base game can end in `victory`, `defeat` or `abandoned`. For daily editions, consult `support_daily_attempts` for official or practice status, the extra goal and the final challenge result. A base-game victory alone does not establish a daily victory.

---

## 4. Query & Access Patterns

The compliance ledger is queried via SQLAlchemy through several access paths (none backed by a secondary index; the table is small per session and bounded by the single-session design):
1. **Dossier compilation** uses `_build_incident_dossier`. The incident query keeps rows from the incident's session with the exact `incident_id` and one of `TRAFFIC_THROTTLED`, `RUNBOOK_EXECUTED`, `UNATTENDED_ALERT_VIOLATION`, `ROOT_CAUSE_IDENTIFIED`, `INVESTIGATION_STARTED` or `AI_AUDITOR_VERDICT_APPLIED`. A second query selects session-wide context events between creation and resolution, or through `created_tick + 50` while the incident remains open.
2. **Idempotency Verification (`_verdict_already_applied`):** Queries for `event_type == 'AI_AUDITOR_VERDICT_APPLIED'` and checks in Python whether `details_json` contains the target `incident_id` (note: this query is not filtered by `session_id`).
3. **Session restore** selects up to 1,000 entries ordered by `timestamp DESC, id DESC` and reverses the selection in memory before reconstructing the financial ledger. The telemetry field `recent_audits` contains at most 15 entries.
