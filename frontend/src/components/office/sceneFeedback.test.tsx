import { act, cleanup, fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import type { AuditLogEntry, Incident, Service } from "../../types/game";
import { api } from "../../services/api";
import { useGameAudio } from "../../hooks/useGameAudio";
import { useMitigations } from "../../hooks/useMitigations";
import * as sound from "../../utils/sound";
import IncidentDetailModal from "../modals/IncidentDetailModal";
import IncidentReplayModal from "../modals/IncidentReplayModal";
import ServerRack from "./ServerRack";
import OperationsWall from "./OperationsWall";

const service: Service = {
  id: "srv-auth", session_id: "session", name: "Auth", tier: "critical",
  status: "degraded", latency_ms: 160, error_rate: 0.09, dependencies: [],
};

const incident: Incident = {
  id: "inc-1", session_id: "session", service_id: service.id, severity: "P1_CRITICAL",
  title: "Alert", status: "active", triage_solved: false, mtta_seconds: 0, mttr_seconds: 0,
  created_tick: 1, acknowledged_tick: null, resolved_tick: null, root_cause: null,
  ticks_to_breach: 2, surcharge_per_tick: 777,
};

const initial = useGameStore.getState();
function frame(active: Incident[], run = "one") {
  useGameStore.setState({
    titleScreenVisible: false,
    pauseMenuOpen: false,
    settingsOpen: false,
    telemetry: {
      ...initial.telemetry, run_id: run, session_id: "session", budget: 30000, tick: 3,
      is_running: true, status: "running", services: [service], active_incidents: active,
    },
  });
}

describe("telemetry and office feedback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    frame([incident]);
  });
  afterEach(() => {
    cleanup();
    useGameStore.setState(initial, true);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("mounts equipment only for owned upgrades and draws one bar per real sample", () => {
    const history = { [service.id]: [10, 200, 160] };
    const wall = (upgrades: string[]) => <svg><OperationsWall services={[service]} upgrades={upgrades} history={history} /></svg>;
    const { container, rerender } = render(wall([]));
    expect(container.querySelectorAll("[data-upgrade]")).toHaveLength(0);
    rerender(wall(["multi_az_clusters", "automated_cicd", "apm_tracing", "predictive_anomaly_detection"]));
    expect(container.querySelectorAll("[data-upgrade]")).toHaveLength(4);
    expect(container.querySelectorAll('rect[width="2"]')).toHaveLength(3);
  });

  it("supports keyboard rack selection with a single press and no repeated actions", () => {
    const select = vi.fn();
    const { getByRole } = render(
      <svg>
        <ServerRack service={service} x={1} y={2} selected={false} onSelect={select} onHover={vi.fn()} onLeave={vi.fn()} />
      </svg>
    );
    const rack = getByRole("button", { name: /Auth/ });
    expect(rack).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(rack, { key: "Enter" });
    fireEvent.keyDown(rack, { key: "Enter", repeat: true });
    expect(select).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenCalledWith(service.id);
  });

  it("binds a runbook to the selected incident and still allows service-only mitigation", async () => {
    const request = vi.spyOn(api, "executeMitigation").mockResolvedValue({});
    const { result } = renderHook(() => useMitigations(service.id));
    await act(async () => result.current.execute(result.current.runbooks[0]));
    expect(request).toHaveBeenLastCalledWith("rollback", service.id, incident.id);
    act(() => frame([]));
    await act(async () => result.current.execute(result.current.runbooks[0]));
    expect(request).toHaveBeenLastCalledWith("rollback", service.id, undefined);
  });

  it("releases a P1 siren on ACK and never chimes a recovery across runs", () => {
    const siren = vi.spyOn(sound, "playRedAlertSiren").mockImplementation(() => {});
    const chime = vi.spyOn(sound, "playRestoredChime").mockImplementation(() => {});
    renderHook(useGameAudio);
    expect(siren).toHaveBeenCalledTimes(1);
    act(() => frame([{ ...incident, status: "acknowledged" }]));
    act(() => vi.advanceTimersByTime(15000));
    expect(siren).toHaveBeenCalledTimes(1);
    act(() => frame([], "two"));
    expect(chime).not.toHaveBeenCalled();
  });

  it("keeps retired controls from applying an action to the next incident", async () => {
    const request = vi.spyOn(api, "executeMitigation").mockResolvedValue({});
    const { result } = renderHook(() => useMitigations(service.id, incident.id));
    const { execute, runbooks } = result.current;
    expect(runbooks[0].blockedReason).toBeNull();
    act(() => frame([{ ...incident, id: "inc-2" }]));
    await execute(runbooks[0]);
    expect(request).not.toHaveBeenCalled();
    expect(result.current.runbooks[0].blockedReason).toBe("noIncident");
  });

  it("uses real samples and closes the inspector as soon as its incident is gone", () => {
    useGameStore.setState({ selectedIncident: incident, serviceHistory: { [service.id]: [160] } });
    render(<IncidentDetailModal />);
    const panel = document.querySelector(".incident-panel");
    expect(panel).not.toBeNull();
    expect(panel?.textContent).toContain("777");
    expect(panel?.querySelector('svg[viewBox="0 0 120 36"]')).toBeNull();
    act(() => useGameStore.setState({ serviceHistory: { [service.id]: [40, 220, 160] } }));
    expect(panel?.querySelector('svg[viewBox="0 0 120 36"] polyline')?.getAttribute("points"))
      .toBe("0.0,33.0 60.0,3.0 120.0,13.0");
    act(() => frame([{ ...incident, id: "inc-2" }]));
    expect(useGameStore.getState().selectedIncident).toBeNull();
  });

  it("waits for the ledger before auto-playing, then allows seeking", async () => {
    const events = [1, 1, 7].map((tick, i): AuditLogEntry => ({
      id: String(i), tick, actor: "operator", compliance_flag: true, event_type: "INCIDENT_RAISED",
      session_id: "session", timestamp: "", details: { incident_id: incident.id },
    }));
    vi.spyOn(api, "getAllAudits").mockResolvedValue([
      ...events,
      { ...events[0], id: "other", details: { incident_id: incident.id + "0", message: incident.id } },
    ]);
    useGameStore.setState({ replayIncidentId: incident.id });
    const { getByRole } = render(<IncidentReplayModal />);
    await act(async () => { await Promise.resolve(); });
    const scrub = getByRole("slider") as HTMLInputElement;
    expect(scrub.max).toBe("3");
    expect(scrub.value).toBe("1");
    act(() => vi.advanceTimersByTime(250));
    expect(scrub.value).toBe("2");
    fireEvent.change(scrub, { target: { value: "1" } });
    act(() => vi.advanceTimersByTime(3000));
    expect(scrub.value).toBe("1");
  });
});
