import { memo, useMemo, type CSSProperties } from "react";
import { useGameStore } from "../../store/useGameStore";
import { usePresenceFlag } from "../../hooks/usePresence";
import type { Service } from "../../types/game";
import { defconLightingTier, selectDefconLevel } from "../../utils/defcon";
import { AlertBeacon, IncidentEmitters, IncidentFloorPools, floorWallPath, type FloorBounds } from "./EmergencyFx";
import { FloorLightPool, type PoolTone } from "./FloorDecals";
import { project, TILE_HEIGHT, TILE_WIDTH } from "./isoMath";
import { useLightScope } from "./lightingBus";
import {
  BOARDROOM_ORIGIN,
  DESK_SLOTS,
  FLOOR,
  RESERVE_SLOTS,
  SERVER_ROOM_DOOR,
  SERVER_ROOM_ORIGIN,
  SERVER_ROOM_SIZE,
  WALL_HEIGHT,
  deskGridPosition,
  deskOrigin,
} from "./officeGeometry";
import { rackGridPosition } from "./ServerRoom";

// THE OFFICE'S LIGHT, as pieces mounted by lightLayers.tsx in their own scene layers (none re-renders on a
// lighting change; see lighting.ts / lightingBus.ts):
//  - FloorLightUnderlay: daylight shafts through the glazed back walls and the LOCALIZED incident pools
//    (EmergencyFx), on the floor beneath the props (underlay layer)
//  - OfficeSheet: the floor + walls as one flat shape for the opacity-only night shade and tint layers
//  - InteriorNightGlow + EmissiveContent: drawn ABOVE the shade (glow layer), so ceiling / desk-lamp /
//    server pools, glazing reflections, monitors, rack LEDs, incident beacons and the vault alarm cut
//    through the dark locally, never as a screen-wide filter
//  FloorPools / AmbientLightOverlay / EmissiveLayer are the legacy single-svg versions (kept working for
//  callers that still mount them inline).

const GRID_MATRIX = `matrix(${TILE_WIDTH / 2} ${TILE_HEIGHT / 2} ${-TILE_WIDTH / 2} ${TILE_HEIGHT / 2} 0 0)`;
const LAMP_OPACITY = "calc((0.12 + var(--night) * 0.3) * var(--lights))";

// window panes per wall: the same count PerimeterWalls' mullions use, so each shaft is one pane
function panes(length: number): number {
  return Math.max(3, Math.round(length / 1.15));
}

function shaftPath(length: number): string {
  const n = panes(length);
  const w = length / n;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = i * w + 0.07;
    d += `M${a.toFixed(3)} 0H${(a + w - 0.14).toFixed(3)}V1H${a.toFixed(3)}Z`;
  }
  return d;
}

// each pane is drawn as a unit-deep strip in wall-local space (u along the wall, v into the room);
// the css matrix built from the lighting variables stretches it to the sun's floor patch
const SHAFT_TRANSFORM: CSSProperties = {
  transform: "matrix(1, 0, var(--shaft-c, 0), var(--shaft-len, 1), var(--shaft-e, 0), var(--shaft-start, 0))",
};

// DAYLIGHT SHAFTS: the morning sun comes through the west glazing (x = minX), the afternoon and the
// sunset sun through the north glazing (y = minY); at noon both lay short bright patches by the wall,
// low sun stretches them deep into the room and warms them
export const DaylightShafts = memo(function DaylightShafts({ bounds = FLOOR }: { bounds?: FloorBounds }) {
  const westLen = bounds.maxY - bounds.minY;
  const northLen = bounds.maxX - bounds.minX;
  return (
    <g transform={GRID_MATRIX} data-testid="daylight-shafts">
      <defs>
        <linearGradient id="iz-shaft" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--shaft-color, #fff4dc)" }} stopOpacity={0.6} />
          <stop offset=".55" style={{ stopColor: "var(--shaft-color, #fff4dc)" }} stopOpacity={0.3} />
          <stop offset="1" style={{ stopColor: "var(--shaft-color, #fff4dc)" }} stopOpacity={0} />
        </linearGradient>
      </defs>
      {/* west wall: u runs along +y, v along +x */}
      <g transform={`matrix(0 1 1 0 ${bounds.minX} ${bounds.minY})`} style={{ opacity: "calc(var(--shaft-w, 0) * .62)" }}>
        <g style={SHAFT_TRANSFORM}>
          <path d={shaftPath(westLen)} fill="url(#iz-shaft)" />
        </g>
      </g>
      {/* north wall: u runs along +x, v along +y */}
      <g transform={`translate(${bounds.minX} ${bounds.minY})`} style={{ opacity: "calc(var(--shaft-n, 0) * .62)" }}>
        <g style={SHAFT_TRANSFORM}>
          <path d={shaftPath(northLen)} fill="url(#iz-shaft)" />
        </g>
      </g>
    </g>
  );
});

