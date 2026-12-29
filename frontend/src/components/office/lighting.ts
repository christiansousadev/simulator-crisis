import { defconLightingTier, type DefconLevel } from "../../utils/defcon";
import { getDayNumber, getDaylight, getHourOfDay, getNightIntensity, getTwilight } from "../../utils/officeClock";

// PURE LIGHTING MODEL FOR THE OFFICE AND THE CITY AROUND IT. The (fractional) hour, the DEFCON level
// and the day's weather produce a set of TARGETS; a rAF driver eases a smoothed STATE toward them (so
// 5x speed never strobes) and publishes it as css custom properties that the light layers read.
// Nothing here touches React or the DOM.
//
// Time of day is split into seven readable phases that blend smoothly into each other:
//   late night 00-05 · dawn 05-07 · morning 07-11 · noon 11-14 · afternoon 14-17 · sunset 17-19 · night 19-24

export type TimePhase = "late-night" | "dawn" | "morning" | "noon" | "afternoon" | "sunset" | "night";

export function timePhase(hour: number): TimePhase {
  const h = wrapHour(hour);
  if (h < 5) return "late-night";
  if (h < 7) return "dawn";
  if (h < 11) return "morning";
  if (h < 14) return "noon";
  if (h < 17) return "afternoon";
  if (h < 19) return "sunset";
  return "night";
}

export interface LightTargets {
  night: number;
  twilight: number;
  // defcon 4 and worse: faint amber pool over the vault
  pool: number;
  // defcon 3: slow amber beacons
  amber: number;
  // defcon 2 and worse: red alert, `depth` is how heavy the emergency-power dimming gets (1 at defcon 1)
  alert: boolean;
  alertDepth: number;
  // phase weights, 0..1, each peaking inside its phase and blending into the neighbours
  dawn: number;
  dusk: number;
  noon: number;
  late: number;
  // the crisp, cool low sun of the morning and the warm golden light of the afternoon
  morning: number;
  afternoon: number;
  // office ceiling lights (on through the evening, dimmed to a skeleton set in the small hours)
  interior: number;
  // share of the city's windows that are lit
  city: number;
  // weather, already filtered by the graphics budget (rain is 0 when the tier has no weather)
  overcast: number;
  rain: number;
  // sun / moon position in the sky, in % of the sky box, plus how far above the horizon each is
  sunX: number;
  sunY: number;
  sunUp: number;
  moonX: number;
  moonY: number;
  moonUp: number;
  // daylight shafts through the two glazed back walls: opacity per wall and the floor patch geometry
  // (start distance from the wall, length, sideways drift per unit of depth), all in grid tiles
  shaftW: number;
  shaftN: number;
  shaftStart: number;
  shaftLen: number;
  shaftSkew: number;
}

export interface LightState extends Omit<LightTargets, "alert" | "alertDepth"> {
  // dimming of the normal lights under emergency power
  alertDark: number;
  // beacon scale-in, then the rotating sweep fading in after it
  beacons: number;
  sweep: number;
  // how much of the normal lighting is on (drops under emergency power, restores on exit)
  lights: number;
}

export interface LightRuntime {
  state: LightState;
  alertOn: boolean;
  // ms since the alert flag last flipped
  alertElapsed: number;
}

export const NIGHT_TAU_MS = 3000;
const AMBER_TAU_MS = 1200;
export const ALERT_FLICKER_MS = 150;
const BEACON_IN_MS = 250;
const SWEEP_DELAY_MS = 400;
const SWEEP_IN_MS = 300;
const ALERT_FADE_OUT_MS = 500;
const LIGHTS_RESTORE_DELAY_MS = 500;
const LIGHTS_RESTORE_MS = 1200;
export const EMERGENCY_LIGHTS = 0.55;

