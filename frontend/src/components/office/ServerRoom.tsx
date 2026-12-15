import type { MouseEvent } from "react";
import { memo } from "react";
import { useServiceTransitions } from "../../hooks/useServiceTransitions";
import { useInteriorStrings } from "../../i18n/interiorStrings";
import { IncidentSeverity, Service } from "../../types/game";
import BuildPlacementGhost from "./BuildPlacementGhost";
import IsoBox, { IsoCylinder, Slab, facePoints } from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { project } from "./isoMath";
import { METAL } from "./OfficeProps";
import { RACK_HEIGHT_Z, SERVER_DOOR_OFFSET } from "./officeGeometry";
import { LED_COLOR } from "./officeLifeUtils";
import { SlidingGlassDoor } from "./OfficeProps";
import { useRosterStage } from "./rosterStage";
import ServerRack from "./ServerRack";
import "./officeLife.css";

interface ServerRoomProps {
  originX: number;
  originY: number;
  services: Service[];
  selectedServiceId: string | null;
  /** highest-severity active incident per service id, for the office incident-highlight fx */
  serviceSeverities: Map<string, IncidentSeverity>;
  /** the service whose incident is currently open in the log-triage terminal, for the rack's investigation LED */
  investigatingServiceId: string | null;
  /** service the incident-detail modal is currently focused on, if any -- every other rack dims slightly */
  focusedServiceId: string | null;
  onSelect: (serviceId: string) => void;
  onHoverService: (serviceId: string, evt: MouseEvent) => void;
  onLeaveService: () => void;
}

// fixed left-to-right rack order for a stable, readable floor layout
const RACK_ORDER = ["srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"];
const RACK_SPACING = 1.3;

// exported so callers outside this component (the camera-focus rig in IsometricOffice) can find
// exactly where a given service's rack sits on the floor, without duplicating the ordering rule
export function rackGridPosition(serviceId: string, services: Service[], originX: number, originY: number): { x: number; y: number } | null {
  const ids = services.map((s) => s.id);
  const orderedIds = [...RACK_ORDER.filter((id) => ids.includes(id)), ...ids.filter((id) => !RACK_ORDER.includes(id))];
  const i = orderedIds.indexOf(serviceId);
  if (i === -1) return null;
  return { x: originX + 0.8 + i * RACK_SPACING, y: originY + 2.0 };
}

// ---- static data-centre fit-out (memoized: no props change after mount) ---------------------------

// in-row coolers stand in the gaps after rack slots 1 and 3 (officeGeometry walkBlockers mirrors this)
export const IN_ROW_COOLER_SLOTS = [1, 3];
export const IN_ROW_COOLER = { offsetX: 0.55 + 0.2, w: 0.35, d: 0.55 };

// PERIMETER CRAC UNIT: a tall pale air handler with louvres, a status display and a blue intake glow
function CracUnit({ x, y }: { x: number; y: number }) {
  const H = 1.12;
  return (
    <g>
      <IsoBox x={x} y={y} z={0.045} w={0.62} d={0.5} h={H} color="#d4d8dc" chamfer />
      <polygon points={facePoints("x", y + 0.5, x + 0.06, 0.5, 0.12, 0.62)} fill="url(#mat-perf)" opacity={0.45} />
      <polygon points={facePoints("x", y + 0.5, x + 0.06, 0.5, 0.84, 0.2)} fill="#b9bfc6" stroke="rgba(29,27,38,0.3)" strokeWidth={0.4} />
      <polygon points={facePoints("x", y + 0.502, x + 0.36, 0.16, 0.95, 0.07)} fill="#0d1a22" />
      <IsoFaceDecal x={x + 0.37} y={y + 0.502} z={1.01} axis="x">
        <rect x={0.6} y={0.6} width={2.6} height={1} fill="#38bdf8" />
        <rect x={0.6} y={2} width={1.6} height={0.8} fill="#7ccf8a" />
      </IsoFaceDecal>
      <IsoFaceDecal x={x + 0.08} y={y + 0.502} z={1.03} axis="x">
        <text x={0} y={2.4} fill="#3a404a" style={{ fontSize: 2.6, fontFamily: "monospace", fontWeight: 700 }}>CRAC</text>
      </IsoFaceDecal>
    </g>
  );
}

