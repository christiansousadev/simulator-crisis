// office ambience on the AMBIENCE bus (its own slider): continuous beds plus a sparse scheduler of
// one-off events, all procedural.
//
//   beds        room tone (air handling + a faint mains hum), server ventilation (hiss + two fan
//               drones that spin up with tension), rain (hiss + patter, follows the in-game weather)
//               and distant city traffic (a rumble that breathes, busier by day)
//   events      unintelligible chatter from the rooms, equipment beeps in the server room, the
//               coffee machine in the break room (spatial, via sfx.playAt), passing cars, rare horns
//               and gutter drips while it rains
//
// Activity (0..1, set by useGameAudio) scales the office-life events so the floor is quiet behind
// menus; tension tightens the server bed and hurries the chatter.

import { attachSource, beginVoice, getBusOutput, getNoiseBuffer, playTone, PRIORITY, rampParam } from "./audioEngine";
import { between, pick } from "./audioVariation";
import { setChatterUrgency } from "./foley";
import { gridToWorld } from "./audioSpatial";
import { playAt } from "./sfx";
import {
  BOARDROOM_ORIGIN,
  BREAKROOM_ORIGIN,
  ENGINEERING_ORIGIN,
  HUDDLE_ORIGIN,
  NOC_ORIGIN,
  RECEPTION_ORIGIN,
  SERVER_ROOM_ORIGIN,
  type GridPoint,
} from "../components/office/officeGeometry";

interface Ambience {
  ctx: AudioContext;
  level: GainNode;
  hissGain: GainNode;
  hissFilter: BiquadFilterNode;
  fanGain: GainNode;
  fans: OscillatorNode[];
  rainGain: GainNode;
  patterGain: GainNode;
  cityGain: GainNode;
  citySwellDepth: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  timer: ReturnType<typeof setInterval> | null;
}

// the whole bed stays far below the effects: it should be felt, not noticed
const AMBIENCE_LEVEL = 0.5;
const HISS_BASE_GAIN = 0.018;
const HISS_TENSE_GAIN = 0.03;
const HISS_BASE_CUTOFF = 650;
const HISS_TENSE_CUTOFF = 1500;
const FAN_BASE_GAIN = 0.012;
const FAN_TENSE_GAIN = 0.022;
// two slightly detuned sawtooth drones read as a pair of fans; tension spins them up
const FAN_BASE_HZ = [54, 81];
const FAN_TENSE_HZ = [64, 96];
const ROOM_TONE_GAIN = 0.022;
const MAINS_HUM_GAIN = 0.0025;
const RAIN_GAIN = 0.035;
const PATTER_GAIN = 0.018;
const CITY_QUIET_GAIN = 0.006;
const CITY_BUSY_GAIN = 0.02;
const FADE_IN_SECONDS = 2.5;
const FADE_OUT_MS = 800;
const SCHEDULER_MS = 250;

// mean seconds between events at full activity / traffic / rain (randomised around these)
export const EVENT_INTERVALS = {
  chatter: [3, 8],
  equipmentBeep: [18, 45],
  coffee: [45, 110],
  car: [6, 16],
  horn: [60, 180],
  drip: [0.7, 2.2],
} as const;
type EventKind = keyof typeof EVENT_INTERVALS;

// rooms people talk in, weighted by repetition
const CHATTER_ROOMS: GridPoint[] = [
  ENGINEERING_ORIGIN,
  ENGINEERING_ORIGIN,
  HUDDLE_ORIGIN,
  BREAKROOM_ORIGIN,
  BOARDROOM_ORIGIN,
  RECEPTION_ORIGIN,
  NOC_ORIGIN,
];

let ambience: Ambience | null = null;
let desiredTension = 0;
let desiredRain = 0;
let desiredActivity = 1;
let desiredTraffic = 0.6;
const nextAt: Record<EventKind, number> = { chatter: 0, equipmentBeep: 0, coffee: 0, car: 0, horn: 0, drip: 0 };
const eventCounts: Record<EventKind, number> = { chatter: 0, equipmentBeep: 0, coffee: 0, car: 0, horn: 0, drip: 0 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clampTension = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);

function applyTension(a: Ambience) {
  const t = desiredTension;
  rampParam(a.hissGain.gain, lerp(HISS_BASE_GAIN, HISS_TENSE_GAIN, t), 0.8, a.ctx);
  rampParam(a.hissFilter.frequency, lerp(HISS_BASE_CUTOFF, HISS_TENSE_CUTOFF, t), 0.8, a.ctx);
  rampParam(a.fanGain.gain, lerp(FAN_BASE_GAIN, FAN_TENSE_GAIN, t), 0.8, a.ctx);
  a.fans.forEach((fan, i) => rampParam(fan.frequency, lerp(FAN_BASE_HZ[i], FAN_TENSE_HZ[i], t), 1.2, a.ctx));
}

