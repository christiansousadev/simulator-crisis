# Governance and Compliance Controls

**Document ID:** IZ-GOV-03  
**Classification:** Internal Controls Framework / Compliance Package Exhibit C  
**Alignment claimed:** SOX-404 (Section 404 internal-control-over-financial-reporting principles, applied to simulated financial state), SOC 2 Type II (Trust Services Criteria: Processing Integrity, Availability), ISO/IEC 27001 (Annex A control themes: logging and monitoring, A.8.15)  
**Scope limitation:** This document evaluates the completeness, immutability, and traceability of the *action ledger*. It does not assert compliance with multi-tenant authentication, encryption-at-rest, or RBAC — those boundaries are recorded explicitly in Document 01, § 5.3, and are out of scope by design.  
**Status:** Implementado (Revisão Técnica Atualizada)  
**Last updated** · 22 December 2026

The October 2026 review documented 38 event types and nine actors. The [current ledger dictionary](../specs/AUDIT_LEDGER_DATA_DICTIONARY.md) covers 39 event types emitted today and two retained for historical hardware operations. The tenth actor, `SUPPORT_DESK`, records support games and career settlements.

---

## Revisão de 22/12/2026 · Integridade de decisões de suporte

Recibos persistentes evitam duplicação de cobrança. O servidor concede XP e reserva uma tentativa oficial por edição para cada perfil local ou conta hospedada. A API recusa gravações de uma tentativa diária em slots manuais e impede que um carregamento substitua uma tentativa em curso. A [homologação de recuperação](../reports/implementacoes/Q01/README.md) usa duas contas fictícias e armazenamento descartável.

O [simulador](../../backend/app/engine/simulator.py) usa `SUPPORT_DESK` para registrar início, liquidação de carreira e encerramento em `audit_logs`. A conciliação usa `details_json.run_id`. Os recibos de comandos ficam em `support_command_receipts`, os resultados em `support_run_records`, os créditos de carreira em `support_career_receipts` e as tentativas diárias em `support_daily_attempts`. Ao restaurar um slot, essas tabelas preservam o histórico permanente da conta. A [política de B01](../reports/implementacoes/B01/README.md) explica a invalidação das decisões da linha de tempo descartada.

## Revisão de 12/12/2026 — Rastreabilidade de decisões e retomadas

O evento `STATUS_PAGE_UPDATED` registra a comunicação ao público durante um incidente. A avaliação da mensagem usa o estágio do incidente em `backend/app/engine/war_room.py`. Uma comunicação verdadeira e uma comunicação prematura podem produzir efeitos diferentes sobre satisfação e reputação.

Ao revisar uma partida retomada, separe os eventos da sessão ativa em `audit_logs` do resumo com checksum dos eventos em `archived_audit_ledgers`. O carregamento de uma posição pode substituir os eventos ativos. A preservação depende do arquivo feito por `_archive_session_ledger()`. Estes controles pertencem à simulação e não constituem certificação de conformidade.

---

## 1. Internal Controls Framework

### Control Objective 1 — Audit Trail Completeness

**Control statement** · The engine appends a row to `audit_logs` for each event listed below. The table also identifies two legacy event types that can still appear in older saves. Support decisions have separate receipts identified by player, run and command.

**Design of the control** · `SimulationEngine._log_audit_event` creates an in-memory entry and adds the corresponding `AuditLog` row to the current database transaction. A support start is committed with its initial state. When a run ends, `_record_support_result()` checks the permanent result by `run_id` before writing a new result. Any career settlement, daily result and terminal audit events share the transaction. Reaching the end again from an older slot cannot create another credit for that run.

