import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useGameStore } from "../../store/useGameStore";
import type { IncidentSeverity, IncidentStatus, Service } from "../../types/game";
import { project } from "./isoMath";
import { RACK_HEIGHT_Z, RACK_SIZE, SERVER_ROOM_ORIGIN, deskGridPosition } from "./officeGeometry";
import { rackGridPosition } from "./ServerRoom";

export interface FloorBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

// OUTLINE OF THE FLOOR PLUS THE TWO BACK WALLS AS ONE POLYGON, THE SURFACE THE AMBIENT LIGHT
// OVERLAY COVERS. Same four floor corners the old red-alert vignette used, with the wall tops
// added so the glazed walls darken together with the floor instead of glowing above it.
export function floorWallPath({ minX, minY, maxX, maxY }: FloorBounds, wallHeight: number): string {
  const pts = [
    project(minX, maxY, wallHeight),
    project(minX, minY, wallHeight),
    project(maxX, minY, wallHeight),
    project(maxX, minY, 0),
    project(maxX, maxY, 0),
    project(minX, maxY, 0),
  ];
  return `M ${pts.map((p) => `${p.x},${p.y}`).join(" L ")} Z`;
}

interface BeaconProps {
  x: number;
  y: number;
  z?: number;
}

// CEILING-MOUNTED EMERGENCY BEACON WITH A ROTATING SWEEP. It reads the lighting variables of the
// nearest light scope: at DEFCON 3 a slow amber sweep, at DEFCON 2 and worse a fast red one, scaled
// in by --beacons during the staged red-alert entrance. Nothing here re-renders on a lighting
// change; the beacon is simply mounted while the DEFCON level asks for it. The office mounts ONE of
// these, over the vault door: the facility alarm. Per-incident light lives in IncidentEmitters.
export const AlertBeacon = memo(function AlertBeacon({ x, y, z = 1.95 }: BeaconProps) {
  const p = project(x, y, z);
  const origin = `${p.x}px ${p.y}px`;
  // the same beam lands on the floor below the lamp: a wedge squashed to the iso ground plane
  const floor = project(x, y, 0);
  const floorOrigin = `${floor.x}px ${floor.y}px`;
  const floorWedge = `M ${floor.x},${floor.y} L ${floor.x + 78},${floor.y - 17} A 80 80 0 0 1 ${floor.x + 78},${floor.y + 17} Z`;
  const cone = `M ${p.x},${p.y} L ${p.x - 34},${p.y - 6} A 36 36 0 0 1 ${p.x - 24},${p.y - 26} Z`;
  return (
    <g style={{ transformOrigin: origin, transform: "scale(max(var(--beacons), var(--amber)))", pointerEvents: "none" }}>
      {/* amber warning sweep, DEFCON 3 */}
      <g style={{ opacity: "var(--amber)" }}>
        <g style={{ transformOrigin: origin, animationDuration: "6s" }} className="animate-beacon-sweep">
          <path d={cone} fill="#f59e0b" opacity={0.2} />
        </g>
        <circle cx={p.x} cy={p.y} r={11} fill="url(#lightPool-amber)" opacity={0.55} className="animate-glow-pulse" />
        <circle cx={p.x} cy={p.y} r={3.4} fill="#f59e0b" />
      </g>
      {/* red alert sweep, DEFCON 2 and worse, starting once the beacons have scaled in */}
      <g style={{ opacity: "var(--sweep)" }}>
        <g style={{ transformOrigin: origin, animationDuration: "1.1s" }} className="animate-beacon-sweep">
          <path d={cone} fill="#ef4444" opacity={0.26} />
        </g>
        <circle cx={p.x} cy={p.y} r={13} fill="url(#lightPool-red)" opacity={0.6} />
        {/* floor sweep: rotates in beam space, then the parent squashes the whole thing onto the floor plane */}
        <g transform={`translate(0 ${floor.y * 0.5}) scale(1 0.5)`} data-testid="floor-sweep">
          <g style={{ transformOrigin: floorOrigin, animationDuration: "1.1s" }} className="animate-beacon-sweep">
            <path d={floorWedge} fill="#ef4444" opacity={0.16} />
          </g>
          <ellipse cx={floor.x} cy={floor.y} rx={16} ry={16} fill="url(#lightPool-red)" opacity={0.35} />
        </g>
      </g>
      <g style={{ opacity: "var(--beacons)" }}>
        <circle cx={p.x} cy={p.y} r={5.5} fill="#7f1d1d" />
        <circle cx={p.x} cy={p.y} r={4} fill="#ef4444" className="animate-beacon-flash" />
      </g>
    </g>
  );
});

