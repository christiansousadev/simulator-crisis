import { Crosshair, Hammer } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { TRANSLATIONS } from "../../i18n/translations";
import { isReducedMotionNow } from "../../hooks/useReducedMotion";
import { usePresenceFlag } from "../../hooks/usePresence";
import { useSceneShake } from "../../hooks/useSceneShake";
import { useGameStore } from "../../store/useGameStore";
import { IncidentSeverity, InfrastructureNodeType } from "../../types/game";
import { selectDefconLevel } from "../../utils/defcon";
import { highestSeverity } from "../../utils/severity";
import ObjectiveHint from "../common/ObjectiveHint";
import ObjectiveTracker from "../common/ObjectiveTracker";
import BoardRoom from "./BoardRoom";
import BreakRoom from "./BreakRoom";
import BuildModeOverlay from "./BuildModeOverlay";
import CableTray, { computeNetworkHealth } from "./CableTray";
import { AmbientLightOverlay, EmissiveLayer, FloorPools } from "./AmbientLight";
import EngineeringFloor from "./EngineeringFloor";
import {
  BoardroomRug,
  BreakroomTiles,
  EntranceMat,
  FloorSignage,
  HazardBorder,
  LightGradients,
  ServerRoomTiles,
  WalkwayGuide,
} from "./FloorDecals";
import GlassWall from "./GlassWall";
import InfrastructureNodeSprite from "./InfrastructureNodeSprite";
import IsoBox from "./IsoBox";
import LightingDriver from "./LightingDriver";
import NodeInspector from "./NodeInspector";
import OperationsWall from "./OperationsWall";
import OfficeTooltip from "./OfficeTooltip";
import TacticalMiniMap from "../common/TacticalMiniMap";
import IncidentAlertStack from "../common/IncidentAlertStack";
import RackRadialMenu from "./RackRadialMenu";
import ServiceDependencyLines from "./ServiceDependencyLines";
import CascadeRipple from "./CascadeRipple";
import { MeetingNook, OfficePlant, Sofa, WallClock, WasteBin } from "./OfficeProps";
import PerimeterWalls from "./PerimeterWalls";
import ReceptionLobby from "./ReceptionLobby";
import ServerRoom, { rackGridPosition } from "./ServerRoom";
import SkyLayers from "./SkyLayers";
import SkylineBackdrop from "./SkylineBackdrop";
import WanderingEmployee from "./WanderingEmployee";
import "./scene.css";
import { cameraForInspector, VIEWBOX } from "./cameraMath";
import { CameraController } from "./cameraController";
import { project } from "./isoMath";
import { useLightScope } from "./lightingBus";
import { clearOfficeHover, handleOfficeHover, handleOfficeLeave } from "./officeHover";
import {
  BOARDROOM_ORIGIN,
  BREAKROOM_ORIGIN,
  CAMERA_ORIGIN,
  DESK_SLOTS,
  RESERVE_SLOTS,
  RACK_ORDER,
  RACK_SPACING,
  ENGINEERING_ORIGIN,
  FLOOR,
  RECEPTION_MAT_ORIGIN,
  RECEPTION_MAT_SIZE,
  RECEPTION_ORIGIN,
  SERVER_ROOM_ORIGIN,
  SERVER_ROOM_SIZE,
  WALL_HEIGHT,
  infrastructureSlot,
  pickCrisisServiceId,
} from "./officeGeometry";

// ambient patrol loop along the y~8.4 hallway between the engineering bay and the lounge / reception.
// (the old loop ran at y 6.2-6.7, straight through the seated desk row and its chairs)
const CORRIDOR_PATROL_WAYPOINTS = [
  { x: 10.6, y: 8.3, action: "walk" as const },
  { x: 14.0, y: 8.3, action: "walk" as const },
  { x: 18.0, y: 8.3, action: "walk" as const },
  { x: 14.0, y: 8.55, action: "walk" as const },
];

// mirrors app.engine.infrastructure.INFRASTRUCTURE_CATALOG's requires_producer flag
const REQUIRES_PRODUCER: Record<InfrastructureNodeType, boolean> = {
  redis_cache: false,
  kafka_queue: true,
  db_read_replica: false,
  nginx_lb: false,
};

const BOARDROOM_RUG = { originX: BOARDROOM_ORIGIN.x + 0.3, originY: BOARDROOM_ORIGIN.y + 0.4, width: 3.2, depth: 1.7 };
const BREAKROOM_TILES = { width: 3.6, depth: 2.2 };

