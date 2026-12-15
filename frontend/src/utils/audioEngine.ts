// shared web audio graph: ONE lazily created AudioContext, the mixing buses, the voice manager and
// the synth primitives (enveloped oscillators and filtered noise bursts) every sound is built from.
//
//   music    -> music duck    -+
//   ambience -> ambience duck -+
//   ui ------------------------+-> master (volume x mute) -> rumble cut -> comfort shelf -> limiter -> out
//   alerts (+ siren / heartbeat loop sub-buses) ---------+
//   sfx -------------------------------------------------+
//
// Every one-shot is a VOICE: one gain (and an optional stereo panner) that owns the oscillators and
// noise sources of a single sound. Voices are capped per category; when a category is full the
// lowest-priority, oldest voice is stolen (faded in a few ms). A new voice that is lower priority
// than everything playing is dropped instead. Critical voices always win and briefly duck the
// music and ambience beds. Volumes come from useAudioStore (one GainNode per bus).
//
// No audio files, no dependencies; everything degrades silently when web audio is unavailable
// (jsdom, locked-down browsers, autoplay policy before the first gesture).

import { useAudioStore, type AudioBusId } from "../store/useAudioStore";

type OscType = OscillatorNode["type"];

// the categories a one-shot voice can belong to (music is never a one-shot)
export type VoiceCategory = "ui" | "alerts" | "sfx" | "ambience";
export type LoopBus = "siren" | "heartbeat";
// where a voice is routed: a category bus, or one of the alert loop sub-buses
export type SfxBus = VoiceCategory | LoopBus;

export const PRIORITY = { ambient: 0, low: 1, normal: 2, high: 3, critical: 4 } as const;
export type Priority = (typeof PRIORITY)[keyof typeof PRIORITY];

// simultaneous voices per category
export const VOICE_CAPS: Record<VoiceCategory, number> = { ui: 6, alerts: 4, sfx: 14, ambience: 10 };
// global safety net on scheduled one-shot sources (a voice owns several); critical voices ignore it
export const MAX_ONE_SHOT_SOURCES = 72;
// the pads sit well below the effects, so the music slider maps onto a quieter bus
export const MUSIC_BUS_SCALE = 0.5;
// how far music and ambience dip under a critical alert, and for how long by default
export const BED_DUCK_LEVEL = 0.35;
export const CRITICAL_DUCK_MS = 1800;

const BED_DUCK_ATTACK_TC = 0.04;
const BED_DUCK_RELEASE_TC = 0.45;
const BUS_RAMP_SECONDS = 0.03;
const STEAL_FADE_TC = 0.006;
// master EQ (see buildGraph)
const MASTER_RUMBLE_CUT_HZ = 30;
const MASTER_SHELF_HZ = 6500;
const MASTER_SHELF_DB = -2.5;
const SILENT = 0.0001;

export interface FilterSpec {
  type: BiquadFilterType;
  freq: number;
  // when set the cutoff sweeps (exponentially) from `freq` to `freqEnd` over the sound
  freqEnd?: number;
  q?: number;
}

export interface ToneOptions {
  freq: number;
  type?: OscType;
  start?: number;
  duration: number;
  gain?: number;
  // seconds to reach the peak; a few ms by default so the onset never clicks
  attack?: number;
  // seconds the peak is held before the exponential decay
  hold?: number;
  freqEnd?: number;
  detune?: number;
  filter?: FilterSpec;
  // used only when no voice is given: a one-off voice is opened on this bus
  bus?: SfxBus;
  voice?: Voice | null;
}

export interface NoiseOptions {
  start?: number;
  duration: number;
  gain?: number;
  attack?: number;
  filter?: FilterSpec;
  // a second filter in series (formants, band-limited textures)
  filter2?: FilterSpec;
  bus?: SfxBus;
  voice?: Voice | null;
}