// the channels that follow the clock / weather with the slow day-night ease
const AMBIENT_KEYS = [
  "night",
  "twilight",
  "dawn",
  "dusk",
  "noon",
  "late",
  "morning",
  "afternoon",
  "interior",
  "city",
  "overcast",
  "rain",
  "sunX",
  "sunY",
  "sunUp",
  "moonX",
  "moonY",
  "moonUp",
  "shaftW",
  "shaftN",
  "shaftStart",
  "shaftLen",
  "shaftSkew",
] as const;

function wrapHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function smoothstep(edge0: number, edge1: number, v: number): number {
  const t = clamp01((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// a smooth bump: 0 before `a`, rising to 1 at `b`, holding to `c`, falling to 0 at `d`
function bump(h: number, a: number, b: number, c: number, d: number): number {
  return smoothstep(a, b, h) * (1 - smoothstep(c, d, h));
}

export const SUNRISE = 5.6;
export const SUNSET = 19.3;

// SUN ARC OVER THE BACKDROP: rises on the left (behind the west glazing, the art direction's key
// light from the upper left), crosses high at noon and sets on the right
export function sunPosition(hour: number): { x: number; y: number; up: number; elevation: number; t: number } {
  const h = wrapHour(hour);
  const t = (h - SUNRISE) / (SUNSET - SUNRISE);
  const arc = Math.sin(Math.PI * clamp01(t));
  const up = t <= 0 || t >= 1 ? 0 : clamp01(arc * 5);
  return { x: 8 + 82 * clamp01(t), y: 64 - 50 * arc, up, elevation: arc, t: clamp01(t) };
}

export function moonPosition(hour: number): { x: number; y: number; up: number } {
  const h = wrapHour(hour);
  // the moon is up from 19:30 to 05:30 (wrapping midnight)
  const shifted = h >= 12 ? h - 19.5 : h + 4.5;
  const t = shifted / 10;
  const arc = Math.sin(Math.PI * clamp01(t));
  const up = t <= 0 || t >= 1 ? 0 : clamp01(arc * 4);
  return { x: 14 + 70 * clamp01(t), y: 58 - 40 * arc, up };
}

export interface Weather {
  overcast: number;
  rain: number;
}

export const CLEAR_WEATHER: Weather = { overcast: 0, rain: 0 };

export function computeLightTargets(hour: number, level: DefconLevel, weather: Weather = CLEAR_WEATHER): LightTargets {
  const tier = defconLightingTier(level);
  const h = wrapHour(hour);
  const night = getNightIntensity(h);
  const daylight = getDaylight(h);
  const late = h < 12 ? bump(h + 24, 23.2, 25, 28, 29.6) : bump(h, 23.2, 25, 28, 29.6);
  const dawn = bump(h, 4.6, 5.9, 6.3, 7.6);
  const dusk = bump(h, 16.6, 18.1, 18.6, 19.9);
  const noon = bump(h, 10.6, 12, 13.2, 14.6);
  const morning = bump(h, 6.6, 7.8, 9.4, 11);
  const afternoon = bump(h, 13.6, 14.9, 16.3, 17.6);
  const sun = sunPosition(h);
  const moon = moonPosition(h);
  const overcast = clamp01(weather.overcast);
  const rain = clamp01(weather.rain);

  // ceiling lights: on as the daylight fails (and a little on dark rainy days), a skeleton set late at night
  const interior = clamp01(clamp01((night - 0.2) / 0.45) * (1 - 0.45 * late) + overcast * 0.35 * daylight);
  // city windows: switch on through the evening, most go dark in the small hours, a few come back at dawn
  const city = clamp01(clamp01((night - 0.15) / 0.55) * (1 - 0.62 * late) + overcast * 0.15);

  // shafts: the low morning sun comes through the west glazing (x = minX), the afternoon / sunset sun
  // through the north glazing (y = minY); at noon both carry a short, bright patch near the wall
  const sunlit = daylight * (1 - 0.88 * overcast) * sun.up;
  const shaftW = sunlit * clamp01(1.35 - 1.5 * sun.t);
  const shaftN = sunlit * clamp01(1.5 * sun.t - 0.15);
  // floor patch: windows run from ~0.13 to ~2.0 z (0.17 to 2.75 tiles); 1 / tan(elevation) stretches it
  const elevationDeg = 12 + 58 * sun.elevation;
  const reach = Math.min(3.4, 1 / Math.tan((elevationDeg * Math.PI) / 180));

  return {
    night,
    twilight: getTwilight(h),
    pool: tier === "nominal" ? 0 : 1,
    amber: tier === "warning" ? 1 : 0,
    alert: tier === "alert",
    alertDepth: level === 1 ? 1 : 0.85,
    dawn,
    dusk,
    noon,
    late,
    morning,
    afternoon,
    interior,
    city,
    overcast,
    rain,
    sunX: sun.x,
    sunY: sun.y,
    sunUp: sun.up * (1 - 0.8 * overcast),
    moonX: moon.x,
    moonY: moon.y,
    moonUp: moon.up * (1 - 0.85 * overcast),
    shaftW,
    shaftN,
    shaftStart: 0.17 * reach,
    shaftLen: 2.6 * reach,
    shaftSkew: (sun.t - 0.5) * 0.9,
  };
}

// ---- WEATHER ---------------------------------------------------------------------------------
// Deterministic from the in-game day so every player sees the same sky: days are grouped in blocks
// of four and at most one day of each block rains (day 1 never does), for a few hours. One other
// day of the block may be overcast. The graphics tier decides whether rain is drawn at all.

function hash32(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export interface DayWeather {
  day: number;
  rainDay: boolean;
  overcastDay: boolean;
  // rain window, in hours of that day
  rainFrom: number;
  rainTo: number;
}

export function dayWeather(day: number): DayWeather {
  const block = Math.floor((day - 1) / 4);
  const slot = (((day - 1) % 4) + 4) % 4;
  const hb = hash32(block * 2654435761 + 17);
  const rainSlot = hb % 4;
  const blockRains = (hb >>> 8) % 100 < 80;
  const hd = hash32(day * 7919 + 3);
  const rainDay = day > 1 && blockRains && slot === rainSlot;
  const rainFrom = 9 + (hd % 8);
  const rainTo = Math.min(23, rainFrom + 4 + ((hd >>> 5) % 5));
  const overcastDay = day > 1 && !rainDay && slot === (rainSlot + 2) % 4 && (hd >>> 11) % 3 !== 0;
  return { day, rainDay, overcastDay, rainFrom, rainTo };
}

// THE WEATHER AT A TICK: rain only inside the day's rain window (and only if the tier allows weather),
// a heavier overcast around it, a light one on overcast days
export function weatherAt(tick: number, allowRain = true): Weather {
  const hour = getHourOfDay(tick);
  const w = dayWeather(getDayNumber(tick));
  if (w.rainDay) {
    const raining = hour >= w.rainFrom && hour < w.rainTo;
    const near = hour >= w.rainFrom - 2 && hour < w.rainTo + 2;
    return {
      rain: raining && allowRain ? 1 : 0,
      overcast: raining ? 0.9 : near ? 0.55 : 0.2,
    };
  }
  if (w.overcastDay) return { rain: 0, overcast: 0.55 };
  return CLEAR_WEATHER;
}

// ---- EASING ----------------------------------------------------------------------------------

export function initialLightState(): LightState {
  return snapLightState(computeLightTargets(13, 5)).state;
}

// FRAME-RATE INDEPENDENT EXPONENTIAL EASE TOWARD A TARGET
export function smoothToward(current: number, target: number, dtMs: number, tauMs: number): number {
  if (tauMs <= 0) return target;
  return target + (current - target) * Math.exp(-Math.max(0, dtMs) / tauMs);
}

function approachLinear(current: number, target: number, dtMs: number, durationMs: number): number {
  const step = durationMs <= 0 ? Infinity : dtMs / durationMs;
  if (current < target) return Math.min(target, current + step);
  return Math.max(target, current - step);
}

// the first 150ms of a red alert: a few hard on/off flickers, like emergency power kicking in
export function alertFlicker(elapsedMs: number): number {
  if (elapsedMs < 30) return 0.9;
  if (elapsedMs < 60) return 0.2;
  if (elapsedMs < 90) return 0.85;
  if (elapsedMs < 120) return 0.35;
  return 1;
}

function ambientOf(targets: LightTargets): Omit<LightState, "pool" | "amber" | "alertDark" | "beacons" | "sweep" | "lights"> {
  const out = {} as Record<(typeof AMBIENT_KEYS)[number], number>;
  for (const key of AMBIENT_KEYS) out[key] = targets[key];
  return out;
}

// THE FULL STATE FOR A GIVEN TARGET SET, WITH NO EASING (REDUCED MOTION, HIDDEN TAB, FIRST PAINT)
export function snapLightState(targets: LightTargets): LightRuntime {
  const on = targets.alert;
  return {
    alertOn: on,
    alertElapsed: 1e6,
    state: {
      ...ambientOf(targets),
      pool: targets.pool,
      amber: targets.amber,
      alertDark: on ? targets.alertDepth : 0,
      beacons: on ? 1 : 0,
      sweep: on ? 1 : 0,
      lights: on ? EMERGENCY_LIGHTS : 1,
    },
  };
}

// ADVANCE THE SMOOTHED LIGHTING STATE BY dtMs. The red alert is staged: flicker (150ms), beacons
// scale in, the sweep starts; on exit the alert dimming fades over 500ms and only then do the normal
// lights restore, over about 1.2s.
export function stepLighting(rt: LightRuntime, targets: LightTargets, dtMs: number): LightRuntime {
  const s = rt.state;
  const flipped = targets.alert !== rt.alertOn;
  const alertOn = targets.alert;
  const elapsed = flipped ? 0 : rt.alertElapsed + dtMs;

  let alertDark: number;
  let beacons = s.beacons;
  let sweep = s.sweep;
  let lights = s.lights;

  if (alertOn) {
    if (elapsed < ALERT_FLICKER_MS) {
      alertDark = Math.max(s.alertDark, alertFlicker(elapsed) * targets.alertDepth);
    } else {
      alertDark = approachLinear(s.alertDark, targets.alertDepth, dtMs, 150);
      beacons = approachLinear(beacons, 1, dtMs, BEACON_IN_MS);
    }
    if (elapsed >= SWEEP_DELAY_MS) sweep = approachLinear(sweep, 1, dtMs, SWEEP_IN_MS);
    lights = approachLinear(lights, EMERGENCY_LIGHTS, dtMs, 400);
  } else {
    alertDark = approachLinear(s.alertDark, 0, dtMs, ALERT_FADE_OUT_MS);
    beacons = approachLinear(beacons, 0, dtMs, ALERT_FADE_OUT_MS);
    sweep = approachLinear(sweep, 0, dtMs, ALERT_FADE_OUT_MS);
    if (elapsed >= LIGHTS_RESTORE_DELAY_MS) lights = approachLinear(lights, 1, dtMs, LIGHTS_RESTORE_MS);
  }

  const ambient = {} as Record<(typeof AMBIENT_KEYS)[number], number>;
  for (const key of AMBIENT_KEYS) ambient[key] = smoothToward(s[key], targets[key], dtMs, NIGHT_TAU_MS);

  return {
    alertOn,
    alertElapsed: elapsed,
    state: {
      ...ambient,
      pool: smoothToward(s.pool, targets.pool, dtMs, AMBER_TAU_MS),
      amber: smoothToward(s.amber, targets.amber, dtMs, AMBER_TAU_MS),
      alertDark,
      beacons,
      sweep,
      lights,
    },
  };
}

const EPS = 0.004;
// positions are in % / tiles, so they settle on a coarser threshold than the 0..1 channels
const COARSE = new Set<keyof LightState>(["sunX", "sunY", "moonX", "moonY"]);

export function isLightingSettled(rt: LightRuntime, targets: LightTargets): boolean {
  const goal = snapLightState(targets).state;
  const s = rt.state;
  return (
    rt.alertOn === targets.alert &&
    (Object.keys(goal) as Array<keyof LightState>).every((k) => Math.abs(goal[k] - s[k]) < (COARSE.has(k) ? 0.05 : EPS))
  );
}

// ---- PALETTE ---------------------------------------------------------------------------------

type Rgb = readonly [number, number, number];

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

const css = (c: Rgb) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

// muted, low-saturation city palette: the backdrop must never out-shout the interior
const PALETTE = {
  hazeDay: [196, 204, 203] as Rgb,
  hazeDawn: [214, 186, 184] as Rgb,
  hazeDusk: [224, 170, 132] as Rgb,
  hazeNight: [30, 38, 56] as Rgb,
  hazeLate: [18, 24, 38] as Rgb,
  hazeOvercast: [150, 156, 160] as Rgb,
  farDay: [160, 176, 184] as Rgb,
  farDusk: [176, 136, 132] as Rgb,
  farNight: [36, 46, 66] as Rgb,
  midDay: [118, 134, 146] as Rgb,
  midDusk: [116, 92, 104] as Rgb,
  midNight: [24, 32, 48] as Rgb,
  nearDay: [92, 102, 112] as Rgb,
  nearDusk: [84, 66, 78] as Rgb,
  nearNight: [17, 23, 36] as Rgb,
  cloudDay: [250, 250, 246] as Rgb,
  cloudDusk: [246, 186, 160] as Rgb,
  cloudNight: [52, 62, 84] as Rgb,
  cloudOvercast: [168, 174, 180] as Rgb,
  shaftHigh: [255, 246, 220] as Rgb,
  shaftLow: [255, 200, 146] as Rgb,
};

function cityTone(day: Rgb, dusk: Rgb, night: Rgb, s: LightState): Rgb {
  const warm = Math.max(s.dusk, s.dawn * 0.7);
  let c = mix(day, dusk, warm * (1 - s.night * 0.4));
  c = mix(c, night, s.night);
  c = mix(c, mix(PALETTE.hazeOvercast, night, s.night), s.overcast * 0.45);
  return c;
}

export function hazeColor(s: LightState): string {
  let c = mix(PALETTE.hazeDay, PALETTE.hazeDawn, s.dawn * 0.85);
  c = mix(c, PALETTE.hazeDusk, s.dusk * 0.9);
  c = mix(c, PALETTE.hazeNight, s.night * (1 - 0.3 * Math.max(s.dawn, s.dusk)));
  c = mix(c, PALETTE.hazeLate, s.late * 0.6);
  c = mix(c, mix(PALETTE.hazeOvercast, PALETTE.hazeNight, s.night), s.overcast * 0.6);
  return css(c);
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString();

// the css custom properties the light layers read. `emit` is how bright emissive things (monitors,
// LEDs, lamp pools) read: faint by day, strong at night and under emergency power
export function lightVars(s: LightState): Record<string, string> {
  const emit = Math.min(1, Math.max(0, (0.1 + 0.9 * s.night) * s.lights + 0.6 * s.alertDark + 0.2 * s.overcast));
  const warm = Math.max(s.dusk, s.dawn);
  let cloud = mix(PALETTE.cloudDay, PALETTE.cloudDusk, warm * 0.85);
  cloud = mix(cloud, PALETTE.cloudNight, s.night * (1 - 0.4 * warm));
  cloud = mix(cloud, mix(PALETTE.cloudOvercast, PALETTE.cloudNight, s.night), s.overcast * 0.8);
  const shaft = mix(PALETTE.shaftHigh, PALETTE.shaftLow, clamp01(warm * 1.2 + (1 - s.noon) * 0.15));
  return {
    "--night": fmt(s.night),
    "--twilight": fmt(s.twilight),
    "--dawn": fmt(s.dawn),
    "--dusk": fmt(s.dusk),
    "--noon": fmt(s.noon),
    "--late": fmt(s.late),
    "--interior": fmt(s.interior * s.lights),
    "--city": fmt(s.city),
    "--overcast": fmt(s.overcast),
    "--rain": fmt(s.rain),
    "--day": fmt(1 - s.night),
    "--sun-x": fmt(s.sunX),
    "--sun-y": fmt(s.sunY),
    "--sun-up": fmt(s.sunUp),
    "--moon-x": fmt(s.moonX),
    "--moon-y": fmt(s.moonY),
    "--moon-up": fmt(s.moonUp),
    "--shaft-w": fmt(s.shaftW),
    "--shaft-n": fmt(s.shaftN),
    // matrix(1, 0, skew * len, len, skew * start, start) maps a unit-depth pane onto its floor patch
    "--shaft-c": fmt(s.shaftSkew * s.shaftLen),
    "--shaft-len": fmt(s.shaftLen),
    "--shaft-e": fmt(s.shaftSkew * s.shaftStart),
    "--shaft-start": fmt(s.shaftStart),
    "--shaft-color": css(shaft),
    "--haze": hazeColor(s),
    "--city-far": css(cityTone(PALETTE.farDay, PALETTE.farDusk, PALETTE.farNight, s)),
    "--city-mid": css(cityTone(PALETTE.midDay, PALETTE.midDusk, PALETTE.midNight, s)),
    "--city-near": css(cityTone(PALETTE.nearDay, PALETTE.nearDusk, PALETTE.nearNight, s)),
    "--cloud": css(cloud),
    "--pool": fmt(s.pool),
    "--amber": fmt(s.amber),
    "--alert-dark": fmt(s.alertDark),
    "--beacons": fmt(s.beacons),
    "--sweep": fmt(s.sweep),
    "--lights": fmt(s.lights),
    "--emit": fmt(emit),
    "--veh-lights": fmt(vehicleLightLevel(s)),
    "--morning": fmt(s.morning),
    "--afternoon": fmt(s.afternoon),
  };
}

// ---- COMPOSITOR LAYERS ---------------------------------------------------------------------------
// The day / night look is carried by a few flat overlay layers (lightLayers.tsx) whose CONTENT never
// changes: a lighting change only writes their `opacity`, which the compositor applies without
// rasterizing anything. The big scene layers underneath (floor, props, city block, skyline) carry no
// lighting variables at all, so a dusk transition no longer re-rasterizes them several times a second.

export type LightLayer = "shadeExterior" | "shadeOffice" | "tint" | "cityDusk" | "cityNight";

export const LIGHT_LAYERS: readonly LightLayer[] = ["shadeExterior", "shadeOffice", "tint", "cityDusk", "cityNight"];

// warm and cool tints of the seven phases, composited into ONE layer: [rgb, strength]
const TINTS = {
  dawn: [[228, 150, 166], 0.12],
  morning: [[192, 218, 246], 0.07],
  noon: [[255, 243, 220], 0.05],
  afternoon: [[255, 204, 132], 0.09],
  dusk: [[240, 136, 72], 0.15],
  late: [[34, 78, 104], 0.1],
  overcast: [[74, 88, 102], 0.15],
} as const;

export interface TintLook {
  // rgb() of the composited tint, quantized so it rarely changes (it is the only colour a layer repaints)
  color: string;
  alpha: number;
}

// N translucent layers of colour C_i at alpha a_i over a base composite to ONE layer of colour C and
// alpha A (a chain of lerps is itself a lerp): A = 1 - prod(1 - a_i), C = sum(a_i C_i prod_{j>i}(1 - a_j)) / A
export function tintLook(s: LightState): TintLook {
  const parts: Array<[readonly number[], number]> = [
    [TINTS.dawn[0], s.dawn * TINTS.dawn[1]],
    [TINTS.morning[0], s.morning * TINTS.morning[1]],
    [TINTS.noon[0], s.noon * TINTS.noon[1]],
    [TINTS.afternoon[0], s.afternoon * TINTS.afternoon[1]],
    [TINTS.dusk[0], s.dusk * TINTS.dusk[1]],
    [TINTS.late[0], s.late * TINTS.late[1]],
    [TINTS.overcast[0], s.overcast * TINTS.overcast[1] * (1 - 0.5 * s.night)],
  ];
  let keep = 1;
  const acc = [0, 0, 0];
  for (const [rgb, a] of parts) {
    const k = clamp01(a);
    for (let i = 0; i < 3; i++) acc[i] = acc[i] * (1 - k) + rgb[i] * k;
    keep *= 1 - k;
  }
  const alpha = 1 - keep;
  if (alpha < 0.002) return { color: "rgb(255,243,220)", alpha: 0 };
  const q = (v: number) => Math.min(255, Math.round(v / alpha / 8) * 8);
  return { color: `rgb(${q(acc[0])},${q(acc[1])},${q(acc[2])})`, alpha };
}

// how dark the night layer over the exterior / the office gets. The office is lifted by its own
// ceiling lights (a skeleton set late at night) and dims a little under emergency power.
export function layerOpacities(s: LightState): Record<LightLayer, number> {
  const interior = s.interior * s.lights;
  const warm = Math.max(s.dusk, s.dawn * 0.7);
  return {
    shadeExterior: clamp01(s.night * 0.62 + s.late * 0.1),
    shadeOffice: clamp01(s.night * (0.58 - interior * 0.17) + s.late * 0.09 + s.alertDark * 0.06 + (1 - s.lights) * 0.14),
    tint: tintLook(s).alpha,
    cityDusk: clamp01(warm * (1 - 0.4 * s.night)),
    cityNight: clamp01(s.night),
  };
}

// headlights and tail lights: on after dusk and whenever it rains
export function vehicleLightLevel(s: LightState): number {
  return clamp01(Math.max((s.night - 0.2) * 3, s.rain * 0.7, s.overcast * (s.night + 0.2)));
}

// ---- SUN SHADOWS ---------------------------------------------------------------------------------
// The exterior's cast shadows point away from the sun: long toward +x in the morning (sun behind the
// west glazing), short at noon, long toward +y toward sunset. Quantized into a few steps so the static
// ground layer is re-drawn a handful of times per in-game day, never per frame.

export interface SunShadow {
  // step id; -1 = no cast shadows (night, or the sun too low / too overcast)
  step: number;
  // unit direction of the shadow on the ground (grid units) and its length per unit of height
  dx: number;
  dy: number;
  reach: number;
  alpha: number;
}

export const SUN_STEPS = 7;
export const NO_SUN_SHADOW: SunShadow = { step: -1, dx: 0.7, dy: 0.7, reach: 0.6, alpha: 0 };

export function sunShadowAt(s: Pick<LightState, "sunX" | "sunY" | "sunUp" | "overcast" | "night">): SunShadow {
  const strength = s.sunUp * (1 - 0.75 * s.overcast) * (1 - s.night);
  if (strength < 0.2) return NO_SUN_SHADOW;
  const t = clamp01((s.sunX - 8) / 82);
  const bin = Math.round(t * (SUN_STEPS - 1));
  const tq = bin / (SUN_STEPS - 1);
  const elevation = Math.sin(Math.PI * tq);
  const deg = 14 + 56 * elevation;
  const reach = Math.min(2.6, Math.max(0.35, 1 / Math.tan((deg * Math.PI) / 180)));
  const ux = 1 - 0.85 * tq;
  const uy = 0.15 + 0.85 * tq;
  const n = Math.hypot(ux, uy);
  const level = strength > 0.6 ? 2 : 1;
  return { step: bin * 3 + level, dx: ux / n, dy: uy / n, reach, alpha: level === 2 ? 1 : 0.55 };
}
