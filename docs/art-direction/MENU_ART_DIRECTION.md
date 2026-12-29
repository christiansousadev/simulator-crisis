# IncidentZero — Menu art direction

The title opens onto the live office. The left edge darkens behind the choices, so the player
can read them while the staff and equipment stay in view. In the catalog, choosing a destination
changes the room and its description. The [office art direction](ART_DIRECTION.md) covers the
world and its in-game HUD.

## Title and identity

[Wordmark.tsx](../../frontend/src/components/menu/Wordmark.tsx) draws the two slanted lines
of lettering in SVG. “Incident” is off-white and “Zero” is gold. The last figure has a
lightning bolt cut through it. On first opening, the figure rolls from one to zero. The same
zero appears on the app icon and the loading screen.

The primary action receives focus when the title opens. A new company can start an operation.
A company with a resumable shift sees Continue and a summary of its run. The company or account
control, mute switch, connection status and version sit below the actions.

The camera follows the selected destination. Saved games bring the racks into view and Career
frames the boardroom. The office restores the player's camera when the title closes.
For a company with no staff yet, `coverCast.ts` supplies a team for the opening shot. These
characters exist only in the renderer and leave no personnel records or saved progress.

## Reading the menu

One amber bar with an angled end and a chevron identifies the current action. Its label and
icon turn dark together. The [icons](../../frontend/src/components/menu/MenuGlyph.tsx) use
simple silhouettes and a second tone for faces and recesses. The text supplies each button's
accessible name. Faint [circuit traces](../../frontend/src/components/menu/traces.svg) sit
behind the choices.

[CableNav.tsx](../../frontend/src/components/menu/CableNav.tsx) keeps one `data-current`
button per list. The title and catalog follow mouse movement and keyboard focus. Up and Down
cycle through enabled options. Home and End go to the ends of the list. Enter activates the
focused action. In lists such as Settings and Campaign, moving the pointer over a row leaves
the current choice in place.

## From catalog to shift

The catalog groups ten support and operations games, three Academy lessons and the classic
selector. Career and Daily Challenge have separate actions. Three small angled marks near the
back control track the path through the game list, difficulty and briefing. The current step
also has a translated label for screen readers.

- **Game.** A scene and its caption follow the selection. The caption includes the estimated
  duration when available.
- **Difficulty.** The available levels share aligned rows for comparisons. A stepped meter
  indicates difficulty and a check marks the selected heading. On phones, the level names
  stay together and the selected facts occupy the full width underneath.
- **Briefing.** A clipped sheet shows the objectives and start action. When starting would
  replace a run, a striped warning opens above the scene. The safe action has focus. The text
  can scroll independently on short screens. Escape closes that question before returning
  through the briefing and difficulty screens.

## Settings

Six shortcuts lead to audio, graphics, camera, accessibility, language and keyboard controls.
They share a scrolling console. Focus or scrolling updates the active section. On a phone,
the shortcuts form a two-column grid and the arrow keys follow that layout.

The [mixer](../AUDIO.md#settings-mixer) sits below a view of the Help Desk. On a wide console
the master fader runs horizontally above five vertical channel strips. Their scales, grip
positions and percentages all reflect the stored mix. At smaller widths they become a single
list of horizontal controls. The other settings use switches, graphics level indicators,
choice buttons and keycaps.

## Office objects

| Object | Role |
| --- | --- |
| Drive bays | Each bay holds a save slot, its state and the available actions. |
| Staff badge and calendar | The badge shows the current career rank. The calendar identifies the daily edition. |
| Clipped paper | Briefings, lesson notes, proposals and reports share a light reading surface. |
| Trophy shelf | The Hall of Fame uses larger exhibits and an engraved outcome for collections of up to three. |
| Striped tag | Destructive actions need an explicit choice, including a restart from pause. |

## Colour and type

[menu.css](../../frontend/src/components/menu/menu.css) defines the shared palette.
[settings.css](../../frontend/src/components/modals/settings.css) applies it to the mixer and controls.

| Colour | Hex | Use |
| --- | --- | --- |
| Petroleum blue | `#0d2232`, `#102b3d`, `#173649` | Background, navigation and mixer surface |
| Off-white | `#f2f5ef` | Lettering and control labels |
| Amber | `#ffcb4f` | Selected action, primary key, master fader and zero |
| Mint | `#76d7ce` | Section headings, channel levels and active switches |
| Paper and ink | `#edf0e4`, `#1a2b2a` | Printed shift information |
| Coral and red | `#ff7a5c`, `#d9482e` | Losses and destructive actions |

Gabarito carries the menu headings and choices. Inter covers the HUD and the explanatory text
in Settings. Rajdhani appears on signs inside the scenes. The three [typefaces](ASSETS.md) are
stored locally. The menus support English, Brazilian Portuguese and Spanish.

## Motion and rendering

[Stage.tsx](../../frontend/src/components/menu/Stage.tsx) renders navigation before mounting
the illustrated view. Opaque screens suspend the office's animation work after the transition.
Pause keeps the office visible. [ModeScene.tsx](../../frontend/src/components/menu/scenes/ModeScene.tsx)
mounts the active set using the office projection, furniture and character rig. The shared
animation clock has separate `menu` and `office` scopes.

The amber highlight moves into place in 160 ms. Keys depress in 80 ms. The door opens once
the launch request resolves. Reduced motion keeps the title camera fixed, displays the zero
immediately and stills the catalog characters.

## Visual checks

The [December 28 visual review](../../audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#12-december-28-visual-review)
includes the current menus, the previous gallery and focused examples at 390, 821 and 1280 px.

## Earlier reviews

The [December 23 menu review](../../audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md)
documents the earlier reception wall and patch cable. Its
[December 26 follow-up](../../audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up)
records the focus, confirmation and narrow-window checks for that revision.
