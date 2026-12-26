// mirrors backend/app/engine/support/run.py SupportRun.public_view() -- the public projection of a
// support game. The server never sends the correct answer, the future queue or another account's data.

export type SupportPriority = "P1" | "P2" | "P3" | "P4";
export type SupportTier = "N1" | "N2" | "N3";
export type SupportDifficulty = "intern" | "standard" | "chaos";
export type TicketStatus =
  | "new"
  | "triaged"
  | "waiting_user"
  | "assigned"
  | "in_progress"
  | "waiting_external"
  | "resolved"
  | "closed";
export type SupportCategory = "printing" | "access" | "workstation" | "sales" | "erp" | "network";
export type SupportQuestion = "scope" | "workaround" | "other_device" | "recent_change" | "identity" | "error_message" | "inspection";
export type UpdateTemplate = "acknowledge" | "investigating" | "workaround" | "eta" | "resolved_check";
export type EscalationReason = "needs_tier" | "needs_access" | "needs_specialist" | "second_opinion";
export type SupportAction =
  | "triage_ticket"
  | "publish_update"
  | "open_investigation"
  | "publish_group"
  | "ask_user"
  | "assign_ticket"
  | "start_work"
  | "escalate_ticket"
  | "apply_solution"
  | "schedule_break"
  | "abandon_run"
  | "dispatch_visit"
  | "recall_visit"
  | "order_part"
  | "collect_evidence"
  | "link_incident"
  | "unlink_incident"
  | "submit_hypothesis"
  | "apply_runbook"
  | "respond_event"
  | "page_specialist"
  | "handoff_shift"
  | "crisis_assign_lead"
  | "survival_call_reserve"
  | "survival_continue"
  | "survival_retire"
  | "hire_technician"
  | "train_technician"
  | "book_relief"
  | "fund_prevention"
  | "set_dispatch_policy"
  | "it_continue"
  | "sign_contract"
  | "offer_service_credit"
  | "inspect_segment"
  | "declare_outage"
  | "dispatch_repair"
  | "request_recovery";

export type FieldPart = "cartridge" | "video_cable" | "spare_reader" | "network_cable";
export type VisitPhase = "outbound" | "inspect" | "repair" | "test" | "return" | "done";

// M03: one trip of a technician (server-computed phases; repair/test times appear after inspection)
export interface FieldVisit {
  visit_id: string;
  ticket_id: string;
  agent_id: string;
  part_id: FieldPart;
  destination: string;
  location: "reception" | "station" | "rack";
  phase: VisitPhase;
  depart_tick: number;
  arrive_tick: number;
  inspect_end: number;
  repair_end?: number | null;
  test_end?: number | null;
  return_end: number | null;
  frees_at: number;
  travel: number;
  outcome: "fixed" | "wrong_part" | "recalled" | null;
  recalled: boolean;
  back_tick?: number;
}

export interface FieldModeState {
  base_node: string;
  stock: Record<FieldPart, { free: number; reserved: number; consumed: number; capacity: number }>;
  orders: { part_id: FieldPart; due_tick: number }[];
  restock_ticks: number;
  visits: FieldVisit[];
  parts: FieldPart[];
}

export interface SupportHistoryEntry {
  tick: number;
  kind: string;
  [key: string]: unknown;
}

export interface SupportSolutionOption {
  solution_id: string;
  min_tier: SupportTier;
  ticks: number;
  onsite: boolean;
}

export interface SupportTask {
  task_id: string;
  kind: string;
  start_tick: number;
  end_tick: number;
  agent_id?: string;
  ticket_id?: string;
  solution_id?: string;
  phase?: string;
  destination?: string;
}

