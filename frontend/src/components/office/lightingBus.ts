import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useGameStore } from "../../store/useGameStore";
import { TIER_BUDGETS, useGraphicsStore } from "../../store/useGraphicsStore";
import { getDayNumber } from "../../utils/officeClock";
import {
  dayWeather,
  initialLightState,
  layerOpacities,
  lightVars,
  sunShadowAt,
  tintLook,
  type LightLayer,
  type LightState,
  type LightTargets,
  type SunShadow,
} from "./lighting";

// TWO WAYS THE LIGHTING REACHES THE SCENE.
//
//  1. CSS custom properties (--night, --emit, ...) written onto a few registered SCOPE elements. Only
//     small, sparse layers read them (sky gradients, the lamp / monitor glows, the far city): a change
//     re-rasterizes just those.
//  2. Compositor LAYERS (lighting.ts `LightLayer`): flat overlays whose content never changes. The
//     driver writes their `opacity` every frame it runs -- no style recalc of a subtree, no raster.
//
// Plus a tiny subscription for code that must react to the eased state itself (the traffic loop
// switching headlights on, the sun-shadow step of the static ground).
type ScopeEl = HTMLElement | SVGElement;

const scopes = new Set<ScopeEl>();
let current: Record<string, string> = lightVars(initialLightState());
let state: LightState = initialLightState();
let opacities = layerOpacities(state);
let tint = tintLook(state);

const layerEls = new Map<ScopeEl, LightLayer>();
const listeners = new Set<(s: LightState) => void>();

function write(el: ScopeEl, vars: Record<string, string>) {
  for (const key in vars) el.style.setProperty(key, vars[key]);
}

export function publishLightVars(vars: Record<string, string>) {
  const changed: Record<string, string> = {};
  let any = false;
  for (const key in vars) {
    if (current[key] !== vars[key]) {
      changed[key] = vars[key];
      any = true;
    }
  }
  if (!any) return;
  current = vars;
  scopes.forEach((el) => write(el, changed));
}

export function getLightVars(): Record<string, string> {
  return current;
}

export function getLightState(): LightState {
  return state;
}

export function getLayerOpacity(layer: LightLayer): number {
  return opacities[layer];
}

export function getTintColor(): string {
  return tint.color;
}

const fmtOpacity = (v: number) => (Math.round(v * 1000) / 1000).toString();

function applyLayer(el: ScopeEl, layer: LightLayer) {
  el.style.opacity = fmtOpacity(opacities[layer]);
  if (layer === "tint") el.style.setProperty("--tint", tint.color);
}

// THE EASED STATE, EVERY FRAME THE DRIVER RUNS. Writes only the layers whose opacity moved by more
// than a visible step, and the tint colour only when its quantized value changes.
export function publishLightState(next: LightState) {
  state = next;
  const prev = opacities;
  const prevTint = tint.color;
  const target = layerOpacities(next);
  tint = tintLook(next);
  const moved = new Set<LightLayer>();
  const kept = { ...prev };
  for (const layer of Object.keys(target) as LightLayer[]) {
    // settle exactly on 0 / 1, otherwise skip sub-visible steps (the drift accumulates until it shows)
    const edge = (target[layer] === 0 || target[layer] === 1) && target[layer] !== prev[layer];
    if (edge || Math.abs(prev[layer] - target[layer]) >= 0.002 || (layer === "tint" && prevTint !== tint.color)) {
      kept[layer] = target[layer];
      moved.add(layer);
    }
  }
  opacities = kept;
  layerEls.forEach((layer, el) => {
    if (moved.has(layer)) applyLayer(el, layer);
  });
  listeners.forEach((l) => l(next));
}

