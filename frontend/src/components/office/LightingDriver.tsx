import { useEffect } from "react";
import { useGameStore } from "../../store/useGameStore";
import { TIER_BUDGETS, useGraphicsStore } from "../../store/useGraphicsStore";
import { computeDefconLevel } from "../../utils/defcon";
import { sceneHour } from "../../utils/officeClock";
import { isReducedMotionNow } from "../../hooks/useReducedMotion";
import {
  computeLightTargets,
  isLightingSettled,
  lightVars,
  snapLightState,
  stepLighting,
  type LightRuntime,
  type LightTargets,
  weatherAt,
} from "./lighting";
import { getLightingOverride, publishLightState, publishLightVars, setCurrentTargets, subscribeLightingOverride } from "./lightingBus";
import { supportPowerOutage } from "./supportEvents";

// the tick's hour / weather, unless a benchmark or capture script forced them (lightingBus
// setLightingOverride, window.__IZ_LIGHTING__): presentation only, the simulation never sees it
function readTargets(): LightTargets {
  const { telemetry } = useGameStore.getState();
  const budget = TIER_BUDGETS[useGraphicsStore.getState().tier];
  const forced = getLightingOverride();
  const hour = forced?.hour ?? sceneHour(telemetry);
  let weather = weatherAt(telemetry.tick, budget.weather);
  if (forced?.rain !== undefined) {
    const rain = budget.weather ? Math.min(1, Math.max(0, forced.rain)) : 0;
    weather = { rain, overcast: Math.max(rain * 0.9, forced.rain > 0 ? 0.55 : 0) };
  }
  // Reuse the emergency lighting transition without changing incident state,
  // classic alarms or any service's actual health.
  const level = computeDefconLevel(telemetry);
  const targets = computeLightTargets(hour, supportPowerOutage(telemetry.support) && level > 2 ? 2 : level, weather);
  setCurrentTargets(targets);
  return targets;
}

const PUBLISH_INTERVAL_MS = { low: 700, medium: 400, high: 250, ultra: 120 } as const;

// RENDERS NOTHING: EASES THE LIGHTING STATE TOWARD THE TICK-HOUR / DEFCON / WEATHER TARGETS ON rAF AND
// PUBLISHES IT: every frame to the compositor light layers (opacity only, free), and as CSS variables
// at the tier's rate to the few sparse layers that read them. No React state, so a lighting change never
// re-renders the scene; the loop sleeps as soon as everything has settled and the tab being hidden snaps
// to the target.
export default function LightingDriver() {
  useEffect(() => {
    let targets = readTargets();
    let runtime: LightRuntime = snapLightState(targets);
    publishLightState(runtime.state);
    publishLightVars(lightVars(runtime.state));

    let raf = 0;
    let last = 0;

    // light changes slowly: publishing the variables a dozen times a second is visually smooth, while
    // publishing every frame restyles the large lit subtrees (city, plaza, rooms) 60 times a second
    let lastPublish = 0;
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(100, last ? now - last : 16);
      last = now;
      runtime = stepLighting(runtime, targets, dt);
      const settled = isLightingSettled(runtime, targets);
      // compositor layers: opacity only, so every frame is free and transitions stay perfectly smooth
      publishLightState(runtime.state);
      const interval = PUBLISH_INTERVAL_MS[useGraphicsStore.getState().tier];
      if (settled || now - lastPublish >= interval) {
        publishLightVars(lightVars(runtime.state));
        lastPublish = now;
      }
      if (!settled) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const settleNow = () => {
      runtime = snapLightState(targets);
      publishLightState(runtime.state);
      publishLightVars(lightVars(runtime.state));
    };

    const retarget = () => {
      targets = readTargets();
      if (isReducedMotionNow() || document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        settleNow();
        return;
      }
      if (!raf && !isLightingSettled(runtime, targets)) raf = requestAnimationFrame(frame);
    };

    // only the inputs that matter: tick (hour + weather), the derived defcon level and the graphics
    // tier (whether rain is drawn)
    let lastKey = "";
    const onChange = () => {
      const { telemetry } = useGameStore.getState();
      const key = `${telemetry.tick}|${computeDefconLevel(telemetry)}|${supportPowerOutage(telemetry.support)}|${useGraphicsStore.getState().tier}`;
      if (key === lastKey) return;
      lastKey = key;
      retarget();
    };
    const unsubscribe = useGameStore.subscribe(onChange);
    // a forced hour / rain snaps at once (deterministic captures and benchmarks)
    const unsubscribeOverride = subscribeLightingOverride(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      targets = readTargets();
      settleNow();
    });
    const unsubscribeTier = useGraphicsStore.subscribe(onChange);
    const onVisibility = () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        targets = readTargets();
        settleNow();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      unsubscribe();
      unsubscribeTier();
      unsubscribeOverride();
      document.removeEventListener("visibilitychange", onVisibility);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