export interface SupportTicket {
  ticket_id: string;
  report_id: string;
  requester: { id: string; name: string; sector: string };
  channel: "phone" | "chat" | "email" | "walk_in";
  category_declared: SupportCategory | null;
  priority_declared: SupportPriority | null;
  // effective impact once known (null in chaos until the reach is asked)
  impact: SupportPriority | null;
  impact_known: boolean;
  created_tick: number;
  response_due_tick: number;
  resolution_due_tick: number;
  first_response_tick: number | null;
  resolved_tick: number | null;
  closed_tick: number | null;
  status: TicketStatus;
  prev_status: TicketStatus | null;
  agent_id: string | null;
  last_agent_id: string | null;
  incident_id: string | null;
  min_tier: SupportTier;
  escalations: { tick: number; from_agent: string | null; target_tier: SupportTier; reason_id: EscalationReason }[];
  transfers: number;
  bad_escalations: number;
  attempts: number;
  refusals: number;
  confirmations: number;
  work_ticks: number;
  asked: SupportQuestion[];
  answers: { question_id: SupportQuestion; answer_id: string; tick: number }[];
  updates: UpdateTemplate[];
  pending_question: { question_id: SupportQuestion; answer_tick: number } | null;
  solution_task_id: string | null;
  last_solution_id: string | null;
  response_violated: boolean;
  resolution_violated: boolean;
  csat: number | null;
  history: SupportHistoryEntry[];
  solutions: SupportSolutionOption[];
  allowed_actions: SupportAction[];
  breach_risk: number | null;
  hints: { useful_question?: SupportQuestion; explain_priority?: SupportPriority; category?: SupportCategory; recommended_part?: FieldPart; suggested_tier?: SupportTier };
  task: SupportTask | null;
  // M03 field support
  destination?: { location: "reception" | "station" | "rack"; service: string | null; node: string };
  compatible_parts?: FieldPart[];
  reserved_part?: FieldPart | null;
  scheduled_visit_tick?: number | null;
  travel_ticks?: number;
  visit_id?: string | null;
  destination_busy_until?: number | null;
  visits?: number;
  // M02
  wave?: number;
  // M04 night shift
  night_kind?: "inherited" | "desk" | "wave" | "field" | "critical" | "vendor" | "extra";
  external_eta?: number | null;
  handoff_min_tier?: SupportTier;
  // M05/M07 management and M06 provider facts
  client_id?: string | null;
  contract_id?: string | null;
  onboarding?: boolean;
  erp_p1?: boolean;
  sector_move?: boolean;
  shared?: boolean;
  subscriber?: string;
  area?: string;
  waiting_other_fault?: boolean;
  // M08 crisis room: the outage whose recovery resolved the report
  resolved_by?: string | null;
  // M09 time attack
  estimate_ticks?: number | null;
  points?: number;
  clue_refs?: string[];
}

export interface SupportAgent {
  agent_id: string;
  name: string;
  tier: SupportTier;
  role: string;
  specialties: string[];
  work_mode: "onsite" | "remote";
  shift_state: string;
  energy: number;
  ticket_id: string | null;
  worked_ticks: number;
  service_ticks?: number;
  closed_count?: number;
  quality_count?: number;
  productivity_per_hour?: number | null;
  quality_pct?: number | null;
  metrics_since_tick?: number;
  seat: number;
  busy_reason: string | null;
  task: SupportTask | null;
  tired: boolean;
  // M03 field support
  visit?: FieldVisit | null;
  at_base?: boolean;
  // M04 night shift: the on-call N3 works from home
  remote?: boolean;
  on_call_status?: NightSpecialist["status"];
  arrival_tick?: number | null;
  coverage_end?: number | null;
  // M08 crisis room: an N2 enabled to lead and the incident they lead now
  lead_enabled?: boolean;
  leading?: string | null;
  // M10 survival: the team of the agent and whether they are off duty right now
  team?: "day" | "evening" | "night" | "reserve";
  off?: boolean;
  // M05/M07 management: daily wage (cents), training in progress, promotion and absence
  wage?: number;
  training_end?: number | null;
  promoted?: boolean;
  absent?: boolean;
}

export interface Ratio {
  value: number | null;
  numerator: number;
  denominator: number;
}

export interface SupportMetrics {
  tick: number;
  tickets_total: number;
  closed: number;
  sla: Ratio;
  csat: Ratio;
  tme_minutes: Ratio;
  tma_minutes: Ratio;
  lead_time_minutes: Ratio;
  fcr: Ratio;
  reopen_rate: Ratio;
  refusals_total: number;
  backlog: { open: number; overdue: number; oldest_ticket_id: string | null; by_priority: Record<SupportPriority, number> };
}

export interface SupportObjective {
  id: string;
  target: number;
  value: number | null;
  met: boolean;
  numerator?: number;
  denominator?: number;
  tickets?: string[];
}

export interface SupportEvent {
  seq: number;
  tick: number;
  kind: string;
  ticket_id?: string;
  agent_id?: string;
  data?: Record<string, unknown>;
}

export interface SupportInsight {
  incident?: string;
  id: string;
  count: number;
  tickets?: string[];
  effect: string;
  try: string;
}

