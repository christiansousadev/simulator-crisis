// synthesized sound effects and music, no external audio files required. the shared audio graph
// (buses, voices, priorities) lives in audioEngine.ts, the layered music in musicEngine.ts, the
// office beds in ambientEngine.ts and the spatial world foley in foley.ts / sfx.ts. This file is the
// public api the game imports (names are stable) plus the definition of every interface, alert and
// gameplay sound.
//
// Every sound opens ONE voice on its category bus with a priority (see docs/AUDIO.md):
//   ui      clicks, hovers, confirms, panels        (interface slider)
//   alerts  incident alerts P1..P4, siren, heartbeat (alerts slider; P1 is critical and ducks beds)
//   sfx     purchases, unlocks, stamps, victory...   (effects slider)
// and gets a little random detune so two successive plays never sound identical.

import type { IncidentSeverity } from "../types/game";
import {
  allowRate,
  attachSource,
  beginVoice,
  getEngineDebug,
  playNoise,
  playTone,
  PRIORITY,
  silenceLoop,
  type AudioEngineDebug,
  type Priority,
  type SfxBus,
  type ToneOptions,
  type Voice,
  type VoiceOptions,
} from "./audioEngine";
import { detuneRatio, roundRobin, vary } from "./audioVariation";
import { keystroke } from "./foley";
import { duckMusic, getMusicDebug, type MusicDebug } from "./musicEngine";

export {
  getAudioSettings,
  getMusicSettings,
  isAudioMuted,
  setAudioMuted,
  setBusVolume,
  setMasterVolume,
  setMusicMuted,
  setMusicVolume,
  setMuted,
  unlockAudio,
} from "./audioEngine";
export {
  duckMusic,
  isMusicPlaying,
  setMusicDefcon,
  setMusicMode,
  setMusicTension,
  startAmbientMusic,
  stopAmbientMusic,
} from "./musicEngine";
export type { DefconInput, MusicMode, MusicTension } from "./musicEngine";
export {
  isAmbiencePlaying,
  setAmbienceActivity,
  setAmbienceRain,
  setAmbienceTension,
  setAmbienceTraffic,
  startDatacenterAmbience,
  stopDatacenterAmbience,
} from "./ambientEngine";
export { playAt, sfx } from "./sfx";
export type { EmitPoint, FoleyKind } from "./sfx";

// CURRENT AUDIO STATE FOR TESTS AND DIAGNOSTICS
export function getAudioDebug(): AudioEngineDebug & { music: MusicDebug } {
  return { ...getEngineDebug(), music: getMusicDebug() };
}

type Step = Omit<ToneOptions, "start" | "voice" | "bus"> & { start: number };

function open(bus: SfxBus, priority: Priority, extra: Partial<VoiceOptions> = {}): Voice | null {
  return beginVoice({ bus, priority, ...extra });
}

// play a list of notes into a voice, every frequency scaled by `ratio` (the per-play variation)
function seq(v: Voice | null, steps: Step[], ratio = 1) {
  if (!v) return;
  for (const step of steps) {
    playTone({
      ...step,
      voice: v,
      freq: step.freq * ratio,
      freqEnd: step.freqEnd ? step.freqEnd * ratio : undefined,
    });
  }
}

// a short high-passed noise tick, the "plastic" part of clicks and keystrokes
function clickNoise(v: Voice | null, gain: number, freq = 3000, duration = 0.015, start = 0) {
  if (!v) return;
  playNoise({ voice: v, start, duration, gain, filter: { type: "highpass", freq: vary(freq, 0.1) } });
}

// --- interface ---------------------------------------------------------------------------------

// GENTLE MECHANICAL MOUSE CLICK FOR DIRECTIVE BUTTON PRESSES (THREE ROUND-ROBIN VARIANTS)
export function playClickSound() {
  const v = open("ui", PRIORITY.normal, { kind: "click" });
  const base = [620, 660, 590][roundRobin("ui-click", 3)];
  seq(v, [{ freq: base, type: "square", start: 0, duration: 0.045, gain: 0.045, filter: { type: "lowpass", freq: 4200 } }], detuneRatio(12));
  clickNoise(v, 0.03);
}