function applyWeather(a: Ambience) {
  // rain fades in and out over a few seconds, like the visual layer
  rampParam(a.rainGain.gain, RAIN_GAIN * desiredRain, 1.5, a.ctx);
  rampParam(a.patterGain.gain, PATTER_GAIN * desiredRain, 1.5, a.ctx);
  // rain muffles the street a little
  const city = lerp(CITY_QUIET_GAIN, CITY_BUSY_GAIN, desiredTraffic) * (1 - 0.3 * desiredRain);
  rampParam(a.cityGain.gain, city, 2, a.ctx);
  rampParam(a.citySwellDepth.gain, city * 0.6, 2, a.ctx);
}

// --- scheduled events --------------------------------------------------------------------------

function nowMs(): number {
  return Date.now();
}

function rateFor(kind: EventKind): number {
  if (kind === "car" || kind === "horn") return desiredTraffic;
  if (kind === "drip") return desiredRain;
  return desiredActivity;
}

function schedule(kind: EventKind, from: number) {
  const [lo, hi] = EVENT_INTERVALS[kind];
  const rate = Math.max(0.05, rateFor(kind));
  // a tense office talks more
  const urgency = kind === "chatter" ? 1 - 0.4 * desiredTension : 1;
  nextAt[kind] = from + (between(lo, hi) * 1000 * urgency) / rate;
}

function jitterGrid(p: GridPoint, w = 3, d = 2): GridPoint {
  return { x: p.x + Math.random() * w, y: p.y + Math.random() * d };
}

function playAtGrid(kind: "chatter" | "equipmentBeep" | "coffee", p: GridPoint) {
  const world = gridToWorld(p.x, p.y);
  playAt(kind, world.x, world.y);
}

// A CAR PASSING ON THE DISTANT STREET: A BAND-PASSED NOISE SWELL THAT SWEEPS ACROSS THE STEREO FIELD
function playCarPass() {
  const v = beginVoice({ bus: "ambience", priority: PRIORITY.ambient, kind: "car", maxPerKind: 2 });
  const noise = getNoiseBuffer();
  if (!v || !noise) return;
  const { ctx } = v;
  try {
    const t0 = ctx.currentTime;
    const length = between(3, 5.5);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.9;
    band.frequency.setValueAtTime(between(160, 220), t0);
    band.frequency.linearRampToValueAtTime(between(420, 620), t0 + length / 2);
    band.frequency.linearRampToValueAtTime(between(150, 210), t0 + length);
    const env = ctx.createGain();
    const peak = between(0.012, 0.026);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + length / 2);
    env.gain.linearRampToValueAtTime(0.0001, t0 + length);
    src.connect(band);
    band.connect(env);
    const owned: AudioNode[] = [band, env];
    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      const dir = Math.random() < 0.5 ? -1 : 1;
      panner.pan.setValueAtTime(-0.7 * dir, t0);
      panner.pan.linearRampToValueAtTime(0.7 * dir, t0 + length);
      env.connect(panner);
      panner.connect(v.input);
      owned.push(panner);
    } else {
      env.connect(v.input);
    }
    attachSource(v, src, owned);
    src.start(t0, Math.random() * Math.max(0, noise.duration - 0.1));
    src.stop(t0 + length + 0.05);
  } catch {
    // decoration only
  }
}

// A DISTANT, MUFFLED HORN (TWO DETUNED SQUARE TONES BEHIND A LOW-PASS)
function playHorn() {
  const v = beginVoice({ bus: "ambience", priority: PRIORITY.ambient, kind: "horn", maxPerKind: 1, pan: between(-0.6, 0.6) });
  if (!v) return;
  const hz = pick([349, 392, 415]);
  const length = between(0.25, 0.6);
  for (const detune of [0, 1.06]) {
    playTone({ voice: v, freq: hz * (detune || 1), type: "square", duration: length, hold: length * 0.6, gain: 0.006, attack: 0.02, filter: { type: "lowpass", freq: 800 } });
  }
}

// A GUTTER DRIP NEAR THE WINDOWS WHILE IT RAINS
function playDrip() {
  const v = beginVoice({ bus: "ambience", priority: PRIORITY.ambient, kind: "drip", maxPerKind: 2, pan: between(-0.8, 0.8) });
  if (!v) return;
  const hz = between(1200, 2100);
  playTone({ voice: v, freq: hz, freqEnd: hz * 1.4, duration: 0.05, gain: 0.006, filter: { type: "lowpass", freq: 3000 } });
}