| Trigger | Call site | Event logged | Compliance Flag |
|---|---|---|---|
| Stochastic failure triggers outage | `_trigger_service_failure()` | `INCIDENT_RAISED` | `True` |
| Operator acknowledges incident | `acknowledge_incident()` | `INCIDENT_ACKNOWLEDGED` | `True` |
| Operator initiates investigation | `submit_triage()` | `INVESTIGATION_STARTED` | `True` |
| Log triage identifies correct root cause | `submit_triage()` | `ROOT_CAUSE_IDENTIFIED` | `True` |
| Operator executes runbook action | `apply_mitigation()` | `RUNBOOK_EXECUTED` | `True` |
| Operator resolves CAB dilemma (or the decision window expires and the default choice is applied, actor `BOARD_OF_DIRECTORS`) | `_apply_dilemma_choice()` | `DILEMMA_RESOLVED` | `choice["tech_debt_delta"] <= 5` |
| CAB dilemma choice opens a temporary hazard window | `_apply_dilemma_choice()` | `ELEVATED_RISK_WINDOW_OPENED` | `False` |
| Periodic CAB dilemma offered | `_evaluate_cab_dilemma()` | `DILEMMA_OFFERED` | `True` |
| Operator purchases tech-tree upgrade | `purchase_upgrade()` | `UPGRADE_PURCHASED` | `True` |
| Legacy infrastructure placement | Historical saves only | `INFRASTRUCTURE_NODE_PLACED` | `True` |
| Legacy infrastructure removal | Historical saves only | `INFRASTRUCTURE_NODE_REMOVED` | `True` |
| Operator hires an engineer | `hire_engineer()` | `ENGINEER_HIRED` | `True` |
| Operator rotates engineer shift | `rotate_shift()` | `SHIFT_ROTATED` | `True` |
| Engineer reaches a new level | `_award_engineer_xp()` | `ENGINEER_LEVELED_UP` | `True` |
| Operator throttles traffic | `throttle_service()` | `TRAFFIC_THROTTLED` | `True` |
| Operator posts an incident update | `post_status_update()` | `STATUS_PAGE_UPDATED` | `truthful` |
| Scripted chaos drill injects failure | `ChaosEngineeringDrillScenario.on_tick()` | `CHAOS_STRIKE` | `True` |
| Ransomware initial entry point identified | `RansomwareInfiltrationScenario.on_start()` | `PATIENT_ZERO_IDENTIFIED` | `False` |
| DDoS attack detected at scenario start | `DdosGlobalScenario.on_start()` | `DDOS_ATTACK_DETECTED` | `True` |
| Bad deployment detected at scenario start | `DeploymentRollbackScenario.on_start()` | `DEPLOYMENT_REGRESSION_DETECTED` | `True` |
| Deployment scenario second wave (no triage by tick 20) | `DeploymentRollbackScenario.on_tick()` | `SECOND_REGRESSION_WAVE` | `True` |
| Third-party provider outage begins | `ThirdPartyOutageScenario.on_start()` | `THIRD_PARTY_PROVIDER_OUTAGE` | `False` |
| Third-party provider recovers | `ThirdPartyOutageScenario.on_tick()` | `THIRD_PARTY_PROVIDER_RECOVERED` | `True` |
| Scenario concludes (win or loss) | `_evaluate_session_status()` | `SCENARIO_CONCLUDED` | `outcome["compliant"]` |
| Quiet period refactor cycle completes | `_apply_quiet_period_refactor()` | `PROACTIVE_REFACTOR_CYCLE` | `True` |
| Monthly survival milestone reached | `_evaluate_session_status()` | `MONTHLY_AUDIT_CYCLE_SURVIVED` | `True` |
| Achievement unlock condition met | `_evaluate_achievements()` | `ACHIEVEMENT_UNLOCKED` | `True` |
| Operator spends prestige points on a cosmetic | `unlock_cosmetic()` | `COSMETIC_UNLOCKED` | `True` |
| Post-mortem interview turn completed | `_persist_interview_event()` | `AI_AUDITOR_INTERVIEW_TURN` | `verdict != "NON_COMPLIANT"` |
| AI auditor applies financial verdict | `apply_interview_verdict()` | `AI_AUDITOR_VERDICT_APPLIED` | `verdict != "NON_COMPLIANT"` |
| Error budget exhausted | `_evaluate_feature_freeze()` | `FEATURE_FREEZE_ENGAGED` | `False` |
| Error budget recovered | `_evaluate_feature_freeze()` | `FEATURE_FREEZE_LIFTED` | `True` |
| Effective MTTA of an unacknowledged incident reaches 12 ticks (every tick thereafter) | `_progress_incidents()` | `UNATTENDED_ALERT_VIOLATION` | `False` |
| Rolling window SLA falls below 99.00% (after 24-tick grace period) | `_evaluate_session_status()` | `SLA_BREACH_EMERGENCY_SANCTION` | `False` |
| Budget reaches zero | `_evaluate_session_status()` | `BANKRUPTCY_LIQUIDATION` | `False` |
| Session restored from snapshot | `_try_restore_from_snapshot()` | `SYSTEM_RESTORED` | `True` |
| Incompatible snapshot schema quarantined | `_try_restore_from_snapshot()` | `SNAPSHOT_VERSION_MISMATCH` | `False` |
| A replacement session has an outgoing ledger summary | `_persist_bootstrap()` | `SESSION_ARCHIVED_AND_PURGED` | `True` |
| A support run opens in pause | `start_support_mode()` | `SUPPORT_RUN_STARTED` | `True` |
| A completed career attempt produces a receipt | `_record_support_result()` | `SUPPORT_CAREER_SETTLED` | `receipt["promoted"]` |
| A support run receives its first permanent result | `_record_support_result()` | `SUPPORT_RUN_FINISHED` | `outcome == "victory"` |