// SOFT CLICK FOR OPENING A MODAL OR PANEL, QUIETER THAN THE DIRECTIVE BUTTON CLICK
export function playUiOpenSound() {
  const v = open("ui", PRIORITY.low);
  seq(v, [{ freq: 400, freqEnd: 620, type: "sine", start: 0, duration: 0.08, gain: 0.04 }], detuneRatio(15));
  clickNoise(v, 0.012, 4000, 0.012);
}

const HOVER_MIN_GAP_MS = 60;

// VERY QUIET TICK WHEN THE POINTER ENTERS A MENU BUTTON (AT MOST ONE PER 60 MS)
export function playUiHoverSound() {
  if (!allowRate("ui-hover", HOVER_MIN_GAP_MS)) return;
  seq(open("ui", PRIORITY.ambient, { kind: "hover", maxPerKind: 2 }), [{ freq: 1180, type: "sine", start: 0, duration: 0.03, gain: 0.012 }], detuneRatio(25));
}

// A PATCH CABLE CLICKING INTO ITS PORT: MOVING THE SELECTION IN A MENU (AT MOST ONE PER 60 MS)
export function playPlugSound() {
  if (!allowRate("ui-plug", HOVER_MIN_GAP_MS)) return;
  const v = open("ui", PRIORITY.ambient, { kind: "hover", maxPerKind: 2 });
  seq(v, [{ freq: [880, 940, 830][roundRobin("ui-plug", 3)], type: "triangle", start: 0.012, duration: 0.022, gain: 0.014 }], detuneRatio(20));
  clickNoise(v, 0.016, 3200, 0.01);
}

// CONFIRMING TWO-NOTE RISE FOR A PRIMARY ACTION (START GAME, CONFIRM CHOICE)
export function playUiConfirmSound() {
  seq(
    open("ui", PRIORITY.normal),
    [
      { freq: 520, type: "triangle", start: 0, duration: 0.07, gain: 0.05 },
      { freq: 780, type: "triangle", start: 0.06, duration: 0.12, gain: 0.05 },
      { freq: 1560, type: "sine", start: 0.06, duration: 0.14, gain: 0.012 },
    ],
    detuneRatio(10),
  );
}

// SOFT DESCENDING TICK FOR GOING BACK OR CLOSING
export function playUiBackSound() {
  seq(
    open("ui", PRIORITY.low),
    [
      { freq: 520, type: "sine", start: 0, duration: 0.05, gain: 0.04 },
      { freq: 390, type: "sine", start: 0.04, duration: 0.07, gain: 0.04 },
    ],
    detuneRatio(10),
  );
}

// SHORT SWEPT-DOWN BLIP WHEN A PANEL CLOSES
export function playUiCloseSound() {
  seq(open("ui", PRIORITY.low), [{ freq: 460, freqEnd: 300, type: "sine", start: 0, duration: 0.07, gain: 0.035 }], detuneRatio(15));
}

// BRIGHT CHIME WHEN A RUNBOOK COOLDOWN FINISHES
export function playReadySound() {
  seq(
    open("ui", PRIORITY.normal),
    [
      { freq: 990, type: "sine", start: 0, duration: 0.1, gain: 0.04 },
      { freq: 1320, type: "sine", start: 0.07, duration: 0.14, gain: 0.04 },
      { freq: 1980, type: "sine", start: 0.07, duration: 0.24, gain: 0.012 },
    ],
    detuneRatio(8),
  );
}

// CRISP TWO-BEEP CONFIRMATION WHEN AN ON-CALL ENGINEER ACKNOWLEDGES AN INCIDENT -- DISTINCT FROM
// THE GENERIC UI CLICK SO "I'M ON IT" HAS ITS OWN, RECOGNIZABLE FEEDBACK
export function playAcknowledgeBeep() {
  seq(
    open("ui", PRIORITY.high),
    [
      { freq: 740, type: "square", start: 0, duration: 0.06, gain: 0.06, filter: { type: "lowpass", freq: 3800 } },
      { freq: 990, type: "square", start: 0.07, duration: 0.08, gain: 0.06, filter: { type: "lowpass", freq: 3800 } },
    ],
    detuneRatio(8),
  );
}

// SHORT TICK FOR A COUNTDOWN (LAST SECONDS OF A TIMED DECISION)
export function playCountdownTickSound() {
  const v = open("ui", PRIORITY.high, { kind: "countdown", maxPerKind: 2 });
  seq(v, [{ freq: 760, type: "square", start: 0, duration: 0.04, gain: 0.04, filter: { type: "lowpass", freq: 3500 } }], detuneRatio(6));
  clickNoise(v, 0.02, 2800, 0.01);
}

