import { useEffect, useRef, useState } from "react";
import { Clapperboard, Crosshair, Eye, Hammer, Map as MapIcon, MapPinned, Maximize, Undo2, Users } from "lucide-react";
import type { CameraStrings } from "../../../i18n/cameraStrings";
import type { ZoomLevel } from "../cameraMath";
import type { CameraState } from "../cameraController";
import { SECTORS, type SectorStrings } from "./sectors";

interface CameraToolbarProps {
  cam: CameraStrings;
  sectors: SectorStrings;
  state: CameraState;
  labels: { focusService: string; centerOnCrisis: string; build: string; cameraHint: string };
  selectedServiceId: string | null;
  hasCrisis: boolean;
  buildModeActive: boolean;
  onFocusService: (id: string) => void;
  onCenterOnCrisis: () => void;
  onToggleBuild: () => void;
  onZoomLevel: (level: ZoomLevel) => void;
  onFrameOffice: () => void;
  onBack: () => void;
  onSector: (index: number) => void;
  onToggleCinematic: () => void;
}

const BTN = "flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80";
const ICON_BTN = `${BTN} h-7 w-7 text-slate-300 hover:text-slate-50 hover:bg-slate-800/80 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed`;
const ACTION = `${BTN} gap-1.5 h-7 px-2.5 border text-xs font-semibold active:scale-95`;

// THE CAMERA TOOLBAR: contextual actions (focus the selected rack, centre on the crisis, build mode)
// and the camera itself (three framings, whole office, back, sectors, cinematic tour). One compact
// element in the scene HUD's left column, so it can never cover the inspector below it.
export default function CameraToolbar(p: CameraToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);

  return (
    <div data-camera-ignore data-testid="camera-toolbar" className="flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
      <div title={p.labels.cameraHint} className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg border border-slate-800/80 bg-slate-950/85 backdrop-blur-md shadow-lg">
        {p.selectedServiceId && (
          <button
            type="button"
            onClick={() => p.onFocusService(p.selectedServiceId!)}
            className={`${ACTION} border-sky-500/50 bg-sky-950/60 hover:bg-sky-900/80 text-sky-200`}
            title={p.labels.focusService}
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden />
            {p.labels.focusService}
          </button>
        )}
        {p.hasCrisis && (
          <button type="button" onClick={p.onCenterOnCrisis} className={`${ACTION} border-rose-500/50 bg-rose-950/60 hover:bg-rose-900/80 text-rose-200`}>
            <Crosshair className="w-3.5 h-3.5" aria-hidden />
            {p.labels.centerOnCrisis}
          </button>
        )}
        <button
          type="button"
          data-tour="build-toggle"
          aria-pressed={p.buildModeActive}
          onClick={p.onToggleBuild}
          className={`${ACTION} ${
            p.buildModeActive ? "bg-cyan-950/60 border-cyan-500/40 text-cyan-200" : "bg-slate-900/80 hover:bg-slate-800 border-slate-700/60 text-slate-200"
          }`}
        >
          <Hammer className="w-3.5 h-3.5" aria-hidden />
          {p.labels.build}
        </button>
      </div>

      <div
        role="group"
        aria-label={p.cam.zoomGroup}
        data-testid="camera-levels"
        className="relative flex items-center gap-0.5 self-start p-1 rounded-lg border border-slate-800/80 bg-slate-950/85 backdrop-blur-md shadow-lg"
      >
        {(
          [
            ["strategic", MapIcon, p.cam.strategic],
            ["operational", Users, p.cam.operational],
            ["detailed", Eye, p.cam.detailed],
          ] as const
        ).map(([level, Icon, label]) => (
          <button
            key={level}
            type="button"
            data-testid={`camera-level-${level}`}
            data-active={p.state.level === level ? "" : undefined}
            aria-pressed={p.state.level === level}
            title={label}
            aria-label={label}
            onClick={() => p.onZoomLevel(level)}
            className={`${ICON_BTN} ${p.state.level === level ? "!bg-sky-500/25 !text-sky-100 ring-1 ring-sky-400/40" : ""}`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden />
          </button>
        ))}
        <span className="w-px h-4 bg-slate-700/70 mx-0.5" aria-hidden />
        <button type="button" data-testid="camera-frame-office" title={p.cam.frameOffice} aria-label={p.cam.frameOffice} onClick={p.onFrameOffice} className={ICON_BTN}>
          <Maximize className="w-3.5 h-3.5" aria-hidden />
        </button>
        <button type="button" data-testid="camera-back" title={p.cam.back} aria-label={p.cam.back} onClick={p.onBack} disabled={!p.state.canGoBack} className={ICON_BTN}>
          <Undo2 className="w-3.5 h-3.5" aria-hidden />
        </button>
        <div ref={menuRef} className="relative">
          <button
            type="button"
            data-testid="camera-sectors"
            title={p.sectors.menu}
            aria-label={p.sectors.menu}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className={`${ICON_BTN} ${menuOpen ? "!bg-slate-800 !text-slate-50" : ""}`}
          >
            <MapPinned className="w-3.5 h-3.5" aria-hidden />
          </button>
          {menuOpen && (
            <div role="menu" aria-label={p.sectors.menu} className="absolute left-0 top-full mt-1.5 z-10 min-w-[12rem] p-1 rounded-lg border border-slate-700/70 bg-slate-950/95 backdrop-blur-md shadow-xl animate-slide-down-in">
              {SECTORS.map((sector, i) => (
                <button
                  key={sector.id}
                  type="button"
                  role="menuitem"
                  data-testid={`camera-sector-${sector.id}`}
                  onClick={() => {
                    setMenuOpen(false);
                    p.onSector(i);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800/90 focus-visible:outline-none focus-visible:bg-slate-800"
                >
                  <span>{p.sectors.names[sector.id]}</span>
                  <kbd className="text-[10px] text-slate-500 font-mono">⇧{i + 1}</kbd>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          data-testid="camera-cinematic"
          aria-pressed={p.state.cinematic}
          title={p.state.cinematic ? p.cam.cinematicStop : p.cam.cinematicStart}
          aria-label={p.state.cinematic ? p.cam.cinematicStop : p.cam.cinematicStart}
          onClick={p.onToggleCinematic}
          className={`${ICON_BTN} ${p.state.cinematic ? "!bg-amber-500/20 !text-amber-100 ring-1 ring-amber-400/40" : ""}`}
        >
          <Clapperboard className="w-3.5 h-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
