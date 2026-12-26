# IncidentZero — Menu Art Direction

**Status:** active since December 2026. It covers everything the player sees before, between and after
shifts. [ART_DIRECTION.md](ART_DIRECTION.md) still rules the office scene and the in-game HUD.

## 1. The idea

*The menu is the reception wall of the company you run.*

You are never on a page. You stand in front of a painted wall with the office (or the place the choice
is about) beside it. The same wall stays through every screen, so the menus read as one place you walk
through. References such as Two Point Campus, Project Hospital, Software Inc. and Planet Zoo were
studied for composition and finish only; nothing is copied.

## 2. The one bold thing

The selection is a **yellow patch cable** that plugs into the port beside the chosen entry. There is one
cable on screen, never a highlighted card. Everything else stays quiet so the cable can be loud.

The brand is a sign with cut letters. Its last letter is the leaf of a "days without incidents" counter:
it turns from 1 to 0 when the title opens. That leaf is also the app icon.

## 3. Materials

Each menu panel represents an object on the reception wall.

| Object | Class | Used for |
| --- | --- | --- |
| Painted wall with a lit end cap | `m-wall` | navigation and identity of the screen |
| Key | `m-key` | an action. Yellow = go, coral = destructive, plain = the rest |
| Enamel plate | `m-plate` | a name: company, day of the shift |
| Clipped sheet | `m-paper m-clip` | shift paperwork: briefing, run in progress, report, day summary, proposal, academy, glossary |
| Lockout tag | `m-lock` | the only shape of a destructive confirmation; the safe answer has the focus |
| Drive bay | `m-bay` | saved games |
| Building directory | `m-directory` | local companies |
| Equipment console | `m-console` | settings and the scenario builder |
| Trophy shelf | `m-hall` | records and decoration |
| Badge, tear-off calendar | career, daily | who you are, which day it is |

## 4. Tokens

| Token | Value | Role |
| --- | --- | --- |
| wall / lit / deep / edge | `#1c4f4a` `#2a6a62` `#123634` `#3f857b` | the painted wall |
| paper / ink | `#edf0e4` `#1a2b2a` | sheets and what is printed on them |
| sun / sun-deep | `#ffc845` `#c98a12` | cable, go, current choice. Nothing decorative |
| led | `#6df0b2` | something is on or connected |
| coral | `#ff7a5c` | loss and destruction |

Type is **Gabarito** in menus, **Inter** in the HUD and **Rajdhani** on plates inside scenes. All three
are local files under the SIL Open Font License (`frontend/src/assets/fonts`). Sentence case everywhere.
Hierarchy comes from size and weight, not from capitals, tracking or boxes.

## 5. Scenes

`components/menu/scenes` holds one original isometric set per destination: ten games, three Academy
lessons, the classic operation, career, daily and the results. They use the office's projection, props
and character rig, so a person looks the same in a menu and at a desk.

- Each set tells the decision of its game, not its category.
- Only the scene in view is mounted. It runs on the shared animation clock (scope `menu`).
- A full-screen menu counts as a cover (`useSceneCover`): the office behind it stops painting and its
  people leave the clock.
- Walkers keep a stride of 700 ms per tile or slower. Faster than that, the gait breaks.

## 6. The title and the simulation

The title shows the real office. If the company has nobody yet, `coverCast.ts` lends a day team to the
renderer. Those people never enter telemetry, saves, the HUD or the API, and leave with the title. The
camera looks at the corner each entry is about and returns the player's framing on exit.

## 7. Motion

| What | Time |
| --- | --- |
| hover, focus | 120–160 ms |
| press | 80 ms |
| cable to a new port | 180–240 ms |
| sheet, screen | 260–360 ms |
| door between menu and office | up to 540 ms |

Transitions use `transform` and `opacity`. The investigation and provider scenes also animate
`stroke-dashoffset` on traced lines. The door opens after the launch request resolves and does not
close while a replacement question is pending. Reduced motion keeps the title camera in one
framing and the catalog characters still.

The striped tag opens in the shared alert dialog above the entire scene, including on the pause
screen. Its copy scrolls separately on short screens. Keep both answers visible, put the safe one
first and let Escape dismiss just the question. On a phone, give the selected difficulty the full
width for its facts and keep all difficulty names in one row. A collection of up to three trophies
uses larger exhibits and an engraved outcome on the shelf.

## 8. Words

Say what happens: "Save", "Start paused", "Replace and start". No labels above titles, no strings of
facts joined by dots, no explanation of what the screen already shows. Every string exists in
English, Brazilian Portuguese and Spanish (`i18n/menuStrings.ts` and the existing catalogs).

## 9. Navigation and layout checks

The [menu audit](../../audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up)
records how the menus handle focus, Escape and narrow windows. Its screenshots show the restart
controls on both sides of the 820 px breakpoint and the daily warning in portrait and landscape.