function ParquetFloor() {
  const scope = useLightScope();
  const bounds = { x: FLOOR.minX, y: FLOOR.minY, width: FLOOR.maxX - FLOOR.minX, height: FLOOR.maxY - FLOOR.minY };
  return (
    <g transform="matrix(32 16 -32 16 0 -1)" pointerEvents="none">
      <defs>
        <pattern id="oak-boards" width="6" height="2" patternUnits="userSpaceOnUse">
          <rect width="6" height="2" fill="#cb986e" />
          <path d="M0 0h6v.5H0z M0 1h2v.5H0z M4 1.5h2V2H4z" fill="#ffd49d" opacity=".32" />
          <path d="M0 .5h6M0 1h6M0 1.5h6M0 0h6M1 0v.5M5 .5V1M2 1v.5M4 1.5V2" stroke="#563f38" opacity=".33" strokeWidth=".022" />
          <path d="M.3 .15h.5m.4 .1h2m.1 .48h1.5M.5 .85h1M2.5 1.4H5M.2 1.7h2.5" stroke="#ffdfaa" strokeWidth=".036" opacity=".4" />
        </pattern>
        <linearGradient id="window-light" x2="0" y2="1">
          <stop stopColor="#fff7ca" stopOpacity=".55" />
          <stop offset=".55" stopColor="#fff2ca" stopOpacity=".28" />
          <stop offset="1" stopColor="#ffebad" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="oak-glaze" x1="0" y1="0" x2=".67" y2="1">
          <stop stopColor="#222d42" stopOpacity=".52" />
          <stop offset=".39" stopColor="#ffe3ab" stopOpacity=".28" />
          <stop offset=".85" stopColor="#ebae70" stopOpacity=".05" />
          <stop offset="1" stopColor="#684138" stopOpacity=".2" />
        </linearGradient>
      </defs>
      <rect {...bounds} fill="url(#oak-boards)" />
      <rect {...bounds} fill="url(#oak-glaze)" />
      <rect x="9.55" y=".14" width="6.85" height="7.1" rx=".18" fill="#2b4957" />
      <rect x="9.68" y=".27" width="6.59" height="6.84" rx=".12" fill="#426475" stroke="#75a2a7" strokeWidth=".03" />
      <path d="M9.77 2.5h6.42M9.77 5.08h6.42" stroke="#88a5ae" strokeWidth=".03" strokeDasharray=".2 .09" opacity=".66" />
      <g ref={scope} style={{ opacity: "calc(.78 - .78 * var(--night))" }}>
        {Array.from({ length: 18 }, (_, i) => (
          <path key={i} d={`M${0.73 + i * 1.15} -.47h1.04l1.1 9h-1.04z`} fill="url(#window-light)" />
        ))}
      </g>
      <path d="M-.5 14.5H22.5V-.5" fill="none" stroke="#ffda9a" strokeWidth=".06" />
    </g>
  );
}

// Project desk and rack contact shadows in tile space so the camera never detaches them.
function EquipmentShadows() {
  return (
    <g transform="matrix(32 16 -32 16 0 0)" pointerEvents="none">
      {[...DESK_SLOTS, ...RESERVE_SLOTS].map(({ x, y }) => (
        <g key={`${x}-${y}`} transform={`translate(${x + ENGINEERING_ORIGIN.x} ${y + ENGINEERING_ORIGIN.y})`}>
          <rect x="-.14" y="-.03" width="1.59" height="1.06" rx=".12" fill="#11283a" opacity=".35" />
          <ellipse cx=".58" cy=".85" rx="1.5" ry="1.12" fill="url(#groundShadowGradient)" />
        </g>
      ))}
      {RACK_ORDER.map((id, i) => (
        <path key={id} transform={`translate(${SERVER_ROOM_ORIGIN.x + .8 + i * RACK_SPACING} ${SERVER_ROOM_ORIGIN.y + 2})`}
          d="M0 .14h.6l.18 1.16h-.65z" fill="#12203c" opacity=".32" />
      ))}
      <ellipse cx="19.25" cy="2.5" rx="1.95" ry="1.1" fill="url(#groundShadowGradient)" />
      <ellipse cx="3.15" cy="10.85" rx="3" ry="1.8" fill="url(#groundShadowGradient)" />
      <ellipse cx="10.4" cy="10.42" rx="3.1" ry="2.45" fill="url(#groundShadowGradient)" />
    </g>
  );
}

