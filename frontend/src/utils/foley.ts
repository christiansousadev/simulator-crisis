// world foley: the small sounds of people working in the office (steps, keys, mice, doors, chairs,
// the coffee machine, equipment chirps, distant chatter). Each definition draws one sound into an
// already opened voice, so placement (pan / distance gain), limits and priorities are decided by the
// caller (sfx.ts). Every sound has random spread and round-robin variants so repeats never match.

import { PRIORITY, playNoise, playTone, type Priority, type Voice, type VoiceCategory } from "./audioEngine";
import { between, detuneRatio, pick, roundRobin, vary } from "./audioVariation";

export type FoleyKind =
  | "footstep"
  | "typing"
  | "mouseClick"
  | "door"
  | "chair"
  | "coffee"
  | "equipmentBeep"
  | "chatter";

export interface FoleyRule {
  bus: Extract<VoiceCategory, "sfx" | "ambience">;
  priority: Priority;
  // at most one emit of this kind per window (sfx.emit); 20 walkers still give one footstep at a time
  minGapMs: number;
  // at most this many of this kind sounding together
  maxVoices: number;
  play: (v: Voice) => void;
}

// ONE KEY: A BRIGHT PLASTIC TICK OVER A SOFT THOCK (THE SPACE BAR IS DEEPER)
export function keystroke(v: Voice, at: number, level = 1, space = false) {
  playNoise({ voice: v, start: at, duration: 0.014, gain: 0.03 * level, filter: { type: "bandpass", freq: between(2800, 4300), q: 1.4 } });
  playNoise({
    voice: v,
    start: at,
    duration: space ? 0.04 : 0.025,
    gain: (space ? 0.05 : 0.035) * level,
    filter: { type: "lowpass", freq: space ? between(420, 560) : between(700, 1150) },
  });
}

function footstep(v: Voice) {
  // four soles: each its own body and heel colour, chosen round robin
  const variants = [
    { body: 420, heel: 2600 },
    { body: 370, heel: 3100 },
    { body: 480, heel: 2300 },
    { body: 340, heel: 2900 },
  ];
  const s = variants[roundRobin("footstep", variants.length)];
  const level = vary(1, 0.18);
  playNoise({ voice: v, duration: vary(0.065, 0.15), gain: 0.05 * level, attack: 0.004, filter: { type: "lowpass", freq: vary(s.body, 0.08) } });
  playNoise({ voice: v, duration: 0.012, gain: 0.012 * level, filter: { type: "highpass", freq: vary(s.heel, 0.1) } });
}

function typing(v: Voice) {
  const keys = 3 + Math.floor(Math.random() * 5);
  let at = 0;
  for (let i = 0; i < keys; i++) {
    keystroke(v, at, vary(0.8, 0.25), i > 1 && Math.random() < 0.15);
    at += between(0.065, 0.15);
  }
}

function mouseClick(v: Voice) {
  const level = vary(1, 0.15);
  const click = (at: number, l: number) => {
    playNoise({ voice: v, start: at, duration: 0.006, gain: 0.025 * l, filter: { type: "highpass", freq: vary(3600, 0.1) } });
    playNoise({ voice: v, start: at, duration: 0.01, gain: 0.02 * l, filter: { type: "bandpass", freq: vary(1900, 0.12), q: 3 } });
  };
  click(0, level);
  click(between(0.06, 0.1), level * 0.65);
}

function door(v: Voice) {
  const closing = roundRobin("door", 2) === 1;
  const swing = { type: "bandpass" as const, freq: vary(520, 0.15), freqEnd: vary(260, 0.15), q: 0.8 };
  const latch = (at: number) =>
    playNoise({ voice: v, start: at, duration: 0.02, gain: 0.05, filter: { type: "bandpass", freq: vary(2400, 0.12), q: 4 } });
  if (!closing) {
    latch(0);
    playNoise({ voice: v, start: 0.03, duration: 0.38, attack: 0.12, gain: 0.02, filter: swing });
    return;
  }
  playNoise({ voice: v, duration: 0.26, attack: 0.1, gain: 0.018, filter: swing });
  const thud = vary(1, 0.1);
  playNoise({ voice: v, start: 0.22, duration: 0.09, gain: 0.085, filter: { type: "lowpass", freq: 380 * thud } });
  playTone({ voice: v, start: 0.22, freq: 95 * thud, freqEnd: 55 * thud, duration: 0.16, gain: 0.07 });
  latch(0.24);
}

function chair(v: Voice) {
  const variant = roundRobin("chair", 3);
  const creakAt = variant === 1 ? 0.18 : 0;
  const pitch = [170, 205, 150][variant] * detuneRatio(60);
  playTone({
    voice: v,
    start: creakAt,
    freq: pitch,
    freqEnd: pitch * vary(1.35, 0.1),
    type: "sawtooth",
    duration: vary(0.18, 0.2),
    gain: 0.018,
    attack: 0.03,
    filter: { type: "bandpass", freq: vary(900, 0.15), q: 6 },
  });
  if (variant !== 2) {
    // casters rolling on the floor
    playNoise({ voice: v, start: variant === 1 ? 0 : 0.12, duration: vary(0.3, 0.2), attack: 0.06, gain: 0.025, filter: { type: "lowpass", freq: vary(700, 0.15) } });
  }
}

