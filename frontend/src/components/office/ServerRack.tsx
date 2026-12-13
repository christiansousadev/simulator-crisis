import type { CSSProperties, MouseEvent } from "react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Wrench } from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { IncidentSeverity, Service } from "../../types/game";
import { severityTone } from "../../utils/severity";
import { GroundShadow } from "./OfficeProps";
import PixelBurst from "./PixelBurst";
import WorldChip from "./WorldChip";
import { replayClass } from "./workerRig";
import IsoBox, { facePoints } from "./IsoBox";
import { Z_SCALE, project } from "./isoMath";
import { CABINET_COLOR, LED_COLOR, ledPatternFor, ledPhaseMs } from "./officeLifeUtils";
import { RACK_HEIGHT_Z } from "./officeGeometry";
import "./officeLife.css";

interface ServerRackProps {
  service: Service;
  x: number;
  y: number;
  selected: boolean;
  /** highest-severity active incident currently open against this service, if any */
  severity?: IncidentSeverity;
  /** true while this service's incident is open in the log-triage terminal */
  investigating?: boolean;
  /** true while the incident-detail modal is focused on a different service, to reduce visual competition */
  dimmed?: boolean;
  onSelect: (serviceId: string) => void;
  onHover: (serviceId: string, evt: MouseEvent) => void;
  onLeave: () => void;
}

