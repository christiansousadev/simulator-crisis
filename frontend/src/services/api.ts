// thin rest client for the incidentzero simulation backend

import {
  AchievementCatalogEntry,
  ActiveScenario,
  AuditLogEntry,
  CareerRecord,
  CareerSummary,
  CausalChain,
  CosmeticCatalogEntry,
  CustomScenarioConfig,
  DifficultyId,
  DifficultyPresetInfo,
  Engineer,
  Incident,
  LogLine,
  SaveSlot,
  ScenarioCatalogEntry,
  TelemetryState,
  Upgrade,
} from "../types/game";
import type { DailyView, CareerView, CommandReceipt, ModeCatalog, SupportDifficulty, SupportRecord, SupportState } from "../types/support";
import { getOrCreatePlayerId } from "../utils/playerId";

import { hosted, session } from "./access";

const base = hosted ? `/play/${session?.binding ?? "locked"}` : "";
const API_URL = hosted ? base : import.meta.env.VITE_API_URL || "http://localhost:8000";
export const WS_URL = hosted ? `wss://${location.host}${base}/ws/telemetry` : import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws/telemetry";

// carries the http status (and Retry-After when the browser may read it) so callers can tell a
// missing llm key (503) or a rate limit (429) from a plain failure; still an Error with the backend's message
export class ApiError extends Error {
  status: number;
  retryAfterSeconds: number | null;
  code: string | null = null;
  params: Record<string, unknown> = {};
  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (hosted && response.status === 401) location.reload();
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const retryAfter = Number(response.headers?.get?.("Retry-After"));
    const coded = body.detail && typeof body.detail === "object" && typeof body.detail.code === "string" ? body.detail : null;
    const error = new ApiError(
      typeof body.detail === "string" && body.detail ? body.detail : coded ? coded.code : `Request failed: ${response.status}`,
      response.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null
    );
    // support routes answer with a stable, localizable code (see i18n/supportStrings errors)
    if (coded) {
      error.code = coded.code;
      error.params = coded.params ?? {};
    }
    throw error;
  }
  return response.json() as Promise<T>;
}

export type AuditorVerdict = "PENDING" | "VALID" | "JUSTIFIED" | "NON_COMPLIANT";

// backend-clamped figures only: regulatory_fine_adjustment is positive for a fine, negative for a credit
export interface InterviewTurnResponse {
  incident_id: string;
  reply: string;
  verdict: AuditorVerdict;
  regulatory_fine_adjustment: number;
  adjustment_cap?: number;
  applied?: boolean;
  transcript_turn: number;
  // "offline" when the deterministic rules auditor answered (no LLM key / API unreachable)
  source?: "llm" | "offline";
}

export interface InterviewHistoryResponse {
  incident_id: string;
  turns: { role: "player" | "auditor"; content: string }[];
  verdict: AuditorVerdict;
  regulatory_fine_adjustment: number;
  adjustment_cap: number;
  applied: boolean;
  transcript_turn: number;
}

export interface ApplyVerdictResponse {
  success: boolean;
  budget: number;
  verdict?: AuditorVerdict;
  applied_amount?: number;
}

export interface StartModeBody {
  request_id: string;
  mode_id: string;
  difficulty: SupportDifficulty;
  variant?: "standalone" | "career" | "daily_challenge";
  mission_id?: string;
  challenge_id?: string;
  seed?: number;
  replace_run_id?: string;
  options?: { events?: boolean };
}

export interface CommandEnvelope {
  command_id: string;
  run_id: string;
  expected_revision: number;
  action: string;
  payload: Record<string, unknown>;
}

