import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CableTray, { PULSE_STYLE, SEVER_FRACTION, type NetworkHealth } from "./CableTray";
import { AmbientLightOverlay } from "./AmbientLight";
import { AlertBeacon, FADE_OUT_MS, IncidentEmitters, IncidentFloorPools, deriveIncidentLights, incidentLightLevel } from "./EmergencyFx";
import { useGameStore } from "../../store/useGameStore";
import type { Incident, IncidentSeverity, Service } from "../../types/game";
import { FLOOR, WALL_HEIGHT } from "./officeGeometry";
import OfficeWorker from "./OfficeWorker";
import { RUN_SPEED_TILES_PER_S, rosterChoreographer, setRosterUrgency } from "./rosterStage";
import { WALK_SPEED_TILES_PER_S, hopDurationMs } from "./waypointGraph";

const reducedMotion = vi.hoisted(() => ({ value: false }));
vi.mock("../../hooks/useReducedMotion", () => ({ useReducedMotion: () => reducedMotion.value }));

beforeEach(() => {
  reducedMotion.value = false;
  setRosterUrgency(false);
});

function renderTray(health: NetworkHealth) {
  return render(
    <svg>
      <CableTray networkHealth={health} />
    </svg>
  );
}

describe("CableTray data pulses", () => {
  it.each(["healthy", "degraded", "down"] as const)("draws %s pulses in that tier's colour, two cables wide", (health) => {
    const { container } = renderTray(health);
    const pulses = container.querySelectorAll('[data-testid="cable-pulse"]');
    expect(pulses).toHaveLength(PULSE_STYLE[health].count * 2);
    for (const pulse of pulses) expect(pulse.getAttribute("fill")).toBe(PULSE_STYLE[health].color);
  });

  it("is cyan when healthy, amber and slower when degraded, red when down", () => {
    expect(PULSE_STYLE.healthy.color).toBe("#22d3ee");
    expect(PULSE_STYLE.degraded.durationS).toBeGreaterThan(PULSE_STYLE.healthy.durationS);
    expect(PULSE_STYLE.degraded.spacingS).toBeLessThan(PULSE_STYLE.healthy.spacingS);
    expect(PULSE_STYLE.down.color).toBe("#ef4444");
  });

  it("stops down-network pulses at the break and adds sparks there", () => {
    const { container } = renderTray("down");
    const motion = container.querySelector("animateMotion");
    expect(motion?.getAttribute("keyPoints")?.split(";")[1]).toBe(String(SEVER_FRACTION));
    expect(container.querySelectorAll(".animate-spark-flicker").length).toBeGreaterThan(0);
  });

  it("lets healthy pulses run the whole cable and shows no sparks", () => {
    const { container } = renderTray("healthy");
    expect(container.querySelector("animateMotion")?.getAttribute("keyPoints")).toBeNull();
    expect(container.querySelectorAll(".animate-spark-flicker")).toHaveLength(0);
  });

  it("draws no travelling pulses under reduced motion", () => {
    reducedMotion.value = true;
    const { container } = renderTray("down");
    expect(container.querySelectorAll('[data-testid="cable-pulse"]')).toHaveLength(0);
  });
});

describe("emergency lighting and sprites", () => {
  it("projects the beacon's sweep onto the floor as well as the ceiling", () => {
    const { container } = render(
      <svg>
        <AlertBeacon x={2} y={2} />
      </svg>
    );
    expect(container.querySelector('[data-testid="floor-sweep"]')).not.toBeNull();
    expect(container.querySelectorAll(".animate-beacon-sweep").length).toBeGreaterThanOrEqual(3);
  });

  it("only draws the laptop while an engineer is rushing with one", () => {
    const { container, rerender } = render(
      <svg>
        <OfficeWorker x={1} y={1} role="engineer" mood="running" carriesLaptop />
      </svg>
    );
    expect(container.querySelector('[data-testid="worker-laptop"]')).not.toBeNull();
    rerender(
      <svg>
        <OfficeWorker x={1} y={1} role="engineer" mood="running" />
      </svg>
    );
    expect(container.querySelector('[data-testid="worker-laptop"]')).toBeNull();
  });
});

describe("red-alert pace", () => {
  it("runs faster than it walks", () => {
    expect(RUN_SPEED_TILES_PER_S).toBeGreaterThan(WALK_SPEED_TILES_PER_S);
    const from = { x: 0, y: 0 };
    const to = { x: 6, y: 0 };
    expect(hopDurationMs(from, to, RUN_SPEED_TILES_PER_S)).toBeLessThan(hopDurationMs(from, to));
  });

  it("exposes the urgency switch without needing a mounted stage", () => {
    expect(() => setRosterUrgency(true)).not.toThrow();
    expect(rosterChoreographer).toBeDefined();
    setRosterUrgency(false);
  });
});

const SERVICE_IDS = ["srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"];

function setTelemetry(incidents: Array<{ service: string; severity: IncidentSeverity; status?: Incident["status"] }>, down: string[] = []) {
  const t = useGameStore.getState().telemetry;
  const services = SERVICE_IDS.map((id) => ({ ...(t.services.find((s) => s.id === id) ?? ({ id, name: id } as Service)), id, status: down.includes(id) ? "down" : "healthy" })) as Service[];
  const active_incidents = incidents.map((i, k) => ({
    id: `inc-${k}`,
    session_id: "s",
    service_id: i.service,
    severity: i.severity,
    title: "t",
    root_cause: null,
    mtta_seconds: 0,
    mttr_seconds: 0,
    status: i.status ?? "active",
    created_tick: 0,
    acknowledged_tick: null,
    resolved_tick: null,
    triage_solved: false,
  })) as Incident[];
  act(() => {
    useGameStore.setState({ telemetry: { ...t, services, active_incidents } });
  });
}

