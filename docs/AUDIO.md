# Audio

All audio in IncidentZero is synthesised at runtime with the Web Audio API. There are no sample
files. Every sound is original and ships under the project's MIT licence (see
`docs/art-direction/ASSETS.md`). Nothing is created before the first user gesture (browser autoplay
policy). Without Web Audio (jsdom, locked-down browsers) every call is a silent no-op.

## Modules

| File | Role |
| --- | --- |
| `utils/audioEngine.ts` | One shared `AudioContext`, the buses, the voice manager (caps, priorities, stealing), bed ducking, synth primitives (`playTone`, `playNoise`) |
| `store/useAudioStore.ts` | Persisted mix: six volumes and the master mute (zustand). Migrates the legacy keys |
| `utils/sound.ts` | Public API the game imports: interface, alert and gameplay sounds, plus re-exports |
| `utils/foley.ts` | World foley definitions (footstep, typing, mouseClick, door, chair, coffee, equipmentBeep, chatter) and their limits |
| `utils/sfx.ts` | `sfx.emit` / `playAt`: spatial, rate-limited one-shots for behaviour and animation code |
| `utils/audioSpatial.ts` | Pure pan and attenuation math against the camera snapshot (`cameraBus`) |
| `utils/audioVariation.ts` | Variation helpers: `vary`, `detuneRatio`, `between`, `roundRobin`, `pick` |
| `utils/ambientEngine.ts` | Ambience beds and the event scheduler |
| `utils/musicEngine.ts` | Layered procedural music (menu, game bed, tension) |
| `hooks/useGameAudio.ts` | Turns telemetry into sound (alerts, siren, heartbeat, stingers, ambience inputs) |
| `components/modals/AudioSettingsSection.tsx` | Mixer, master mute and reset. Labels and hints come from `i18n/audioStrings.ts`. |

## Settings mixer

The [audio section](../frontend/src/components/modals/AudioSettingsSection.tsx) opens at the top
of the settings console. When the console has at least 43 rem of width, the amber master fader
runs across the top and the five individual channels stand vertically below it. The mint strips
show the chosen volume of each channel. On narrower consoles all six faders run horizontally.
Each control has a label, percentage and description in the selected language.

The native sliders change in steps of five percentage points. Releasing the pointer or a slider
key triggers a preview for Master, Interface, Alerts and Effects. Changes to Music and Ambience
are audible through their existing layers. Muting dims the controls and preserves the mix. The
reset button restores the six default levels and leaves mute unchanged. The speaker switch on
the title screen shares the same mute setting.

## Buses

```
music    -> music duck    -+
ambience -> ambience duck -+
ui ------------------------+-> master (volume x mute) -> 30 Hz high-pass -> -2.5 dB shelf @ 6.5 kHz -> limiter -> out
alerts (+ siren, heartbeat loop sub-buses) ------------+
sfx ---------------------------------------------------+
```

| Bus | Slider | What runs on it | Default |
| --- | --- | --- | --- |
| `master` | Master | everything (the mute sets it to 0) | 100 % |
| `music` | Music | `musicEngine` (the bus runs at 0.5 x the slider) | 50 % |
| `ambience` | Ambience | room tone, server hum, rain, city, chatter, cars, horns, drips | 60 % |
| `ui` | Interface | clicks, the selection sound when moving between menu options, confirm / back, panels, countdown, acknowledge | 80 % |
| `alerts` | Alerts | incident alerts P1 to P4, P1 siren loop, low-runway heartbeat, restored chime, dilemma chime | 100 % |
| `sfx` | Effects | purchases, upgrades, unlocks, victory / defeat, stamps, gavel, runbook typing, office foley | 90 % |

The duck stages exist so a critical alert can push the beds down without touching the player's
volume.

### Persistence and migration

The mix is saved as JSON under `incidentzero.audio_mix` (`{ version: 1, volumes, muted }`), with every
storage access wrapped in try/catch. On the first load with no saved mix, the old keys are migrated
and the result is saved:

- `incidentzero.audio_volume` (the old effects slider) seeds `sfx`, `ui` and `alerts`
- `incidentzero.audio_muted` becomes the master mute (and is still mirrored on every save)
- `incidentzero.music_volume` becomes `music`; `incidentzero.music_muted = true` becomes music 0 %

The legacy functions still work and now go through the store: `setMuted`, `isAudioMuted`,
`setMasterVolume` (sets sfx, ui and alerts), `setMusicVolume`, `setMusicMuted` (unmuting restores
the previous level), `getAudioSettings`, `getMusicSettings`.

## Voices, categories and priorities

Each one-shot sound opens one **voice**: a gain node, plus a `StereoPannerNode` when the sound has a
position. The voice owns all of that sound's oscillators and noise sources and is released when its
last source ends.

| Priority | Value | Used by |
| --- | --- | --- |
| `ambient` | 0 | chatter, cars, horns, drips, hover ticks |
| `low` | 1 | P4 alert, footsteps, typing, mouse, chairs, beeps, panel open/close |
| `normal` | 2 | P3 alert, clicks, confirms, stamps, coffee, doors, restored chime |
| `high` | 3 | P2 alert, acknowledge, errors, countdown, heartbeat, purchase, upgrade, unlock, victory, defeat |
| `critical` | 4 | P1 alert, P1 siren |

Voice caps per category are `ui 6`, `alerts 4`, `sfx 14` and `ambience 10` (`VOICE_CAPS`). A global
safety net of 72 scheduled one-shot sources also applies (`MAX_ONE_SHOT_SOURCES`). When a category
is full:

1. The candidate victim is the voice with the lowest priority, and the oldest one among equals.
2. If that victim outranks the newcomer, the newcomer is dropped, so a hover tick never cuts an alarm.
3. Otherwise the victim fades out in a few milliseconds and its sources stop.

Critical voices always get a slot (they may steal another critical voice, the oldest first) and
ignore the global source cap. Opening a critical voice ducks music and ambience to 35 % for 1.8 s,
then they swell back (`duckBeds`, which `duckMs` can also request). Victory and defeat duck the beds
too, and the music engine's own -6 dB `duckMusic` stays in place for stingers.

`maxPerKind` caps one kind of sound (for example 3 footsteps at once). When the cap is reached, new
sounds of that kind are dropped instead of stealing.

## Incident alerts

`playIncidentAlert(severity)`: each severity has its own sound and priority.

| Severity | Sound | Priority |
| --- | --- | --- |
| P1 | three-pulse two-tone klaxon with a sub thump; the looping rotary siren follows while the P1 is unacknowledged | critical (ducks beds) |
| P2 | two urgent rising pulses | high |
| P3 | soft two-note "ding-dong" | normal |
| P4 | one quiet blip | low |

`useGameAudio` plays the most severe new incident of a telemetry frame. While the P1 siren loops, the
siren stands in for P1 arrivals and only a new P2 still sounds; P3 and P4 are held back so they do
not clutter the alarm.

## Spatial one-shots: `sfx.emit`

Behaviour and animation code should not touch Web Audio. They report events:

```ts
import { sfx } from "../../utils/sfx"; // also re-exported from utils/sound

sfx.emit("footstep", { x, y });                     // svg user space, the output of isoMath.project
sfx.emit("door", { x: 12.5, y: 4, space: "grid" });  // or tile coordinates
sfx.emit("coffee");                                  // no position: centred, full level
sfx.playAt("chair", worldX, worldY);                 // immediate, no rate limit (voice caps still apply)
```

Kinds and limits (`FOLEY` in `foley.ts`):

| Kind | Bus | Min gap | Max at once |
| --- | --- | --- | --- |
| `footstep` | sfx | 90 ms | 3 |
| `typing` | sfx | 350 ms | 2 |
| `mouseClick` | sfx | 140 ms | 2 |
| `door` | sfx | 500 ms | 2 |
| `chair` | sfx | 400 ms | 2 |
| `coffee` | sfx | 5 s | 1 |
| `equipmentBeep` | sfx | 1.5 s | 2 |
| `chatter` | ambience | 1.2 s | 2 |

`emit` returns `true` when the sound actually played. Inaudible sounds (far off screen, or almost
nothing left after attenuation) are culled before they use up the rate window, so a nearby event
right after a distant one still plays. Twenty walkers stepping in the same frame produce one
footstep, and at most three are ever heard at once.

### Spatialisation math (`audioSpatial.ts`)

The world point is projected to viewport pixels with `worldToViewportPx(camera, point, view,
CAMERA_ORIGIN)`, then:

- `nx`, `ny` are the offsets from the view centre, in half-screens (1 means the screen edge)
- `pan = clamp(nx, -1, 1) * 0.85`, so a sound is never fully in one ear
- `distance = hypot(nx, 0.8 * ny)`; the gain is 1 inside 0.3, then `1 / (1 + 1.4 * (d - 0.3)^2)`,
  fading smoothly to 0 between 1.7 and 2.4 half-screens
- zoom: the result is multiplied by `0.5 .. 1`, from the widest to the closest camera scale (limits
  from `getScaleLimits()`); zooming in also spreads sounds out on screen

Until the camera has measured the view, sounds play centred at the zoom gain.

## Ambience (`ambientEngine.ts`)

The beds start on the first gesture (`startDatacenterAmbience`, called from `useBackgroundMusic`):

- **room tone**: band-limited air (55 to 220 Hz) and a faint 120 Hz mains hum
- **server ventilation**: hiss and two detuned fan drones; `setAmbienceTension` spins them up
- **rain**: broadband wash and a fluttering patter band; `setAmbienceRain(0..1)` follows `weatherAt(tick)`
- **city**: a low rumble that breathes slowly; `setAmbienceTraffic(0..1)` follows the in-game hour

A 250 ms scheduler fires the events: chatter from random rooms (spatial), server-room equipment
beeps, the break-room coffee machine, passing cars that sweep across the stereo field, rare distant
horns, and gutter drips while it rains. `setAmbienceActivity(0..1)` sets how often the office-life
events happen: `useGameAudio` uses 1 in play and 0.2 behind menus. Tension also makes the chatter
more frequent and hurried.

## Variation

Every sound changes a little on each play. UI and alert tones get a few cents of random detune, and
noise filters get a random spread. Footsteps, doors, chairs, beeps and clicks cycle round-robin
through their variants (`roundRobin`), so two plays in a row never use the same variant. Typing and
chatter randomise how many keystrokes or syllables they have and how they are spaced.

## Automated audio checks

`audioEngine.test.ts` and `sfx.test.ts` use the simulated audio context in
`src/test/fakeAudio.ts`. These checks cover audio behavior in code. They do not measure
perceived volume or sound quality on a player's device.

## Debugging

`getAudioDebug()` (from `sound.ts`) returns the context state, the bus targets, live sources, voices
per category, stolen and dropped counts, whether the beds are ducked, and the music state.
`getActiveVoices()`, `getGraphNodes()` (audioEngine) and `getAmbienceDebug()` (ambientEngine) give
more detail.