export interface VoiceOptions {
  bus: SfxBus;
  priority?: Priority;
  // a tag (e.g. "footstep") used for per-kind limits and diagnostics
  kind?: string;
  // drop the new voice when this many voices of the same kind are already sounding
  maxPerKind?: number;
  // stereo position -1 (left) .. 1 (right); a StereoPannerNode is inserted only when set
  pan?: number;
  // linear voice gain, e.g. the distance attenuation of a spatial sound
  gain?: number;
  // duck music + ambience for this long; critical voices always duck (CRITICAL_DUCK_MS by default)
  duckMs?: number;
}

// a sounding one-shot. Connect custom graphs to `input`; register their sources with attachSource
export interface Voice {
  readonly id: number;
  readonly ctx: AudioContext;
  readonly category: VoiceCategory;
  readonly priority: Priority;
  readonly kind: string | null;
  readonly input: AudioNode;
}

interface VoiceState extends Voice {
  out: GainNode;
  panner: StereoPannerNode | null;
  sources: Set<AudioScheduledSourceNode>;
  alive: boolean;
}

type MixBus = Exclude<AudioBusId, "master">;

interface AudioGraph {
  ctx: AudioContext;
  master: GainNode;
  limiter: DynamicsCompressorNode;
  buses: Record<MixBus, GainNode>;
  ducks: { music: GainNode; ambience: GainNode };
  loops: Record<LoopBus, GainNode>;
  noise: AudioBuffer | null;
}

const hasWindow = typeof window !== "undefined";

let graph: AudioGraph | null = null;
let gestureSeen = false;
let unsupported = false;
let contextsCreated = 0;
let voiceSeq = 0;
let stolenVoices = 0;
let droppedVoices = 0;
let bedDuckUntilMs = 0;
// remembered so the legacy music-only unmute can restore the level the player had
let musicBeforeMute = 0.5;
const liveSources = new Set<AudioScheduledSourceNode>();
const oneShotSources = new Set<AudioScheduledSourceNode>();
const voices: VoiceState[] = [];
const loopSilenced: Record<LoopBus, boolean> = { siren: false, heartbeat: false };
const lastPlayedAt = new Map<string, number>();

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

// --- settings (all backed by useAudioStore) ----------------------------------------------------

function mix() {
  return useAudioStore.getState();
}

// LEGACY: THE EFFECTS VOLUME (SFX BUS) AND THE MASTER MUTE STATE
export function getAudioSettings(): { volume: number; muted: boolean } {
  const s = mix();
  return { volume: s.volumes.sfx, muted: s.muted };
}

// LEGACY: THE OLD SINGLE "SOUND EFFECTS" SLIDER. SETS THE SFX, INTERFACE AND ALERT BUSES TOGETHER
export function setMasterVolume(volume: number) {
  const s = mix();
  s.setVolume("sfx", volume);
  s.setVolume("ui", volume);
  s.setVolume("alerts", volume);
}

// SET ONE BUS (0-1), PERSISTED ACROSS SESSIONS AND APPLIED LIVE
export function setBusVolume(bus: AudioBusId, volume: number) {
  mix().setVolume(bus, volume);
}

// TOGGLE MASTER MUTE (SILENCES EVERYTHING), PERSISTED ACROSS SESSIONS
export function setMuted(next: boolean) {
  mix().setMuted(next);
}

export function isAudioMuted(): boolean {
  return mix().muted;
}

export function setAudioMuted(next: boolean) {
  setMuted(next);
}

// LEGACY: MUSIC VOLUME AND WHETHER IT IS SILENT
export function getMusicSettings(): { volume: number; muted: boolean } {
  const v = mix().volumes.music;
  return { volume: v, muted: v === 0 };
}

export function setMusicVolume(volume: number) {
  mix().setVolume("music", volume);
}

// LEGACY MUSIC-ONLY MUTE: SILENCES THE MUSIC BUS, UNMUTING RESTORES THE PREVIOUS LEVEL
export function setMusicMuted(next: boolean) {
  const current = mix().volumes.music;
  if (next) {
    if (current > 0) musicBeforeMute = current;
    mix().setVolume("music", 0);
  } else if (current === 0) {
    mix().setVolume("music", musicBeforeMute > 0 ? musicBeforeMute : 0.5);
  }
}