export interface SupportResult {
  outcome: "victory" | "defeat" | "abandoned";
  finished_tick: number;
  objectives: SupportObjective[];
  metrics: SupportMetrics;
  insights: SupportInsight[];
  summary: Record<string, unknown>;
  decisions: number;
  score?: number;
}

export interface SupportState {
  run_id: string;
  mode_id: string;
  variant: "standalone" | "career" | "daily_challenge";
  rules_version: string;
  difficulty: SupportDifficulty;
  seed: number | null;
  mission_id: string | null;
  challenge_id: string | null;
  daily_kind?: "official" | "practice" | null;
  events_enabled?: boolean;
  revision: number;
  tick: number;
  end_tick: number;
  shift_index: number;
  shift_tick: number;
  // ticks in the current shift (M05/M07/M10: one working day or shift; otherwise the whole game)
  shift_length?: number;
  clock_minute: number;
  start_minute: number;
  // tick at which the wall clock shows start_minute (each working day of M05/M07 starts at 08:00)
  clock_origin?: number;
  phase: "running" | "finished";
  tickets: SupportTicket[];
  queue_order: string[];
  agents: SupportAgent[];
  metrics: SupportMetrics;
  objectives: SupportObjective[];
  events: SupportEvent[];
  allowed_actions: SupportAction[];
  questions: SupportQuestion[];
  mode_state: Record<string, unknown>;
  result: SupportResult | null;
}

export interface ModeDifficultyInfo {
  tickets?: number;
  staff?: SupportTier[];
  min_closed?: number;
  min_sla?: number;
  min_csat?: number;
  hints?: boolean;
  stock_per_part?: number;
  restock_ticks?: number;
  [key: string]: unknown;
}

export interface ModeCatalogEntry {
  mode_id: string;
  group: "support" | "operations" | "crisis" | "academy" | "classic" | "progression";
  rules_version: string;
  duration_ticks: number | null;
  real_seconds_1x: number | null;
  difficulties: Partial<Record<SupportDifficulty, ModeDifficultyInfo>>;
  capabilities: string[];
  reference_seed?: number;
  best?: Partial<Record<SupportDifficulty, Pick<SupportRecord, "outcome" | "closed" | "sla" | "csat" | "score" | "seed">>>;
}

export interface ModeCatalog {
  tick_seconds_1x: number;
  modes: ModeCatalogEntry[];
}

export interface CommandReceipt {
  command_id: string;
  run_id: string;
  revision: number;
  action: string;
  tick: number;
  events: SupportEvent[];
}

export interface SupportRecord {
  run_id: string;
  mode_id: string;
  variant: string;
  difficulty: SupportDifficulty;
  rules_version: string;
  seed: number;
  outcome: string;
  finished_tick: number;
  closed: number;
  sla: number | null;
  csat: number | null;
  score: number | null;
  position: number | null;
  daily: Pick<DailyAttempt, "kind" | "status" | "date" | "points" | "extra_met"> | null;
  recorded_at: string | null;
  result: SupportResult;
}

// M02 technical investigation (B04 correlation). The true cause never appears here.
export interface Observation {
  obs_id: string;
  source: "change_history" | "metrics" | "logs";
  wave: number;
  service: string;
  signal: string;
  lines: string[];
  tick: number;
}

export interface Investigation {
  incident_id: string;
  wave: number | null;
  origin: string;
  status: "open" | "stabilizing" | "recovered";
  links: string[];
  evidence: string[];
  hypothesis: { cause_id: string; evidence_ids: string[]; status: "sustained" | "contradicted"; contradiction?: string; tick: number } | null;
  lead_agent_id: string | null;
  runbook_task_id: string | null;
  runbook_attempts: { runbook_id: string; tick: number; ok: boolean }[];
  recovered_tick: number | null;
  opened_tick: number;
  service?: string;
}

export interface InvestigationModeState {
  investigations: Investigation[];
  observations: Observation[];
  waves: { index: number; tick: number; incident_id: string | null }[];
  causes: string[];
  runbooks: string[];
  sources: string[];
  suggestions: { key: string; tickets: string[]; reason: string }[];
}

// B04 deck of unexpected events (help desk training)
export interface DeckEvent {
  ticket_ids?: string[];
  part?: FieldPart;
  route_available?: boolean;
  part_available?: boolean;
  credit_cents?: number;
  contract_id?: string;
  target_shift?: number;
  client_id?: string;
  incident_id?: string;
  event_id: string;
  code: string;
  warning_tick: number;
  start_tick: number;
  deadline_tick: number;
  options: string[];
  default_option: string;
  status: "warned" | "open" | "resolved";
  choice: string | null;
  auto: boolean;
  effect: Record<string, unknown> | null;
}