function fire(kind: EventKind) {
  eventCounts[kind] += 1;
  if (kind === "chatter") playAtGrid("chatter", jitterGrid(pick(CHATTER_ROOMS)));
  else if (kind === "equipmentBeep") playAtGrid("equipmentBeep", jitterGrid(SERVER_ROOM_ORIGIN, 6.5, 3));
  else if (kind === "coffee") playAtGrid("coffee", { x: BREAKROOM_ORIGIN.x + 1, y: BREAKROOM_ORIGIN.y + 0.5 });
  else if (kind === "car") playCarPass();
  else if (kind === "horn") playHorn();
  else playDrip();
}

// ONE SCHEDULER STEP: FIRE EVERY EVENT THAT IS DUE AND RESCHEDULE IT
export function tickAmbienceEvents(now = nowMs()) {
  if (!ambience) return;
  for (const kind of Object.keys(nextAt) as EventKind[]) {
    const rate = rateFor(kind);
    if (rate <= 0.01) {
      // dormant: check again soon so a rise in rate is picked up quickly
      nextAt[kind] = Math.max(nextAt[kind], now);
      continue;
    }
    if (nextAt[kind] === 0) {
      schedule(kind, now);
      continue;
    }
    if (now < nextAt[kind]) continue;
    fire(kind);
    schedule(kind, now);
  }
}

// --- lifecycle ---------------------------------------------------------------------------------

function loopNoise(ctx: AudioContext, noise: AudioBuffer, a: { sources: AudioScheduledSourceNode[] }): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  a.sources.push(src);
  return src;
}

function filter(ctx: AudioContext, type: BiquadFilterType, freq: number, q?: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  if (q !== undefined) f.Q.value = q;
  return f;
}

function gainNode(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

// START THE BEDS AND THE EVENT SCHEDULER (IDEMPOTENT); NEEDS THE AUDIO CONTEXT, SO IT WAITS FOR
// THE FIRST USER GESTURE
export function startDatacenterAmbience() {
  if (ambience) return;
  try {
    const output = getBusOutput("ambience");
    const noise = getNoiseBuffer();
    if (!output || !noise) return;
    const { ctx, out } = output;
    const parts = { sources: [] as AudioScheduledSourceNode[], nodes: [] as AudioNode[] };
    const keep = <T extends AudioNode>(n: T): T => {
      parts.nodes.push(n);
      return n;
    };

    const level = keep(ctx.createGain());
    level.gain.setValueAtTime(0.0001, ctx.currentTime);
    level.gain.linearRampToValueAtTime(AMBIENCE_LEVEL, ctx.currentTime + FADE_IN_SECONDS);
    level.connect(out);

    // room tone: low air handling rumble and a faint 120 Hz fluorescent/mains hum
    const room = loopNoise(ctx, noise, parts);
    const roomLow = keep(filter(ctx, "lowpass", 220));
    const roomHigh = keep(filter(ctx, "highpass", 55));
    const roomGain = keep(gainNode(ctx, ROOM_TONE_GAIN));
    room.connect(roomLow);
    roomLow.connect(roomHigh);
    roomHigh.connect(roomGain);
    roomGain.connect(level);
    const mains = ctx.createOscillator();
    mains.type = "sine";
    mains.frequency.value = 120;
    parts.sources.push(mains);
    const mainsGain = keep(gainNode(ctx, MAINS_HUM_GAIN));
    mains.connect(mainsGain);
    mainsGain.connect(level);

    // server ventilation: hiss + two fan drones
    const hiss = loopNoise(ctx, noise, parts);
    const hissFilter = keep(filter(ctx, "lowpass", HISS_BASE_CUTOFF));
    const hissGain = keep(gainNode(ctx, HISS_BASE_GAIN));
    hiss.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(level);
    const fanFilter = keep(filter(ctx, "lowpass", 240));
    const fanGain = keep(gainNode(ctx, FAN_BASE_GAIN));
    fanFilter.connect(fanGain);
    fanGain.connect(level);
    const fans = FAN_BASE_HZ.map((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = hz;
      osc.detune.value = i === 0 ? -6 : 7;
      osc.connect(fanFilter);
      parts.sources.push(osc);
      return osc;
    });

    // rain: a broadband wash plus a band-limited patter whose level flutters (two slow lfos)
    const rain = loopNoise(ctx, noise, parts);
    const rainHigh = keep(filter(ctx, "highpass", 900));
    const rainLow = keep(filter(ctx, "lowpass", 7000));
    const rainGain = keep(gainNode(ctx, 0));
    rain.connect(rainHigh);
    rainHigh.connect(rainLow);
    rainLow.connect(rainGain);
    rainGain.connect(level);
    const patter = loopNoise(ctx, noise, parts);
    const patterBand = keep(filter(ctx, "bandpass", 2600, 0.8));
    const patterAmp = keep(gainNode(ctx, 0.6));
    const patterGain = keep(gainNode(ctx, 0));
    patter.connect(patterBand);
    patterBand.connect(patterAmp);
    patterAmp.connect(patterGain);
    patterGain.connect(level);
    for (const [hz, depth] of [[6.7, 0.25], [10.9, 0.15]] as const) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = hz;
      const d = keep(gainNode(ctx, depth));
      lfo.connect(d);
      d.connect(patterAmp.gain);
      parts.sources.push(lfo);
    }

    // distant city: a low rumble that breathes slowly
    const city = loopNoise(ctx, noise, parts);
    const cityLow = keep(filter(ctx, "lowpass", 300));
    const cityGain = keep(gainNode(ctx, CITY_QUIET_GAIN));
    const citySwellDepth = keep(gainNode(ctx, CITY_QUIET_GAIN * 0.6));
    city.connect(cityLow);
    cityLow.connect(cityGain);
    cityGain.connect(level);
    const swell = ctx.createOscillator();
    swell.type = "sine";
    swell.frequency.value = 0.07;
    swell.connect(citySwellDepth);
    citySwellDepth.connect(cityGain.gain);
    parts.sources.push(swell);

    const a: Ambience = {
      ctx,
      level,
      hissGain,
      hissFilter,
      fanGain,
      fans,
      rainGain,
      patterGain,
      cityGain,
      citySwellDepth,
      sources: parts.sources,
      nodes: parts.nodes,
      timer: null,
    };
    a.sources.forEach((s) => s.start());
    ambience = a;
    applyTension(a);
    applyWeather(a);
    for (const kind of Object.keys(nextAt) as EventKind[]) nextAt[kind] = 0;
    a.timer = setInterval(() => tickAmbienceEvents(), SCHEDULER_MS);
  } catch {
    ambience = null;
    // audio unsupported or blocked; the bed is decoration only
  }
}