**Evidence available during play** · `GET /api/audits` exposes the current in-memory list. After a restart, that list begins with up to 1,000 restored entries. `TICK_BROADCAST.recent_audits` contains only the last 15 entries. Use the persisted ledger when examining earlier events of the active session.

**Explicit exclusion.** Routine per-tick state snapshots (`_persist_snapshot_data`), passive operational burn, and tick-by-tick incident surcharges do **not** generate individual audit events. Routine burn and per-tick surcharges are accounted for in the durable session cash balance (`GameSession.budget`) and per-incident accruals (`Incident.accrued_surcharge`); recording every tick would flood the ledger with non-decisional noise.

### Control Objective 2 — Segregation of Duties and Traceability

**Actor taxonomy** · The ten actors below identify the source of an event. Interview events use `AUDIT_SYSTEM`. A support event identifies the simulation component and uses a separate run identifier for correlation.

| Actor | Nature | Scope of Authority |
|---|---|---|
| `VP_OF_INFRA` | Human operator | Incident acknowledgment, triage, runbooks, throttling, status updates, upgrades, hiring, shift rotation, cosmetic unlocks and CAB decisions. Older saves may include hardware placement or removal. |
| `AUTOMATED_MONITOR` | System telemetry | Automated alert generation (`INCIDENT_RAISED`), chaos strikes (`CHAOS_STRIKE`), security detection (`PATIENT_ZERO_IDENTIFIED`) and the deployment scenario's `SECOND_REGRESSION_WAVE`. |
| `AUDIT_SYSTEM` | System compliance | Automated policy enforcement: MTTA unattended violations, SLA breach emergency sanctions, feature freeze triggers, risk windows, scenario outcomes, monthly survival, achievements, and the AI auditor's interview turns and verdict enforcement. |
| `BOARD_OF_DIRECTORS` | Corporate authority | Financial liquidation (`BANKRUPTCY_LIQUIDATION`), offering CAB dilemmas (`DILEMMA_OFFERED`), and auto-resolving expired dilemmas (`DILEMMA_RESOLVED` with `auto_resolved=true`). |
| `PLATFORM_TEAM` | Background engineering | Proactive technical debt refactoring cycles (`PROACTIVE_REFACTOR_CYCLE`). |
| `PLATFORM` | Core runtime platform | State restoration, snapshot quarantine, session archival and engineer level changes. |
| `EXTERNAL_MONITOR` | Simulated vendor/status-page monitor | Third-party provider outage and recovery notices (`THIRD_PARTY_PROVIDER_OUTAGE`, `THIRD_PARTY_PROVIDER_RECOVERED`). |
| `CI_PIPELINE` | Simulated CI/CD system | Bad-deployment detection at the start of the Deployment Rollback scenario (`DEPLOYMENT_REGRESSION_DETECTED`). |
| `BORDER_FIREWALL` | Simulated perimeter defence | DDoS detection at the start of the DDoS Global scenario (`DDOS_ATTACK_DETECTED`). |
| `SUPPORT_DESK` | Support simulation | `SUPPORT_RUN_STARTED` identifies the base mode, difficulty, variant and rules. `SUPPORT_CAREER_SETTLED` gives the XP awarded, rank after settlement, promotion flag and career rules. `SUPPORT_RUN_FINISHED` gives the outcome and final tick. Each payload includes `run_id`. |

**Traceability chain** · Each `AuditLog` row stores `id`, `session_id`, `tick`, `timestamp` (UTC at insertion), `actor`, `event_type`, `compliance_flag` and the structured `details_json` payload. `tick` is the engine clock when the event is created, including interview turns. Several events can share one tick. The archive orders rows by timestamp and ID. Section 3.10 of the [data dictionary](../specs/AUDIT_LEDGER_DATA_DICTIONARY.md) illustrates the three support payloads.

### Control Objective 3 — Incident SLA Adherence & Non-Repudiation

**Enforcement:**
- Para um incidente `active`, compare `mtta_seconds` com `_breach_threshold(inc)` em cada tick. O limite base de 12 recebe dois ticks extras com APM e um com qualidade de especialista de pelo menos 0,70.
- Each unattended tick emits an `UNATTENDED_ALERT_VIOLATION` with `compliance_flag=False` and levies a \$4,500 fine. The tested MTTA is the *effective* MTTA (reduced by 2 with `apm_tracing` and by a further 1 with a specialist of quality $\ge 0.70$ on the service; see Document 02, § 0).
- MTTA and MTTR advance in whole ticks. Acknowledging an incident freezes MTTA. Resolving an incident freezes MTTR and halts surcharge accumulation.