// M11 IT career (server-confirmed; the client never computes XP or a promotion)
export interface CareerRequirement {
  requirement_id: string;
  mode_id: string;
  measure: string | null;
  minimum: number;
  met: boolean;
  available: boolean;
}

export interface CareerMission {
  mission_id: string;
  rank_id: string;
  xp_required: number;
  xp_missing: number;
  requirements: CareerRequirement[];
  rewards: string[];
  available: boolean;
  blocked_reason: "version_limit" | null;
}

export interface CareerCondition {
  requirement_id: string;
  measure: string | null;
  minimum: number;
  value: number | null;
  victory: boolean;
  met: boolean;
}

export interface CareerReceipt {
  run_id: string;
  mission_id: string;
  mode_id: string;
  difficulty: SupportDifficulty;
  outcome: "victory" | "defeat" | "abandoned";
  xp_before: number;
  xp_awarded: number;
  xp_after: number;
  rank_before: string;
  rank_after: string;
  promoted: boolean;
  rewards: string[];
  conditions: CareerCondition[];
  reason: "mission_outdated" | "learning_already_paid" | "abandoned" | "xp_short" | "condition_missing" | null;
  rules_version: string;
  acknowledged: boolean;
  recorded_at: string | null;
}

export interface CareerRank {
  rank_id: string;
  xp: number;
  mission_id: string | null;
  rewards: string[];
  stage: "initial" | "complete";
}

export interface CareerView {
  started: boolean;
  player_id: string;
  ladder: CareerRank[];
  victory_xp: Record<SupportDifficulty, number>;
  learning_xp: number;
  rules_version: string;
  rank_id?: string;
  rank_index?: number;
  xp?: number;
  milestones?: { kind: "rank" | "requirement"; rank_id?: string; requirement_id?: string; run_id: string | null }[];
  rewards?: string[];
  progress?: string[];
  intro_pending?: boolean;
  next_mission?: CareerMission | null;
  complete?: boolean;
  retrospective?: CareerRetrospective | null;
  learning_paid?: string[];
  pending_receipt?: CareerReceipt | null;
  history?: { page: number; page_size: number; total: number; items: CareerReceipt[] };
}

// M04 night shift
export interface NightSpecialist {
  status: "on_call" | "paged" | "covering";
  pages_left: number;
  wait: number;
  paged_tick: number | null;
  arrival_tick: number | null;
  coverage_end: number | null;
  pages: { tick: number; reason_id: string; arrival_tick: number }[];
}

export interface HandoffEntry {
  ticket_id: string;
  next_owner_id: string;
  next_action_id: string;
  follow_up_tick: number;
  version?: number;
  tick?: number;
  attached?: {
    priority: string;
    status: string;
    history_len: number;
    last_diagnosis: { kind: string; id: string } | null;
    remaining_ticks: number;
    resolution_due_tick: number;
    external_eta: number | null;
  };
}

export interface NightHandoff {
  open: boolean;
  opens_tick: number;
  versions: { version: number; tick: number; tickets: string[] }[];
  entries: Record<string, HandoffEntry>;
  status: { required: string[]; missing: string[]; stale: string[]; ok: string[]; complete: boolean };
  actions: string[];
  window: [number, number];
  next_shift: { owner_id: string; name: string; tier: SupportTier }[];
  changed_since_last: string[];
}

export interface NightModeState extends InvestigationModeState, FieldModeState {
  day: number;
  date_change_tick: number;
  specialist: NightSpecialist;
  page_reasons: string[];
  warning: { tick: number; kind: string } | null;
  handoff: NightHandoff;
  vendor_eta_tick: number;
}

// M09 time attack: four fixed waves, a live estimate and the score settled once by the server
export interface TimeScore {
  service: number;
  reopenings: number;
  penalty: number;
  time_bonus: number;
  total: number;
  closed_on_time: number;
  closed_late: number;
}

export interface TimeWave {
  index: number;
  tick: number;
  count: number;
  released: boolean;
  tickets: string[];
}

export interface TimeModeState {
  script_version: string;
  ticks_left: number;
  final_minutes: boolean;
  waves: TimeWave[];
  next_wave: { index: number; tick: number; count: number } | null;
  released: number;
  total: number;
  goals: { min_closed: number; min_sla: number };
  open_p1: string[];
  estimate: TimeScore | null;
  score: TimeScore | null;
  final_tick: number | null;
  end_reason: "all_closed" | "time_up" | null;
}