export const api = {
  // ---- support games (B01) ----
  getModes: () => request<ModeCatalog>(`/api/modes?player_id=${encodeURIComponent(getOrCreatePlayerId())}`),
  startMode: (body: StartModeBody) =>
    request<{ run_id: string; replayed: boolean; state: TelemetryState }>("/api/modes/start", {
      method: "POST",
      body: JSON.stringify({ ...body, player_id: getOrCreatePlayerId() }),
    }),
  supportCommand: (envelope: CommandEnvelope) =>
    request<{ receipt: CommandReceipt; support: SupportState }>("/api/support/commands", {
      method: "POST",
      body: JSON.stringify(envelope),
    }),
  // ---- daily challenge (M12) ----
  daily: () => request<DailyView>(`/api/support/daily?player_id=${encodeURIComponent(getOrCreatePlayerId())}`),
  // ---- IT career (M11) ----
  getCareer: (page = 1) =>
    request<CareerView>(`/api/support/career?player_id=${encodeURIComponent(getOrCreatePlayerId())}&page=${page}`),
  beginCareer: () =>
    request<CareerView>("/api/support/career/begin", {
      method: "POST",
      body: JSON.stringify({ player_id: getOrCreatePlayerId() }),
    }),
  careerIntroSeen: (rankId: string) =>
    request<{ ok: boolean }>("/api/support/career/intro", {
      method: "POST",
      body: JSON.stringify({ player_id: getOrCreatePlayerId(), rank_id: rankId }),
    }),
  ackCareerReceipt: (runId: string) =>
    request<{ ok: boolean }>(`/api/support/career/receipts/${encodeURIComponent(runId)}/ack`, {
      method: "POST",
      body: JSON.stringify({ player_id: getOrCreatePlayerId() }),
    }),
  supportRecords: (modeId?: string) => {
    const params = new URLSearchParams({ player_id: getOrCreatePlayerId() });
    if (modeId) params.set("mode_id", modeId);
    return request<SupportRecord[]>(`/api/support/records?${params.toString()}`);
  },

  health: () => request<{ status: string; engine_active: boolean; current_tick: number }>("/api/health"),

  // full telemetry snapshot, same shape as a websocket TICK_BROADCAST frame -- used to keep the
  // ui live while the tick loop (and with it, broadcasting) is paused, e.g. during onboarding
  getState: () => request<TelemetryState>("/api/session/state"),

  saves: () => request<SaveSlot[]>(`/api/saves?player_id=${encodeURIComponent(getOrCreatePlayerId())}`),
  save: (slot: number, name: string) => request<SaveSlot>(`/api/saves/${slot}`, {
    method: "PUT", body: JSON.stringify({ name, player_id: getOrCreatePlayerId() }),
  }),
  load: (slot: number) => request<TelemetryState>(`/api/saves/${slot}/load`, {
    method: "POST", body: JSON.stringify({ player_id: getOrCreatePlayerId() }),
  }),
  startSimulation: () => request(`/api/session/start?player_id=${encodeURIComponent(getOrCreatePlayerId())}`, { method: "POST" }),

  pauseSimulation: () => request("/api/session/pause", { method: "POST" }),

  setSpeed: (multiplier: number) =>
    request("/api/session/speed", { method: "POST", body: JSON.stringify({ multiplier }) }),

  resetSimulation: (scenarioId?: string, difficulty?: DifficultyId) =>
    request("/api/session/reset", {
      method: "POST",
      body: JSON.stringify({
        scenario_id: scenarioId ?? null,
        player_id: getOrCreatePlayerId(),
        difficulty: difficulty ?? null,
      }),
    }),

  // spawns the deterministic practice incident for the guided tutorial (fails if one is already open)
  createTutorialIncident: () =>
    request<{ success: boolean; incident: Incident }>("/api/tutorial/incident", { method: "POST" }),

  acknowledgeIncident: (incidentId: string) =>
    request(`/api/incidents/${incidentId}/acknowledge`, { method: "POST" }),

  throttleService: (serviceId: string) =>
    request(`/api/services/${serviceId}/throttle`, { method: "POST" }),

  postStatusUpdate: (incidentId: string, stage: "investigating" | "identified" | "mitigating") =>
    request<{ success: boolean; truthful: boolean; stage: string; happiness_delta: number; reputation_delta: number }>(
      `/api/incidents/${incidentId}/status-update`,
      { method: "POST", body: JSON.stringify({ stage }) }
    ),

  getMitigationCatalog: () => request("/api/mitigations/catalog"),

  executeMitigation: (actionId: string, serviceId: string, incidentId?: string) =>
    request("/api/mitigations/execute", {
      method: "POST",
      body: JSON.stringify({ action_id: actionId, service_id: serviceId, incident_id: incidentId }),
    }),

  generatePostmortem: (incidentId: string) =>
    request<{ incident_id: string; markdown: string; saved_to: string; causal_chain?: CausalChain }>(
      `/api/audits/postmortem/${incidentId}`
    ),

  conductInterview: (incidentId: string, message: string) =>
    request<InterviewTurnResponse>(`/api/audits/postmortem/${incidentId}/interview`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),

  // saved transcript + verdict state; 404 (ApiError) simply means no interview happened yet
  getInterview: (incidentId: string) =>
    request<InterviewHistoryResponse>(`/api/audits/postmortem/${encodeURIComponent(incidentId)}/interview`),

  applyInterviewVerdict: (incidentId: string) =>
    request<ApplyVerdictResponse>(`/api/audits/postmortem/${incidentId}/interview/apply-verdict`, { method: "POST" }),

  getUpgradesCatalog: () => request<Upgrade[]>("/api/upgrades/catalog"),

  purchaseUpgrade: (upgradeId: string) =>
    request<{ success: boolean; upgrade_id: string; budget: number }>(`/api/upgrades/${upgradeId}/purchase`, {
      method: "POST",
    }),

  resolveDilemma: (dilemmaId: string, choiceId: string) =>
    request<{ success: boolean; choice_id: string; budget: number; tech_debt: number }>(
      `/api/dilemmas/${dilemmaId}/resolve`,
      { method: "POST", body: JSON.stringify({ choice_id: choiceId }) }
    ),

  hireEngineer: (coreCompetency: string, assignedServiceId?: string | null) =>
    request<{ success: boolean; engineer: Engineer; budget: number }>("/api/staff/hire", {
      method: "POST",
      body: JSON.stringify({ core_competency: coreCompetency, assigned_service_id: assignedServiceId ?? null }),
    }),

  rotateShift: (engineerId: string) =>
    request<{ success: boolean; engineer: Engineer }>(`/api/staff/${engineerId}/rotate-shift`, {
      method: "POST",
    }),

  getDifficultyPresets: () => request<DifficultyPresetInfo[]>("/api/difficulty/presets"),

  getScenarioCatalog: () =>
    request<ScenarioCatalogEntry[]>(`/api/scenarios/catalog?player_id=${encodeURIComponent(getOrCreatePlayerId())}`),

  getCareerSummary: () =>
    request<CareerSummary>(`/api/career/summary?player_id=${encodeURIComponent(getOrCreatePlayerId())}`),

  getActiveScenario: () => request<{ active: boolean } & Partial<ActiveScenario>>("/api/scenarios/active"),

  loadCustomScenario: (config: CustomScenarioConfig, difficulty: DifficultyId = "standard") =>
    request<{ success: boolean }>(`/api/scenarios/custom/load?player_id=${encodeURIComponent(getOrCreatePlayerId())}&difficulty=${difficulty}`, {
      method: "POST",
      body: JSON.stringify(config),
    }),

  getIncidentLogs: (incidentId: string) => request<{ lines: LogLine[] }>(`/api/incidents/${incidentId}/logs`),

  submitTriage: (incidentId: string, lineId: string) =>
    request<{ success: boolean; correct: boolean }>(`/api/incidents/${incidentId}/triage`, {
      method: "POST",
      body: JSON.stringify({ line_id: lineId }),
    }),

  getAchievementCatalog: () => request<AchievementCatalogEntry[]>("/api/achievements/catalog"),

  getCosmeticCatalog: () => request<CosmeticCatalogEntry[]>("/api/cosmetics/catalog"),

  unlockCosmetic: (cosmeticId: string) =>
    request<{ success: boolean; cosmetic_id: string; prestige_points: number }>(`/api/cosmetics/${cosmeticId}/unlock`, {
      method: "POST",
    }),

  exportPostmortemPdfUrl: (incidentId: string) => `${API_URL}/api/audits/postmortem/${incidentId}/export-pdf`,

  getAllAudits: () => request<AuditLogEntry[]>("/api/audits"),

  getCareerRecords: (orderBy = "recorded_at", scenarioId?: string, difficulty?: string) => {
    const params = new URLSearchParams({
      player_id: getOrCreatePlayerId(),
      scope: "mine",
      order_by: orderBy,
    });
    if (scenarioId) params.set("scenario_id", scenarioId);
    if (difficulty) params.set("difficulty", difficulty);
    return request<CareerRecord[]>(`/api/career/records?${params.toString()}`);
  },

  getGlobalCareerRecords: (orderBy = "days_survived") => {
    const params = new URLSearchParams({ scope: "global", order_by: orderBy });
    return request<CareerRecord[]>(`/api/career/records?${params.toString()}`);
  },
};