// IN-ROW COOLER between two racks: same height as the cabinets, a perforated front with cool airflow
function InRowCooler({ x, y }: { x: number; y: number }) {
  const { w, d } = IN_ROW_COOLER;
  const arrows = [0.35, 0.65, 0.95].map((z) => project(x + w / 2, y + d + 0.01, z));
  return (
    <g>
      <IsoBox x={x} y={y} z={0.045} w={w} d={d} h={RACK_HEIGHT_Z - 0.06} color="#c9ced3" chamfer />
      <polygon points={facePoints("x", y + d + 0.002, x + 0.04, w - 0.08, 0.12, RACK_HEIGHT_Z - 0.3)} fill="url(#mat-perf)" opacity={0.5} />
      {arrows.map((a, i) => (
        <path key={i} d={`M${a.x - 3},${a.y - 1}l3,1.5l3,-1.5`} fill="none" stroke="#7dd3fc" strokeWidth={0.9} opacity={0.85} />
      ))}
    </g>
  );
}

// FM-200 FIRE SUPPRESSION CYLINDERS in the back corner of the vault
function Suppression({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <IsoCylinder x={x} y={y} z={0.045} r={0.09} h={0.62} color="#c0453a" />
      <IsoCylinder x={x + 0.22} y={y + 0.05} z={0.045} r={0.09} h={0.62} color="#c0453a" />
      <Slab x={x - 0.1} y={y - 0.12} z={0.45} w={0.42} d={0.03} h={0.05} color={METAL.aluDark} stroke="none" />
    </g>
  );
}

// OVERHEAD CABLE LADDER above the rack row: two rails, rungs and colour-coded bundles dropping into
// each cabinet roof, hung on threaded rods
function CableLadder({ x0, x1, y, drops }: { x0: number; x1: number; y: number; drops: number[] }) {
  const Z = RACK_HEIGHT_Z + 0.22;
  const rails = [y, y + 0.38].map((yy) => {
    const a = project(x0, yy, Z);
    const b = project(x1, yy, Z);
    return `M${a.x},${a.y}L${b.x},${b.y}`;
  });
  let rungs = "";
  for (let xx = x0 + 0.1; xx < x1; xx += 0.22) {
    const a = project(xx, y, Z);
    const b = project(xx, y + 0.38, Z);
    rungs += `M${a.x},${a.y}L${b.x},${b.y}`;
  }
  const bundleA = [project(x0 + 0.05, y + 0.12, Z + 0.02), project(x1 - 0.05, y + 0.12, Z + 0.02)];
  const bundleB = [project(x0 + 0.05, y + 0.25, Z + 0.02), project(x1 - 0.05, y + 0.25, Z + 0.02)];
  let rods = "";
  for (const xx of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2]) {
    for (const yy of [y, y + 0.38]) {
      const a = project(xx, yy, Z);
      const b = project(xx, yy, Z + 0.45);
      rods += `M${a.x},${a.y}L${b.x},${b.y}`;
    }
  }
  // one dressed bundle drops from the ladder into each cabinet roof (the rack itself covers the end)
  let drop = "";
  for (const xx of drops) {
    const a = project(xx, y + 0.2, Z + 0.02);
    const b = project(xx, y + 0.2, RACK_HEIGHT_Z - 0.02);
    drop += `M${a.x},${a.y}C${a.x},${a.y + 6} ${b.x - 2},${b.y - 4} ${b.x - 2},${b.y}`;
  }
  return (
    <g pointerEvents="none">
      <path d={rods} stroke="#8a949e" strokeWidth={0.6} />
      <path d={drop} stroke="#3f7fbf" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d={`M${bundleA[0].x},${bundleA[0].y}L${bundleA[1].x},${bundleA[1].y}`} stroke="#3f7fbf" strokeWidth={2.6} strokeLinecap="round" />
      <path d={`M${bundleB[0].x},${bundleB[0].y}L${bundleB[1].x},${bundleB[1].y}`} stroke="#d4a23c" strokeWidth={2} strokeLinecap="round" />
      <path d={rungs} stroke="#9aa3ad" strokeWidth={1} />
      <path d={rails.join("")} stroke="#c3c9cf" strokeWidth={1.4} />
    </g>
  );
}

// COLD-AISLE SIGN hanging over the aisle in front of the racks
function AisleSign({ x, y, z, label, color }: { x: number; y: number; z: number; label: string; color: string }) {
  const a = project(x + 0.2, y, z + 0.2);
  const b = project(x + 0.2, y, RACK_HEIGHT_Z + 0.65);
  return (
    <g pointerEvents="none">
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8a949e" strokeWidth={0.5} />
      <IsoBox x={x} y={y} z={z} w={0.75} d={0.02} h={0.12} color={color} chamfer />
      <IsoFaceDecal x={x} y={y + 0.02} z={z + 0.12} axis="x">
        <text x={2.2} y={5} fill="#f6f1e7" style={{ fontSize: 3.6, fontFamily: "monospace", fontWeight: 800, letterSpacing: "0.08em" }}>
          {label}
        </text>
      </IsoFaceDecal>
    </g>
  );
}