// M08 crisis room: an investigation with a lead, staged public updates and two deadlines
export interface CrisisIncident extends Investigation {
  signal: string;
  lead: string | null;
  ack_tick: number | null;
  stages: Record<string, number>;
  first_update_due: number;
  restore_due: number;
  healthy: number;
  mitigation_tick: number | null;
  fixed_tick: number | null;
  relapses: number;
  penalties: { tick: number; incident_id: string; kind: string; points: number }[];
  lead_history: { tick: number; agent_id: string; previous: string | null }[];
  next_due: { kind: "first_update" | "restore"; tick: number } | null;
  stage_ready: string | null;
}

export interface CrisisScore {
  restored_on_time: number;
  first_updates_on_time: number;
  closed_in_sla: number;
  confidence: number;
  total: number;
  restore_minutes: number;
}

export interface CrisisModeState extends Omit<InvestigationModeState, "investigations"> {
  investigations: CrisisIncident[];
  script_version: string;
  confidence: number;
  min_confidence: number;
  losses: { tick: number; incident_id: string; kind: string; points: number }[];
  leads: string[];
  stages: string[];
  incidents_total: number;
  incidents_started: number;
  estimate: CrisisScore | null;
  score: CrisisScore | null;
  end_reason: string | null;
  service_status: Record<string, "down" | "degraded">;
}

// M10 survival: the endless operation (stability, tokens, reserve, hand-off and summaries)
export type SurvivalKind = "day" | "evening" | "night";

export interface SurvivalScore {
  shifts_complete: number;
  closed_in_sla: number;
  crises_on_time: number;
  stability: number;
  reopenings: number;
  total: number;
}

export interface SurvivalSummaryRow {
  shift: number;
  kind: SurvivalKind;
  tick: number;
  stability: number;
  bonus: number;
  token_refill: number;
  tokens: number;
  sla_delays: number;
  open: string[];
  open_p1: string[];
  handoff_complete: boolean;
  next_wave_tick: number;
  next_kind: SurvivalKind;
}

export interface SurvivalModeState extends Omit<CrisisModeState, "score" | "estimate" | "confidence" | "min_confidence" | "losses"
  | "incidents_total" | "incidents_started"> {
  shift: number;
  kind: SurvivalKind;
  phase: "active" | "summary";
  origin: number;
  local_tick: number;
  day: number;
  stability: number;
  debits: { tick: number; key: string; reason: string; points: number; ticket_id?: string; incident_id?: string }[];
  tokens: number;
  max_tokens: number;
  reserve: { status: "available" | "en_route" | "active"; arrival_tick: number | null; accept_until: number | null };
  reserve_id: string;
  queue: { open: number; limit: number };
  next_wave_tick: number | null;
  wave_size: number;
  handoff: {
    open: boolean;
    opens_tick: number;
    versions: number;
    saved_tick: number | null;
    window: [number, number];
    next_team: { owner_id: string; name: string; tier: SupportTier }[];
    actions: string[];
    required: string[];
    missing: string[];
    stale: string[];
    complete: boolean;
  };
  specialist: { agent_id: string; status: "on_call" | "paged" | "covering"; wait: number; pages_left: number;
    arrival_tick: number | null; coverage_end: number | null } | null;
  page_reasons: string[];
  summaries: SurvivalSummaryRow[];
  retire_blockers: string[];
  counters: Record<string, number>;
  collapse: { reason: "queue" | "stability"; tick: number; open?: number; limit?: number } | null;
  estimate: SurvivalScore | null;
  score: SurvivalScore | null;
}

// M05 IT management / M07 support company (amounts are BRL cents)
export interface LedgerEntry {
  key: string;
  tick: number;
  kind: string;
  cents: number;
  balance: number;
  client?: string;
  contract?: string;
}

export interface ManagementContract {
  contract_id: string;
  client_id: string;
  monthly: number;
  daily: number;
  sla: number;
  status: "active" | "at_risk" | "pending" | "cancelled";
  streak: number;
  reason: string[] | null;
  credit_used: boolean;
  start_shift: number;
  ended_shift: number | null;
  billed: number;
}

export interface ManagementOffer {
  offer_id: string;
  client_id: string;
  users: number;
  monthly: number;
  daily: number;
  fee: number;
  volume: number;
  sla: number;
  missing: string[];
  starts: number;
}