// QUICK RISING SWEEP FOR A SCREEN TRANSITION
export function playWhooshSound() {
  const v = open("ui", PRIORITY.low);
  if (!v) return;
  playNoise({
    voice: v,
    duration: vary(0.4, 0.1),
    attack: 0.14,
    gain: 0.1,
    filter: { type: "bandpass", freq: vary(300, 0.1), freqEnd: vary(3600, 0.1), q: 1.1 },
  });
  seq(v, [{ freq: 200, freqEnd: 900, type: "sine", start: 0, duration: 0.3, gain: 0.015, attack: 0.1 }], detuneRatio(20));
}

// RISING ARPEGGIO FOR TUTORIAL STEP SUCCESS / ACHIEVEMENT-LIKE MOMENTS
export function playSuccessSound() {
  seq(
    open("ui", PRIORITY.normal),
    [
      { freq: 660, type: "triangle", start: 0, duration: 0.09, gain: 0.05 },
      { freq: 880, type: "triangle", start: 0.07, duration: 0.09, gain: 0.05 },
      { freq: 1175, type: "triangle", start: 0.14, duration: 0.1, gain: 0.05 },
      { freq: 1760, type: "triangle", start: 0.21, duration: 0.22, gain: 0.05 },
      { freq: 3520, type: "sine", start: 0.21, duration: 0.3, gain: 0.01 },
    ],
    detuneRatio(8),
  );
}

// LOW DOUBLE BUZZ FOR A REJECTED ACTION OR A WRONG PICK
export function playErrorSound() {
  const buzz = (start: number): Step => ({
    freq: 150,
    type: "sawtooth",
    start,
    duration: 0.1,
    gain: 0.05,
    filter: { type: "lowpass", freq: 900 },
  });
  seq(open("ui", PRIORITY.high), [buzz(0), buzz(0.13)], detuneRatio(15));
}

// --- alerts ------------------------------------------------------------------------------------

export const ALERT_PRIORITY: Record<IncidentSeverity, Priority> = {
  P1_CRITICAL: PRIORITY.critical,
  P2_HIGH: PRIORITY.high,
  P3_MEDIUM: PRIORITY.normal,
  P4_LOW: PRIORITY.low,
};

export const SEVERITY_ORDER: IncidentSeverity[] = ["P1_CRITICAL", "P2_HIGH", "P3_MEDIUM", "P4_LOW"];

// THE MOST SEVERE OF A LIST (P1 FIRST), OR NULL FOR AN EMPTY LIST
export function topSeverity(list: IncidentSeverity[]): IncidentSeverity | null {
  if (!Array.isArray(list)) return null;
  for (const s of SEVERITY_ORDER) if (list.includes(s)) return s;
  return null;
}

// ONE INCIDENT ALERT, DISTINCT PER SEVERITY AND PRIORITISED ON THE ALERTS BUS:
//   P1  three-pulse two-tone klaxon with a sub thump (critical: always plays, ducks music + ambience)
//   P2  two urgent rising pulses
//   P3  a soft two-note "ding-dong"
//   P4  a single quiet blip
export function playIncidentAlert(severity: IncidentSeverity) {
  const priority = ALERT_PRIORITY[severity];
  if (priority === undefined) return;
  const v = open("alerts", priority, { kind: `alert-${severity}` });
  if (!v) return;
  const r = detuneRatio(10);
  if (severity === "P1_CRITICAL") {
    for (let i = 0; i < 3; i++) {
      const at = i * 0.2;
      seq(v, [
        { freq: 880, type: "square", start: at, duration: 0.09, gain: 0.07, filter: { type: "lowpass", freq: 3000 } },
        { freq: 660, type: "square", start: at + 0.09, duration: 0.09, gain: 0.07, filter: { type: "lowpass", freq: 3000 } },
      ], r);
    }
    seq(v, [{ freq: 110, freqEnd: 55, type: "sine", start: 0, duration: 0.5, gain: 0.12 }]);
  } else if (severity === "P2_HIGH") {
    for (let i = 0; i < 2; i++) {
      const at = i * 0.22;
      seq(v, [
        { freq: 740, freqEnd: 988, type: "triangle", start: at, duration: 0.14, gain: 0.08 },
        { freq: 1480, freqEnd: 1976, type: "square", start: at, duration: 0.14, gain: 0.012, filter: { type: "lowpass", freq: 4000 } },
      ], r);
    }
  } else if (severity === "P3_MEDIUM") {
    seq(v, [
      { freq: 784, type: "triangle", start: 0, duration: 0.22, gain: 0.06 },
      { freq: 622.25, type: "triangle", start: 0.2, duration: 0.32, gain: 0.055 },
      { freq: 1568, type: "sine", start: 0, duration: 0.3, gain: 0.008 },
    ], r);
  } else {
    seq(v, [{ freq: 1046.5, type: "sine", start: 0, duration: 0.09, gain: 0.035 }], r);
  }
}

