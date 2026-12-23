# Menu Redesign Audit, December 2026

**Scope:** every menu and navigation screen: sign-in, companies, title, catalog, difficulty, briefing,
campaign, scenario builder, career, promotion, daily challenge, Academy, hall of fame, decoration shop,
history, saves, pause, settings, credits, confirmations, results, day and shift summaries, glossary and
tutorial offer.
**Not changed:** the backend has no edited file. Rules, balance, saves, career, daily reservation,
invite sign-in, account isolation, API, floor plan and the five racks are the same.
**Baseline:** commit `45d9e11`. **Evidence:** [`professional-menu-redesign/`](./professional-menu-redesign/).
**Design rules:** [MENU_ART_DIRECTION.md](../../docs/art-direction/MENU_ART_DIRECTION.md).
Dated earlier audits stay as they were.

## 1. Diagnosis

| Problem in the baseline | Where it shows |
| --- | --- |
| Every screen was a centred navy window with rounded boxes inside rounded boxes | catalog, career, settings, results |
| The catalog was a grid of equal cards with an icon, a badge and a paragraph | `compare-catalog.jpg` |
| Small capitals with wide tracking above almost every block | briefing, results, hall of fame |
| The title put a panel over the office and had no relation to it | `compare-title.jpg` |
| Each menu opened on top of another, so the way back was a pile of windows | title → catalog → difficulty → briefing |
| Destructive answers looked like any other button | abandon and replace questions |

## 2. Direction

The menus are the reception wall of the company. A painted wall holds the navigation and the place the
choice is about stands beside it. The one loud element is a yellow patch cable that plugs into the
chosen entry. Paperwork is clipped sheets, saves are drive bays, records are objects on a shelf, and a
destructive question is a lockout tag. The last letter of the name is the leaf of a "days without
incidents" counter, also used as the app icon. The listed games were references for composition and
finish. No asset, name or layout was copied.

## 3. What was built

| Part | File |
| --- | --- |
| Full-screen place with wall, view, one-step way back and entry motion | `frontend/src/components/menu/Stage.tsx` |
| Cable navigation (arrow keys, Home/End, pointer, focus) | `CableNav.tsx` |
| Keys, faders, rockers, choices, lockout tag, wordmark, trophies | `Key.tsx`, `Controls.tsx`, `LockoutTag.tsx`, `Wordmark.tsx`, `Trophy.tsx` |
| Sixteen original isometric sets with the office's projection, props and character rig | `scenes/` |
| Paper, tag and board materials for the shared dialog | `common/Modal.tsx`, `menu/menu.css` |
| Title camera and the borrowed day team of an empty company | `office/coverShots.ts`, `office/coverCast.ts` |
| Pause of the office behind a full-screen menu | `store/useSceneCover.ts` |
| Texts in English, Portuguese and Spanish | `i18n/menuStrings.ts` |

All fourteen catalog entries remain (ten support and operations games, three Academy lessons and the
classic operation), plus career and daily. Difficulty shows the differences the server publishes. Games
still start paused.

## 4. Before and after

Left: baseline. Right: this version. Portuguese, 1600 × 1000.

| Screen | Image |
| --- | --- |
| Title | [compare-title.jpg](./professional-menu-redesign/compare-title.jpg) |
| Catalog | [compare-catalog.jpg](./professional-menu-redesign/compare-catalog.jpg) |
| Difficulty | [compare-difficulty.jpg](./professional-menu-redesign/compare-difficulty.jpg) |
| Briefing | [compare-briefing.jpg](./professional-menu-redesign/compare-briefing.jpg) |
| Career | [compare-career.jpg](./professional-menu-redesign/compare-career.jpg) |
| Daily challenge | [compare-daily.jpg](./professional-menu-redesign/compare-daily.jpg) |
| Hall of fame | [compare-hall.jpg](./professional-menu-redesign/compare-hall.jpg) |
| Settings | [compare-settings.jpg](./professional-menu-redesign/compare-settings.jpg) |
| Saved games | [compare-saves.jpg](./professional-menu-redesign/compare-saves.jpg) |
| Campaign | [compare-campaign.jpg](./professional-menu-redesign/compare-campaign.jpg) |
| Pause | [compare-pause.jpg](./professional-menu-redesign/compare-pause.jpg) |
| Result | [compare-result.jpg](./professional-menu-redesign/compare-result.jpg) |

The two result images come from different games. The [gallery](../../docs/screenshots/README.md) has every
screen in Portuguese and English.

## 5. Motion

[transition.jpg](./professional-menu-redesign/transition.jpg) shows frames of the title opening, the
replace question, the closing door and the first office frame.

- Hover 120–160 ms, press 80 ms, cable 180–240 ms, screens 260–360 ms, door up to 540 ms. Only
  `transform` and `opacity` move, on the shared animation clock.
- The door waits for the server, never for a timer.
- With reduced motion, the title and the catalog had no running animation and no scene transform changed
  during a 1.5-second sample.

## 6. Refinement rounds

1. **First full pass.** The door closed, reopened for the replace question and closed again. The catalog
   opened slower than before (656 against 392 ms) and the title lost frames. The daily seed had been left
   out. All corrected.
2. **Small screens and languages.** Phone layouts for campaign, career and hall. Catalog fits 720 px.
   Escape goes back one step.
3. **Gallery review.** An achievement notice covered the Save key. A shelf with one trophy looked
   unfinished. At 2560 × 1440 the menus were too small and at 1440 × 900 the catalog list was cut.
4. **Frame-by-frame review of the opening.** One frame showed the whole building before the camera
   moved, and the day team sat without desks until the server answered.
5. **Leftovers.** Day and shift summaries, contract proposals, the SRE academy, the glossary and the
   tutorial offer still used boxes inside boxes.

A defect older than this work came up in round 5: "Sign" in the Support Company day summary did nothing,
although the server accepts signatures there. It now opens the proposal and has a test.

## 7. Checks

@@CHECKS@@

## 8. Performance

Five runs per side on the same machine, low tier, production builds. Details and limits in
[PERFORMANCE.md](../../docs/PERFORMANCE.md#december-23-2026-the-redesigned-menus).

| Measure | Before | After |
| --- | --- | --- |
| Title FPS / p99 | 58.5 / 33.3 ms | 59.5 / 16.8 ms |
| Title ready | 1273 ms | 915 ms |
| Title script time per second | 94.3 ms | 157.1 ms |
| Catalog opens | 392 ms | 353.5 ms |
| Catalog FPS / p99 | 58.5 / 33.3 ms | 60 / 16.8 ms |
| Catalog script time per second | 81.6 ms | 49.4 ms |
| Catalog heap | 20.6 MB | 24.9 MB |

The title does more work than before. These runs predate the last round of fixes (camera framing, day team, paper dialogs).

## 9. Accessibility

- Every screen works with arrows, Tab, Enter and Escape. Focus is visible and returns to the entry that
  opened the screen. In a destructive question the safe answer has the focus.
- Dialog, tab, switch, slider and alert roles are kept, and so are the test identifiers.
- Text on sheets is at least 14 px. Primary keys use dark ink on yellow.
- Checked at 1280 × 720, 1366 × 768, 1440 × 900, 1600 × 1000, 1920 × 1080, 2560 × 1440 and 390 × 844, and
  at the widths of 150% and 200% browser zoom.
- No screen reader session was run.

## 10. Limitations

@@LIMITS@@