describe("localized incident lighting", () => {
  it("scales strength, radius and pulse with severity, and dims as the incident is handled", () => {
    const p1 = incidentLightLevel("P1_CRITICAL");
    const p2 = incidentLightLevel("P2_HIGH");
    const p3 = incidentLightLevel("P3_MEDIUM");
    const p4 = incidentLightLevel("P4_LOW");
    expect(p1.tone).toBe("red");
    expect(p1.beacon).toBe(true);
    expect(p1.pulse).toBeGreaterThan(0);
    expect(p2.tone).toBe("amber");
    expect(p2.beacon).toBe(false);
    expect(p2.pulse).toBeGreaterThan(p1.pulse);
    expect(p3.pulse).toBe(0);
    expect(p4.pulse).toBe(0);
    expect(p1.strength).toBeGreaterThan(p2.strength);
    expect(p2.strength).toBeGreaterThan(p3.strength);
    expect(p3.strength).toBeGreaterThan(p4.strength);
    expect(p1.radius).toBeGreaterThan(p4.radius);
    expect(incidentLightLevel("P1_CRITICAL", "mitigated").strength).toBeLessThan(p1.strength);
    expect(incidentLightLevel("P1_CRITICAL", "resolved").strength).toBe(0);
  });

  it("keeps the worst light per service, and lights a down service without an incident", () => {
    const services = [
      { id: "a", status: "healthy" as const },
      { id: "b", status: "down" as const },
      { id: "c", status: "healthy" as const },
    ];
    const lights = deriveIncidentLights(services, [
      { service_id: "a", severity: "P3_MEDIUM", status: "active" },
      { service_id: "a", severity: "P1_CRITICAL", status: "active" },
      { service_id: "c", severity: "P2_HIGH", status: "resolved" },
    ]);
    expect(lights.map((l) => l.serviceId)).toEqual(["a", "b"]);
    expect(lights[0].tone).toBe("red");
    expect(lights[1].tone).toBe("amber");
  });

  it("pools light only around the affected racks, never over the whole floor", () => {
    setTelemetry([{ service: "srv-payment", severity: "P1_CRITICAL" }, { service: "srv-notify", severity: "P2_HIGH" }]);
    const { container } = render(
      <svg>
        <IncidentFloorPools />
        <IncidentEmitters />
      </svg>
    );
    const pools = container.querySelectorAll("[data-incident-light]");
    expect(Array.from(pools).map((p) => p.getAttribute("data-incident-light")).sort()).toEqual(["srv-notify", "srv-payment"]);
    expect(container.querySelector('[data-incident-light="srv-payment"]')?.getAttribute("data-severity-tone")).toBe("red");
    // P1 gets the rotating beacon, P2 does not
    expect(container.querySelectorAll('[data-testid="incident-beacon"]')).toHaveLength(1);
    expect(container.querySelector(".iz-fx-pulse-fast")).not.toBeNull();
    expect(container.querySelector(".iz-fx-pulse-slow")).not.toBeNull();
  });

  it("fades back to normal after resolution instead of switching off", () => {
    vi.useFakeTimers();
    try {
      setTelemetry([{ service: "srv-auth", severity: "P1_CRITICAL" }]);
      const { container } = render(
        <svg>
          <IncidentFloorPools />
        </svg>
      );
      expect(container.querySelector('[data-incident-light="srv-auth"]')).not.toBeNull();
      setTelemetry([]);
      const fading = container.querySelector('[data-incident-light="srv-auth"]') as SVGGElement | null;
      expect(fading).not.toBeNull();
      expect(fading?.style.opacity).toBe("0");
      expect(fading?.style.transition).toContain(`${FADE_OUT_MS}ms`);
      // the pulse stops while it fades
      expect(fading?.querySelector(".iz-fx-pulse-fast")).toBeNull();
      act(() => {
        vi.advanceTimersByTime(FADE_OUT_MS + 50);
      });
      expect(container.querySelector('[data-incident-light="srv-auth"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a single light when a service fails again during fade-out", () => {
    vi.useFakeTimers();
    const warning = vi.spyOn(console, "error");
    try {
      setTelemetry([{ service: "srv-auth", severity: "P1_CRITICAL" }]);
      const { container } = render(<svg><IncidentFloorPools /><IncidentEmitters /></svg>);
      setTelemetry([]);
      setTelemetry([{ service: "srv-auth", severity: "P1_CRITICAL" }]);
      act(() => { vi.advanceTimersByTime(FADE_OUT_MS + 1); });
      expect(container.querySelectorAll('[data-incident-light="srv-auth"]')).toHaveLength(1);
      expect(container.querySelectorAll('[data-testid="incident-beacon"]')).toHaveLength(1);
      expect(warning.mock.calls.some(([text]) => String(text).includes("same key"))).toBe(false);
    } finally {
      warning.mockRestore();
      vi.useRealTimers();
    }
  });

  it("draws nothing for a healthy office", () => {
    setTelemetry([]);
    const { container } = render(
      <svg>
        <IncidentFloorPools />
        <IncidentEmitters />
      </svg>
    );
    expect(container.querySelectorAll("[data-incident-light]")).toHaveLength(0);
  });

  it("does not tint the whole floor red during an alert (only a mild emergency dim)", () => {
    const { container } = render(
      <svg>
        <AmbientLightOverlay bounds={FLOOR} wallHeight={WALL_HEIGHT} />
      </svg>
    );
    const fills = Array.from(container.querySelectorAll("path")).map((p) => (p.getAttribute("fill") ?? "").toLowerCase());
    expect(fills).not.toContain("#7f1d1d");
    expect(container.querySelector(".animate-glow-pulse")).toBeNull();
  });
});