// ---- LOCALIZED INCIDENT LIGHTING ----------------------------------------------------------------
// Emergency light is a pool around the affected equipment, scaled by severity -- never a screen tint
// (art direction §7). P1: a strong pulsing red pool, a wall wash and a rotating beacon on the rack;
// P2: an amber pulse; P3 / P4: a subtle steady glow. A service that is down or degraded without an
// incident still glows (as P2 / P3). An acknowledged incident burns a little lower, a mitigated one
// lower still, and a resolved one fades back to normal over FADE_OUT_MS instead of switching off.

export type IncidentTone = "red" | "amber" | "yellow";

export interface IncidentLightLevel {
  tone: IncidentTone;
  // 0..1 overall strength (pool opacity and halo), already scaled by the incident's status
  strength: number;
  // floor pool radius, in grid tiles
  radius: number;
  // pulse period in seconds, 0 = steady
  pulse: number;
  beacon: boolean;
}

const BASE_LEVEL: Record<IncidentSeverity, Omit<IncidentLightLevel, "strength"> & { strength: number }> = {
  P1_CRITICAL: { tone: "red", strength: 1, radius: 2.4, pulse: 1.1, beacon: true },
  P2_HIGH: { tone: "amber", strength: 0.72, radius: 1.8, pulse: 2.4, beacon: false },
  P3_MEDIUM: { tone: "amber", strength: 0.42, radius: 1.3, pulse: 0, beacon: false },
  P4_LOW: { tone: "yellow", strength: 0.28, radius: 1.0, pulse: 0, beacon: false },
};

const STATUS_SCALE: Record<IncidentStatus, number> = { active: 1, acknowledged: 0.88, mitigated: 0.58, resolved: 0 };

export const FADE_OUT_MS = 2600;
const SEVERITY_ORDER: IncidentSeverity[] = ["P1_CRITICAL", "P2_HIGH", "P3_MEDIUM", "P4_LOW"];

export function incidentLightLevel(severity: IncidentSeverity, status: IncidentStatus = "active"): IncidentLightLevel {
  const base = BASE_LEVEL[severity];
  return { ...base, strength: base.strength * STATUS_SCALE[status] };
}

export interface IncidentLight extends IncidentLightLevel {
  serviceId: string;
  // false while the light is fading back to normal after the incident ended
  active: boolean;
}

type IncidentLite = { service_id: string; severity: IncidentSeverity; status: IncidentStatus };

// THE WORST LIGHT PER SERVICE: highest severity incident (not resolved), else the service status
export function deriveIncidentLights(
  services: ReadonlyArray<Pick<Service, "id" | "status">>,
  incidents: ReadonlyArray<IncidentLite>
): IncidentLight[] {
  const out: IncidentLight[] = [];
  for (const service of services) {
    let best: IncidentLite | null = null;
    for (const incident of incidents) {
      if (incident.service_id !== service.id || incident.status === "resolved") continue;
      if (!best || SEVERITY_ORDER.indexOf(incident.severity) < SEVERITY_ORDER.indexOf(best.severity)) best = incident;
    }
    let level: IncidentLightLevel | null = best ? incidentLightLevel(best.severity, best.status) : null;
    const fromStatus = service.status === "down" ? incidentLightLevel("P2_HIGH") : service.status === "degraded" ? incidentLightLevel("P3_MEDIUM") : null;
    if (fromStatus && (!level || fromStatus.strength > level.strength)) level = { ...fromStatus, beacon: level?.beacon ?? false };
    if (level && level.strength > 0) out.push({ ...level, serviceId: service.id, active: true });
  }
  return out;
}

function signatureOf(lights: IncidentLight[]): string {
  return lights.map((l) => `${l.serviceId}:${l.tone}:${l.strength.toFixed(2)}:${l.radius}:${l.pulse}:${l.beacon ? 1 : 0}`).join("|");
}