**Compliance flag semantics**

In support games, the start flag is always true. A settlement flag records promotion, so a valid attempt can award XP with a false flag. The finish flag records victory in the base game. Defeat and abandonment set it to false. A daily challenge can miss its extra goal despite a true finish flag. Use the edition's `challenge_won` field to evaluate that goal together with the base outcome.

Classic events follow their own rules.
- `compliance_flag=True`: Actions executed within compliance policy or positive system achievements.
- `compliance_flag=False`: Policy violations and adverse events (unattended alerts, regulatory SLA breaches, feature freezes, elevated-risk windows, bankruptcy, `NON_COMPLIANT` AI auditor findings, incompatible snapshot schema mismatches, a ransomware patient zero, a vendor outage, CAB choices that add more than 5 TDI, and scenario conclusions whose outcome is not compliant).

---

## 2. Ledger Tamper-Evident Design

### 2.1 Session and archive lifecycle

During ordinary play the engine appends events. Reset, replacement, slot restoration and quarantine change which rows belong to the active session.

**Reset and replacement** · `POST /api/session/reset` and `POST /api/modes/start` call `_persist_bootstrap()`. Before deleting the outgoing session, `_archive_session_ledger()` saves the event counts by type, final tick, status, budget, incident count and a SHA-256 checksum in `archived_audit_ledgers`. The summary survives the deletion. It cannot reconstruct the individual rows. An empty session at tick zero produces no summary.

The ORM cascade removes the outgoing session's services, incidents, audit rows, upgrades, dilemma events, engineers and infrastructure nodes. If there is a summary, the new ledger opens with `SESSION_ARCHIVED_AND_PURGED`. Career records, support results, command receipts and daily reservations live outside this cascade. Existing post-mortem reports and interviews remain in their respective folders.

**Slot restoration** · [The save handler](../../backend/app/api/v1/saves.py) archives the outgoing ledger when applicable, then replaces the active child records with the checkpoint's records inside the restore transaction. A successful restore adds `SYSTEM_RESTORED`. The checkpoint can therefore contain earlier events with the same IDs. Reconcile by event ID before combining a snapshot with another copy of those rows. A rejected slot leaves the active session intact.

**Incompatible snapshot on startup** · [The simulator](../../backend/app/engine/simulator.py) handles an incompatible session schema and an invalid support block in `_try_restore_from_snapshot()`.

1. The engine writes `SNAPSHOT_VERSION_MISMATCH` under `PLATFORM` with a false flag. The payload contains `found_version` and `expected_version`. For an invalid support block these are `"support"` and `"support-1"`.
2. The engine derives `token = uuid.uuid4().hex[:12]` and `quarantine_id = f"{self.session_id[:10]}-incompatible-{token}"`. It moves each service into the quarantined session with the ID `f"{token}-{old_id}"` and updates the associated incident and engineer references.
3. The session, incidents, audit rows, engineers, upgrades, dilemmas and infrastructure nodes move under the quarantine ID. The mismatch event remains with this history. The original session identifier is available for a fresh bootstrap.

### 2.2 Audit trail export and examination

The [audit router](../../backend/app/api/v1/audits.py) provides six operations.

| Operation | Evidence or action |
| --- | --- |
| `GET /api/audits` | The engine's current in-memory ledger. The restore limit is described in section 1. |
| `GET /api/audits/postmortem/{incident_id}` | Builds an incident report from the shared dossier and saves the Markdown in the account's reports folder. |
| `GET /api/audits/postmortem/{incident_id}/export-pdf` | Exports an executive PDF with a 16-character checksum of its facts. |
| `POST /api/audits/postmortem/{incident_id}/interview` | Conducts a rate-limited interview turn based on the same dossier, recording the response source and verdict in `AI_AUDITOR_INTERVIEW_TURN`. |
| `GET /api/audits/postmortem/{incident_id}/interview` | Returns a stored transcript and the latest verdict state without calling the model. |
| `POST /api/audits/postmortem/{incident_id}/interview/apply-verdict` | Applies the eligible fine or credit once and records `AI_AUDITOR_VERDICT_APPLIED`. |

For support games, use [the support API](../../backend/app/api/v1/support.py) to review terminal results at `GET /api/support/records`, career receipts at `GET /api/support/career` and the daily outcome at `GET /api/support/daily`. These views require the active profile's `player_id` within the current account database. Support milestones have no incident ID and are excluded from the classic incident dossier.