function coffee(v: Voice) {
  const g = detuneRatio(80);
  // grinder, pump, steam and a ready chirp
  playTone({ voice: v, freq: 92 * g, type: "sawtooth", duration: 1.1, gain: 0.02, attack: 0.05, hold: 0.9, filter: { type: "lowpass", freq: 600 } });
  playNoise({ voice: v, duration: 1.1, gain: 0.028, attack: 0.05, filter: { type: "bandpass", freq: vary(1800, 0.1), q: 1.2 } });
  playTone({ voice: v, start: 1.25, freq: 58 * g, type: "square", duration: 1.6, gain: 0.012, attack: 0.08, hold: 1.2, filter: { type: "lowpass", freq: 300 } });
  playNoise({ voice: v, start: 1.3, duration: 1.7, attack: 0.3, gain: 0.02, filter: { type: "bandpass", freq: vary(3800, 0.12), q: 0.7 } });
  playTone({ voice: v, start: 3.1, freq: 1760, duration: 0.1, gain: 0.018 });
  playTone({ voice: v, start: 3.24, freq: 1760, duration: 0.12, gain: 0.018 });
}

const BEEP_PATTERNS = [[2093], [2637, 2093], [1760, 1760], [2349, 2794, 2349]];

function equipmentBeep(v: Voice) {
  const pattern = BEEP_PATTERNS[roundRobin("equipmentBeep", BEEP_PATTERNS.length)];
  const type = pick(["sine", "square"] as const);
  const ratio = detuneRatio(30);
  pattern.forEach((hz, i) => {
    playTone({
      voice: v,
      start: i * 0.11,
      freq: hz * ratio,
      type,
      duration: 0.07,
      gain: type === "square" ? 0.01 : 0.018,
      filter: type === "square" ? { type: "lowpass", freq: 3500 } : undefined,
    });
  });
}

let chatterUrgency = 0;

// HOW HURRIED THE OFFICE TALK SOUNDS (0 CALM .. 1 CRISIS): SHORTER SYLLABLES, HIGHER VOICES
export function setChatterUrgency(urgency: number) {
  chatterUrgency = Number.isFinite(urgency) ? Math.max(0, Math.min(1, urgency)) : 0;
}

// UNINTELLIGIBLE MURMUR: BAND-PASSED NOISE SYLLABLES WITH GLIDING FORMANTS AND A FEW VOICED BUZZES,
// LOW-PASSED SO NOTHING READS AS A WORD
export function chatter(v: Voice, urgency = chatterUrgency) {
  const f1 = between(450, 720);
  const f2 = between(1100, 1900);
  const f0 = between(105, 215) * (1 + 0.15 * urgency);
  const syllables = 4 + Math.floor(Math.random() * 4);
  let at = 0;
  for (let i = 0; i < syllables; i++) {
    const length = between(0.08, 0.2) * (1 - 0.25 * urgency);
    const formant = i % 2 === 0 ? f1 : f2;
    playNoise({
      voice: v,
      start: at,
      duration: length,
      attack: 0.03,
      gain: i % 2 === 0 ? 0.013 : 0.008,
      filter: { type: "bandpass", freq: vary(formant, 0.15), freqEnd: vary(formant, 0.2), q: 5 },
      filter2: { type: "lowpass", freq: 2200 },
    });
    if (i % 3 === 1) {
      playTone({
        voice: v,
        start: at,
        freq: vary(f0, 0.08),
        freqEnd: vary(f0, 0.1),
        type: "sawtooth",
        duration: length,
        attack: 0.03,
        gain: 0.006,
        filter: { type: "bandpass", freq: vary(f1, 0.1), q: 3 },
      });
    }
    at += length + (Math.random() < 0.2 ? between(0.15, 0.3) : between(0.03, 0.11));
  }
}

export const FOLEY: Record<FoleyKind, FoleyRule> = {
  footstep: { bus: "sfx", priority: PRIORITY.low, minGapMs: 90, maxVoices: 3, play: footstep },
  typing: { bus: "sfx", priority: PRIORITY.low, minGapMs: 350, maxVoices: 2, play: typing },
  mouseClick: { bus: "sfx", priority: PRIORITY.low, minGapMs: 140, maxVoices: 2, play: mouseClick },
  door: { bus: "sfx", priority: PRIORITY.normal, minGapMs: 500, maxVoices: 2, play: door },
  chair: { bus: "sfx", priority: PRIORITY.low, minGapMs: 400, maxVoices: 2, play: chair },
  coffee: { bus: "sfx", priority: PRIORITY.normal, minGapMs: 5000, maxVoices: 1, play: coffee },
  equipmentBeep: { bus: "sfx", priority: PRIORITY.low, minGapMs: 1500, maxVoices: 2, play: equipmentBeep },
  chatter: { bus: "ambience", priority: PRIORITY.ambient, minGapMs: 1200, maxVoices: 2, play: (v) => chatter(v) },
};

export const FOLEY_KINDS = Object.keys(FOLEY) as FoleyKind[];