// TIGHTEN THE BED WITH THE OPERATION'S TENSION (0 = calm machine room, 1 = everything screaming)
export function setAmbienceTension(tension: number) {
  desiredTension = clampTension(tension);
  setChatterUrgency(desiredTension);
  if (ambience) applyTension(ambience);
}

// RAIN LEVEL (0 = DRY .. 1 = DOWNPOUR), FROM THE IN-GAME WEATHER
export function setAmbienceRain(rain: number) {
  const next = clampTension(rain);
  if (next === desiredRain) return;
  desiredRain = next;
  if (ambience) applyWeather(ambience);
}

// STREET TRAFFIC (0 = NIGHT .. 1 = RUSH HOUR): THE RUMBLE LEVEL AND HOW OFTEN CARS PASS
export function setAmbienceTraffic(traffic: number) {
  const next = clampTension(traffic);
  if (next === desiredTraffic) return;
  desiredTraffic = next;
  if (ambience) applyWeather(ambience);
}

// OFFICE LIFE (0 = NOBODY AROUND .. 1 = FULL FLOOR): HOW OFTEN CHATTER, BEEPS AND COFFEE HAPPEN
export function setAmbienceActivity(activity: number) {
  desiredActivity = clampTension(activity);
}

// FADE THE BEDS OUT, STOP THE SCHEDULER AND TEAR DOWN EVERY NODE
export function stopDatacenterAmbience() {
  const a = ambience;
  if (!a) return;
  ambience = null;
  if (a.timer) clearInterval(a.timer);
  try {
    rampParam(a.level.gain, 0, 0.15, a.ctx);
  } catch {
    // context already closed
  }
  setTimeout(() => {
    for (const src of a.sources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    for (const node of [...a.sources, ...a.nodes]) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
  }, FADE_OUT_MS);
}

export function isAmbiencePlaying(): boolean {
  return ambience !== null;
}

export interface AmbienceDebug {
  playing: boolean;
  tension: number;
  rain: number;
  traffic: number;
  activity: number;
  events: Record<EventKind, number>;
}

export function getAmbienceDebug(): AmbienceDebug {
  return {
    playing: ambience !== null,
    tension: desiredTension,
    rain: desiredRain,
    traffic: desiredTraffic,
    activity: desiredActivity,
    events: { ...eventCounts },
  };
}