// LEGACY: SOFT ALERT WHEN A NEW INCIDENT SPAWNS (CRITICAL = THE P1 KLAXON, OTHERWISE THE P3 DING)
export function playIncidentChirp(critical: boolean) {
  playIncidentAlert(critical === true ? "P1_CRITICAL" : "P3_MEDIUM");
}

// UPLIFTING CHIME WHEN A NODE RETURNS TO HEALTHY
export function playRestoredChime() {
  seq(
    open("alerts", PRIORITY.normal),
    [
      { freq: 660, type: "sine", start: 0, duration: 0.18, gain: 0.08 },
      { freq: 880, type: "sine", start: 0.1, duration: 0.24, gain: 0.08 },
    ],
    detuneRatio(8),
  );
}

// SOLEMN BOARDROOM CHIME WHEN A CAB DILEMMA IS OFFERED
export function playDilemmaChime() {
  duckMusic(1800);
  seq(
    open("alerts", PRIORITY.high),
    [
      { freq: 440, type: "sine", start: 0, duration: 0.22, gain: 0.07 },
      { freq: 330, type: "sine", start: 0.18, duration: 0.3, gain: 0.07 },
    ],
    detuneRatio(6),
  );
}

// TWO-TONE ROTARY EMERGENCY SIREN, ONE SWEEP CYCLE -- CALL AGAIN ON A LOOP WHILE A P1 IS ACTIVE.
// CRITICAL PRIORITY: IT ALWAYS GETS A VOICE AND DUCKS THE MUSIC AND AMBIENCE WHILE IT SWEEPS
export function playRedAlertSiren() {
  const v = open("siren", PRIORITY.critical, { kind: "siren", duckMs: 1400 });
  if (!v) return;
  const { ctx } = v;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(500, now);
    osc.frequency.linearRampToValueAtTime(900, now + 0.5);
    osc.frequency.linearRampToValueAtTime(500, now + 1.0);
    // the saw is rolled off so the alarm is urgent without being shrill
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2400;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.05, now + 0.02);
    env.gain.setValueAtTime(0.05, now + 0.95);
    env.gain.linearRampToValueAtTime(0.0001, now + 1.0);
    osc.connect(tone);
    tone.connect(env);
    env.connect(v.input);
    attachSource(v, osc, [tone, env]);
    osc.start(now);
    osc.stop(now + 1.03);
  } catch {
    // audio unsupported or blocked; the alarm stays purely visual
  }
}

// CUT THE SIREN'S ALREADY-SCHEDULED TAIL, FOR WHEN THE GAME PAUSES OR LEAVES THE PLAYING STATE
export function stopRedAlertSiren() {
  silenceLoop("siren");
}

// TENSE, SUBTLE CARDIAC-MONITOR BEEP FOR WHEN THE RUNWAY IS NEARLY EXHAUSTED
export function playCriticalHeartbeat() {
  seq(open("heartbeat", PRIORITY.high, { kind: "heartbeat", maxPerKind: 1 }), [
    { freq: 1000, type: "sine", start: 0, duration: 0.08, gain: 0.05 },
    { freq: 1000, type: "sine", start: 0.16, duration: 0.08, gain: 0.05 },
  ]);
}

export function stopCriticalHeartbeat() {
  silenceLoop("heartbeat");
}

// --- gameplay effects --------------------------------------------------------------------------