// structural pedestal beneath the whole floor plan: a solid concrete slab dropping straight down
// from ground level, so the office reads as an architectural cutaway diorama sitting on real mass
// instead of a sheet of paper floating in the void
const FOUNDATION_DEPTH = 0.65;
const FOUNDATION_COLOR = "#1e293b";
const FOUNDATION_DIVIDER_COUNT_X = 11;
const FOUNDATION_DIVIDER_COUNT_Y = 7;

function FoundationBlock() {
  const width = FLOOR.maxX - FLOOR.minX;
  const depth = FLOOR.maxY - FLOOR.minY;

  const a = project(FLOOR.minX, FLOOR.maxY, -0.15);
  const b = project(FLOOR.maxX, FLOOR.maxY, -0.15);
  const c = project(FLOOR.maxX, FLOOR.minY, -0.15);
  const trim = `M${a.x} ${a.y}L${b.x} ${b.y}L${c.x} ${c.y}`;

  // vertical support-beam lines on the two visible faces, simulating cast concrete pilasters
  let rightLines = "";
  for (let i = 1; i < FOUNDATION_DIVIDER_COUNT_X; i++) {
    const gx = FLOOR.minX + (width * i) / FOUNDATION_DIVIDER_COUNT_X;
    const top = project(gx, FLOOR.maxY, 0);
    const bottom = project(gx, FLOOR.maxY, -FOUNDATION_DEPTH);
    rightLines += `M${top.x},${top.y}L${bottom.x},${bottom.y}`;
  }
  let leftLines = "";
  for (let i = 1; i < FOUNDATION_DIVIDER_COUNT_Y; i++) {
    const gy = FLOOR.minY + (depth * i) / FOUNDATION_DIVIDER_COUNT_Y;
    const top = project(FLOOR.maxX, gy, 0);
    const bottom = project(FLOOR.maxX, gy, -FOUNDATION_DEPTH);
    leftLines += `M${top.x},${top.y}L${bottom.x},${bottom.y}`;
  }

  return (
    <g>
      <IsoBox
        x={FLOOR.minX}
        y={FLOOR.minY}
        z={-FOUNDATION_DEPTH}
        w={width}
        d={depth}
        h={FOUNDATION_DEPTH}
        color={FOUNDATION_COLOR}
        topFactor={0.9}
        rightFactor={0.6}
        leftFactor={0.42}
      />
      <path d={rightLines} stroke="rgba(0,0,0,0.35)" strokeWidth={0.8} fill="none" />
      <path d={leftLines} stroke="rgba(0,0,0,0.3)" strokeWidth={0.8} fill="none" />
      <path d={trim} stroke="#46748a" strokeWidth="1.8" opacity=".65" fill="none" />
      <path d={trim} stroke="#8ddfe5" strokeWidth="2.2" strokeDasharray="12 44" fill="none" />
      <path d={trim} transform="translate(0 20)" stroke="#3b596c" strokeWidth="2" strokeDasharray="3 4 3 4 3 65" fill="none" />
    </g>
  );
}

// broad, soft contact shadow beneath the entire diorama, grounding it with real physical weight
function MasterGroundShadow() {
  const center = project((FLOOR.minX + FLOOR.maxX) / 2, (FLOOR.minY + FLOOR.maxY) / 2, -FOUNDATION_DEPTH - 0.01);
  return <ellipse cx={center.x} cy={center.y + 40} rx={560} ry={170} fill="url(#groundShadowGradient)" opacity={0.9} />;
}

// ---- static layers --------------------------------------------------------------------------
// Everything below renders once (no props, nothing subscribed) and is skipped by every parent
// re-render. The old single component rebuilt ~1000 polygons on every telemetry tick. Layer order
// matches the painter's order of the original scene.