// WHAT EACH BUS SHOULD CURRENTLY BE AT, DERIVED PURELY FROM THE SETTINGS
export function computeBusTargets(): Record<AudioBusId, number> {
  const { volumes, muted } = mix();
  return {
    master: muted ? 0 : volumes.master,
    music: volumes.music * MUSIC_BUS_SCALE,
    ambience: volumes.ambience,
    ui: volumes.ui,
    alerts: volumes.alerts,
    sfx: volumes.sfx,
  };
}

// FALSE WHEN NOTHING ON THIS CATEGORY COULD BE HEARD (MUTED, MASTER OR BUS AT ZERO)
export function isCategoryAudible(category: VoiceCategory): boolean {
  const t = computeBusTargets();
  return t.master > 0 && t[category] > 0;
}

// --- param helpers ----------------------------------------------------------------------------

// SMOOTHLY MOVE A PARAM TO A TARGET FROM WHEREVER IT CURRENTLY IS (NO CLICKS, SAFE TO CALL OFTEN)
export function rampParam(param: AudioParam, target: number, timeConstant: number, ctx: AudioContext) {
  const t = ctx.currentTime;
  try {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
  } catch {
    // very old engines; the target ramp below still works
  }
  param.setTargetAtTime(target, t, Math.max(0.001, timeConstant));
}

function applyBusGains() {
  if (!graph) return;
  const targets = computeBusTargets();
  const { ctx } = graph;
  rampParam(graph.master.gain, targets.master, BUS_RAMP_SECONDS, ctx);
  for (const bus of Object.keys(graph.buses) as MixBus[]) {
    rampParam(graph.buses[bus].gain, targets[bus], BUS_RAMP_SECONDS, ctx);
  }
}

useAudioStore.subscribe(() => applyBusGains());

// --- context lifecycle ------------------------------------------------------------------------

type ContextCtor = typeof AudioContext;