function parseSignature(sig: string): IncidentLight[] {
  if (!sig) return [];
  return sig.split("|").map((part) => {
    const [serviceId, tone, strength, radius, pulse, beacon] = part.split(":");
    return {
      serviceId,
      tone: tone as IncidentTone,
      strength: Number(strength),
      radius: Number(radius),
      pulse: Number(pulse),
      beacon: beacon === "1",
      active: true,
    };
  });
}

// LIVE INCIDENT LIGHTS PLUS THE ONES STILL FADING OUT. The store selector returns a primitive string
// so this only re-renders when a light actually changes, never on a plain tick.
export function useIncidentLights(): IncidentLight[] {
  const signature = useGameStore((s) => signatureOf(deriveIncidentLights(s.telemetry.services, s.telemetry.active_incidents)));
  const current = useMemo(() => parseSignature(signature), [signature]);
  const [leaving, setLeaving] = useState<IncidentLight[]>([]);
  const previous = useRef<IncidentLight[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const live = new Set(current.map((l) => l.serviceId));
    const gone = previous.current.filter((l) => !live.has(l.serviceId));
    previous.current = current;
    // a service that lights up again stops fading out
    for (const id of live) {
      const t = timers.current.get(id);
      if (t) {
        clearTimeout(t);
        timers.current.delete(id);
      }
    }
    setLeaving((list) => {
      const kept = list.filter((l) => !live.has(l.serviceId) && !gone.some((g) => g.serviceId === l.serviceId));
      const next = [...kept, ...gone.map((g) => ({ ...g, active: false }))];
      return next.length === 0 && list.length === 0 ? list : next;
    });
    for (const g of gone) {
      const t = setTimeout(() => {
        timers.current.delete(g.serviceId);
        setLeaving((list) => list.filter((l) => l.serviceId !== g.serviceId));
      }, FADE_OUT_MS);
      timers.current.set(g.serviceId, t);
    }
  }, [current]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => clearTimeout(t));
  }, []);

  // Effects clear expired entries after paint. A new alert wins on this render too.
  return useMemo(() => {
    if (!leaving.length) return current;
    const activeIds = new Set(current.map((light) => light.serviceId));
    return [...current, ...leaving.filter((light) => !activeIds.has(light.serviceId))];
  }, [current, leaving]);
}

const TONE_COLOR: Record<IncidentTone, string> = { red: "#ef4444", amber: "#f59e0b", yellow: "#facc15" };
const POOL_TONE: Record<IncidentTone, string> = { red: "red", amber: "amber", yellow: "amber" };

function useServiceIds(): string[] {
  const sig = useGameStore((s) => s.telemetry.services.map((sv) => sv.id).join("|"));
  return useMemo(() => (sig ? sig.split("|") : []), [sig]);
}

function rackCenter(serviceId: string, ids: string[]): { x: number; y: number } | null {
  const pos = rackGridPosition(serviceId, ids.map((id) => ({ id })) as Service[], SERVER_ROOM_ORIGIN.x, SERVER_ROOM_ORIGIN.y);
  return pos ? { x: pos.x + RACK_SIZE / 2, y: pos.y + RACK_SIZE / 2 } : null;
}

// fade in on mount (scene.css .iz-fx-in), ease back down over FADE_OUT_MS once the light is leaving
function fadeStyle(light: IncidentLight, opacity: number): CSSProperties {
  return {
    opacity: light.active ? opacity : 0,
    transition: `opacity ${light.active ? 600 : FADE_OUT_MS}ms ease-out`,
  };
}

function pulseClass(light: IncidentLight): string | undefined {
  if (!light.active || light.pulse === 0) return undefined;
  return light.pulse < 2 ? "iz-fx-pulse-fast" : "iz-fx-pulse-slow";
}