const StaticFloor = memo(function StaticFloor() {
  return (
    <>
      {/* structural diorama base: a broad soft shadow plus a solid concrete pedestal dropping
          below the floor, so the whole complex reads as an architectural cutaway model */}
      <MasterGroundShadow />
      <FoundationBlock />
      <PerimeterWalls minX={FLOOR.minX} minY={FLOOR.minY} maxX={FLOOR.maxX} maxY={FLOOR.maxY} height={WALL_HEIGHT} />
      <ParquetFloor />

      {/* zone floor materials, conveying room identity through architecture instead of text */}
      <ServerRoomTiles originX={SERVER_ROOM_ORIGIN.x} originY={SERVER_ROOM_ORIGIN.y} width={SERVER_ROOM_SIZE.width} depth={SERVER_ROOM_SIZE.depth} />
      <HazardBorder originX={SERVER_ROOM_ORIGIN.x} originY={SERVER_ROOM_ORIGIN.y} width={SERVER_ROOM_SIZE.width} depth={SERVER_ROOM_SIZE.depth} />
      <BoardroomRug originX={BOARDROOM_RUG.originX} originY={BOARDROOM_RUG.originY} width={BOARDROOM_RUG.width} depth={BOARDROOM_RUG.depth} />
      <BreakroomTiles originX={BREAKROOM_ORIGIN.x} originY={BREAKROOM_ORIGIN.y} width={BREAKROOM_TILES.width} depth={BREAKROOM_TILES.depth} />
      <EntranceMat originX={RECEPTION_MAT_ORIGIN.x} originY={RECEPTION_MAT_ORIGIN.y} width={RECEPTION_MAT_SIZE.width} depth={RECEPTION_MAT_SIZE.depth} />
    </>
  );
});

const StaticDecor = memo(function StaticDecor() {
  const t = useTranslation();
  return (
    <>
      {/* 3D Architectural Zone Signage */}
      <FloorSignage x={0.8} y={3.8} text={t.officeCore.signDataCenter} color="#38bdf8" axis="x" />
      <FloorSignage x={10.2} y={0.3} text={t.officeCore.signWarRoom} color="#94a3b8" axis="x" />
      <FloorSignage x={0.8} y={9.3} text={t.officeCore.signBoardroom} color="#fbbf24" axis="x" />
      <FloorSignage x={8.6} y={9.3} text={t.officeCore.signBreakroom} color="#34d399" axis="x" />
      <FloorSignage x={17.2} y={11.0} text={t.officeCore.signReception} color="#94a3b8" axis="x" />

      {/* circulation guide lines through the two main hallways */}
      <WalkwayGuide axis="y" fixed={8.6} from={0.5} to={4.0} />
      <WalkwayGuide axis="x" fixed={8.4} from={0.5} to={13.5} />

      {/* divider between the server vault and the engineering bay, with a walk-through gap */}
      <GlassWall axis="y" fixed={9.2} from={0.4} to={4.2} doorFrom={1.7} doorTo={2.9} />

      {/* boardroom enclosure, open toward the central walkway via a doorway on its right wall */}
      <GlassWall axis="x" fixed={9.0} from={0.4} to={6.9} />
      <GlassWall axis="y" fixed={6.9} from={9.0} to={13.6} doorFrom={10.6} doorTo={11.3} />
    </>
  );
});

const StaticProps = memo(function StaticProps() {
  return (
    <>
      {/* density props scattered along the open walkways and the reception lounge */}
      <OfficePlant x={9.0} y={5.0} />
      <WasteBin x={5.6} y={4.6} />
      <OfficePlant x={0.3} y={4.4} />
      <OfficePlant x={7.3} y={9.4} />
      <MeetingNook x={16.5} y={9.4} />
      <WallClock x={4.0} y={0.15} z={0.9} />

      {/* additional density filling the mid-floor gap between engineering and the breakroom/boardroom */}
      <OfficePlant x={2.0} y={6.5} />
      <OfficePlant x={12.5} y={6.0} />
      <WasteBin x={17.0} y={5.5} />
      <Sofa x={18.5} y={2.0} />
      <OfficePlant x={20.5} y={3.5} />
      <OfficePlant x={19.5} y={6.5} />
      <WanderingEmployee waypoints={CORRIDOR_PATROL_WAYPOINTS} shirtColor="#6366f1" hairColor="#2b1a12" dwellMs={5000} />

      {/* corporate entrance lobby filling the once-empty foreground corner */}
      <ReceptionLobby originX={RECEPTION_ORIGIN.x} originY={RECEPTION_ORIGIN.y} />
    </>
  );
});

const StaticRooms = memo(function StaticRooms() {
  return (
    <>
      <BoardRoom originX={BOARDROOM_ORIGIN.x} originY={BOARDROOM_ORIGIN.y} />
      <BreakRoom originX={BREAKROOM_ORIGIN.x} originY={BREAKROOM_ORIGIN.y} />
    </>
  );
});

// ---- dynamic layers -------------------------------------------------------------------------

const NetworkLayer = memo(function NetworkLayer() {
  const services = useGameStore((s) => s.telemetry.services);
  return <CableTray networkHealth={computeNetworkHealth(services)} />;
});