// Safari (desktop and iOS) still only exposes the constructor under its vendor-prefixed name
function resolveContextCtor(): ContextCtor | null {
  const g = globalThis as typeof globalThis & { AudioContext?: ContextCtor; webkitAudioContext?: ContextCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  try {
    const length = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  } catch {
    return null;
  }
}

function buildGraph(Ctor: ContextCtor): AudioGraph {
  const ctx = new Ctor();
  contextsCreated += 1;
  const targets = computeBusTargets();

  const master = ctx.createGain();
  master.gain.value = targets.master;
  // soft limiter so a stack of simultaneous stingers never clips
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 12;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.22;
  // master EQ ahead of the limiter: drop sub-bass rumble nothing in the game needs (it only eats
  // headroom) and take a little edge off the bright alarm tones, so a stack of stingers stays
  // comfortable instead of piercing. both run before the limiter so it sees the final spectrum
  const rumbleCut = ctx.createBiquadFilter();
  rumbleCut.type = "highpass";
  rumbleCut.frequency.value = MASTER_RUMBLE_CUT_HZ;
  const comfortShelf = ctx.createBiquadFilter();
  comfortShelf.type = "highshelf";
  comfortShelf.frequency.value = MASTER_SHELF_HZ;
  comfortShelf.gain.value = MASTER_SHELF_DB;
  master.connect(rumbleCut);
  rumbleCut.connect(comfortShelf);
  comfortShelf.connect(limiter);
  limiter.connect(ctx.destination);

  const bus = (name: MixBus) => {
    const node = ctx.createGain();
    node.gain.value = targets[name];
    return node;
  };
  // the beds pass through a duck stage so a critical alert can push them down without touching
  // the player's volume setting
  const music = bus("music");
  const musicDuck = ctx.createGain();
  music.connect(musicDuck);
  musicDuck.connect(master);
  const ambience = bus("ambience");
  const ambienceDuck = ctx.createGain();
  ambience.connect(ambienceDuck);
  ambienceDuck.connect(master);
  const ui = bus("ui");
  const alerts = bus("alerts");
  const sfx = bus("sfx");
  ui.connect(master);
  alerts.connect(master);
  sfx.connect(master);

  // the looping alarms get their own sub-buses so they can be cut instantly when the game stops
  const siren = ctx.createGain();
  const heartbeat = ctx.createGain();
  siren.connect(alerts);
  heartbeat.connect(alerts);

  return {
    ctx,
    master,
    limiter,
    buses: { music, ambience, ui, alerts, sfx },
    ducks: { music: musicDuck, ambience: ambienceDuck },
    loops: { siren, heartbeat },
    noise: createNoiseBuffer(ctx),
  };
}

function resumeContext(ctx: AudioContext) {
  if (ctx.state !== "suspended") return;
  try {
    void Promise.resolve(ctx.resume()).catch(() => {});
  } catch {
    // resume is best-effort; the next gesture retries
  }
}

function ensureGraph(): AudioGraph | null {
  if (graph) {
    resumeContext(graph.ctx);
    return graph;
  }
  // creating the context before any gesture only earns a console warning and a dead context
  if (!gestureSeen || unsupported) return null;
  const Ctor = resolveContextCtor();
  if (!Ctor) {
    unsupported = true;
    return null;
  }
  try {
    graph = buildGraph(Ctor);
    resumeContext(graph.ctx);
  } catch {
    graph = null;
  }
  return graph;
}

// MARK THE AUTOPLAY GESTURE AS SEEN, CREATE THE SHARED CONTEXT IF NEEDED AND RESUME IT
export function unlockAudio(): AudioContext | null {
  gestureSeen = true;
  return ensureGraph()?.ctx ?? null;
}

function installGestureUnlock() {
  if (!hasWindow) return;
  const unlock = () => {
    unlockAudio();
  };
  for (const evt of ["pointerdown", "keydown", "touchend"]) {
    window.addEventListener(evt, unlock, { capture: true, passive: true });
  }
}
installGestureUnlock();

// --- access for the music and ambience engines ------------------------------------------------

export function getMusicOutput(): { ctx: AudioContext; out: GainNode } | null {
  return getBusOutput("music");
}

// THE INPUT OF A BED BUS, FOR CONTINUOUS LAYERS THAT ARE NOT ONE-SHOT VOICES
export function getBusOutput(bus: "music" | "ambience"): { ctx: AudioContext; out: GainNode } | null {
  const g = ensureGraph();
  return g ? { ctx: g.ctx, out: g.buses[bus] } : null;
}

export function getNoiseBuffer(): AudioBuffer | null {
  return graph?.noise ?? null;
}

// TRACK A SOURCE SO ITS NODES ARE DISCONNECTED THE MOMENT IT ENDS (NO LEAKED NODES). One-shot
// sources count toward MAX_ONE_SHOT_SOURCES; a voice, when given, is released with its last source
export function trackSource(source: AudioScheduledSourceNode, extra: AudioNode[] = [], oneShot = true, voice?: Voice) {
  liveSources.add(source);
  if (oneShot) oneShotSources.add(source);
  const owner = voice as VoiceState | undefined;
  owner?.sources.add(source);
  source.onended = () => {
    liveSources.delete(source);
    oneShotSources.delete(source);
    for (const node of [source, ...extra]) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
    if (owner && owner.sources.delete(source) && owner.alive && owner.sources.size === 0) releaseVoice(owner);
  };
}

// REGISTER A SOURCE OF A CUSTOM GRAPH BUILT ON A VOICE'S INPUT
export function attachSource(voice: Voice, source: AudioScheduledSourceNode, extra: AudioNode[] = []) {
  trackSource(source, extra, true, voice);
}

// --- voices -----------------------------------------------------------------------------------

function categoryOf(bus: SfxBus): VoiceCategory {
  return bus === "siren" || bus === "heartbeat" ? "alerts" : bus;
}

function resolveBus(g: AudioGraph, bus: SfxBus): GainNode {
  if (bus === "siren" || bus === "heartbeat") {
    if (loopSilenced[bus]) {
      loopSilenced[bus] = false;
      rampParam(g.loops[bus].gain, 1, 0.01, g.ctx);
    }
    return g.loops[bus];
  }
  return g.buses[bus];
}

function disconnectQuietly(nodes: (AudioNode | null)[]) {
  for (const node of nodes) {
    if (!node) continue;
    try {
      node.disconnect();
    } catch {
      // already disconnected
    }
  }
}

function removeVoice(v: VoiceState) {
  v.alive = false;
  const i = voices.indexOf(v);
  if (i >= 0) voices.splice(i, 1);
}

function releaseVoice(v: VoiceState) {
  removeVoice(v);
  disconnectQuietly([v.panner, v.out]);
}

// FADE A VOICE OUT IN A FEW MS AND STOP ITS SOURCES; ITS SLOT IS FREE IMMEDIATELY
function stealVoice(v: VoiceState) {
  removeVoice(v);
  stolenVoices += 1;
  const { ctx } = v;
  try {
    rampParam(v.out.gain, 0, STEAL_FADE_TC, ctx);
  } catch {
    // context gone
  }
  const stopAt = ctx.currentTime + STEAL_FADE_TC * 6;
  for (const src of v.sources) {
    liveSources.delete(src);
    oneShotSources.delete(src);
    try {
      src.stop(stopAt);
    } catch {
      // not started or already stopped
    }
  }
  setTimeout(() => disconnectQuietly([v.panner, v.out]), 120);
}

// THE VOICE TO GIVE UP FOR A NEW ONE OF `priority`: LOWEST PRIORITY FIRST, THEN OLDEST. A CANDIDATE
// MUST NOT OUTRANK THE NEWCOMER, SO A QUIET HOVER NEVER CUTS AN ALARM
export function pickVictim<T extends { id: number; priority: number }>(list: T[], priority: number): T | null {
  let best: T | null = null;
  for (const v of list) {
    if (v.priority > priority) continue;
    if (!best || v.priority < best.priority || (v.priority === best.priority && v.id < best.id)) best = v;
  }
  return best;
}

function makeRoom(category: VoiceCategory, priority: Priority): boolean {
  const inCategory = voices.filter((v) => v.category === category);
  if (inCategory.length >= VOICE_CAPS[category]) {
    const victim = pickVictim(inCategory, priority);
    if (!victim) return false;
    stealVoice(victim);
  }
  if (oneShotSources.size >= MAX_ONE_SHOT_SOURCES && priority < PRIORITY.critical) {
    const victim = pickVictim(voices, priority);
    if (!victim) return false;
    stealVoice(victim);
  }
  return true;
}

// OPEN A VOICE: NULL WHEN AUDIO IS LOCKED / MUTED / SILENT ON THAT BUS, OR WHEN THE VOICE LOST THE
// PRIORITY CONTEST. Sounds build their nodes on `voice.input` (or pass `voice` to playTone/playNoise)
export function beginVoice(o: VoiceOptions): Voice | null {
  const category = categoryOf(o.bus);
  const priority = o.priority ?? PRIORITY.normal;
  if (!isCategoryAudible(category)) return null;
  const g = ensureGraph();
  if (!g || g.ctx.state === "closed") return null;
  const kind = o.kind ?? null;
  if (kind && o.maxPerKind !== undefined && voices.filter((v) => v.kind === kind).length >= o.maxPerKind) {
    droppedVoices += 1;
    return null;
  }
  if (!makeRoom(category, priority)) {
    droppedVoices += 1;
    return null;
  }
  try {
    const { ctx } = g;
    const out = ctx.createGain();
    out.gain.value = clamp(o.gain ?? 1, 0, 4);
    let input: AudioNode = out;
    let panner: StereoPannerNode | null = null;
    if (o.pan !== undefined && Number.isFinite(o.pan) && typeof ctx.createStereoPanner === "function") {
      panner = ctx.createStereoPanner();
      panner.pan.value = clamp(o.pan, -1, 1);
      panner.connect(out);
      input = panner;
    }
    out.connect(resolveBus(g, o.bus));
    voiceSeq += 1;
    const v: VoiceState = { id: voiceSeq, ctx, category, priority, kind, input, out, panner, sources: new Set(), alive: true };
    voices.push(v);
    // a voice whose sound scheduled nothing (every node failed) must not hold its slot
    queueMicrotask(() => {
      if (v.alive && v.sources.size === 0) releaseVoice(v);
    });
    if (priority >= PRIORITY.critical || o.duckMs) duckBeds(o.duckMs ?? CRITICAL_DUCK_MS);
    return v;
  } catch {
    return null;
  }
}

function isAlive(v: Voice): boolean {
  return (v as VoiceState).alive;
}

// --- bed ducking ------------------------------------------------------------------------------

// PUSH MUSIC AND AMBIENCE DOWN FOR `ms`, THEN LET THEM SWELL BACK (OVERLAPPING CALLS EXTEND IT)
export function duckBeds(ms = CRITICAL_DUCK_MS) {
  const g = graph;
  if (!g) return;
  const now = nowMs();
  bedDuckUntilMs = Math.max(bedDuckUntilMs, now + ms);
  const remaining = (bedDuckUntilMs - now) / 1000;
  for (const duck of [g.ducks.music, g.ducks.ambience]) {
    rampParam(duck.gain, BED_DUCK_LEVEL, BED_DUCK_ATTACK_TC, g.ctx);
    duck.gain.setTargetAtTime(1, g.ctx.currentTime + remaining, BED_DUCK_RELEASE_TC);
  }
}

export function areBedsDucked(): boolean {
  return nowMs() < bedDuckUntilMs;
}

// --- one-shot primitives ----------------------------------------------------------------------

function makeFilter(ctx: AudioContext, spec: FilterSpec, t0: number, t1: number): BiquadFilterNode {
  const filter = ctx.createBiquadFilter();
  filter.type = spec.type;
  filter.frequency.setValueAtTime(spec.freq, t0);
  if (spec.freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqEnd), t1);
  if (spec.q !== undefined) filter.Q.value = spec.q;
  return filter;
}