// ON THE FLOOR, UNDER THE FURNITURE: the pool around the rack, a wash on the vault's back wall and a
// smaller pool at the owning engineer's desk for P1 / P2
export const IncidentFloorPools = memo(function IncidentFloorPools() {
  const lights = useIncidentLights();
  const ids = useServiceIds();
  return (
    <g data-testid="incident-floor-pools" style={{ pointerEvents: "none" }}>
      {lights.map((light) => {
        const c = rackCenter(light.serviceId, ids);
        if (!c) return null;
        const p = project(c.x, c.y + 0.15, 0.02);
        const wall = project(c.x, SERVER_ROOM_ORIGIN.y - 0.95, 0.85);
        const desk = deskGridPosition(light.serviceId, ids);
        const deskPt = desk ? project(desk.x, desk.y, 0.02) : null;
        const tone = POOL_TONE[light.tone];
        const rx = light.radius * 45;
        return (
          <g key={light.serviceId} className="iz-fx-in" style={fadeStyle(light, 1)} data-incident-light={light.serviceId} data-severity-tone={light.tone}>
            <g opacity={0.7 * light.strength}>
              <ellipse
                cx={p.x}
                cy={p.y}
                rx={rx}
                ry={rx / 2}
                fill={`url(#lightPool-${tone})`}
                className={pulseClass(light)}
                style={light.pulse ? { animationDuration: `${light.pulse}s` } : undefined}
              />
            </g>
            <ellipse cx={wall.x} cy={wall.y} rx={rx * 0.42} ry={rx * 0.5} fill={`url(#lightPool-${tone})`} opacity={0.3 * light.strength} />
            {deskPt && light.strength >= 0.6 && (
              <ellipse cx={deskPt.x} cy={deskPt.y} rx={34} ry={17} fill={`url(#lightPool-${tone})`} opacity={0.32 * light.strength} />
            )}
          </g>
        );
      })}
    </g>
  );
});

// ABOVE THE DARKNESS OVERLAY: a halo around the failing rack and, for P1, a rotating beacon on its
// roof; P2 gets a slow amber pulse lamp, P3 / P4 a small steady indicator
export const IncidentEmitters = memo(function IncidentEmitters() {
  const lights = useIncidentLights();
  const ids = useServiceIds();
  return (
    <g data-testid="incident-emitters" style={{ pointerEvents: "none" }}>
      {lights.map((light) => {
        const c = rackCenter(light.serviceId, ids);
        if (!c) return null;
        const mid = project(c.x, c.y, RACK_HEIGHT_Z * 0.55);
        const top = project(c.x, c.y, RACK_HEIGHT_Z + 0.06);
        const color = TONE_COLOR[light.tone];
        const origin = `${top.x}px ${top.y}px`;
        return (
          <g key={light.serviceId} className="iz-fx-in" style={fadeStyle(light, 1)}>
            <g opacity={0.34 * light.strength}>
              <ellipse
                cx={mid.x}
                cy={mid.y}
                rx={26 + 12 * light.strength}
                ry={42 + 14 * light.strength}
                fill={`url(#lightPool-${POOL_TONE[light.tone]})`}
                className={pulseClass(light)}
                style={light.pulse ? { animationDuration: `${light.pulse}s` } : undefined}
              />
            </g>
            {light.beacon ? (
              <g data-testid="incident-beacon">
                <g style={{ transformOrigin: origin, animationDuration: "1.4s" }} className={light.active ? "animate-beacon-sweep" : undefined}>
                  <path d={`M${top.x} ${top.y}L${top.x - 40} ${top.y - 9}A41 41 0 0 1 ${top.x - 30} ${top.y - 31}Z`} fill={color} opacity={0.22} />
                  <path d={`M${top.x} ${top.y}L${top.x + 40} ${top.y + 9}A41 41 0 0 1 ${top.x + 30} ${top.y + 31}Z`} fill={color} opacity={0.16} />
                </g>
                <rect x={top.x - 4} y={top.y - 3} width={8} height={4} rx={1} fill="#2b2f36" />
                <ellipse cx={top.x} cy={top.y - 4} rx={4} ry={3.4} fill={color} className={light.active ? "animate-beacon-flash" : undefined} />
                <circle cx={top.x} cy={top.y - 4} r={14} fill="url(#lightPool-red)" opacity={0.5} />
              </g>
            ) : (
              <circle cx={top.x} cy={top.y - 2} r={light.pulse ? 2.6 : 1.8} fill={color} className={pulseClass(light)} />
            )}
          </g>
        );
      })}
    </g>
  );
});