interface RackLayerProps {
  onSelect: (serviceId: string) => void;
  onFocusService: (serviceId: string) => void;
}

// racks, desks and everything that tracks live service state. It owns the telemetry selectors so
// the camera shell above it never re-renders on a tick.
const RackLayer = memo(function RackLayer({ onSelect, onFocusService }: RackLayerProps) {
  const services = useGameStore((s) => s.telemetry.services);
  const infrastructureNodes = useGameStore((s) => s.telemetry.infrastructure_nodes);
  const building = useGameStore((s) => s.buildModeActive);
  const history = useGameStore((s) => s.serviceHistory);
  const purchasedUpgrades = useGameStore((s) => s.telemetry.purchased_upgrades);
  const selectedServiceId = useGameStore((s) => s.selectedServiceId);
  const selectService = useGameStore((s) => s.selectService);
  const focusedServiceId = useGameStore((s) => s.selectedIncident?.service_id ?? null);
  const investigatingServiceId = useGameStore(
    (s) => s.telemetry.active_incidents.find((i) => i.id === s.triageIncidentId)?.service_id ?? null
  );

  // highest-severity active incident per service, as a string signature so it only changes when
  // a severity actually changes (not on every tick of an unrelated incident field)
  const severitySignature = useGameStore((s) => {
    const parts: string[] = [];
    for (const service of s.telemetry.services) {
      const worst = highestSeverity(s.telemetry.active_incidents.filter((i) => i.service_id === service.id).map((i) => i.severity));
      if (worst) parts.push(`${service.id}:${worst}`);
    }
    return parts.join("|");
  });
  const serviceSeverities = useMemo(() => {
    const map = new Map<string, IncidentSeverity>();
    for (const part of severitySignature.split("|")) {
      if (!part) continue;
      const [id, sev] = part.split(":");
      map.set(id, sev as IncidentSeverity);
    }
    return map;
  }, [severitySignature]);

  const selectedService = useMemo(
    () => (selectedServiceId ? services.find((s) => s.id === selectedServiceId) ?? null : null),
    [selectedServiceId, services]
  );
  const selectedServicePos = useMemo(
    () => (selectedServiceId ? rackGridPosition(selectedServiceId, services, SERVER_ROOM_ORIGIN.x, SERVER_ROOM_ORIGIN.y) : null),
    [selectedServiceId, services]
  );
  const closeMenu = useCallback(() => selectService(null), [selectService]);
  const focusSelected = useCallback(() => {
    if (selectedServiceId) onFocusService(selectedServiceId);
  }, [onFocusService, selectedServiceId]);

  return (
    <>
      <OperationsWall upgrades={purchasedUpgrades} services={services} history={history} />
      <ServiceDependencyLines
        services={services}
        originX={SERVER_ROOM_ORIGIN.x}
        originY={SERVER_ROOM_ORIGIN.y}
        purchasedUpgrades={purchasedUpgrades}
      />
      <CascadeRipple services={services} originX={SERVER_ROOM_ORIGIN.x} originY={SERVER_ROOM_ORIGIN.y} />
      <ServerRoom
        originX={SERVER_ROOM_ORIGIN.x}
        originY={SERVER_ROOM_ORIGIN.y}
        services={services}
        selectedServiceId={selectedServiceId}
        serviceSeverities={serviceSeverities}
        investigatingServiceId={investigatingServiceId}
        focusedServiceId={focusedServiceId}
        onSelect={onSelect}
        onHoverService={handleOfficeHover}
        onLeaveService={handleOfficeLeave}
      />
      {infrastructureNodes.map((node) => (
        <InfrastructureNodeSprite
          key={node.id}
          node={node}
          services={services}
          serverRoomOriginX={SERVER_ROOM_ORIGIN.x}
          serverRoomOriginY={SERVER_ROOM_ORIGIN.y}
        />
      ))}

      {/* Tactical Radial Action Menu over the selected server rack */}
      {!building && !focusedServiceId && selectedService && selectedServicePos && (
        <RackRadialMenu
          service={selectedService}
          gridX={selectedServicePos.x}
          gridY={selectedServicePos.y}
          onFocusRack={focusSelected}
          onClose={closeMenu}
        />
      )}
      <EngineeringFloor
        originX={ENGINEERING_ORIGIN.x}
        originY={ENGINEERING_ORIGIN.y}
        services={services}
        selectedServiceId={selectedServiceId}
        onSelect={selectService}
        onHoverService={handleOfficeHover}
        onLeaveService={handleOfficeLeave}
      />
    </>
  );
});