function applyEnvelope(param: AudioParam, t0: number, t1: number, peak: number, attack: number, hold: number) {
  param.setValueAtTime(SILENT, t0);
  param.linearRampToValueAtTime(peak, t0 + attack);
  if (hold > 0) param.setValueAtTime(peak, t0 + attack + hold);
  param.exponentialRampToValueAtTime(SILENT, Math.max(t1, t0 + attack + hold + 0.005));
}

function voiceFor(o: { voice?: Voice | null; bus?: SfxBus }): Voice | null {
  if (o.voice === null) return null;
  if (o.voice) return isAlive(o.voice) ? o.voice : null;
  return beginVoice({ bus: o.bus ?? "sfx" });
}

// ONE ENVELOPED OSCILLATOR NOTE, OPTIONALLY SWEPT AND FILTERED
export function playTone(o: ToneOptions) {
  const v = voiceFor(o);
  if (!v) return;
  try {
    const { ctx } = v;
    const t0 = ctx.currentTime + (o.start ?? 0);
    const t1 = t0 + o.duration;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t1);
    if (o.detune) osc.detune.value = o.detune;

    const env = ctx.createGain();
    applyEnvelope(env.gain, t0, t1, o.gain ?? 0.08, o.attack ?? 0.004, o.hold ?? 0);

    const owned: AudioNode[] = [env];
    let tail: AudioNode = osc;
    if (o.filter) {
      const filter = makeFilter(ctx, o.filter, t0, t1);
      tail.connect(filter);
      tail = filter;
      owned.push(filter);
    }
    tail.connect(env);
    env.connect(v.input);
    trackSource(osc, owned, true, v);
    osc.start(t0);
    osc.stop(t1 + 0.03);
  } catch {
    // audio unsupported or blocked; effects are decoration only
  }
}