export function subscribeLightState(listener: (s: LightState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// REF CALLBACK: MARKS AN ELEMENT AS A LIGHTING SCOPE AND GIVES IT THE CURRENT VALUES RIGHT AWAY
export function useLightScope() {
  const last = useRef<ScopeEl | null>(null);
  return useCallback((el: ScopeEl | null) => {
    if (last.current) scopes.delete(last.current);
    last.current = el;
    if (el) {
      scopes.add(el);
      write(el, current);
    }
  }, []);
}

// REF CALLBACK: MARKS AN ELEMENT AS A COMPOSITOR LIGHT LAYER (its opacity follows `layer`)
export function useLightLayer(layer: LightLayer) {
  const last = useRef<ScopeEl | null>(null);
  return useCallback(
    (el: ScopeEl | null) => {
      if (last.current) layerEls.delete(last.current);
      last.current = el;
      if (el) {
        layerEls.set(el, layer);
        applyLayer(el, layer);
      }
    },
    [layer]
  );
}

// the number of registered scopes / layers (tests and the perf harness)
export function lightingTargets(): { scopes: number; layers: number } {
  return { scopes: scopes.size, layers: layerEls.size };
}

// THE QUANTIZED SUN-SHADOW STEP. Re-renders the consumer only when the step changes (a handful of
// times per in-game day), so the static ground can carry sun-directed shadows without reading any
// lighting variable.
export function useSunShadow(): SunShadow {
  const [shadow, setShadow] = useState<SunShadow>(() => sunShadowAt(state));
  useEffect(() => {
    const sync = (s: LightState) => {
      const next = sunShadowAt(s);
      setShadow((prev) => (prev.step === next.step ? prev : next));
    };
    sync(state);
    return subscribeLightState(sync);
  }, []);
  return shadow;
}

// ---- presentation override (benchmarks, screenshot captures) ------------------------------------------
// Forces the lighting's hour and / or rain without touching the simulation: the driver snaps to it.
//   setLightingOverride({ hour: 18.3 })            sunset
//   setLightingOverride({ hour: 3, rain: 1 })      a rainy small hours
//   setLightingOverride(null)                       back to the game clock
// Also exposed as window.__IZ_LIGHTING__ = { set, get } for Playwright scripts (get returns the current
// lighting targets). Rain still needs a weather-capable graphics tier (high / ultra).
export interface LightingOverride {
  hour?: number;
  rain?: number;
}

let override: LightingOverride | null = null;
const overrideListeners = new Set<() => void>();
let currentTargets: LightTargets | null = null;

export function setLightingOverride(next: LightingOverride | null) {
  override = next ? { ...next } : null;
  overrideListeners.forEach((l) => l());
}

export function getLightingOverride(): LightingOverride | null {
  return override;
}

export function subscribeLightingOverride(listener: () => void): () => void {
  overrideListeners.add(listener);
  return () => overrideListeners.delete(listener);
}

export function setCurrentTargets(t: LightTargets) {
  currentTargets = t;
}

export function getCurrentTargets(): LightTargets | null {
  return currentTargets;
}

if (typeof window !== "undefined") {
  (window as unknown as { __IZ_LIGHTING__?: unknown }).__IZ_LIGHTING__ = { set: setLightingOverride, get: () => currentTargets };
}

const forcedRain = () => (override?.rain ?? 0) > 0;

// TRUE WHILE IT VISIBLY RAINS (eased --rain above a third). Re-renders only when that flips, so street
// art (umbrellas) can follow the rain without reading a lighting variable.
export function useRaining(): boolean {
  const [raining, setRaining] = useState(() => state.rain > 0.33);
  useEffect(() => {
    const sync = (s: LightState) => setRaining(s.rain > 0.33);
    sync(state);
    return subscribeLightState(sync);
  }, []);
  return raining;
}

export interface SceneAmbience {
  // the in-game day has a rain window and the tier draws weather: mount the rain layers (their
  // visibility still follows the eased --rain variable, so rain fades in and out)
  rainDay: boolean;
  // the tier draws ambient traffic (cars on the street, light streaks on the distant road)
  traffic: boolean;
}

// WHAT THE CITY LAYERS SHOULD MOUNT. Primitive selectors only, so a consumer re-renders when the day's
// weather or the graphics tier changes, never on a plain tick.
export function useSceneAmbience(): SceneAmbience {
  const tier = useGraphicsStore((s) => s.tier);
  const rainDay = useGameStore((s) => dayWeather(getDayNumber(s.telemetry.tick)).rainDay);
  const forced = useSyncExternalStore(subscribeLightingOverride, forcedRain, forcedRain);
  const budget = TIER_BUDGETS[tier];
  return { rainDay: (rainDay || forced) && budget.weather, traffic: budget.ambientTraffic };
}