// CEILING LIGHT POOLS: a regular grid of soft warm pools, one pattern fill over the floor plate
const CeilingPools = memo(function CeilingPools({ bounds = FLOOR }: { bounds?: FloorBounds }) {
  return (
    <g transform={GRID_MATRIX} style={{ opacity: "calc(var(--interior, 0) * .5)" }} data-testid="ceiling-pools">
      <defs>
        <radialGradient id="iz-ceiling-pool">
          <stop stopColor="#ffe6bd" stopOpacity={0.55} />
          <stop offset=".6" stopColor="#ffe2b0" stopOpacity={0.18} />
          <stop offset="1" stopColor="#ffe2b0" stopOpacity={0} />
        </radialGradient>
        <pattern id="iz-ceiling-grid" width={3} height={3} patternUnits="userSpaceOnUse" x={bounds.minX + 0.2} y={bounds.minY + 0.2}>
          <circle cx={1.5} cy={1.5} r={1.45} fill="url(#iz-ceiling-pool)" />
        </pattern>
      </defs>
      <rect x={bounds.minX} y={bounds.minY} width={bounds.maxX - bounds.minX} height={bounds.maxY - bounds.minY} fill="url(#iz-ceiling-grid)" />
    </g>
  );
});

export const FloorPools = memo(function FloorPools() {
  const scope = useLightScope();
  const cx = SERVER_ROOM_ORIGIN.x + SERVER_ROOM_SIZE.width / 2;
  const cy = SERVER_ROOM_ORIGIN.y + SERVER_ROOM_SIZE.depth / 2;
  const lamps = useMemo(() => [...DESK_SLOTS, ...RESERVE_SLOTS].map((slot) => deskOrigin(slot)).map((o) => [o.x + 0.5, o.y + 0.35] as const), []);
  return (
    <g ref={scope} style={{ pointerEvents: "none" }}>
      <DaylightShafts />
      <CeilingPools />
      {/* server neon glow: quiet by day, a soft cyan wash in the vault at night */}
      <FloorLightPool x={cx} y={cy} tone="cyan" radiusX={115} radiusY={58} opacity="calc((0.12 + var(--night) * 0.12) * var(--lights))" />
      {/* warm desk-lamp pools across the engineering workstations */}
      {lamps.map(([x, y]) => (
        <FloorLightPool key={`${x}-${y}`} x={x} y={y} tone="warm" radiusX={34} radiusY={17} opacity={LAMP_OPACITY} />
      ))}
      {/* boardroom screen glow */}
      <FloorLightPool x={BOARDROOM_ORIGIN.x + 2} y={BOARDROOM_ORIGIN.y + 1.2} tone="blue" radiusX={48} radiusY={24} opacity="calc((0.1 + var(--night) * 0.24) * var(--lights))" />
      {/* incidents light the floor around the affected rack, scaled by severity */}
      <IncidentFloorPools />
    </g>
  );
});

// THE FLOOR-LEVEL LIGHT THAT PROPS AND PEOPLE STAND ON (the underlay layer, between the static background
// and the foreground): daylight shafts and the localized incident pools
export const FloorLightUnderlay = memo(function FloorLightUnderlay() {
  return (
    <g style={{ pointerEvents: "none" }} data-testid="floor-light-underlay">
      <DaylightShafts />
      <IncidentFloorPools />
    </g>
  );
});

// NIGHT LIGHT THAT LIFTS THE DARK LOCALLY (the glow layer, above the night shade): soft pools under the
// ceiling lights, warm pools under every desk lamp (on the desks and the people at them), the server
// room's cyan wash, the boardroom screen. No global filter: each is a small translucent pool.
export const InteriorNightGlow = memo(function InteriorNightGlow() {
  const cx = SERVER_ROOM_ORIGIN.x + SERVER_ROOM_SIZE.width / 2;
  const cy = SERVER_ROOM_ORIGIN.y + SERVER_ROOM_SIZE.depth / 2;
  const lamps = useMemo(() => [...DESK_SLOTS, ...RESERVE_SLOTS].map((slot) => deskOrigin(slot)).map((o) => [o.x + 0.5, o.y + 0.35] as const), []);
  return (
    <g style={{ pointerEvents: "none" }} data-testid="interior-night-glow">
      <g style={{ opacity: "calc(var(--interior, 0) * .55)" }}>
        <CeilingPools />
      </g>
      <FloorLightPool x={cx} y={cy} tone="cyan" radiusX={120} radiusY={60} opacity="calc((0.04 + var(--night) * 0.3) * var(--lights))" />
      <g style={{ opacity: "calc(var(--night, 0) * var(--lights, 1))" }}>
        {lamps.map(([x, y]) => (
          <FloorLightPool key={`${x}-${y}`} x={x} y={y} tone="warm" radiusX={38} radiusY={19} opacity={0.42} />
        ))}
      </g>
      <FloorLightPool x={BOARDROOM_ORIGIN.x + 2} y={BOARDROOM_ORIGIN.y + 1.2} tone="blue" radiusX={48} radiusY={24} opacity="calc(var(--night) * 0.3 * var(--lights))" />
      <GlazingReflections bounds={FLOOR} wallHeight={WALL_HEIGHT} />
    </g>
  );
});