// PURCHASE: KA-CHING WITH A METALLIC SHIMMER AND THE REGISTER DRAWER'S THUNK
export function playCashSound() {
  const v = open("sfx", PRIORITY.high, { kind: "purchase" });
  if (!v) return;
  seq(v, [
    { freq: 880, type: "triangle", start: 0, duration: 0.09, gain: 0.09 },
    { freq: 1320, type: "triangle", start: 0.07, duration: 0.14, gain: 0.09 },
    { freq: 2640, type: "sine", start: 0.07, duration: 0.2, gain: 0.015 },
  ], detuneRatio(10));
  playNoise({ voice: v, start: 0.07, duration: 0.22, gain: 0.018, filter: { type: "highpass", freq: vary(6500, 0.1) } });
  playNoise({ voice: v, duration: 0.06, gain: 0.04, filter: { type: "lowpass", freq: vary(500, 0.15) } });
}

// UPGRADE INSTALLED: A LATCH CLUNK, A RISING POWER-UP SWEEP AND TWO "ONLINE" BLIPS
export function playUpgradeInstalled() {
  const v = open("sfx", PRIORITY.high, { kind: "upgrade" });
  if (!v) return;
  playNoise({ voice: v, duration: 0.07, gain: 0.07, filter: { type: "lowpass", freq: vary(420, 0.1) } });
  seq(v, [
    { freq: 180, freqEnd: 720, type: "sine", start: 0.04, duration: 0.38, gain: 0.05, attack: 0.08 },
    { freq: 360, freqEnd: 1440, type: "triangle", start: 0.04, duration: 0.38, gain: 0.012, attack: 0.08 },
    { freq: 1175, type: "sine", start: 0.44, duration: 0.07, gain: 0.04 },
    { freq: 1568, type: "sine", start: 0.53, duration: 0.12, gain: 0.04 },
  ], detuneRatio(12));
}

// UNLOCK (ACHIEVEMENT, COSMETIC): A BELL ARPEGGIO WITH SHIMMERING PARTIALS, OVER A BRIEF MUSIC DIP
export function playUnlockSound() {
  const v = open("sfx", PRIORITY.high, { kind: "unlock" });
  if (!v) return;
  duckMusic(1500);
  const notes = [783.99, 987.77, 1174.66, 1479.98];
  seq(
    v,
    notes.flatMap((hz, i) => [
      { freq: hz, type: "sine" as const, start: i * 0.08, duration: 0.5, gain: 0.045 },
      { freq: hz * 2.76, type: "sine" as const, start: i * 0.08, duration: 0.25, gain: 0.008 },
    ]),
    detuneRatio(8),
  );
  playNoise({ voice: v, start: 0.24, duration: 0.5, attack: 0.1, gain: 0.012, filter: { type: "highpass", freq: 7000 } });
}

// DULL, DESCENDING TONE WHEN A MITIGATION ONLY PARTIALLY FIXES THE ROOT CAUSE (fully_resolved:
// false) -- NEVER USED FOR A GENUINE FAILURE/ERROR, JUST "THAT RUNBOOK WASN'T A GREAT FIT"
export function playMitigationMismatch() {
  seq(
    open("sfx", PRIORITY.normal),
    [
      { freq: 320, type: "triangle", start: 0, duration: 0.16, gain: 0.07 },
      { freq: 230, type: "triangle", start: 0.12, duration: 0.22, gain: 0.06 },
    ],
    detuneRatio(10),
  );
}

// TRIUMPHANT ASCENDING FANFARE FOR SURVIVING THE FULL MONTHLY AUDIT CYCLE
export function playVictoryFanfare() {
  duckMusic(2600);
  const v = open("sfx", PRIORITY.high, { kind: "victory", duckMs: 2600 });
  seq(v, [
    { freq: 523.25, type: "triangle", start: 0, duration: 0.16, gain: 0.1 },
    { freq: 659.25, type: "triangle", start: 0.14, duration: 0.16, gain: 0.1 },
    { freq: 783.99, type: "triangle", start: 0.28, duration: 0.16, gain: 0.1 },
    { freq: 1046.5, type: "triangle", start: 0.42, duration: 0.4, gain: 0.12 },
    { freq: 783.99, type: "sine", start: 0.42, duration: 0.4, gain: 0.06 },
    { freq: 659.25, type: "sine", start: 0.42, duration: 0.9, gain: 0.04, attack: 0.05 },
    { freq: 2093, type: "sine", start: 0.42, duration: 0.6, gain: 0.015 },
  ]);
  if (v) playNoise({ voice: v, start: 0.42, duration: 0.8, attack: 0.05, gain: 0.015, filter: { type: "highpass", freq: 6000 } });
}

