import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "../store/useGameStore";
import type { Incident, IncidentSeverity } from "../types/game";
import * as sound from "../utils/sound";
import { alertFor, trafficForHour, useGameAudio } from "./useGameAudio";

const initial = useGameStore.getState();

function incident(id: string, severity: IncidentSeverity, status: Incident["status"] = "active"): Incident {
  return {
    id, session_id: "s", service_id: `svc-${id}`, severity, title: id, status, triage_solved: false,
    mtta_seconds: 0, mttr_seconds: 0, created_tick: 1, acknowledged_tick: null, resolved_tick: null,
    root_cause: null, ticks_to_breach: 5, surcharge_per_tick: 10,
  } as Incident;
}

function frame(patch: Partial<typeof initial.telemetry>) {
  useGameStore.setState({
    titleScreenVisible: false,
    pauseMenuOpen: false,
    settingsOpen: false,
    telemetry: {
      ...useGameStore.getState().telemetry,
      run_id: "run", session_id: "s", budget: 50000, is_running: true, status: "running",
      ...patch,
    },
  });
}

describe("useGameAudio", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useGameStore.setState(initial, true);
    frame({ active_incidents: [], purchased_upgrades: [], achievements_unlocked: [] });
  });
  afterEach(() => {
    cleanup();
    useGameStore.setState(initial, true);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("announces the most severe new incident with its own alert", () => {
    const alert = vi.spyOn(sound, "playIncidentAlert").mockImplementation(() => {});
    renderHook(useGameAudio);
    act(() => frame({ active_incidents: [incident("a", "P4_LOW"), incident("b", "P2_HIGH")] }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenLastCalledWith("P2_HIGH");
    act(() => frame({ active_incidents: [incident("a", "P4_LOW"), incident("b", "P2_HIGH"), incident("c", "P3_MEDIUM")] }));
    expect(alert).toHaveBeenLastCalledWith("P3_MEDIUM");
  });

  it("lets the siren stand in for a P1 arrival", () => {
    const alert = vi.spyOn(sound, "playIncidentAlert").mockImplementation(() => {});
    const siren = vi.spyOn(sound, "playRedAlertSiren").mockImplementation(() => {});
    renderHook(useGameAudio);
    act(() => frame({ active_incidents: [incident("p1", "P1_CRITICAL")] }));
    expect(siren).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });

  it("plays the install and unlock stingers for single purchases, not for a loaded save", () => {
    const install = vi.spyOn(sound, "playUpgradeInstalled").mockImplementation(() => {});
    const unlock = vi.spyOn(sound, "playUnlockSound").mockImplementation(() => {});
    renderHook(useGameAudio);
    act(() => frame({ purchased_upgrades: ["apm_tracing"] }));
    act(() => frame({ achievements_unlocked: ["first_blood"] }));
    expect(install).toHaveBeenCalledTimes(1);
    expect(unlock).toHaveBeenCalledTimes(1);
    act(() => frame({ purchased_upgrades: ["apm_tracing", "a", "b", "c", "d"] }));
    expect(install).toHaveBeenCalledTimes(1);
  });

  it("feeds the ambience: office activity follows gameplay, traffic the hour", () => {
    const activity = vi.spyOn(sound, "setAmbienceActivity");
    renderHook(useGameAudio);
    expect(activity).toHaveBeenLastCalledWith(1);
    act(() => useGameStore.setState({ pauseMenuOpen: true }));
    expect(activity.mock.lastCall?.[0]).toBeLessThan(1);
  });

  it("maps severities and hours with pure helpers", () => {
    expect(alertFor(["P3_MEDIUM", "P1_CRITICAL"], false)).toBe("P1_CRITICAL");
    expect(alertFor(["P1_CRITICAL"], true)).toBeNull();
    expect(alertFor(["P2_HIGH", "P4_LOW"], true)).toBe("P2_HIGH");
    expect(alertFor(["P4_LOW"], true)).toBeNull();
    expect(alertFor([], false)).toBeNull();
    expect(trafficForHour(8)).toBeGreaterThan(trafficForHour(3));
    expect(trafficForHour(26)).toBe(trafficForHour(2));
  });
});