// the camera targets, in the user space the rig transforms
function rackWorldPoint(serviceId: string): { x: number; y: number } | null {
  const { services } = useGameStore.getState().telemetry;
  const pos = rackGridPosition(serviceId, services, SERVER_ROOM_ORIGIN.x, SERVER_ROOM_ORIGIN.y);
  return pos ? project(pos.x + 0.35, pos.y + 0.3, 0.5) : null;
}

const FOCUS_SCALE = 1.7;
const CRISIS_VAULT_SCALE = 1.5;

// FULL-BLEED 2.5D ISOMETRIC OFFICE FLOOR, THE MAIN GAME VIEW
export default function IsometricOffice() {
  const t = useTranslation();
  const selectedServiceId = useGameStore((s) => s.selectedServiceId);
  const selectService = useGameStore((s) => s.selectService);
  const focusedServiceId = useGameStore((s) => s.selectedIncident?.service_id ?? null);
  const buildModeActive = useGameStore((s) => s.buildModeActive);
  const toggleBuildMode = useGameStore((s) => s.toggleBuildMode);
  const featureFreezeActive = useGameStore((s) => s.telemetry.feature_freeze_active);
  // primitives only: the shell must not re-render on a tick
  const crisisServiceId = useGameStore((s) => pickCrisisServiceId(s.telemetry.services, s.telemetry.active_incidents));
  const defconLevel = useGameStore(selectDefconLevel);
  const hasCrisis = crisisServiceId !== null || defconLevel <= 3;

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneHostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<SVGGElement>(null);
  const sceneSvgRef = useRef<SVGSVGElement>(null);
  // crisis shakes move the scene only; the HUD around the office stays readable
  useSceneShake(sceneSvgRef);
  const controllerRef = useRef<CameraController | null>(null);
  const skylineElRef = useRef<HTMLDivElement | null>(null);
  const preFocusCameraRef = useRef<ReturnType<CameraController["getTarget"]> | null>(null);

  const [armedNodeType, setArmedNodeType] = useState<InfrastructureNodeType | null>(null);
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);

  // camera controller: owns the camera state, the wheel / drag / keyboard input and the rAF glide
  useEffect(() => {
    const container = containerRef.current;
    const sceneHost = sceneHostRef.current;
    const rig = rigRef.current;
    if (!container || !sceneHost || !rig) return;
    const controller = new CameraController({
      container,
      sceneHost,
      rig,
      isReducedMotion: isReducedMotionNow,
      onDragStart: clearOfficeHover,
    });
    controller.attach();
    controller.setSkyline(skylineElRef.current);
    controllerRef.current = controller;
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const setSkylineEl = useCallback((el: HTMLDivElement | null) => {
    skylineElRef.current = el;
    controllerRef.current?.setSkyline(el);
  }, []);

  // pause every looping css/svg animation while the tab is hidden or the scene is off screen
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let hidden = document.hidden;
    let offscreen = false;
    const sync = () => container.classList.toggle("office-paused", hidden || offscreen);
    const onVisibility = () => {
      hidden = document.hidden;
      sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        offscreen = !entries[entries.length - 1].isIntersecting;
        sync();
      });
      observer.observe(container);
    }
    sync();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      observer?.disconnect();
    };
  }, []);

  // ---- camera commands ----

  // smooth-flies the camera onto a specifically selected service rack
  const handleFocusService = useCallback((serviceId: string) => {
    const target = rackWorldPoint(serviceId);
    if (target) controllerRef.current?.flyToWorld(target, FOCUS_SCALE);
  }, []);

  // The alert stack also selects the service before opening an incident. Let that
  // synchronous selection finish so the inspector can save the original camera.
  const handleAlertFocus = useCallback((serviceId: string) => {
    queueMicrotask(() => {
      if (!useGameStore.getState().selectedIncident) handleFocusService(serviceId);
    });
  }, [handleFocusService]);

  // flies to the worst failing rack (highest severity, then a down service over a degraded one),
  // falling back to the middle of the vault when nothing specific is failing
  const handleCenterOnCrisis = useCallback(() => {
    const { telemetry } = useGameStore.getState();
    const id = pickCrisisServiceId(telemetry.services, telemetry.active_incidents);
    const rack = id ? rackWorldPoint(id) : null;
    if (rack) {
      controllerRef.current?.flyToWorld(rack, FOCUS_SCALE);
      return;
    }
    const vault = project(SERVER_ROOM_ORIGIN.x + SERVER_ROOM_SIZE.width / 2, SERVER_ROOM_ORIGIN.y + SERVER_ROOM_SIZE.depth / 2, 0.5);
    controllerRef.current?.flyToWorld(vault, CRISIS_VAULT_SCALE);
  }, []);

  // pans to arbitrary world coordinates (the minimap), keeping the player's zoom
  const handlePanToWorld = useCallback((gx: number, gy: number, opts?: { snap?: boolean }) => {
    controllerRef.current?.panToWorld(project(gx, gy, 0.5), opts);
  }, []);

  const handleResetView = useCallback(() => controllerRef.current?.reset(), []);

  // remembers the framing the player had right before the incident detail modal auto-focused the
  // camera on a specific rack, so closing it can fly back to exactly where they were
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (focusedServiceId) {
      const target = rackWorldPoint(focusedServiceId);
      if (!target) return;
      if (!preFocusCameraRef.current) preFocusCameraRef.current = controller.getTarget();
      const host = containerRef.current;
      if (!host) return;
      const frameRack = () => controller.flyTo(cameraForInspector(target, FOCUS_SCALE, CAMERA_ORIGIN, {
        width: host.clientWidth, height: host.clientHeight,
      }));
      frameRack();
      window.addEventListener("resize", frameRack);
      return () => window.removeEventListener("resize", frameRack);
    } else if (preFocusCameraRef.current) {
      controller.flyTo(preFocusCameraRef.current);
      preFocusCameraRef.current = null;
    }
  }, [focusedServiceId]);

  // ---- build mode ----

  const handleArmNode = (nodeType: InfrastructureNodeType) => {
    setArmedNodeType(nodeType);
    setPendingTargetId(null);
  };
  const handleCancelBuild = () => {
    setArmedNodeType(null);
    setPendingTargetId(null);
  };

  // the select handler handed to every rack must keep a stable identity (so the memoized scene
  // never re-renders because of it), hence it reads the latest build state from a ref
  const buildRef = useRef({ buildModeActive, armedNodeType, pendingTargetId });
  buildRef.current = { buildModeActive, armedNodeType, pendingTargetId };
  const handleServiceSelect = useCallback(
    async (serviceId: string) => {
      const { buildModeActive: building, armedNodeType: armed, pendingTargetId: pending } = buildRef.current;
      const store = useGameStore.getState();
      if (!building || !armed) {
        store.selectService(serviceId);
        return;
      }
      const copy = TRANSLATIONS[store.language];
      const needsProducer = REQUIRES_PRODUCER[armed];
      if (needsProducer && !pending) {
        // first click picks the protected consumer, second click picks the decoupled producer
        setPendingTargetId(serviceId);
        return;
      }
      const targetId = needsProducer ? pending! : serviceId;
      const producerId = needsProducer ? serviceId : undefined;
      const shelfCount = store.telemetry.infrastructure_nodes.length;
      const { x: gridX, y: gridY } = infrastructureSlot(shelfCount);
      try {
        await api.placeInfrastructureNode(armed, gridX, gridY, targetId, producerId);
        store.pushFloatingText(copy.buildMode.placed, "success");
      } catch (err) {
        store.pushFloatingText(err instanceof Error && err.message ? err.message : copy.buildMode.placementFailed, "danger");
      }
      setArmedNodeType(null);
      setPendingTargetId(null);
    },
    []
  );

  // clicking any empty patch of canvas dismisses the inspector drawer; racks and desks stop this
  // bubble themselves. A drag that just finished is swallowed by the camera controller before it
  // gets here.
  const handleCanvasClick = useCallback(() => selectService(null), [selectService]);

  const freezeBanner = usePresenceFlag(featureFreezeActive, 220);

  return (
    <div
      ref={containerRef}
      data-tour="office-canvas"
      className="relative flex-1 office-sky overflow-hidden"
      onClick={handleCanvasClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      <LightingDriver />
      <SkyLayers />
      <SkylineBackdrop onElement={setSkylineEl} />
      <div ref={sceneHostRef} className="absolute inset-0 z-10 scene-stage">
        <svg ref={sceneSvgRef} data-testid="office-scene-svg" viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`} className="relative z-10 w-full h-full" shapeRendering="geometricPrecision" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id="groundShadowGradient" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(15,23,42,0.32)" />
              <stop offset="100%" stopColor="rgba(15,23,42,0)" />
            </radialGradient>
            <LightGradients />
            <radialGradient id="rack-energy">
              <stop stopColor="white" stopOpacity=".8" />
              <stop offset=".46" stopColor="white" stopOpacity=".38" />
              <stop offset="1" stopColor="white" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* camera rig: the controller writes its transform imperatively (wheel zoom toward the
              cursor, drag with inertia, keyboard, fly-to), so React never re-renders for it */}
          <g
            ref={rigRef}
            style={{
              transform: "translate(0px, 0px) scale(1)",
              transformOrigin: `${CAMERA_ORIGIN.x}px ${CAMERA_ORIGIN.y}px`,
            }}
          >
            <StaticFloor />
            <FloorPools />
            <EquipmentShadows />
            <StaticDecor />
            <NetworkLayer />
            <StaticProps />
            <RackLayer onSelect={handleServiceSelect} onFocusService={handleFocusService} />
            <StaticRooms />

            {/* day / night / DEFCON lighting: darkness over the floor and walls, then the emissive
                lights (monitors, rack LEDs, beacons) drawn on top so they cut through it */}
            <AmbientLightOverlay bounds={FLOOR} wallHeight={WALL_HEIGHT} />
            <EmissiveLayer />
          </g>
        </svg>
      </div>

      <div className="scene-controls contents">
        <OfficeTooltip />
        {!focusedServiceId && <NodeInspector onFocusService={handleFocusService} />}
        <ObjectiveHint />
        <ObjectiveTracker />
        <TacticalMiniMap
          onCenterCrisis={handleCenterOnCrisis}
          onFocusService={handleFocusService}
          onPanToWorld={handlePanToWorld}
          onResetView={handleResetView}
        />
        <IncidentAlertStack onFocusService={handleAlertFocus} />

        {/* Feature Freeze prominent banner — more visible than the tiny topbar indicator */}
        {freezeBanner.mounted && (
          <div
            role="status"
            className={`absolute top-3 left-[26rem] right-[22rem] z-40 hidden xl:flex flex-col items-center justify-center gap-1 px-3 py-2 text-center rounded-lg bg-amber-950/90 border border-amber-500/50 backdrop-blur-sm pointer-events-none ${
              freezeBanner.closing ? "animate-backdrop-out" : "animate-slide-down-in"
            }`}
          >
            <span className="text-amber-400 text-xs font-black uppercase tracking-widest">⚠ {t.officeCore.featureFreezeTitle}</span>
            <span className="text-amber-100 text-xs">{t.officeCore.featureFreezeDetail}</span>
          </div>
        )}

        {/* coherent camera-control panel: centralizar-na-crise, focar-rack and build-mode share one tactical dock */}
        <div
          data-camera-ignore
          title={t.officeCore.cameraHint}
          className="absolute top-3 left-3 z-30 flex items-center gap-1.5 p-1 rounded-lg border border-slate-800/80 bg-slate-950/80 backdrop-blur-md shadow-lg"
        >
          {selectedServiceId && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleFocusService(selectedServiceId);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-sky-500/50 bg-sky-950/60 hover:bg-sky-900/80 text-sky-300 text-xs font-semibold shadow-[0_0_10px_rgba(56,189,248,0.2)] active:scale-95 transition-all"
              title={t.office.focusService}
            >
              <Crosshair className="w-3.5 h-3.5" />
              {t.office.focusService}
            </button>
          )}

          {hasCrisis && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleCenterOnCrisis();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-rose-500/50 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 text-xs font-semibold shadow-[0_0_10px_rgba(244,63,94,0.2)] active:scale-95 transition-all"
            >
              <Crosshair className="w-3.5 h-3.5" />
              {t.office.centerOnCrisis}
            </button>
          )}

          <button
            data-tour="build-toggle"
            onClick={(e) => {
              e.stopPropagation();
              toggleBuildMode();
              handleCancelBuild();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-semibold active:scale-95 transition-all ${
              buildModeActive
                ? "bg-cyan-950/60 border-cyan-500/40 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.25)]"
                : "bg-slate-900/80 hover:bg-slate-800 border-slate-700/60 text-slate-300"
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            {t.buildMode.toggle}
          </button>
        </div>

        {buildModeActive && (
          <div data-camera-ignore onClick={(e) => e.stopPropagation()}>
            <BuildModeOverlay
              armedNodeType={armedNodeType}
              pendingTargetId={pendingTargetId}
              onArm={handleArmNode}
              onCancel={handleCancelBuild}
            />
          </div>
        )}
      </div>
    </div>
  );
}
