import { useCallback, useRef, type CSSProperties, type ReactNode } from "react";
import { getCameraSnapshot, subscribeCamera } from "./cameraBus";
import { VIEWBOX } from "./cameraMath";
import type { LightLayer } from "./lighting";
import { getLayerOpacity, getTintColor, useLightLayer, useLightScope } from "./lightingBus";
import { CAMERA_ORIGIN } from "./officeGeometry";

// A WORLD-SPACE SCENE LAYER: its own <svg> (same viewBox and camera as the office scene svgs), so it
// is its own compositor layer. Used for everything the lighting or the traffic changes, so the big
// static scene layers never re-rasterize for it:
//  - `light`: an opacity-only compositor light layer (content static, opacity written by the bus)
//  - `scope`: a sparse layer whose content reads the lighting css variables
//
// CAMERA: the rig follows the office camera. It copies the background rig's inline transform with a
// MutationObserver (the camera controller writes that transform imperatively on every move, and the
// observer runs before the next paint, so the layers never lag a frame); without a background rig
// (tests, standalone renders) it follows the camera bus instead.

const rigs = new Set<SVGGElement>();
let source: Element | null = null;
let observer: MutationObserver | null = null;
let unsubscribeBus: (() => void) | null = null;

function busTransform(): string {
  const { camera } = getCameraSnapshot();
  return `translate(${camera.x.toFixed(2)}px, ${camera.y.toFixed(2)}px) scale(${camera.scale.toFixed(4)})`;
}

function currentTransform(): string {
  const t = source instanceof SVGElement || source instanceof HTMLElement ? source.style.transform : "";
  return t || busTransform();
}

function syncAll() {
  const t = currentTransform();
  rigs.forEach((r) => {
    if (r.style.transform !== t) r.style.transform = t;
  });
}

function attachSource(host: Element | null) {
  if (source || !host) return;
  const rig = host.querySelector(':scope > svg[data-testid="office-scene-background"] > g');
  if (!rig || typeof MutationObserver === "undefined") return;
  source = rig;
  observer = new MutationObserver(syncAll);
  observer.observe(rig, { attributes: true, attributeFilter: ["style"] });
}

function detachIfIdle() {
  if (rigs.size > 0) return;
  observer?.disconnect();
  observer = null;
  source = null;
  unsubscribeBus?.();
  unsubscribeBus = null;
}

// the rig <g> elements of every mounted world layer (the camera controller may also drive them
// directly through `extraRigs`; both paths write the identical transform)
export function getWorldLayerRigs(): SVGGElement[] {
  return [...rigs];
}

function useWorldRig() {
  const last = useRef<SVGGElement | null>(null);
  return useCallback((el: SVGGElement | null) => {
    if (last.current) {
      rigs.delete(last.current);
      detachIfIdle();
    }
    last.current = el;
    if (!el) return;
    rigs.add(el);
    attachSource(el.ownerSVGElement?.parentElement ?? null);
    if (!unsubscribeBus) unsubscribeBus = subscribeCamera(() => (source ? undefined : syncAll()));
    el.style.transform = currentTransform();
  }, []);
}

const LAYER_STYLE: CSSProperties = { pointerEvents: "none" };
const RIG_STYLE: CSSProperties = {
  transform: "translate(0px, 0px) scale(1)",
  transformOrigin: `${CAMERA_ORIGIN.x}px ${CAMERA_ORIGIN.y}px`,
};

interface WorldLayerProps {
  name: string;
  children: ReactNode;
  // drawn above the office foreground svg (z-index 10)
  above?: boolean;
  // opacity-only compositor light layer
  light?: LightLayer;
  // content reads the lighting css variables
  scope?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function WorldLayer({ name, children, above = false, light, scope = false, className = "", style }: WorldLayerProps) {
  const rig = useWorldRig();
  const lightRef = useLightLayer(light ?? "tint");
  const scopeRef = useLightScope();
  const setRoot = useCallback(
    (el: SVGSVGElement | null) => {
      if (light) lightRef(el);
      if (scope) scopeRef(el);
    },
    [light, scope, lightRef, scopeRef]
  );
  return (
    <svg
      ref={setRoot}
      data-layer={name}
      aria-hidden
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`}
      preserveAspectRatio="xMidYMid meet"
      shapeRendering="geometricPrecision"
      className={`absolute inset-0 w-full h-full scene-layer ${light ? "iz-light-layer" : ""} ${className}`}
      style={{
        ...LAYER_STYLE,
        zIndex: above ? 11 : undefined,
        // first paint (and server renders) start from the current values; the bus takes over after mount
        ...(light ? ({ opacity: getLayerOpacity(light), "--tint": getTintColor() } as CSSProperties) : null),
        ...style,
      }}
    >
      <g ref={rig} style={RIG_STYLE}>
        {children}
      </g>
    </svg>
  );
}