// GRAVE DESCENDING STING FOR BANKRUPTCY LIQUIDATION
export function playDefeatSting() {
  duckMusic(3000);
  const v = open("sfx", PRIORITY.high, { kind: "defeat", duckMs: 3000 });
  seq(v, [
    { freq: 220, type: "sawtooth", start: 0, duration: 0.22, gain: 0.09, filter: { type: "lowpass", freq: 1400 } },
    { freq: 174.61, type: "sawtooth", start: 0.18, duration: 0.22, gain: 0.09, filter: { type: "lowpass", freq: 1200 } },
    { freq: 130.81, type: "sawtooth", start: 0.36, duration: 0.5, gain: 0.11, filter: { type: "lowpass", freq: 900 } },
    { freq: 65.41, type: "sine", start: 0.36, duration: 0.9, gain: 0.12 },
  ]);
  if (v) playNoise({ voice: v, start: 0.36, duration: 0.4, gain: 0.06, filter: { type: "lowpass", freq: 300, freqEnd: 90 } });
}

// RETRO ARCADE COIN/CASH-REGISTER JINGLE FOR A SURVIVED CYCLE OR A JUICY POSITIVE PAYOUT
export function playChaChing() {
  seq(
    open("sfx", PRIORITY.normal),
    [
      { freq: 988, type: "square", start: 0, duration: 0.06, gain: 0.07, filter: { type: "lowpass", freq: 5000 } },
      { freq: 1319, type: "square", start: 0.055, duration: 0.09, gain: 0.08, filter: { type: "lowpass", freq: 5000 } },
      { freq: 1568, type: "square", start: 0.13, duration: 0.16, gain: 0.09, filter: { type: "lowpass", freq: 5000 } },
    ],
    detuneRatio(6),
  );
}

// FRANTIC MECHANICAL-KEYBOARD CLATTER, PLAYED WHILE A RUNBOOK IS BEING APPLIED
export function playKeyboardClatter() {
  const v = open("sfx", PRIORITY.normal, { kind: "clatter", maxPerKind: 2 });
  if (!v) return;
  for (let i = 0; i < 8; i++) keystroke(v, i * 0.055 + Math.random() * 0.02, vary(1, 0.2), i === 5);
}

// HEAVY THUD FOR A STAMP LANDING (DEBRIEF GRADE, "RESOLVED" STAMP): SUB-BASS DROP + BODY + PAPER SLAP
export function playStampSound() {
  const v = open("sfx", PRIORITY.normal, { kind: "stamp" });
  if (!v) return;
  const r = detuneRatio(40);
  seq(v, [
    { freq: 96, freqEnd: 38, type: "sine", start: 0, duration: 0.34, gain: 0.2 },
    { freq: 130, freqEnd: 70, type: "square", start: 0, duration: 0.1, gain: 0.05 },
  ], r);
  playNoise({ voice: v, duration: 0.09, gain: 0.12, filter: { type: "lowpass", freq: 1100, freqEnd: 250 } });
  clickNoise(v, 0.05, 2200, 0.02);
}

// GAVEL FOR A BOARD DECISION: A WOODY KNOCK WITH A SMALLER REBOUND
export function playGavelSound() {
  const v = open("sfx", PRIORITY.normal, { kind: "gavel" });
  if (!v) return;
  const r = detuneRatio(30);
  const knock = (at: number, level: number) => {
    playNoise({ voice: v, start: at, duration: 0.05, gain: 0.14 * level, filter: { type: "bandpass", freq: 1800 * r, q: 2.5 } });
    seq(v, [
      { freq: 230, freqEnd: 130, type: "triangle", start: at, duration: 0.12, gain: 0.09 * level },
      { freq: 80, type: "sine", start: at, duration: 0.18, gain: 0.1 * level },
    ], r);
  };
  knock(0, 1);
  knock(0.16, 0.45);
}

// BUS PREVIEW FOR THE SETTINGS SLIDERS: A SHORT, TYPICAL SOUND OF THAT BUS (RATE LIMITED)
export function playBusPreview(bus: "master" | "music" | "ambience" | "ui" | "alerts" | "sfx") {
  if (!allowRate(`preview:${bus}`, 180)) return;
  if (bus === "ui" || bus === "master") playUiConfirmSound();
  else if (bus === "alerts") playIncidentAlert("P3_MEDIUM");
  else if (bus === "sfx") playCashSound();
  // music and ambience are continuous beds: the player hears the change live
}