// ONE FILTERED NOISE BURST (CLICKS, THUDS, WHOOSHES, MURMURS)
export function playNoise(o: NoiseOptions) {
  const v = voiceFor(o);
  if (!v || !graph?.noise) return;
  try {
    const { ctx } = v;
    const noise = graph.noise;
    const t0 = ctx.currentTime + (o.start ?? 0);
    const t1 = t0 + o.duration;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;

    const env = ctx.createGain();
    applyEnvelope(env.gain, t0, t1, o.gain ?? 0.05, o.attack ?? 0.002, 0);

    const owned: AudioNode[] = [env];
    let tail: AudioNode = src;
    for (const spec of [o.filter, o.filter2]) {
      if (!spec) continue;
      const filter = makeFilter(ctx, spec, t0, t1);
      tail.connect(filter);
      tail = filter;
      owned.push(filter);
    }
    tail.connect(env);
    env.connect(v.input);
    trackSource(src, owned, true, v);
    const offset = Math.random() * Math.max(0, noise.duration - o.duration - 0.1);
    src.start(t0, offset);
    src.stop(t1 + 0.03);
  } catch {
    // audio unsupported or blocked; effects are decoration only
  }
}

// CUT A LOOPING ALARM'S ALREADY-SCHEDULED TAIL RIGHT AWAY (PAUSE, MENUS, GAME OVER)
export function silenceLoop(bus: LoopBus) {
  if (!graph || loopSilenced[bus]) return;
  loopSilenced[bus] = true;
  rampParam(graph.loops[bus].gain, 0, 0.03, graph.ctx);
}

