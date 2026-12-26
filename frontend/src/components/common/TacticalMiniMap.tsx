import { AlertCircle, Crosshair, LocateFixed, MapPin, Maximize2, Minimize2 } from "lucide-react";
import type { KeyboardEvent, PointerEvent } from "react";
import { memo, useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { selectDefconLevel } from "../../utils/defcon";
import { getCameraSnapshot, subscribeCamera } from "../office/cameraBus";
import { listActors, subscribeActors } from "../office/characters/actorRegistry";
import { cameraStrings } from "../../i18n/cameraStrings";
import { userToGrid, visibleWorldQuad } from "../office/cameraMath";
import {
  BOARDROOM_ORIGIN,
  BOARDROOM_SIZE,
  BREAKROOM_ORIGIN,
  BREAKROOM_SIZE,
  CAFE_ORIGIN,
  CAFE_SIZE,
  CAMERA_ORIGIN,
  EXECUTIVE_ORIGIN,
  EXECUTIVE_SIZE,
  NOC_ORIGIN,
  NOC_SIZE,
  ENGINEERING_ORIGIN,
  ENGINEERING_SIZE,
  MAP_GRID,
  RECEPTION_MAT_ORIGIN,
  RECEPTION_MAT_SIZE,
  SERVER_ROOM_ORIGIN,
  SERVER_ROOM_SIZE,
} from "../office/officeGeometry";
import { rackGridPosition } from "../office/ServerRoom";
import { Service } from "../../types/game";

interface TacticalMiniMapProps {
  onCenterCrisis?: () => void;
  onFocusService?: (serviceId: string) => void;
  onPanToWorld?: (gx: number, gy: number, opts?: { snap?: boolean }) => void;
  onResetView?: () => void;
}

// the minimap keeps the floor plan's 2:1 proportions (30 x 15 tiles)
const MAP_W = 200;
const MAP_H = 100;
const toMapX = (gx: number) => (gx / MAP_GRID.width) * MAP_W;
const toMapY = (gy: number) => (gy / MAP_GRID.depth) * MAP_H;

function statusColor(srv: Pick<Service, "status">) {
  if (srv.status === "down") return "#ef4444";
  if (srv.status === "degraded") return "#f59e0b";
  return "#10b981";
}

interface ZoneProps {
  origin: { x: number; y: number };
  size: { width: number; depth: number };
  fill: string;
  stroke: string;
  label: string;
  labelColor: string;
  hot?: boolean;
}

function Zone({ origin, size, fill, stroke, label, labelColor, hot }: ZoneProps) {
  return (
    <>
      <rect
        x={toMapX(origin.x)}
        y={toMapY(origin.y)}
        width={toMapX(size.width)}
        height={toMapY(size.depth)}
        rx={2}
        fill={fill}
        stroke={hot ? "#ef4444" : stroke}
        strokeWidth={hot ? 1.5 : 0.8}
        strokeDasharray={hot ? "3 2" : undefined}
        className={hot ? "animate-pulse" : undefined}
      />
      <text x={toMapX(origin.x + 0.3)} y={toMapY(origin.y + 0.7)} fill={labelColor} style={{ fontSize: 6, fontWeight: 700, opacity: 0.8 }}>
        {label}
      </text>
    </>
  );
}

// TOP-DOWN RADAR OF THE FLOOR PLAN. Racks sit where ServerRoom really puts them, a frame shows
// what the camera currently sees, and the whole map is a pan control: click to fly there, drag to
// scrub. Rack dots keep their own click (focus that rack) because the pan handler lives on the
// svg and ignores presses that start on a node.
function TacticalMiniMap({ onCenterCrisis, onFocusService, onPanToWorld, onResetView }: TacticalMiniMapProps) {
  const t = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const services = useGameStore((s) => s.telemetry.services);
  const language = useGameStore((s) => s.language);
  const cam = cameraStrings(language);
  const hasIncident = useGameStore((s) => s.telemetry.active_incidents.length > 0);
  const selectedServiceId = useGameStore((s) => s.selectedServiceId);
  const hot = useGameStore((s) => selectDefconLevel(s) <= 3);

  const svgRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<SVGPolygonElement>(null);
  const peopleRef = useRef<SVGGElement>(null);
  const dragging = useRef(false);


  // the viewport frame follows the camera imperatively: no React render per animation frame
  useEffect(() => {
    if (collapsed) return;
    const update = () => {
      const poly = frameRef.current;
      if (!poly) return;
      const { camera, view } = getCameraSnapshot();
      if (view.width <= 0 || view.height <= 0) {
        poly.setAttribute("points", "");
        return;
      }
      const pts = visibleWorldQuad(camera, view, CAMERA_ORIGIN)
        .map((p) => userToGrid(p))
        .map((g) => `${toMapX(g.x).toFixed(1)},${toMapY(g.y).toFixed(1)}`)
        .join(" ");
      poly.setAttribute("points", pts);
    };
    update();
    return subscribeCamera(update);
  }, [collapsed]);

  // live people dots: everyone registered on the floor, moved imperatively a few times a second
  useEffect(() => {
    if (collapsed) return;
    const layer = peopleRef.current;
    if (!layer) return;
    const dots = new Map<string, SVGCircleElement>();
    const sync = () => {
      const seen = new Set<string>();
      for (const actor of listActors()) {
        seen.add(actor.id);
        let dot = dots.get(actor.id);
        if (!dot) {
          dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
          dot.setAttribute("r", "1.9");
          dot.setAttribute("stroke", "#0f172a");
          dot.setAttribute("stroke-width", "0.5");
          dot.setAttribute("fill", actor.role === "engineer" ? "#7cc4e8" : actor.role === "executive" ? "#f2c14e" : "#e9e2d6");
          const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
          title.textContent = actor.label;
          dot.appendChild(title);
          layer.appendChild(dot);
          dots.set(actor.id, dot);
        }
        const p = actor.position();
        dot.setAttribute("cx", toMapX(p.x).toFixed(1));
        dot.setAttribute("cy", toMapY(p.y).toFixed(1));
      }
      for (const [id, dot] of dots) {
        if (!seen.has(id)) {
          dot.remove();
          dots.delete(id);
        }
      }
    };
    sync();
    const timer = setInterval(sync, 250);
    const unsub = subscribeActors(sync);
    return () => {
      clearInterval(timer);
      unsub();
      dots.forEach((d) => d.remove());
    };
  }, [collapsed]);

  const worldFromEvent = (evt: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    return {
      gx: ((evt.clientX - rect.left) / rect.width) * MAP_GRID.width,
      gy: ((evt.clientY - rect.top) / rect.height) * MAP_GRID.depth,
    };
  };

  const handlePointerDown = (evt: PointerEvent<SVGSVGElement>) => {
    if (evt.button !== 0) return;
    if ((evt.target as Element).closest("[data-minimap-node]")) return;
    const w = worldFromEvent(evt);
    if (!w) return;
    dragging.current = true;
    evt.currentTarget.setPointerCapture(evt.pointerId);
    onPanToWorld?.(w.gx, w.gy);
  };
  const handlePointerMove = (evt: PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const w = worldFromEvent(evt);
    if (w) onPanToWorld?.(w.gx, w.gy, { snap: true });
  };
  const handlePointerUp = (evt: PointerEvent<SVGSVGElement>) => {
    dragging.current = false;
    if (evt.currentTarget.hasPointerCapture(evt.pointerId)) evt.currentTarget.releasePointerCapture(evt.pointerId);
  };

  const nodeKeyDown = (evt: KeyboardEvent, id: string) => {
    if (evt.key === "Enter" || evt.key === " ") {
      evt.preventDefault();
      onFocusService?.(id);
    }
  };

  return (
    <aside
      aria-label={t.officeCore.radarLabel}
      data-camera-ignore
      data-testid="tactical-minimap"
      className="relative flex flex-col items-end pointer-events-auto"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 mb-1">
        {hasIncident && (
          <button
            onClick={onCenterCrisis}
            className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-950/80 border border-rose-500/60 text-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.3)] animate-pulse hover:bg-rose-900"
            title={t.officeCore.jumpToCrisis}
          >
            <AlertCircle className="w-3 h-3 text-rose-400" />
            {t.officeCore.crisis}
          </button>
        )}
        <button
          onClick={onResetView}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-950/80 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 backdrop-blur-md"
          title={`${t.officeCore.resetView} (Home)`}
          aria-label={t.officeCore.resetView}
        >
          <LocateFixed className="w-3 h-3 text-sky-400" />
        </button>
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-950/80 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 backdrop-blur-md"
          title={collapsed ? t.officeCore.expandRadar : t.officeCore.collapseRadar}
          aria-expanded={!collapsed}
        >
          <MapPin className="w-3 h-3 text-sky-400" />
          <span>{t.officeCore.radar}</span>
          {collapsed ? <Maximize2 className="w-2.5 h-2.5 ml-0.5" /> : <Minimize2 className="w-2.5 h-2.5 ml-0.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="relative rounded-lg border border-slate-800/90 bg-slate-950/90 backdrop-blur-md p-1.5 shadow-2xl overflow-hidden animate-pop-in">
          {/* subtle scanline / radar grid overlay */}
          <div
            className="absolute inset-0 pointer-events-none opacity-25"
            style={{
              backgroundImage:
                "linear-gradient(rgba(56,189,248,0.2) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.2) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />

          <svg
            ref={svgRef}
            width={MAP_W}
            height={MAP_H}
            className="block select-none cursor-crosshair touch-none"
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <Zone origin={SERVER_ROOM_ORIGIN} size={SERVER_ROOM_SIZE} fill="rgba(6, 182, 212, 0.08)" stroke="rgba(6, 182, 212, 0.4)" label={t.officeCore.zoneDataCenter} labelColor="#38bdf8" hot={hot} />
            <Zone origin={ENGINEERING_ORIGIN} size={ENGINEERING_SIZE} fill="rgba(59, 130, 246, 0.05)" stroke="rgba(59, 130, 246, 0.3)" label={t.officeCore.zoneWarRoom} labelColor="#60a5fa" />
            <Zone origin={BOARDROOM_ORIGIN} size={BOARDROOM_SIZE} fill="rgba(245, 158, 11, 0.05)" stroke="rgba(245, 158, 11, 0.3)" label={t.officeCore.zoneBoardroom} labelColor="#fbbf24" />
            <Zone origin={BREAKROOM_ORIGIN} size={BREAKROOM_SIZE} fill="rgba(16, 185, 129, 0.05)" stroke="rgba(16, 185, 129, 0.3)" label={t.officeCore.zoneBreakroom} labelColor="#34d399" />
            <Zone origin={RECEPTION_MAT_ORIGIN} size={RECEPTION_MAT_SIZE} fill="rgba(148, 163, 184, 0.05)" stroke="rgba(148, 163, 184, 0.3)" label="" labelColor="#94a3b8" />
            <Zone origin={EXECUTIVE_ORIGIN} size={EXECUTIVE_SIZE} fill="rgba(167, 139, 250, 0.05)" stroke="rgba(167, 139, 250, 0.3)" label={cam.zoneExecutive} labelColor="#c4b5fd" />
            <Zone origin={NOC_ORIGIN} size={NOC_SIZE} fill="rgba(56, 189, 248, 0.06)" stroke="rgba(56, 189, 248, 0.32)" label={cam.zoneNoc} labelColor="#7dd3fc" hot={hot} />
            <Zone origin={CAFE_ORIGIN} size={CAFE_SIZE} fill="rgba(212, 162, 60, 0.06)" stroke="rgba(212, 162, 60, 0.32)" label={cam.zoneCafe} labelColor="#f2c14e" />

            {/* everyone on the floor (live positions), behind the rack nodes so a rack click is never swallowed */}
            <g ref={peopleRef} pointerEvents="none" aria-label={cam.people} data-testid="minimap-people" />

            {/* what the camera is looking at */}
            <polygon
              ref={frameRef}
              pointerEvents="none"
              fill="rgba(56,189,248,0.08)"
              stroke="#38bdf8"
              strokeWidth={1}
              strokeLinejoin="round"
            >
              <title>{t.officeCore.viewport}</title>
            </polygon>

            {/* rack nodes, drawn last so they sit on top of everything and keep their own clicks */}
            {services.map((srv) => {
              const pos = rackGridPosition(srv.id, services, SERVER_ROOM_ORIGIN.x, SERVER_ROOM_ORIGIN.y) ?? { x: 3, y: 2 };
              const mx = toMapX(pos.x + 0.35);
              const my = toMapY(pos.y + 0.25);
              const color = statusColor(srv);
              const fault = srv.status !== "healthy";
              return (
                <g
                  key={srv.id}
                  data-minimap-node
                  role="button"
                  tabIndex={0}
                  aria-label={t.officeCore.nodeLabel(srv.name, srv.status)}
                  className="cursor-pointer focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFocusService?.(srv.id);
                  }}
                  onKeyDown={(e) => nodeKeyDown(e, srv.id)}
                >
                  <title>{`${srv.name} [${srv.status.toUpperCase()}]`}</title>
                  <circle cx={mx} cy={my} r={7} fill="transparent" />
                  {fault && (
                    <circle cx={mx} cy={my} r={srv.status === "down" ? 6 : 4.5} fill="none" stroke={color} strokeWidth={0.8} className="animate-ping" />
                  )}
                  {selectedServiceId === srv.id && (
                    <circle cx={mx} cy={my} r={5} fill="none" stroke="#38bdf8" strokeWidth={1} strokeDasharray="2 1" />
                  )}
                  <circle cx={mx} cy={my} r={3} fill={color} stroke="#0f172a" strokeWidth={0.8} />
                </g>
              );
            })}
          </svg>

          {/* Legend and status */}
          <div className="flex items-center justify-between gap-2 text-[8px] text-slate-400 font-mono mt-1 pt-1 border-t border-slate-900">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> {t.officeCore.legendOk}
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 ml-1" /> {t.officeCore.legendFault}
            </span>
            <span className="flex items-center gap-1 text-sky-400 font-semibold">
              <Crosshair className="w-2.5 h-2.5" /> {t.officeCore.clickToNavigate}
            </span>
          </div>
        </div>
      )}
    </aside>
  );
}

export default memo(TacticalMiniMap);