// THE OFFICE FLOOR + WALLS AS ONE FLAT SHAPE (the office half of the opacity-only shade and tint layers)
export function OfficeSheet({ color }: { color: string }) {
  const d = floorWallPath(FLOOR, WALL_HEIGHT);
  return <path d={d} style={{ fill: color }} />;
}

interface AmbientLightOverlayProps {
  bounds: FloorBounds;
  wallHeight: number;
}

// night reflections on the two glazed back walls: long diagonal glints and the ceiling lights
// mirrored in the glass, in the upper band of the glazing (above the furniture)
function glazingReflections({ minX, minY, maxX, maxY }: FloorBounds, wallHeight: number): { glints: string; lamps: Array<{ x: number; y: number }> } {
  const z0 = wallHeight * 0.62;
  const z1 = wallHeight * 0.94;
  let glints = "";
  const lamps: Array<{ x: number; y: number }> = [];
  for (let x = minX + 1.6; x < maxX - 1; x += 3.4) {
    const a = project(x, minY + 0.04, z1);
    const b = project(x + 0.9, minY + 0.04, z1);
    const c = project(x + 1.6, minY + 0.04, z0);
    const d = project(x + 0.7, minY + 0.04, z0);
    glints += `M${a.x} ${a.y}L${b.x} ${b.y}L${c.x} ${c.y}L${d.x} ${d.y}Z`;
    lamps.push(project(x + 1.5, minY + 0.04, wallHeight * 0.84));
  }
  for (let y = minY + 1.6; y < maxY - 1; y += 3.4) {
    const a = project(minX + 0.04, y, z1);
    const b = project(minX + 0.04, y + 0.9, z1);
    const c = project(minX + 0.04, y + 1.6, z0);
    const d = project(minX + 0.04, y + 0.7, z0);
    glints += `M${a.x} ${a.y}L${b.x} ${b.y}L${c.x} ${c.y}L${d.x} ${d.y}Z`;
    lamps.push(project(minX + 0.04, y + 1.5, wallHeight * 0.84));
  }
  return { glints, lamps };
}

function GlazingReflections({ bounds, wallHeight }: AmbientLightOverlayProps) {
  const reflections = useMemo(() => glazingReflections(bounds, wallHeight), [bounds, wallHeight]);
  return (
    <g style={{ opacity: "calc(var(--night) * 0.85)" }} data-testid="glazing-reflections">
      <path d={reflections.glints} fill="#cfe6f2" opacity={0.08} />
      <g style={{ opacity: "var(--interior, 0)" }}>
        {reflections.lamps.map((p, i) => (
          <ellipse key={i} cx={p.x} cy={p.y} rx={9} ry={2.2} fill="#ffe8c4" opacity={0.42} />
        ))}
      </g>
    </g>
  );
}

// LEGACY SINGLE-SVG VERSION (kept for callers that still mount it inside the foreground svg; the scene
// now uses the opacity-only layers in lightLayers.tsx). TIME-OF-DAY TINT AND DARKNESS OVER THE FLOOR AND WALLS. Plain translucent polygons (no filter):
// night blue (lifted where the ceiling lights are on), a deeper late-night layer, warm sunset and
// rose dawn tints, an overcast grey. Emergency power only dims the room slightly -- the red light of
// an incident is local to the failing equipment (EmergencyFx), never a screen tint.
export const AmbientLightOverlay = memo(function AmbientLightOverlay({ bounds, wallHeight }: AmbientLightOverlayProps) {
  const scope = useLightScope();
  const d = useMemo(() => floorWallPath(bounds, wallHeight), [bounds, wallHeight]);
  const reflections = useMemo(() => glazingReflections(bounds, wallHeight), [bounds, wallHeight]);
  return (
    <g ref={scope} style={{ pointerEvents: "none" }}>
      <path d={d} fill="#0a1226" style={{ opacity: "calc(var(--night) * (0.58 - var(--interior, 0) * 0.16) + var(--late, 0) * 0.08)" }} />
      <path d={d} fill="#f08a4b" style={{ opacity: "calc(var(--dusk, 0) * 0.12)" }} />
      <path d={d} fill="#d98a9a" style={{ opacity: "calc(var(--dawn, 0) * 0.08)" }} />
      <path d={d} fill="#fff1d6" style={{ opacity: "calc(var(--noon, 0) * 0.05)" }} />
      <path d={d} fill="#4a5866" style={{ opacity: "calc(var(--overcast, 0) * 0.12)" }} />
      {/* emergency power: a mild dim while the normal lights are down */}
      <path d={d} fill="#020617" style={{ opacity: "calc(var(--alert-dark) * 0.06 + (1 - var(--lights)) * 0.14)" }} />
      {/* the glazing at night: glints and the room's own ceiling lights reflected in the glass */}
      <g style={{ opacity: "calc(var(--night) * 0.85)" }} data-testid="glazing-reflections">
        <path d={reflections.glints} fill="#cfe6f2" opacity={0.08} />
        <g style={{ opacity: "var(--interior, 0)" }}>
          {reflections.lamps.map((p, i) => (
            <ellipse key={i} cx={p.x} cy={p.y} rx={9} ry={2.2} fill="#ffe8c4" opacity={0.42} />
          ))}
        </g>
      </g>
    </g>
  );
});