const DataCenterFitOut = memo(function DataCenterFitOut({ originX, originY }: { originX: number; originY: number }) {
  return (
    <g pointerEvents="none">
      <CracUnit x={originX + 0.2} y={originY + 0.1} />
      <CracUnit x={originX + 6.5} y={originY + 0.1} />
      <Suppression x={originX + 1.25} y={originY + 0.35} />
    </g>
  );
});

// MONITORING KIOSK at the end of the cold aisle: a status grid with one tile per rack
const MonitoringPanel = memo(function MonitoringPanel({ x, y, statuses }: { x: number; y: number; statuses: string }) {
  const list = statuses ? statuses.split(",") : [];
  return (
    <g pointerEvents="none" data-testid="vault-monitor">
      <Slab x={x + 0.1} y={y + 0.08} z={0.045} w={0.08} d={0.08} h={0.5} color={METAL.graphite} />
      <IsoBox x={x} y={y + 0.02} z={0.55} w={0.3} d={0.05} h={0.24} color="#2b3038" chamfer />
      <IsoFaceDecal x={x} y={y + 0.07} z={0.79} axis="x">
        <rect x={0.8} y={0.8} width={8} height={11.6} fill="#0d1a22" />
        {list.map((st, i) => (
          <rect key={i} x={1.6 + (i % 2) * 3.6} y={1.8 + Math.floor(i / 2) * 3.2} width={3} height={2.4} fill={LED_COLOR[st as keyof typeof LED_COLOR] ?? "#4b5563"} />
        ))}
      </IsoFaceDecal>
    </g>
  );
});

// SECURE SERVER VAULT: raised floor, 42U cabinets per microservice with in-row cooling, perimeter
// CRAC units, an overhead cable ladder, cold-aisle signage and a monitoring kiosk, behind a glass door
function ServerRoom({
  originX,
  originY,
  services,
  selectedServiceId,
  serviceSeverities,
  investigatingServiceId,
  focusedServiceId,
  onSelect,
  onHoverService,
  onLeaveService,
}: ServerRoomProps) {
  // this is the one mount point of the status-transition watcher: racks, ripple and restore fx read its run-animations
  useServiceTransitions(services);
  const someoneInside = useRosterStage((s) => s.serverRoomOccupied);
  const t = useInteriorStrings();

  const byId = new Map(services.map((s) => [s.id, s]));
  const orderedIds = [...RACK_ORDER.filter((id) => byId.has(id)), ...services.map((s) => s.id).filter((id) => !RACK_ORDER.includes(id))];
  const statuses = orderedIds.map((id) => byId.get(id)?.status ?? "healthy").join(",");
  const rowY = originY + 2.0;
  const rowEnd = originX + 0.8 + Math.max(orderedIds.length - 1, 4) * RACK_SPACING + 0.55;

  return (
    <g>
      <DataCenterFitOut originX={originX} originY={originY} />
      {/* drawn before the cabinets so alert badges and the selection HUD stay on top */}
      <CableLadder x0={originX + 0.7} x1={rowEnd + 0.1} y={rowY + 0.08} drops={orderedIds.map((_, i) => originX + 0.8 + i * RACK_SPACING + 0.3)} />
      <SlidingGlassDoor x={originX + SERVER_DOOR_OFFSET.x} y={originY + SERVER_DOOR_OFFSET.y} open={someoneInside} />

      {orderedIds.map((id, i) => {
        const service = byId.get(id);
        if (!service) return null;
        const rackX = originX + 0.8 + i * RACK_SPACING;
        return (
          <g key={id}>
            <ServerRack
              service={service}
              x={rackX}
              y={rowY}
              selected={selectedServiceId === id}
              severity={serviceSeverities.get(id)}
              investigating={investigatingServiceId === id}
              dimmed={focusedServiceId !== null && focusedServiceId !== id}
              onSelect={onSelect}
              onHover={onHoverService}
              onLeave={onLeaveService}
            />
            {IN_ROW_COOLER_SLOTS.includes(i) && <InRowCooler x={rackX + IN_ROW_COOLER.offsetX} y={rowY} />}
          </g>
        );
      })}
      <AisleSign x={originX + 1.6} y={rowY + 1.0} z={RACK_HEIGHT_Z + 0.3} label={t.coldAisle} color="#2f6aa3" />
      {/* the hot aisle behind the row is signed at its open end, beside the last cabinet */}
      <AisleSign x={originX + 6.65} y={rowY - 0.45} z={RACK_HEIGHT_Z + 0.3} label={t.hotAisle} color="#b5651d" />
      <MonitoringPanel x={originX + 6.95} y={originY + 2.7} statuses={statuses} />
      <BuildPlacementGhost />
    </g>
  );
}

export default memo(ServerRoom);