// TRUE (AND RECORDS THE HIT) WHEN `key` HAS NOT FIRED WITHIN THE LAST `minGapMs`
export function allowRate(key: string, minGapMs: number): boolean {
  const now = nowMs();
  const last = lastPlayedAt.get(key);
  if (last !== undefined && now - last < minGapMs) return false;
  lastPlayedAt.set(key, now);
  return true;
}

// --- debug ------------------------------------------------------------------------------------

export interface AudioEngineDebug {
  contextCreated: boolean;
  contextState: string;
  contextsCreated: number;
  muted: boolean;
  musicMuted: boolean;
  busGains: Record<AudioBusId, number>;
  activeNodes: number;
  oneShotSources: number;
  voices: Record<VoiceCategory, number>;
  stolenVoices: number;
  droppedVoices: number;
  bedsDucked: boolean;
}

export function getEngineDebug(): AudioEngineDebug {
  const perCategory: Record<VoiceCategory, number> = { ui: 0, alerts: 0, sfx: 0, ambience: 0 };
  for (const v of voices) perCategory[v.category] += 1;
  const targets = computeBusTargets();
  return {
    contextCreated: graph !== null,
    contextState: graph?.ctx.state ?? "none",
    contextsCreated,
    muted: mix().muted,
    musicMuted: targets.music === 0,
    busGains: targets,
    activeNodes: liveSources.size,
    oneShotSources: oneShotSources.size,
    voices: perCategory,
    stolenVoices,
    droppedVoices,
    bedsDucked: areBedsDucked(),
  };
}

// TEST / DIAGNOSTIC ACCESS TO THE BUS NODES (NULL BEFORE THE FIRST GESTURE)
export function getGraphNodes(): Pick<AudioGraph, "master" | "buses" | "ducks" | "loops"> | null {
  return graph ? { master: graph.master, buses: graph.buses, ducks: graph.ducks, loops: graph.loops } : null;
}

// THE LIVE VOICES (ID, CATEGORY, PRIORITY, KIND), OLDEST FIRST
export function getActiveVoices(): { id: number; category: VoiceCategory; priority: Priority; kind: string | null }[] {
  return voices.map(({ id, category, priority, kind }) => ({ id, category, priority, kind }));
}