const GLOW_TONE: Record<Service["status"], PoolTone> = {
  healthy: "cyan",
  degraded: "amber",
  down: "red",
};

function useServiceStatusList(): Array<{ id: string; status: Service["status"] }> {
  // a string signature keeps the selector primitive, so the glows only re-render on a real change
  const signature = useGameStore((s) => s.telemetry.services.map((sv) => `${sv.id}:${sv.status}`).join("|"));
  return useMemo(
    () =>
      signature
        .split("|")
        .filter(Boolean)
        .map((entry) => {
          const [id, status] = entry.split(":");
          return { id, status: status as Service["status"] };
        }),
    [signature]
  );
}

function RackAndDeskGlows() {
  const list = useServiceStatusList();
  const ids = list.map((s) => s.id);
  const asServices = ids.map((id) => ({ id })) as Service[];
  return (
    <>
      {list.map(({ id, status }) => {
        const rack = rackGridPosition(id, asServices, SERVER_ROOM_ORIGIN.x, SERVER_ROOM_ORIGIN.y);
        const desk = deskGridPosition(id, ids);
        const rackPt = rack ? project(rack.x + 0.35, rack.y + 0.3, 0.9) : null;
        const deskPt = desk ? project(desk.x, desk.y, 0.8) : null;
        const strength = status === "healthy" ? 0.45 : 0.75;
        return (
          <g key={id}>
            {rackPt && (
              <ellipse
                cx={rackPt.x}
                cy={rackPt.y}
                rx={17}
                ry={26}
                fill={`url(#lightPool-${GLOW_TONE[status]})`}
                style={{ opacity: `calc(var(--emit) * ${strength})` }}
              />
            )}
            {deskPt && (
              <ellipse cx={deskPt.x} cy={deskPt.y} rx={15} ry={10} fill="url(#lightPool-blue)" style={{ opacity: "calc(var(--emit) * 0.5)" }} />
            )}
          </g>
        );
      })}
    </>
  );
}

// the facility alarm: one beacon over the vault door, mounted for DEFCON 3 and worse
const VAULT_ALARM = { x: SERVER_ROOM_DOOR.x + 0.4, y: SERVER_ROOM_DOOR.y + 0.1 };

// LIGHTS THAT STAY ON IN THE DARK: rack LEDs, desk monitors, the per-incident beacons and halos, and
// the vault alarm. Reads the lighting variables of the enclosing scope (the glow layer).
export const EmissiveContent = memo(function EmissiveContent() {
  const level = useGameStore(selectDefconLevel);
  const tier = defconLightingTier(level);
  const wanted = tier === "alert" || tier === "warning";
  // keep the alarm mounted just long enough for the 500ms fade-out of the staged exit
  const { mounted } = usePresenceFlag(wanted, 700);
  return (
    <g style={{ pointerEvents: "none" }} data-testid="emissive-content">
      <RackAndDeskGlows />
      <IncidentEmitters />
      {mounted && <AlertBeacon x={VAULT_ALARM.x} y={VAULT_ALARM.y} z={WALL_HEIGHT - 0.12} />}
    </g>
  );
});

// legacy: the emissive content as its own lighting scope (for a caller that mounts it inline)
export const EmissiveLayer = memo(function EmissiveLayer() {
  const scope = useLightScope();
  return (
    <g ref={scope} style={{ pointerEvents: "none" }}>
      <EmissiveContent />
    </g>
  );
});

export const LIGHTING_BOUNDS: FloorBounds = FLOOR;
export const LIGHTING_WALL_HEIGHT = WALL_HEIGHT;
