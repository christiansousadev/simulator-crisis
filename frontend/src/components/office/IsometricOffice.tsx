import { Clapperboard, UserRoundSearch, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { cameraStrings } from "../../i18n/cameraStrings";
import { interiorStrings } from "../../i18n/interiorStrings";
import { FOCUS_ACTOR_EVENT, LOCATE_ACTOR_EVENT, STOP_FOLLOW_EVENT, getActor, listActors, setFollowedActor } from "./characters/actorRegistry";
import { useCameraPrefsStore } from "../../store/useCameraPrefsStore";
import SceneHud from "./hud/SceneHud";
import CameraToolbar from "./hud/CameraToolbar";
import { SECTORS, sectorStrings } from "./hud/sectors";
import "./hud/sceneHud.css";
import { api } from "../../services/api";
import { TRANSLATIONS } from "../../i18n/translations";
import { isReducedMotionNow } from "../../hooks/useReducedMotion";
import { usePresenceFlag } from "../../hooks/usePresence";
import { useSceneShake } from "../../hooks/useSceneShake";
import { useGameStore } from "../../store/useGameStore";
import { useGraphicsStore } from "../../store/useGraphicsStore";
import { IncidentSeverity, InfrastructureNodeType } from "../../types/game";
import { selectDefconLevel } from "../../utils/defcon";
import { highestSeverity } from "../../utils/severity";
import ObjectiveHint from "../common/ObjectiveHint";
import ObjectiveTracker from "../common/ObjectiveTracker";
import BoardRoom from "./BoardRoom";
import BreakRoom from "./BreakRoom";
import BuildModeOverlay from "./BuildModeOverlay";
import CableTray, { computeNetworkHealth } from "./CableTray";
import { SceneOverlays, SceneUnderlay } from "./lightLayers";
import EngineeringFloor from "./EngineeringFloor";
import {
  BoardroomRug,
  BreakroomTiles,
  EntranceMat,
  FloorSignage,
  HazardBorder,
  InteriorFloorDetail,
  LightGradients,
  ServerRoomTiles,
  WalkwayGuide,
} from "./FloorDecals";
import GlassWall, { EastWingPartition } from "./GlassWall";
import ExecutiveSuite from "./ExecutiveSuite";
import NocRoom from "./NocRoom";
import CafeLounge from "./CafeLounge";
import InfrastructureNodeSprite from "./InfrastructureNodeSprite";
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
import ExteriorGrounds, { ExteriorForeground } from "./ExteriorGrounds";
import WanderingEmployee from "./WanderingEmployee";
import RosterWalkers from "./RosterWalkers";
import "./scene.css";
import { cameraForInspector, VIEWBOX } from "./cameraMath";
import { CameraController, type CameraState, type CinematicShot } from "./cameraController";
import type { ZoomLevel } from "./cameraMath";
import { project } from "./isoMath";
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
        <linearGradient id="oak-glaze" x1="0" y1="0" x2=".67" y2="1">
          <stop stopColor="#222d42" stopOpacity=".52" />
          <stop offset=".39" stopColor="#ffe3ab" stopOpacity=".28" />
          <stop offset=".85" stopColor="#ebae70" stopOpacity=".05" />
          <stop offset="1" stopColor="#684138" stopOpacity=".2" />
        </linearGradient>
      </defs>
      <rect {...bounds} fill="url(#oak-boards)" />
      <rect {...bounds} fill="url(#oak-glaze)" />
      {/* engineering bay: warm grey-teal felt carpet tiles under the desk pods, with a quarter-turn tile pattern */}
      <pattern id="felt-tiles" width="1" height="1" patternUnits="userSpaceOnUse">
        <rect width="1" height="1" fill="#6b8584" />
        <path d="M0 0h.5v.5H0zM.5 .5h.5v.5H.5z" fill="#728d8b" />
        <path d="M0 .5h1M.5 0v1" stroke="#5d7574" strokeWidth=".012" opacity=".6" />
      </pattern>
      <rect x="9.75" y=".2" width="12.1" height="7.75" rx=".14" fill="#4f6564" />
      <rect x="9.85" y=".3" width="11.9" height="7.55" rx=".1" fill="url(#felt-tiles)" stroke="#9db8b4" strokeWidth=".025" />
      <path d={`M${FLOOR.minX} ${FLOOR.maxY}H${FLOOR.maxX}V${FLOOR.minY}`} fill="none" stroke="#ffda9a" strokeWidth=".06" />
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

// ---- static layers --------------------------------------------------------------------------
// Everything below renders once (no props, nothing subscribed) and is skipped by every parent
// re-render. The old single component rebuilt ~1000 polygons on every telemetry tick. Layer order
// matches the painter's order of the original scene.

const StaticFloor = memo(function StaticFloor() {
  return (
    <>
      {/* structural diorama base: a broad soft shadow plus a solid concrete pedestal dropping
          below the floor, so the whole complex reads as an architectural cutaway model */}
      <PerimeterWalls minX={FLOOR.minX} minY={FLOOR.minY} maxX={FLOOR.maxX} maxY={FLOOR.maxY} height={WALL_HEIGHT} />
      <ParquetFloor />
      <InteriorFloorDetail />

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
  const plaques = interiorStrings(useGameStore((s) => s.language));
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
      <GlassWall axis="y" fixed={9.2} from={0.4} to={4.2} doorFrom={1.7} doorTo={2.9} sign={{ text: plaques.plaqueEngineering }} />

      {/* boardroom enclosure, open toward the central walkway via a doorway on its right wall */}
      <GlassWall axis="x" fixed={9.0} from={0.4} to={6.9} />
      <GlassWall axis="y" fixed={6.9} from={9.0} to={13.6} doorFrom={10.6} doorTo={11.3} sign={{ text: plaques.plaqueBoardroom, accent: "#fbbf24" }} />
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
      {/* east wing: partition first, then the rooms back to front (each draws its own north glass) */}
      <EastWingPartition />
      <ExecutiveSuite />
      <NocRoom />
      <CafeLounge />
      {/* living office: people in the east wing, painted after its rooms (behaviour/, rosterPlan "east" band) */}
      <RosterWalkers band="east" />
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
// the contextual P1 glide waits for the camera to have been left alone this long
const P1_IDLE_MS = 8000;

// a live "chest of this person" source for follow / cinematic (frames the chest, not the feet)
function actorChest(id: string) {
  return () => {
    const live = getActor(id);
    if (!live) return null;
    const p = live.position();
    return project(p.x, p.y, p.z + 0.55);
  };
}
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
  const backRigRef = useRef<SVGGElement>(null);
  const sceneSvgRef = useRef<SVGSVGElement>(null);
  const sceneLayersRef = useRef<HTMLDivElement>(null);
  // crisis shakes move the scene only (both layers); the HUD around the office stays readable
  useSceneShake(sceneLayersRef);
  const controllerRef = useRef<CameraController | null>(null);
  const skylineElRef = useRef<HTMLDivElement | null>(null);
  const preFocusCameraRef = useRef<ReturnType<CameraController["getTarget"]> | null>(null);

  const language = useGameStore((s) => s.language);
  const gfxTier = useGraphicsStore((s) => s.tier);
  const cam = cameraStrings(language);
  const sectorCopy = sectorStrings(language);
  const [cameraState, setCameraState] = useState<CameraState>({ level: "operational", following: false, cinematic: false, canGoBack: false });
  const [followName, setFollowName] = useState<string | null>(null);
  const [armedNodeType, setArmedNodeType] = useState<InfrastructureNodeType | null>(null);
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);

  // camera controller: owns the camera state, the wheel / drag / keyboard input and the rAF glide
  useEffect(() => {
    const container = containerRef.current;
    const sceneHost = sceneHostRef.current;
    const rig = rigRef.current;
    const backRig = backRigRef.current;
    if (!container || !sceneHost || !rig) return;
    const controller = new CameraController({
      container,
      sceneHost,
      rig,
      extraRigs: backRig ? [backRig] : [],
      isReducedMotion: isReducedMotionNow,
      onDragStart: clearOfficeHover,
      onStateChange: (state) => {
        setCameraState(state);
        // the chip names whoever the camera actually follows (derived, never a stale label)
        const followId = state.following ? controller.getFollowId() : null;
        setFollowName(followId ? (getActor(followId)?.label ?? null) : null);
        setFollowedActor(followId);
      },
    });
    // the cinematic tour and the sector shortcuts resolve people and rooms through the scene
    controller.actorSource = (id) => (getActor(id) ? actorChest(id) : null);
    controller.sectorJump = (index) => {
      const sector = SECTORS[index];
      if (!sector) return false;
      controller.flyToWorld(sector.world, controller.getLevels()[sector.level], { remember: true, reason: "keyboard" });
      return true;
    };
    controller.cinematicToggle = () => toggleCinematicRef.current();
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
    if (target) controllerRef.current?.flyToWorld(target, FOCUS_SCALE, { remember: true, reason: "select" });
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
      controllerRef.current?.flyToWorld(rack, FOCUS_SCALE, { remember: true });
      return;
    }
    const vault = project(SERVER_ROOM_ORIGIN.x + SERVER_ROOM_SIZE.width / 2, SERVER_ROOM_ORIGIN.y + SERVER_ROOM_SIZE.depth / 2, 0.5);
    controllerRef.current?.flyToWorld(vault, CRISIS_VAULT_SCALE, { remember: true });
  }, []);

  // pans to arbitrary world coordinates (the minimap), keeping the player's zoom
  const handlePanToWorld = useCallback((gx: number, gy: number, opts?: { snap?: boolean }) => {
    controllerRef.current?.panToWorld(project(gx, gy, 0.5), { ...opts, reason: "minimap" });
  }, []);

  const handleResetView = useCallback(() => controllerRef.current?.reset(), []);
  const handleFrameOffice = useCallback(() => controllerRef.current?.frameOffice(), []);
  const handleZoomLevel = useCallback((level: ZoomLevel) => controllerRef.current?.zoomToLevel(level), []);
  const handleStopFollow = useCallback(() => {
    controllerRef.current?.markManual("button");
    controllerRef.current?.stopFollow();
  }, []);
  const handleBack = useCallback(() => controllerRef.current?.goBack(), []);
  const handleSector = useCallback((index: number) => {
    const controller = controllerRef.current;
    const sector = SECTORS[index];
    if (controller && sector) controller.flyToWorld(sector.world, controller.getLevels()[sector.level], { remember: true });
  }, []);

  // OPTIONAL CINEMATIC TOUR, only when the player starts it: people at work (seated engineers first),
  // the data center, the operations center and the east-wing rooms; any manual input ends it.
  const handleToggleCinematic = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (controller.isCinematic()) {
      controller.markManual("button");
      return;
    }
    controller.startCinematic(() => {
      const people = listActors().filter((a) => a.kind === "engineer" || a.kind?.startsWith("ambient"));
      const shots: CinematicShot[] = [];
      const places = SECTORS.filter((s) => s.id === "datacenter" || s.id === "noc" || s.id === "engineering" || s.id === "cafe" || s.id === "executive");
      // alternate a person and a place, so the tour feels like a walk through the company
      const n = Math.max(people.length, places.length);
      for (let i = 0; i < n; i++) {
        if (people[i]) shots.push({ kind: "actor", id: people[i].id, seconds: 8 });
        if (places[i]) shots.push({ kind: "point", world: places[i].world, level: places[i].level, seconds: 7 });
      }
      return shots;
    });
  }, []);
  const toggleCinematicRef = useRef(handleToggleCinematic);
  toggleCinematicRef.current = handleToggleCinematic;

  // selecting a rack (click, inspector, alert, keyboard cycling) is player intent: the contextual
  // P1 glide and the cinematic tour defer to it
  useEffect(() => {
    let prev = useGameStore.getState().selectedServiceId;
    return useGameStore.subscribe((state) => {
      if (state.selectedServiceId === prev) return;
      prev = state.selectedServiceId;
      if (prev) controllerRef.current?.markManual("select");
    });
  }, []);

  // CONTEXTUAL FOCUS ON A NEW P1: when a critical incident opens and the player has left the camera
  // alone for a while, glide to the affected rack at the operational framing. Manual input wins:
  // a player who is panning or zooming is never yanked away, and a follow is never interrupted.
  useEffect(() => {
    const seen = new Set(useGameStore.getState().telemetry.active_incidents.map((i) => i.id));
    return useGameStore.subscribe((state) => {
      for (const incident of state.telemetry.active_incidents) {
        if (seen.has(incident.id)) continue;
        seen.add(incident.id);
        const controller = controllerRef.current;
        if (incident.severity !== "P1_CRITICAL" || !controller) continue;
        if (!useCameraPrefsStore.getState().autoFocusP1) continue;
        // the cinematic tour is passive watching: a P1 ends it and takes the camera to the crisis
        const touring = controller.isCinematic();
        if (!touring && (state.selectedIncident || controller.isFollowing() || controller.idleMs() < P1_IDLE_MS)) continue;
        if (touring) controller.stopCinematic();
        const target = rackWorldPoint(incident.service_id);
        if (target) controller.flyToWorld(target, Math.max(controller.getTarget().scale, controller.getLevels().operational), { auto: true, remember: true });
      }
    });
  }, []);

  // double-clicking a person (or "Follow" on a character sheet) asks the camera to follow them;
  // "Locate" centres them once; "Stop following" from any UI ends it
  useEffect(() => {
    const onFocus = (evt: Event) => {
      const id = (evt as CustomEvent<{ id: string }>).detail?.id;
      const actor = id ? getActor(id) : undefined;
      if (!actor) return;
      controllerRef.current?.follow(actorChest(actor.id), "detailed", { id: actor.id });
    };
    const onLocate = (evt: Event) => {
      const id = (evt as CustomEvent<{ id: string }>).detail?.id;
      const actor = id ? getActor(id) : undefined;
      const controller = controllerRef.current;
      if (!actor || !controller) return;
      const p = actor.position();
      controller.flyToWorld(project(p.x, p.y, p.z + 0.55), Math.max(controller.getTarget().scale, controller.getLevels().operational), { remember: true, reason: "select" });
    };
    const onStop = () => {
      controllerRef.current?.markManual("button");
      controllerRef.current?.stopFollow();
    };
    window.addEventListener(FOCUS_ACTOR_EVENT, onFocus);
    window.addEventListener(LOCATE_ACTOR_EVENT, onLocate);
    window.addEventListener(STOP_FOLLOW_EVENT, onStop);
    return () => {
      window.removeEventListener(FOCUS_ACTOR_EVENT, onFocus);
      window.removeEventListener(LOCATE_ACTOR_EVENT, onLocate);
      window.removeEventListener(STOP_FOLLOW_EVENT, onStop);
    };
  }, []);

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
      data-gfx-tier={gfxTier}
      className="relative flex-1 office-sky overflow-hidden"
      onClick={handleCanvasClick}
      onContextMenu={(e) => e.preventDefault()}
      // the camera is the only way to move this view: focusing (Tab) or scrolling an element into
      // view must never scroll the clipped container and misalign the scene from its HUD
      onScroll={(e) => {
        e.currentTarget.scrollTop = 0;
        e.currentTarget.scrollLeft = 0;
      }}
    >
      <LightingDriver />
      <SkyLayers />
      <SkylineBackdrop onElement={setSkylineEl} />
      <div ref={sceneHostRef} className="absolute inset-0 z-10 scene-stage">
        <div ref={sceneLayersRef} className="absolute inset-0">
        {/* STATIC BACKGROUND LAYER: exterior, floor, walls, shadows and partitions live in their own
            composited svg, so the animated foreground (LEDs, people, screens) never forces the
            expensive floor patterns and the city block to re-rasterize. Same viewBox, same camera. */}
        <svg data-testid="office-scene-background" aria-hidden viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`} className="absolute inset-0 w-full h-full scene-layer" shapeRendering="geometricPrecision" preserveAspectRatio="xMidYMid meet" pointerEvents="none">
          <g
            ref={backRigRef}
            style={{
              transform: "translate(0px, 0px) scale(1)",
              transformOrigin: `${CAMERA_ORIGIN.x}px ${CAMERA_ORIGIN.y}px`,
            }}
          >
            <ExteriorGrounds />
            <StaticFloor />
            <EquipmentShadows />
            <StaticDecor />
          </g>
        </svg>
        {/* lighting underlay (floor light pools) between the static and the animated layers: its
            channels change by opacity only, so a lighting change rasterizes nothing (lightLayers.tsx) */}
        <SceneUnderlay />
        <svg ref={sceneSvgRef} data-testid="office-scene-svg" viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`} className="relative z-10 w-full h-full scene-layer" shapeRendering="geometricPrecision" preserveAspectRatio="xMidYMid meet">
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
            <NetworkLayer />
            <StaticProps />
            <RackLayer onSelect={handleServiceSelect} onFocusService={handleFocusService} />
            <StaticRooms />
            <ExteriorForeground />

          </g>
        </svg>
        {/* day / night / DEFCON shade and the emissive lights (monitors, LEDs, beacons, lamp cones) as
            their own composited overlays above the scene; they follow the camera rig by themselves */}
        <SceneOverlays />
        </div>
      </div>

      <OfficeTooltip />
      <SceneHud
        leftTop={
          <>
            <CameraToolbar
              cam={cam}
              sectors={sectorCopy}
              state={cameraState}
              labels={{ focusService: t.office.focusService, centerOnCrisis: t.office.centerOnCrisis, build: t.buildMode.toggle, cameraHint: t.officeCore.cameraHint }}
              selectedServiceId={selectedServiceId}
              hasCrisis={hasCrisis}
              buildModeActive={buildModeActive}
              onFocusService={handleFocusService}
              onCenterOnCrisis={handleCenterOnCrisis}
              onToggleBuild={() => {
                toggleBuildMode();
                handleCancelBuild();
              }}
              onZoomLevel={handleZoomLevel}
              onFrameOffice={handleFrameOffice}
              onBack={handleBack}
              onSector={handleSector}
              onToggleCinematic={handleToggleCinematic}
            />
            {!focusedServiceId && <NodeInspector onFocusService={handleFocusService} />}
          </>
        }
        leftBottom={<ObjectiveHint />}
        centerTop={
          <>
            {/* Feature Freeze banner — more visible than the tiny topbar indicator, in its own region */}
            {freezeBanner.mounted && (
              <div
                role="status"
                data-testid="feature-freeze-banner"
                className={`flex max-w-[34rem] flex-col items-center justify-center gap-0.5 px-4 py-2 text-center rounded-lg bg-amber-950/90 border border-amber-500/50 backdrop-blur-sm pointer-events-none ${
                  freezeBanner.closing ? "animate-backdrop-out" : "animate-slide-down-in"
                }`}
              >
                <span className="text-amber-300 text-xs font-black uppercase tracking-widest">⚠ {t.officeCore.featureFreezeTitle}</span>
                <span className="text-amber-50 text-xs">{t.officeCore.featureFreezeDetail}</span>
              </div>
            )}
            {cameraState.following && !cameraState.cinematic && followName && (
              <div
                data-camera-ignore
                role="status"
                data-testid="camera-follow-chip"
                className="flex items-center gap-2 pl-2.5 pr-1 py-1 rounded-full border border-sky-500/40 bg-slate-950/85 backdrop-blur-md text-xs text-sky-100 shadow-lg animate-slide-down-in"
                onClick={(e) => e.stopPropagation()}
              >
                <UserRoundSearch className="w-3.5 h-3.5 text-sky-300" aria-hidden />
                <span className="font-semibold">{cam.following(followName)}</span>
                <button type="button" onClick={handleStopFollow} title={cam.stopFollow} aria-label={cam.stopFollow} className="p-1 rounded-full hover:bg-slate-800 text-slate-300">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {cameraState.cinematic && (
              <div
                data-camera-ignore
                role="status"
                data-testid="camera-cinematic-chip"
                className="flex items-center gap-2 pl-2.5 pr-1 py-1 rounded-full border border-amber-400/40 bg-slate-950/85 backdrop-blur-md text-xs text-amber-100 shadow-lg animate-slide-down-in"
                onClick={(e) => e.stopPropagation()}
              >
                <Clapperboard className="w-3.5 h-3.5 text-amber-300" aria-hidden />
                <span className="font-semibold">{cam.cinematicOn}</span>
                <button type="button" onClick={handleToggleCinematic} title={cam.cinematicStop} aria-label={cam.cinematicStop} className="p-1 rounded-full hover:bg-slate-800 text-slate-300">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </>
        }
        rightTop={
          <>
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
            <ObjectiveTracker />
            <IncidentAlertStack onFocusService={handleAlertFocus} />
          </>
        }
        rightBottom={
          <TacticalMiniMap
            onCenterCrisis={handleCenterOnCrisis}
            onFocusService={handleFocusService}
            onPanToWorld={handlePanToWorld}
            onResetView={handleResetView}
          />
        }
      />
    </div>
  );
}