// a vertical seam line on a face, from z0 to z1
function seam(x: number, y: number, z0: number, z1: number, _axis: "x" | "y") {
  const a = project(x, y, z0);
  const b = project(x, y, z1);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

// solid-fill alert badge tones per severity
const ALERT_BADGE_TONE: Record<IncidentSeverity, string> = {
  P1_CRITICAL: "bg-rose-500 border-rose-600 text-white shadow-[0_0_10px_rgba(244,63,94,0.7)]",
  P2_HIGH: "bg-amber-400 border-amber-500 text-amber-950 shadow-[0_0_8px_rgba(251,191,36,0.6)]",
  P3_MEDIUM: "bg-yellow-300 border-yellow-400 text-yellow-900 shadow-[0_0_6px_rgba(253,224,71,0.5)]",
  P4_LOW: "bg-slate-300 border-slate-400 text-slate-800",
};

const MITIGATE_SHOWN_MS = 2600;
const RAISED_FLASH_MS = 500;
const FX_FADE_MS = 600;

// footprint from the world scale contract: a 42U cabinet (~60 x 60 cm, 2.2 m) next to ~1.72 m people
const RACK_WIDTH = 0.55;
const RACK_DEPTH = 0.55;
const RACK_BASE_Z = 0.045;

// one piece of rack equipment on the front face: height in z, kind drives its face art
type UnitKind = "server" | "storage" | "switch" | "blank" | "ups";
interface RackUnit {
  z: number;
  h: number;
  kind: UnitKind;
}

// DETERMINISTIC EQUIPMENT STACK PER SERVICE: a top-of-rack switch, then servers / storage / blanking
// panels in a pattern seeded by the service id, and a UPS at the bottom. Heights in z (1U = 0.025).
function equipmentFor(id: string, height: number): RackUnit[] {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const units: RackUnit[] = [];
  let z = height - 0.09;
  units.push({ z: z - 0.03, h: 0.03, kind: "switch" });
  z -= 0.045;
  units.push({ z: z - 0.03, h: 0.03, kind: "switch" });
  z -= 0.06;
  const floor = 0.2;
  while (z - 0.05 > floor) {
    h = (h * 1103515245 + 12345) >>> 0;
    const r = (h >>> 8) % 10;
    const kind: UnitKind = r < 5 ? "server" : r < 7 ? "storage" : "blank";
    const uh = kind === "storage" ? 0.1 : kind === "server" ? (r % 2 ? 0.05 : 0.075) : 0.05;
    if (z - uh < floor) break;
    units.push({ z: z - uh, h: uh - 0.006, kind });
    z -= uh;
  }
  units.push({ z: 0.09, h: 0.1, kind: "ups" });
  return units;
}


const LED_COUNT = 3;
const LED_PERIOD_MS: Record<"breathe" | "stutter", number> = { breathe: 3200, stutter: 1700 };

type BadStatus = "degraded" | "down";

// HIGH-TECH 42U ENTERPRISE SERVER CABINET REPRESENTING ONE MICROSERVICE:
// Multi-blade server trays (1U/2U), glowing fiber patch leads, smoked tempered glass door with specular sheen,
// floating holographic telemetry reticle, and staged incident/recovery VFX.
function ServerRack({ service, x, y, selected, severity, investigating, dimmed, onSelect, onHover, onLeave }: ServerRackProps) {
  const t = useTranslation();
  const titleVisible = useGameStore((s) => s.titleScreenVisible);
  const dismissRunAnimation = useGameStore((s) => s.dismissRunAnimation);
  const raisedAnim = useGameStore((s) => s.runAnimations.find((a) => a.serviceId === service.id && a.kind === "raised"));
  const mitigateAnim = useGameStore((s) => s.runAnimations.find((a) => a.serviceId === service.id && a.kind === "mitigate"));
  const failAnim = useGameStore((s) => s.runAnimations.find((a) => a.serviceId === service.id && a.kind === "fail"));
  const recoverAnim = useGameStore((s) => s.runAnimations.find((a) => a.serviceId === service.id && a.kind === "recover"));
  const hasPredictiveDetection = useGameStore((s) => s.telemetry.purchased_upgrades.includes("predictive_anomaly_detection"));
  const sevTone = severity ? severityTone(severity) : null;
  const status = service.status;

  useEffect(() => {
    if (!raisedAnim) return;
    const timer = setTimeout(() => dismissRunAnimation(raisedAnim.id), RAISED_FLASH_MS);
    return () => clearTimeout(timer);
  }, [raisedAnim, dismissRunAnimation]);

  const handedOff = Boolean(recoverAnim);
  useEffect(() => {
    if (!mitigateAnim) return;
    const timer = setTimeout(() => dismissRunAnimation(mitigateAnim.id), handedOff ? 0 : MITIGATE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [mitigateAnim, handedOff, dismissRunAnimation]);

  const [prevStatus, setPrevStatus] = useState(status);
  const [held, setHeld] = useState<BadStatus | null>(null);
  if (prevStatus !== status) {
    setPrevStatus(status);
    const calmer = status === "healthy" || (prevStatus === "down" && status === "degraded");
    setHeld(prevStatus !== "healthy" && calmer ? prevStatus : null);
  }
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), FX_FADE_MS + 50);
    return () => clearTimeout(timer);
  }, [held]);

  const lastBad = useRef<BadStatus>("down");
  if (status !== "healthy") lastBad.current = status;
  const spunUp = useRef(false);
  if (status !== "healthy") spunUp.current = false;
  else if (recoverAnim) spunUp.current = true;

  const isAnomalous = hasPredictiveDetection && status === "healthy" && (service.latency_ms > 110 || service.error_rate > 0.012);

  const height = RACK_HEIGHT_Z;
  const critical = service.tier === "critical";
  const pattern = ledPatternFor(status);
  const booting = status === "healthy" && Boolean(recoverAnim);

  // status light column on the front-right upright (three LEDs that keep the old blink contract)
  const ledPoints = useMemo(
    () => Array.from({ length: LED_COUNT }).map((_, i) => project(x + RACK_WIDTH - 0.035, y + RACK_DEPTH, height - 0.16 - i * 0.07)),
    [x, y, height]
  );

  const units = useMemo(() => equipmentFor(service.id, height), [service.id, height]);
  const front = y + RACK_DEPTH;
  const unitArt = useMemo(() => {
    return units.map((u, i) => {
      const poly = facePoints("x", front, x + 0.06, RACK_WIDTH - 0.12, u.z, u.h);
      const ledA = project(x + RACK_WIDTH - 0.1, front, u.z + u.h * 0.5);
      const ledB = project(x + RACK_WIDTH - 0.14, front, u.z + u.h * 0.5);
      const handle = project(x + 0.085, front, u.z + u.h * 0.5);
      return { ...u, i, poly, ledA, ledB, handle };
    });
  }, [units, x, front]);

  // patch cords looping from the top-of-rack switch down the cable manager on the left upright
  const patchCords = useMemo(() => {
    const sw = project(x + 0.2, front, height - 0.13);
    const sw2 = project(x + 0.34, front, height - 0.13);
    const mgr = project(x + 0.05, front, height - 0.32);
    const mgr2 = project(x + 0.05, front, height - 0.5);
    return [
      `M ${sw.x},${sw.y} Q ${sw.x - 4},${sw.y + 8} ${mgr.x},${mgr.y}`,
      `M ${sw2.x},${sw2.y} Q ${sw2.x - 6},${sw2.y + 14} ${mgr2.x},${mgr2.y}`,
    ];
  }, [x, front, height]);

  // the door: a perforated steel leaf (glass on critical-tier cabinets) inside a slim frame
  const doorPoints = facePoints("x", front + 0.004, x + 0.03, RACK_WIDTH - 0.06, RACK_BASE_Z + 0.03, height - RACK_BASE_Z - 0.06);
  // status strip down the front-left upright, glowing in the service status colour
  const stripPoints = facePoints("x", front + 0.006, x + 0.012, 0.016, RACK_BASE_Z + 0.06, height - RACK_BASE_Z - 0.12);
  // small status screen above the door
  const screenPoints = facePoints("x", front + 0.006, x + 0.12, 0.3, height - 0.07, 0.045);
  const screenText = project(x + 0.14, front + 0.006, height - 0.03);

  const bubbleAnchor = project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, height + 0.45);
  const wrenchAnchor = project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, height * 0.6);
  const fanAnchor = project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, height + 0.005);
  const sparkAnchor = project(x + RACK_WIDTH * 0.3, y + RACK_DEPTH, height * 0.55);
  const topAnchor = project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, height + 0.02);
  const floorReflectionAnchor = project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, 0.025);
  const baseAnchor = project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, 0);

  // scan bar: a chevron across the two visible faces
  const scanPoints = useMemo(() => {
    const z = 0.04;
    return [project(x, y + RACK_DEPTH, z), project(x + RACK_WIDTH, y + RACK_DEPTH, z), project(x + RACK_WIDTH, y, z)]
      .map((p) => `${p.x},${p.y}`)
      .join(" ");
  }, [x, y]);

  // tactical hexagonal selection pad coordinates on the floor
  const hexPadPoints = useMemo(() => {
    const rad = 28;
    const pts = [];
    for (let a = 0; a < 6; a++) {
      const angle = (a * 60 * Math.PI) / 180;
      pts.push(`${baseAnchor.x + rad * Math.cos(angle)},${baseAnchor.y + (rad * 0.5) * Math.sin(angle)}`);
    }
    return pts.join(" ");
  }, [baseAnchor.x, baseAnchor.y]);

  const pressRef = useRef<SVGGElement>(null);
  // fans: steady when healthy (spinning back up after a recovery), straining when degraded, and
  // winding down to a stop when the rack is down
  const fanClass = status === "degraded" ? "ol-fan-strain" : status === "down" ? "ol-fan-spindown" : spunUp.current ? "ol-fan-spinup" : "ol-fan";

  const unhealthy = status !== "healthy";
  const showBadge = unhealthy || held !== null;
  const showDegradedFx = status === "degraded" || held === "degraded";
  const showDownFx = status === "down" || held === "down";
  const degradedFading = status !== "degraded";
  const downFading = status !== "down";
  const badgeFading = status === "healthy";
  const badgeStatus: BadStatus = unhealthy ? (status as BadStatus) : (held ?? "down");

  return (
    <g
      ref={pressRef}
      role="button"
      aria-label={`${service.name} · ${t.status[status]}`}
      aria-pressed={selected}
      tabIndex={titleVisible || dimmed ? -1 : 0}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        replayClass(pressRef.current, "ol-press");
        onSelect(service.id);
      }}
      onClick={(e) => {
        e.stopPropagation();
        // squash & stretch: the cabinet presses into the floor and springs back
        replayClass(pressRef.current, "ol-press");
        onSelect(service.id);
      }}
      onMouseEnter={(e) => onHover(service.id, e)}
      onMouseMove={(e) => onHover(service.id, e)}
      onMouseLeave={onLeave}
      data-rack-service-id={service.id}
      className="cursor-pointer transition-opacity duration-300 select-none group"
      style={{ opacity: dimmed ? 0.35 : 1 }}
    >
      {/* ground shadow stays put during shake */}
      <GroundShadow x={x + RACK_WIDTH / 2} y={y + RACK_DEPTH / 2} rx={18} ry={9} />

      {/* A short pressure wave on failure, a longer flood of light when the fans restart.
          The pad remains visible during reduced motion, with the label above the rack. */}
      {(booting || (failAnim && status === "down")) && (
        <g pointerEvents="none" transform={`translate(${baseAnchor.x} ${baseAnchor.y})`}
          data-signal={booting ? "recover" : "fault"} key={booting ? recoverAnim?.id : failAnim?.id}>
          <ellipse rx="55" ry="29" fill={booting ? "#5cffe5" : "#f96855"} opacity=".32" className="rack-pool" />
          <ellipse rx="43" ry="21" fill="url(#rack-energy)" opacity=".66" className="rack-pool" />
          <ellipse rx="34" ry="17" stroke={booting ? "#a2ffef" : "#ff9e80"} strokeWidth="2" fill="none"
            className="rack-wave motion-only" />
        </g>
      )}

      {/* tactical hexagonal selection pad on floor */}
      {selected && (
        <g pointerEvents="none" className="ol-hex-select">
          <polygon
            points={hexPadPoints}
            fill="none"
            stroke="#00f0ff"
            strokeWidth={1.4}
            strokeDasharray="6 3"
            opacity={0.8}
            style={{ filter: "drop-shadow(0 0 6px rgba(0,240,255,0.7))" }}
          />
          <polygon
            points={hexPadPoints}
            fill="rgba(6,182,212,0.15)"
            stroke="none"
          />
          {/* crosshair ticks at base */}
          <line x1={baseAnchor.x - 34} y1={baseAnchor.y} x2={baseAnchor.x - 22} y2={baseAnchor.y} stroke="#00f0ff" strokeWidth={1} opacity={0.7} />
          <line x1={baseAnchor.x + 22} y1={baseAnchor.y} x2={baseAnchor.x + 34} y2={baseAnchor.y} stroke="#00f0ff" strokeWidth={1} opacity={0.7} />
        </g>
      )}

      {/* localized floor reflection tinted by severity */}
      {sevTone ? (
        <ellipse
          cx={floorReflectionAnchor.x}
          cy={floorReflectionAnchor.y}
          rx={sevTone.urgent ? 24 : 20}
          ry={10}
          fill={sevTone.glow}
          opacity={sevTone.urgent ? 0.55 : 0.35}
          className="animate-glow-pulse"
        />
      ) : (
        status === "down" && (
          <ellipse
            cx={floorReflectionAnchor.x}
            cy={floorReflectionAnchor.y}
            rx={22}
            ry={10}
            fill="#ef4444"
            opacity={0.45}
            className="animate-glow-pulse"
          />
        )
      )}

      {/* CABINET ASSEMBLY: shakes once on failure */}
      <g className={failAnim ? "ol-rack-shake" : undefined}>
        {/* The fan winds down while the chassis settles. Badges stay steady. */}
        <g className={status === "down" ? "ol-rack-rattle" : undefined} data-testid="rack-chassis">
        {/* plinth on the raised floor, then the cabinet shell (its fill eases between statuses) */}
        <IsoBox x={x - 0.01} y={y - 0.01} z={0.03} w={RACK_WIDTH + 0.02} d={RACK_DEPTH + 0.02} h={RACK_BASE_Z - 0.03} color="#1f2329" />
        <IsoBox
          x={x}
          y={y}
          z={RACK_BASE_Z}
          w={RACK_WIDTH}
          d={RACK_DEPTH}
          h={height - RACK_BASE_Z}
          color={CABINET_COLOR[status]}
          topFactor={1.3}
          rightFactor={0.78}
          leftFactor={1.0}
          stroke="rgba(29,27,38,0.8)"
          strokeWidth={0.7}
          className="ol-tint"
          chamfer
        />
        {/* side panel seams and a vent grille on the +x side */}
        <polygon points={facePoints("y", x + RACK_WIDTH + 0.002, y + 0.12, 0.3, height - 0.42, 0.22)} fill="url(#mat-perf)" opacity={0.7} />
        <line {...seam(x + RACK_WIDTH, y + RACK_DEPTH / 2, RACK_BASE_Z + 0.02, height - 0.02, "y")} stroke="rgba(0,0,0,0.35)" strokeWidth={0.6} />

        {/* EQUIPMENT: 1U/2U servers, storage shelves, switches and a UPS, each with its own lights */}
        <g data-testid="rack-equipment">
          {unitArt.map((u) => (
            <g key={u.i}>
              <polygon
                points={u.poly}
                fill={u.kind === "blank" ? "#24282e" : u.kind === "switch" ? "#2e3540" : u.kind === "storage" ? "#3a3f47" : u.kind === "ups" ? "#2a2d33" : "#30353d"}
                stroke="rgba(0,0,0,0.55)"
                strokeWidth={0.4}
              />
              {u.kind === "storage" && <polygon points={u.poly} fill="url(#mat-perf)" opacity={0.35} />}
              {u.kind === "switch" && <line x1={u.handle.x + 2} y1={u.handle.y + 0.5} x2={u.ledB.x - 2} y2={u.ledB.y + 0.5} stroke="#f0c35a" strokeWidth={0.9} strokeDasharray="0.8 0.7" />}
              {u.kind !== "blank" && (
                <>
                  <rect x={u.handle.x - 0.4} y={u.handle.y - 1.2} width={0.8} height={2.4} fill="#8a949e" />
                  <circle cx={u.ledA.x} cy={u.ledA.y} r={0.7} fill={status === "down" ? "#ef4444" : status === "degraded" ? "#f59e0b" : "#4ade80"} />
                  <circle
                    cx={u.ledB.x}
                    cy={u.ledB.y}
                    r={0.65}
                    fill={status === "down" ? "#7f1d1d" : status === "degraded" ? "#fbbf24" : "#7dd3fc"}
                    className={status !== "down" ? "ol-blade-led" : undefined}
                    style={{ animationDelay: `${(u.i * 130) % 650}ms` }}
                  />
                </>
              )}
            </g>
          ))}
        </g>

        {/* patch cords from the top-of-rack switch into the cable manager */}
        {patchCords.map((d, fi) => (
          <path
            key={fi}
            d={d}
            fill="none"
            stroke={status === "down" ? "#ef4444" : status === "degraded" ? "#fbbf24" : fi ? "#f0c35a" : "#38bdf8"}
            strokeWidth={0.9}
            strokeDasharray={status === "healthy" ? undefined : "3 1.5"}
            strokeLinecap="round"
            className={status === "healthy" ? undefined : "ol-dash-12"}
            opacity={status === "down" ? 0.55 : 0.9}
          />
        ))}

        {/* the door leaf over the equipment: perforated steel, or tinted glass on critical cabinets */}
        <polygon
          points={doorPoints}
          fill={critical ? "url(#mat-glass)" : "url(#mat-perf)"}
          stroke="#1d1b26"
          strokeWidth={0.9}
          opacity={critical ? 0.85 : 0.34}
          pointerEvents="none"
        />
        <polygon points={doorPoints} fill="none" stroke="#5b636e" strokeWidth={0.6} pointerEvents="none" />

        {/* status light strip and the cabinet's small status screen: readable at any zoom */}
        <polygon points={stripPoints} fill={LED_COLOR[status]} opacity={0.9} data-testid="rack-status-strip" />
        <polygon points={screenPoints} fill="#0d1a22" stroke="#1d1b26" strokeWidth={0.5} />
        <text
          transform={`translate(${screenText.x} ${screenText.y}) matrix(1 0.5 0 1 0 0)`}
          fill={LED_COLOR[status]}
          style={{ fontSize: 2.6, fontFamily: "monospace", fontWeight: 700 }}
          pointerEvents="none"
        >
          {service.id.replace("srv-", "").toUpperCase().slice(0, 7)}
        </text>

        {/* PRIMARY STATUS DIAGNOSIS LEDS */}
        {ledPoints.map((p, i) => {
          const period = pattern === "solid" ? 0 : LED_PERIOD_MS[pattern];
          const patternClass = pattern === "breathe" ? "ol-led-healthy" : pattern === "stutter" ? "ol-led-stutter" : "";
          return (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={1.5}
              fill={LED_COLOR[status]}
              className={`ol-led ${booting ? "ol-led-boot" : patternClass}`}
              style={
                {
                  "--ol-led-from": LED_COLOR[lastBad.current],
                  animationDelay: booting ? `${150 + i * 200}ms` : period ? `${ledPhaseMs(service.id, i, period)}ms` : undefined,
                } as CSSProperties
              }
            />
          );
        })}

        {/* investigation beacon */}
        {investigating && (
          <circle
            cx={bubbleAnchor.x}
            cy={bubbleAnchor.y - 6}
            r={3.4}
            fill="#38bdf8"
            style={{ filter: "drop-shadow(0 0 6px rgba(56,189,248,0.95))" }}
            className="animate-beacon-flash"
          />
        )}

        {/* ROOFTOP COOLING TURBINE FAN WITH MULTI-BLADE ROTOR */}
        <g
          className={fanClass}
          data-testid="rack-fan"
          style={{ transformOrigin: `${fanAnchor.x}px ${fanAnchor.y}px` }}
        >
          {/* outer turbine intake shroud */}
          <ellipse cx={fanAnchor.x} cy={fanAnchor.y} rx={5.2} ry={2.6} fill="#1d1b26" stroke="#5b636e" strokeWidth={0.7} />
          {/* turbine blades */}
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <line
              key={deg}
              x1={fanAnchor.x}
              y1={fanAnchor.y}
              x2={fanAnchor.x + 4.2 * Math.cos((deg * Math.PI) / 180)}
              y2={fanAnchor.y + 2.1 * Math.sin((deg * Math.PI) / 180)}
              stroke="#8a949e"
              strokeWidth={0.9}
              strokeLinecap="round"
            />
          ))}
          {/* center spinner hub */}
          <ellipse cx={fanAnchor.x} cy={fanAnchor.y} rx={1.4} ry={0.8} fill="#b8c0c8" />
        </g>

        {/* DEGRADED FAILURE FX: thin dark smoke */}
        {showDegradedFx && (
          <g className={degradedFading ? "ol-fx-fade motion-only" : undefined}>
            {[0, 0.5].map((delay, i) => (
              <circle
                key={`degraded-smoke-${i}`}
                cx={wrenchAnchor.x + (i - 0.5) * 3}
                cy={wrenchAnchor.y - 6}
                r={2.4}
                fill="#3f3f46"
                opacity={0.5}
                className="animate-smoke-rise"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </g>
        )}

        {/* DOWN CRITICAL FAILURE FX: dense smoke, sparks, licking flame */}
        {showDownFx && (
          <g className={downFading ? "ol-fx-fade motion-only" : undefined}>
            {[0, 0.2, 0.4].map((delay, i) => (
              <circle
                key={`spark-${i}`}
                cx={sparkAnchor.x + i * 2.5}
                cy={sparkAnchor.y - i * 1.5}
                r={1.5}
                fill="#fde047"
                className="animate-spark-flicker"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
            {/* electric arc jumping between contact points */}
            <path
              d={`M ${sparkAnchor.x - 2},${sparkAnchor.y + 1} L ${sparkAnchor.x + 1.5},${sparkAnchor.y - 2} L ${sparkAnchor.x},${sparkAnchor.y + 0.5} L ${sparkAnchor.x + 3},${sparkAnchor.y - 3}`}
              stroke="#e0f2fe"
              strokeWidth={0.9}
              fill="none"
              className="animate-spark-flicker"
              style={{ animationDelay: "0.1s" }}
            />
            {/* stylized licking flame */}
            <path
              d={`M ${wrenchAnchor.x - 1},${wrenchAnchor.y - 2} q -2,-4 0,-7 q 2,3 0.5,4.5 q 2,-2 0.5,-5.5 q 2.5,3 1,7 q -0.5,2 -2,1`}
              fill="#f97316"
              className="animate-spark-flicker"
              style={{ animationDelay: "0.25s" }}
            />
            <path
              d={`M ${wrenchAnchor.x - 1},${wrenchAnchor.y - 2} q -1,-2.5 0,-4.5 q 1,2 0,3.5`}
              fill="#fde047"
              className="animate-spark-flicker"
              style={{ animationDelay: "0.35s" }}
            />
            {/* electrical top discharge lines (PRESERVES TEST CONTRACT data-testid="rack-top-spark") */}
            {[
              { dx: -9, dy: -7, delay: 0 },
              { dx: 8, dy: -9, delay: 0.17 },
              { dx: -4, dy: -12, delay: 0.33 },
              { dx: 11, dy: -4, delay: 0.5 },
            ].map((s, i) => (
              <line
                key={`top-spark-${i}`}
                x1={topAnchor.x}
                y1={topAnchor.y}
                x2={topAnchor.x + s.dx}
                y2={topAnchor.y + s.dy}
                stroke="#fef08a"
                strokeWidth={1.2}
                strokeLinecap="round"
                className="ol-spark-burst"
                data-testid="rack-top-spark"
                // intermittent bursts: each discharge on its own period and phase so the four never pulse together
                style={{ animationDelay: `-${(s.delay * 3.1).toFixed(2)}s`, "--burst-period": `${(1.8 + i * 0.37).toFixed(2)}s` } as CSSProperties}
              />
            ))}
            {/* dense rising smoke column */}
            {[0, 0.6, 1.2, 1.8].map((delay, i) => (
              <circle
                key={`top-smoke-${i}`}
                cx={topAnchor.x + (i % 2 === 0 ? -2.5 : 2.5)}
                cy={topAnchor.y - 2}
                r={3.6 + i * 0.5}
                fill="#475569"
                opacity={0.65}
                className="ol-smoke-plume"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </g>
        )}

        {/* PREDICTIVE ANOMALY RADAR */}
        {isAnomalous && (
          <>
            <ellipse
              cx={baseAnchor.x}
              cy={baseAnchor.y}
              rx={22}
              ry={13}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={1.6}
              strokeDasharray="4 3"
              className="animate-pulse"
              opacity={0.8}
            />
            <foreignObject x={bubbleAnchor.x - 9} y={bubbleAnchor.y - 20} width={18} height={18} className="overflow-visible pointer-events-none">
              <div
                className="w-[18px] h-[18px] rounded-full bg-amber-950/80 border border-amber-400 text-amber-300 flex items-center justify-center text-[9px] font-mono font-bold animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                title={t.officeLife.predictiveAnomaly}
              >
                ⚠
              </div>
            </foreignObject>
          </>
        )}

        </g>

        {/* FLOATING HOLOGRAPHIC TELEMETRY HUD OVER CABINET */}
        {(selected || unhealthy) && (
          <g transform={`translate(${bubbleAnchor.x}, ${bubbleAnchor.y - 26})`} pointerEvents="none">
            {/* spinning tactical reticle */}
            <circle
              cx={0}
              cy={0}
              r={15}
              fill="none"
              stroke={unhealthy ? "#ef4444" : "#00f0ff"}
              strokeWidth={0.8}
              strokeDasharray="3 4"
              className="ol-holo-spin"
              opacity={0.7}
            />
            <circle
              cx={0}
              cy={0}
              r={11}
              fill="none"
              stroke={unhealthy ? "#ef4444" : "#38bdf8"}
              strokeWidth={0.6}
              strokeDasharray="5 2"
              className="ol-holo-spin-rev"
              opacity={0.5}
            />

            {/* tactical status chip */}
            <rect
              x={-24}
              y={-7}
              width={48}
              height={14}
              rx={3}
              fill="rgba(15,23,42,0.85)"
              stroke={unhealthy ? "#ef4444" : "#00f0ff"}
              strokeWidth={0.7}
              className={unhealthy ? "ol-hazard-glitch" : undefined}
              style={{ filter: "drop-shadow(0 0 5px rgba(0,240,255,0.4))" }}
            />
            <text
              x={0}
              y={3}
              textAnchor="middle"
              fill={unhealthy ? "#fca5a5" : "#38bdf8"}
              style={{ fontSize: 6.5, fontWeight: 800, fontFamily: "monospace", letterSpacing: "0.08em" }}
            >
              {unhealthy ? (status === "down" ? "OFFLINE" : "ALERT") : `${service.tier.toUpperCase()}`}
            </text>
          </g>
        )}

        {/* ACTIVE INCIDENT ALERT BADGE */}
        {showBadge && (
          <foreignObject x={bubbleAnchor.x - 11} y={bubbleAnchor.y - 24} width={22} height={22} className="overflow-visible">
            <div className={`w-[22px] h-[22px] animate-pop-in${badgeFading ? " ol-fx-fade motion-only" : ""}`}>
              <div
                className={`alert-bubble relative w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center text-[10px] font-extrabold ol-badge-bob${
                  sevTone?.urgent ? " ol-badge-bob-urgent" : ""
                } ${
                  severity
                    ? ALERT_BADGE_TONE[severity]
                    : badgeStatus === "down"
                      ? "bg-rose-500 border-rose-600 text-white"
                      : "bg-amber-400 border-amber-500 text-amber-950"
                }`}
              >
                !
              </div>
            </div>
          </foreignObject>
        )}

        {/* RECOVERY LASER SCAN BAR & RESTORED BADGE */}
        {recoverAnim && (
          <>
            <polyline
              points={scanPoints}
              fill="none"
              stroke="#34d399"
              strokeWidth={2.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="ol-scan motion-only"
              style={{ "--ol-rise": `${-(height - 0.1) * Z_SCALE}px`, filter: "drop-shadow(0 0 5px rgba(52,211,153,1))" } as CSSProperties}
            />
            <g transform={`translate(${bubbleAnchor.x}, ${bubbleAnchor.y - 14})`}>
              <g className="ol-chip motion-only">
                <rect x={-26} y={-8} width={52} height={12} rx={6} fill="#064e3b" stroke="#34d399" strokeWidth={1} style={{ filter: "drop-shadow(0 0 8px rgba(52,211,153,0.7))" }} />
                <text
                  x={0}
                  y={0.5}
                  textAnchor="middle"
                  fill="#a7f3d0"
                  style={{ fontSize: 6.5, fontWeight: 900, fontFamily: "monospace", letterSpacing: "0.12em" }}
                >
                  {t.officeLife.restored}
                </text>
              </g>
            </g>
            {/* pixel confetti off the top of the cabinet */}
            <PixelBurst x={topAnchor.x} y={topAnchor.y} count={14} testId="rack-burst" />
            {/* the value this recovery earned, rising from the cabinet a beat after RESTORED */}
            <WorldChip x={bubbleAnchor.x} y={bubbleAnchor.y - 30} label="+SLA" tone="good" testId="rack-chip-sla" delayMs={250} />
          </>
        )}
      </g>

      {/* ONE-SHOT ENTRANCE FLASH */}
      {raisedAnim && (
        <ellipse
          cx={bubbleAnchor.x}
          cy={project(x + RACK_WIDTH / 2, y + RACK_DEPTH / 2, height * 0.5).y}
          rx={28}
          ry={32}
          fill={sevTone?.glow ?? "rgba(248,113,113,0.9)"}
          className="ol-spawn-flash motion-only"
          style={{ opacity: 0 }}
        />
      )}

      {/* MITIGATION WRENCH OVERLAY */}
      {mitigateAnim && !recoverAnim && (
        <foreignObject x={wrenchAnchor.x - 9} y={wrenchAnchor.y - 9} width={18} height={18} className="overflow-visible">
          <div className="w-[18px] h-[18px] flex items-center justify-center text-amber-400 animate-wrench-turn filter drop-shadow-[0_0_6px_rgba(245,158,11,0.8)]">
            <Wrench className="w-3.5 h-3.5" fill="currentColor" />
          </div>
        </foreignObject>
      )}
      {/* the runbook was paid for: a cost chip rises off the rack being worked on */}
      {mitigateAnim && !recoverAnim && (
        <WorldChip key={mitigateAnim.id} x={wrenchAnchor.x} y={wrenchAnchor.y - 14} label="-$" tone="cost" testId="rack-chip-cost" />
      )}
    </g>
  );
}

export default memo(ServerRack);