export interface ManagementReview {
  contract_id: string;
  client_id: string;
  sla: number | null;
  csat: number | null;
  verdict: "good" | "bad" | "neutral";
  reasons: string[];
}

export interface ManagementReport {
  shift: number;
  morale_before: number;
  morale: number;
  changes: { reason: string; points: number }[];
  balance: number;
  announce: string | null;
  projection: { remaining_shifts: number; final_balance: number };
  revenue?: number;
  reviews?: ManagementReview[];
}

export interface ManagementModeState {
  events?: DeckEvent[];
  shift: number;
  month_shifts: number;
  month?: number;
  phase: "active" | "summary";
  origin: number;
  balance: number;
  budget: number;
  payroll: number;
  ledger: LedgerEntry[];
  morale: number;
  dispatch_policy: string;
  policies: string[];
  prevention: Record<string, { from_shift: number }>;
  avoided: number;
  hires: { level: string; shift: number; agent_id?: string }[];
  relief_used: boolean;
  shift_reports: ManagementReport[];
  projection: { remaining_shifts: number; final_balance: number; future_payroll: number };
  prices: { hire: Record<"N1" | "N2" | "N3", number>; train: number; relief: Record<"N1" | "N2", number>; prevention: number };
  max_staff: number;
  next_shift_events: string[];
  end_reason: string | null;
  result_parts: {
    balance: number;
    spent?: Record<string, number>;
    expenses?: Record<string, number>;
    avoided?: number;
    profit?: number;
    revenue?: number;
    delays?: { reason: string; count: number }[];
    cancelled?: { contract_id: string; client_id: string; monthly_lost: number }[];
    months?: { month: number; balance: number }[];
  } | null;
  // M07 only
  contracts?: ManagementContract[];
  offers?: ManagementOffer[];
  reputation?: number;
  monthly?: number;
  profit?: number;
}

// M06 internet provider (fictitious network; amounts in BRL cents)
export interface IspReading {
  reading_id: string;
  segment: string;
  tick: number;
  signal: string;
  agent_id: string;
}

export interface IspOutage {
  incident_id: string;
  segment: string;
  signal: string;
  declared_tick: number;
  status: "open" | "restored";
  links: string[];
  updates: { tick: number; template_id: string; reached: string[] }[];
  restored_tick: number | null;
  mission_id: string | null;
  recovery: string | null;
  areas: string[];
}

export interface IspMission {
  mission_id: string;
  incident_id: string;
  segment: string;
  arrive_tick: number;
  repair_end: number;
  back_tick: number;
  phase: "outbound" | "repair" | "return" | "done";
}

export interface IspModeState {
  areas: Record<string, number>;
  segments: { segment_id: string; areas: string[]; last_reading: IspReading | null }[];
  readings: IspReading[];
  outages: IspOutage[];
  missions: IspMission[];
  crew: { crew_id: string; status: "base" | "mission"; mission_id: string | null; mission: IspMission | null };
  balance: number;
  budget: number;
  prices: { failover: number; failover_ticks: number; provider_ticks: number };
  impact: number;
  max_impact: number;
  availability: number;
  offline_now: number;
  offline_by_area: Record<string, number>;
  impact_log: { tick: number; offline: number }[];
}

// M12 daily challenge (server-decided edition; points and dates come from the server)
export interface DailyEdition {
  challenge_id: string;
  date: string;
  row: number;
  code: string;
  mode_id: string;
  seed: number;
  difficulty: "standard";
  rules_version: string;
  extra: { fact: string; minimum: number };
}

export interface DailyAttempt {
  run_id: string;
  challenge_id: string;
  date: string;
  mode_id: string;
  rules_version: string;
  kind: "official" | "practice";
  status: "running" | "victory" | "defeat" | "abandoned";
  base_outcome: string | null;
  extra_met: boolean;
  challenge_won: boolean;
  points: number;
  closed_in_sla: number;
  closed_late: number;
  reopenings: number;
  final_tick: number | null;
}

export interface DailyView {
  server_time: string;
  next_change: string;
  edition: DailyEdition;
  official_available: boolean;
  official_attempt: DailyAttempt | null;
  streak: number;
  history: DailyAttempt[];
  best: DailyAttempt[];
  board: "mine";
}

export interface CareerRetrospective {
  attempts: number;
  victories: number;
  xp: number;
  started_at: string | null;
  finished_at: string | null;
  promotions: { rank_id: string; mode_id: string; difficulty: string; recorded_at: string | null }[];
  by_mode: Record<string, { attempts: number; victories: number }>;
}
