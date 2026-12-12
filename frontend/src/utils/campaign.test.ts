import { beforeEach, describe, expect, it } from "vitest";
import { useGameStore } from "../store/useGameStore";
import { effectiveQuality } from "../store/useDisplay";
import type { ScenarioCatalogEntry, Service } from "../types/game";
import { campaign, chapters, missionCopy } from "./campaign";

const catalog: ScenarioCatalogEntry[] = chapters.map((scenario_id) => ({
  scenario_id, display_name: scenario_id, duration_ticks: 10,
}));
const service: Service = { id: "api", session_id: "test", tier: "critical", name: "API",
  status: "healthy", latency_ms: 42, error_rate: 0, dependencies: [] };

describe("campaign", () => {
  it("honours real unlocks and scenario victories even when the API order changes", () => {
    const entries = catalog.map((row, i) => ({ ...row, unlocked: i !== 1 }));
    entries[0].best_record = { id: "x", outcome: "victory", difficulty: "standard", final_budget: 200,
      final_sla_percentage: 99.95, recorded_at: null, days_survived: 2 };
    const result = campaign(entries.reverse());
    expect(result.next?.scenario_id).toBe("ransomware_infiltration");
    expect(result.wins).toBe(1);
    expect(campaign([]).next).toBeUndefined();
  });
  it("provides a localized briefing for every mission", () => {
    for (const row of catalog) {
      expect(missionCopy(row, "pt-BR").objectives[0]).toBeTruthy();
      expect(missionCopy(row, "es").description).toBeTruthy();
    }
  });
  it("keeps an explicit graphics preference even on a low core count", () => {
    expect(effectiveQuality("auto", 4)).toBe("eco");
    expect(effectiveQuality("auto", 12)).toBe("full");
    expect(effectiveQuality("full", 2)).toBe("full");
  });
});

describe("stream reconciliation", () => {
  beforeEach(() => useGameStore.setState(useGameStore.getInitialState(), true));
  it("keeps one sample per tick and clears history even on same-tick restarts", () => {
    const { telemetry, setTelemetry } = useGameStore.getState();
    const frame = { ...telemetry, session_id: "test", run_id: "a", tick: 2, services: [service] };
    setTelemetry(frame);
    setTelemetry({ ...frame, services: [{ ...service, latency_ms: 21 }] });
    expect(useGameStore.getState().serviceHistory.api).toEqual([21]);
    setTelemetry({ ...frame, tick: 3 });
    expect(useGameStore.getState().metricsHistory).toHaveLength(2);
    setTelemetry({ ...frame, tick: 3, run_id: "b" });
    expect(useGameStore.getState().serviceHistory.api).toEqual([42]);
  });
  it("restores the decision on reconnect and dismisses it when the server resolves it", () => {
    const { telemetry, setTelemetry } = useGameStore.getState();
    const offer = { dilemma_id: "d", title: "Audit", narrative: "", choices: [], expires_at_tick: 18 };
    setTelemetry({ ...telemetry, tick: 9, active_dilemma: offer });
    expect(useGameStore.getState().activeDilemma).toEqual(offer);
    setTelemetry({ ...telemetry, tick: 9, active_dilemma: null });
    expect(useGameStore.getState().activeDilemma).toBeNull();
  });
});
