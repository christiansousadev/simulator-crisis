# IncidentZero — Art Direction & World Scale Contract

**Status:** active (December 2026 visual rebuild). Every visual change to the office scene, the
characters, the city and the HUD follows this document. Where a component disagrees with it, the
component is wrong.

## 1. Identity in one sentence

*A warm, lived-in tech company seen as a 2.5D isometric diorama: soft rounded people, honest
materials, and light that tells you how the operation is doing.*

The references (Two Point Hospital/Campus, Project Hospital, Software Inc., Good Company, The Sims,
Cities: Skylines) are used for **composition, readability and finish only**. Nothing is copied:
characters, rooms, props, icons and palette are original to IncidentZero.

## 2. Pillars

| Pillar | What it means on screen | What it rules out |
| --- | --- | --- |
| **Readable people** | Silhouettes with heads, shoulders, waists, bent knees and hands; one glance tells role and mood | Cubic heads, rectangular torsos, `crispEdges` pixel blocks |
| **Warm materials** | Oak, linen, felt, brushed aluminium, frosted glass, matte concrete. Each has a distinct value and texture | Monochrome dark slabs, everything-is-navy furniture |
| **Light with a job** | Daylight from the windows, lamps at night, monitor spill on faces, *localized* emergency light near the failing rack | Full-screen red filters, neon outlines on everything |
| **A living place** | Clutter on desks, plants, posters, people with routines; rooms evolve as the company grows | Empty floors, identical equidistant desks |
| **Calm UI over a loud world** | The HUD frames the diorama; panels are quiet until something needs attention | Enterprise-dashboard chrome, redundant numbers |

## 3. Palette

Architecture and furniture use a **warm neutral base**; technology adds **cool accents**; alerts own
**coral / amber**. Saturated cyan is reserved for live screens and status lights.

| Role | Tokens |
| --- | --- |
| Floor oak | `#c99a6b` base, `#b5845a` shade, `#e2bd8f` light |
| Walls (plaster) | `#e9e2d6` lit, `#cfc6b8` shade, skirting `#7a6a5a` |
| Concrete / plaza | `#a7a39b`, `#8e8a83` |
| Fabric (sofas, chairs) | teal felt `#3f7f7a`, mustard `#d4a23c`, terracotta `#c8674a`, ink `#2f3a4a` |
| Metal | aluminium `#b8c0c8` / `#8a949e`, graphite `#3a404a` |
| Glass | `rgba(190,225,235,.28)` fill, `rgba(255,255,255,.55)` streak |
| Screens (live) | healthy `#38bdf8`, degraded `#f59e0b`, down `#ef4444`, triage `#a78bfa` |
| Ink (outline) | `#1d1b26` at 55–80 % opacity, never pure black |

Neon is a spice: at most one glowing accent per object.

## 4. World scale contract

All numbers live in `frontend/src/components/office/officeGeometry.ts`. Never hard-code them.

| Quantity | Value | Real world |
| --- | --- | --- |
| Horizontal grid tile | 1 tile (64×32 px iso diamond) | ≈ 1.3 m |
| Vertical unit | 1 z = `Z_SCALE` 56 user units | ≈ 1.78 m |
| Average person | `PERSON_HEIGHT_UNITS` = 54 units (≈ 0.96 z) | 1.72 m (rig scales 0.9–1.1) |
| Desk top | `DESK_TOP_Z` = 0.42 | 75 cm |
| Chair seat | `SEAT_Z` = 0.25 | 45 cm |
| Sofa seat | `SOFA_SEAT_Z` = 0.20 | 36 cm |
| Kitchen counter | `COUNTER_TOP_Z` = 0.52 | 92 cm |
| Meeting table | `TABLE_TOP_Z` = 0.42 | 75 cm |
| Server rack | `RACK_HEIGHT_Z` = 1.25 | 2.2 m (42U, slightly heroic) |
| Door | `DOOR_HEIGHT_Z` = 1.2 | 2.1 m |
| Walls | `WALL_HEIGHT` = 2.1 | 3.7 m |

Seated engineers: pelvis at `SEAT_OFFSET` (0.5, 0.8) from the desk origin, facing the desk (−y); keyboard at
`DESK_KEYBOARD_OFFSET` on the desk top. Chairs are drawn in **two layers**: seat/base behind the
person, backrest and armrests in front, so the body is genuinely *in* the chair.

## 5. Characters

* **Proportions:** ≈ 4.7 heads tall; head slightly large for readability; defined shoulders, waist,
  hips; arms reach mid-thigh.
* **Construction:** a 3D skeleton (pelvis → spine → chest → neck → head, shoulders → elbows →
  wrists, hips → knees → ankles) projected through the same isometric projection as the room, so
  a character can face *any* direction and turns continuously. Limbs are rounded capsules, the torso
  is a smooth hull of cross-sections, the head turns with a moving face window under the hair.
* **Variety (deterministic per id):** height, build, skin tone, face shape, hair style and colour,
  facial hair, glasses, outfit family, colours, accessories, posture, gait timing. The same id
  always renders the same person.
* **Roles read from silhouette:** engineers (hoodies/tees, headset, badge), executives (blazer,
  upright posture), managers (shirt + lanyard + tablet), reception (polo/cardigan, headset),
  visitors (jacket, backpack).
* **Outline:** thin ink line, darker on the shadow side; one shade tone + soft gradient per
  material; contact shadow under the feet that shrinks as the body rises.

## 6. Motion

Animation is procedural and runs on one shared clock (`characters/animationClock.ts`) with delta
time. Poses blend; nothing snaps.

* Walk/run: planted feet (foot locking in world space, so no sliding), heel lift, knee bend from
  2-bone IK, counter-swinging arms, pelvis bob and sway, head stabilised, anticipation before
  starting, deceleration before stopping, turning with an angular spring.
* Idle: breathing, blinks, weight shifts and per-person gesture schedules (look around, watch,
  phone, stretch, coffee, glasses, head scratch, yawn). No two people share a schedule.
* Context: sit with a controlled descent, type with alternating hands, mouse hand, lean in to read,
  inspect racks (crouch, laptop), brew and sip coffee, gesture while talking.
* Emotion drives brows, eyes, mouth, posture and tempo, from live simulation state only.
* `prefers-reduced-motion` / the in-game setting: poses still blend to the right *state*, but
  without locomotion cycles, idle gestures or bobbing.

## 7. Lighting

Key light from the upper left (the window wall). Faces: top = lit, right (+y) face = mid, left
(+x) face = shade. Night turns on desk lamps, ceiling pools and monitor spill; emergency light is
a pool around the affected equipment, scaled by severity, never a screen tint.

## 8. UI

The world is the hero. HUD panels are dark warm-ink glass with a single accent per state, generous
radius (10–14 px), clear type hierarchy (display numerals, small caps labels), and motion that
confirms rather than decorates. Every icon is a simple line glyph on a 24 px grid.

## 9. Assets & licensing

All scene art is code-drawn SVG authored in this repository (MIT, same as the project). No
third-party art, fonts beyond the already bundled UI fonts, or sprite sheets are used. See
`docs/art-direction/ASSETS.md`.
