# Menu Redesign Audit, December 2026

The [December 28 visual review](#12-december-28-visual-review) shows the current menus and
compares them with the previous version. Sections 1–10 describe the December 23 design, including
its original cable selector, benchmarks and checks. The [December 26 follow-up](#11-december-26-follow-up)
covers keyboard navigation, confirmations, company switching and narrow screens.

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

[transition.jpg](./professional-menu-redesign/transition.jpg) shows six moments: the first
frame of the title, the cable plugged in, the run in progress, the briefing, the replace question and
the new game after the door opened.

- Hover 120–160 ms, press 80 ms, cable 180–240 ms, screens 260–360 ms, door up to 540 ms.
  The characters share the animation clock. Transitions use transforms and opacity. The provider
  and investigation scenes also animate SVG dash offsets in CSS.
- The door follows the launch request and state update. With other tests running
  on the machine, the office was in view 1.7 to 2.5 s after "Start paused", against 2.0 to 3.1 s before
  (three runs each). Mounting the office is one task of about 650 ms, up from about 450 ms. The door hides it.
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

6. **Final measurement.** The title cost twice the baseline's script and dropped frames, because the closer
   camera doubled the update rate of people at rest. They now slow down on the light tiers.

A defect older than this work came up in round 5: "Sign" in the Support Company day summary did nothing,
although the server accepts signatures there. It now opens the proposal and has a test.

## 7. Checks

All run on December 23, 2026, on one Windows laptop with disposable databases and accounts.

| Check | Result |
| --- | --- |
| Ruff, pip check | clean |
| Pytest | 449 passed. Coverage not measured in this round |
| TypeScript, ESLint | clean, zero warnings |
| Vitest | 991 passed in 103 files. Lines 88.43%, branches 82.07%, statements 86.76%, functions 80.89% (baseline: 955 tests, 87.64% lines, 81.44% branches) |
| Production build and compiled PWA | 2 passed |
| Browser suite without recordings | 58 tests: 56 passed and 2 failed in the complete run. Both passed after the corrections below |
| Gallery recordings | all selected cases passed in Portuguese and English. Two optional evidence videos were skipped |
| Hosted stack (Docker, HTTPS, WSS) | two invited accounts, ten games, saves, daily and career isolation passed. The stack was removed afterwards |
| Relative links in the touched documents | none broken |

Failures and what was done:

- **Rack menu test.** It clicked while the scene was still sliding back from the title, so the click landed
  beside the rack. The shared helper now waits for the scene to settle. 3 of 3 repeats passed, and so did
  every other suite that uses the helper.
- **Zoom indicator test.** It loads the office twice and takes 24 to 34 s, against a 30 s limit. The baseline
  also exceeds it on this machine. The limit is now 60 s and the checks are the same. 5 of 5 passed.
- **Queue sorted by keyboard.** It failed one time in five on both versions. The test sent keys before the
  ticket panel had taken its focus. It now waits for the panel. 5 of 5 passed.

The complete browser suite was not repeated in one go after these corrections.

## 8. Performance

Ten alternating runs per side on the same machine, low tier, production builds. Medians. Details and limits in
[PERFORMANCE.md](../../docs/PERFORMANCE.md#december-23-2026-the-redesigned-menus).

| Measure | Before | After |
| --- | --- | --- |
| Title FPS / p99 | 59.9 / 16.8 ms | 59.5 / 16.8 ms |
| Title ready | 1154 ms | 916 ms |
| Title script time per second | 90.2 ms | 131.4 ms |
| Catalog opens | 367 ms | 336 ms |
| Catalog FPS / p99 | 58.4 / 33.4 ms | 60 / 16.8 ms |
| Catalog script time per second | 81.9 ms | 51.3 ms |
| Catalog heap | 23.4 MB | 28.9 MB |

The title does more work than before at the same frame rate. Office scenarios showed no difference beyond
the variation between runs.

## 9. Accessibility

- The initial keyboard pass missed focus escaping the catalog, chapter changes during Tab navigation,
  and confirmation cancellation in saved games. The [follow-up](#11-december-26-follow-up)
  records the checks added for these paths.
- Dialog, tab, switch, slider and alert roles are kept, and so are the test identifiers.
- Text on sheets is at least 14 px. Primary keys use dark ink on yellow.
- Checked at 1280 × 720, 1366 × 768, 1440 × 900, 1600 × 1000, 1920 × 1080, 2560 × 1440 and 390 × 844, and
  at the widths of 150% and 200% browser zoom.
- No screen reader session was run.

## 10. Limitations

- The title does about 45% more script work per second than before. It held 59.5 FPS on the test laptop,
  but a weaker machine has less room.
- The catalog uses about 5 MB more memory.
- One laptop with an integrated GPU was measured, with other software open. No phone or second browser
  engine was tested.
- Until the server answers, the title shows the office without racks and team desks.
- In-game tools (incident details, log terminal, ticket panel, change board, replay) took the new colours but
  keep their layout.
- Public DNS, public certificates and load were not tested.

## 11. December 26 follow-up

Baseline `caaf28e`. The review reproduced seven issues in the local menu redesign before the fixes.
Testing used disposable local accounts and databases. The server rules and office floor plan stayed
unchanged.

| Reproduction | Expected behavior covered by regression checks |
| --- | --- |
| Begin a replacement in Crisis Room and press Escape | Cancel the question and return focus to Start. Moving to Field Support requires a fresh briefing and confirmation. |
| Pause and restart in a narrow window | Both answers are reachable at 390, 768, 820, 821 and 1280 CSS pixels wide. |
| Open a replacement during an official daily attempt | The loss warning and both answers fit the window. Cancelling preserves the run ID. |
| Choose Black Friday and Tab to Launch | The launch still starts Black Friday. Arrow keys navigate chapters. |
| Press End and Tab in the catalog | Focus stays in the catalog. Tab and Shift+Tab stay in the alert when a question is open. |
| Switch local companies while the catalog request fails or arrives late | A cached best belongs only to the company that requested it. |
| Load or overwrite a checkpoint | Cancel receives focus. Escape returns to the original action. The next Escape closes the screen. |

[Browser cases](../../frontend/e2e/menu-navigation.spec.ts) sample nine points per answer using
`elementFromPoint` before clicking. [Catalog tests](../../frontend/src/components/support/ModeCatalogModal.test.tsx)
control response order and failures. [Keyboard tests](../../frontend/src/components/modals/menuKeyboard.test.tsx)
also cover Enter on an occupied save and the language shortcut. [Reproduction commands](../../docs/TESTING.md#menu-regression-checks).

### Visual evidence

The gallery contains updated [difficulty](../../docs/screenshots/modos/catalog/difficulty-pt.png),
[trophy shelf](../../docs/screenshots/menus/hall-of-fame-pt.png) and
[replacement](../../docs/screenshots/menus/replace-game-pt.png) pairs in English and Brazilian Portuguese.
The earlier comparisons in section 4 remain historical.

| Narrow window or keyboard path | Capture |
| --- | --- |
| Restart before and after crossing the breakpoint | [390 × 844](./professional-menu-redesign/navigation/restart-390.png) · [820 × 720](./professional-menu-redesign/navigation/restart-820.png) · [821 × 720](./professional-menu-redesign/navigation/restart-821.png) |
| Official daily attempt and the replacement warning | [Portrait](./professional-menu-redesign/navigation/official-844.png) · [Landscape](./professional-menu-redesign/navigation/official-320.png) |
| Difficulty details on a phone | [Português](./professional-menu-redesign/navigation/difficulty-390-pt-BR.png) · [English](./professional-menu-redesign/navigation/difficulty-390-en.png) |
| Tab through the selected chapter | [Black Friday](./professional-menu-redesign/navigation/campaign-tab.png) |
| Load confirmation | [Saved games](./professional-menu-redesign/navigation/load.png) |

### Verification results

Windows, Node 24.24.0, one Chromium worker and disposable databases. See the
[per-case results](./professional-menu-redesign/navigation/browser-checks.json) for pass and
failure records, including the diagnostic retries.

| Check | Result |
| --- | --- |
| Backend | All 449 tests passed with 90.76% coverage. Ruff and `pip check` passed. |
| ESLint, TypeScript, Vite | Passed. Largest minified script 403.60 kB, previously 710.26 kB. |
| Vitest and coverage | 1,006 passed in 106 files. Lines 88.54%, branches 82.15%, statements 86.77%, functions 81.09%. |
| Browser inventory | 121 cases in 38 files. 65 functional cases and 56 in capture specs. |
| First integrated batch (`full`) | 62 of 67 passed, including both menu gallery cases. Ping-pong, three responsive matrix variants and Academy in English failed. |
| Functional batch (`regular`) | 63 of 65 passed with tracing off. All seven new menu cases and all five previously failing cases passed. |
| Isolated attempts (`recheck`, `two`) | One of four repeated checks passed at the original timeouts. Both passed with a 120-second test budget. |
| Final pair (`final-pair`) | Both passed without a command-line timeout override. Help Desk took 40.2 s, incident details took 14.1 s. |
| Default simulation clock (`default-clock`) | 64 of 65 passed in 50.6 minutes. The patrol test reached its 30 s limit waiting for the title action, before it could observe motion. |
| Patrol rechecks (`patrol-repeats`) | All three passed in 11.0 s, 7.7 s and 7.6 s with the original timeouts and motion assertions. |
| Final local run with the CI clock (`ci-clock`) | **All 65 functional cases passed in one run in 27.0 minutes with zero retries.** The patrol test passed in 8.6 s. |
| Hosted Docker build | The local HTTPS and WSS check passed on two disposable accounts, including all ten support games, command replay, post-mortem isolation, saves, career, daily progress and logout. |
| Compiled PWA | All three passed, including spectator startup, offline reload and patrol motion with and without reduced motion. |

The final local run used one Chromium worker, a fresh database and the same two-second support
tick as the CI workflow. It ran the same 65 cases as the default-clock batch. Both runs excluded
capture specs, left test timeouts in place and disabled tracing. The [test guide](../../docs/TESTING.md#menu-regression-checks)
includes the commands.

The default-clock run used a fresh database and no retries. The patrol timeout occurred at
`title-primary`. The captured page showed only the startup mark. The cause of that delay remains
unconfirmed. Both temporary servers needed a manual stop after the final case. The original
14 s polling window and the motion checks for travel, poses and redraws stayed in place.

During the original ping-pong timeout the ball appeared 26.8 s into a 30 s
test. Its new total budget allows for loading and both original 15 s observations. The resolution
matrix no longer creates a redundant page and releases each context in a finally block. Recorded
support decisions at the current tick now run while paused, before requesting 5× speed.

The two later timeouts affected the Help Desk return to classic and repeated opening of an
incident. The Help Desk test launches two games and now has a 90 s total budget. The incident
test has 60 s for loading and both cycles and waits for the actual incident title before pressing
Escape. Per-action assertions and the project-wide timeout remain in place.

Windows denied access to the default pytest temporary directory during 26 fixture setups.
A fresh run used a dedicated temporary directory and the suite’s isolated database. Both local
and hosted Compose configurations passed `docker compose config --quiet`. The hosted test used
a new Compose project bound to loopback. Its test accounts, containers and volumes were removed
after the checks. The backup restoration results still refer to December 22.

The [performance comparison](../../docs/PERFORMANCE.md#local-menu-measurements) showed lower
script time on the title screen, longer startup time and higher heap samples. No new tests ran on physical
phones, other browser engines or screen readers.

## 12. December 28 visual review

The review covered the 96 views in the gallery. The most disruptive elements were the heavy
vertical border over the office, identical sockets next to unrelated actions and the distance
between a volume control and its value. At phone width, the first settings layout filled most
of the screen with shortcuts before the player could reach a slider.

### Before and after

The left column shows the previous Portuguese gallery from `bc50a0f`. The right column opens
the corresponding current capture at 1600 × 1000.

| View | Previous | Current |
| --- | --- | --- |
| Title | [Previous title](./professional-menu-redesign/december-28/title-screen-pt-before.png) | [Live office and title](../../docs/screenshots/title-screen-pt.png) |
| Settings | [Previous controls](./professional-menu-redesign/december-28/settings-pt-before.png) | [Sound mixer](../../docs/screenshots/menus/settings-pt.png) |
| Catalog | [Previous list](./professional-menu-redesign/december-28/catalog-pt-before.png) | [Illustrated options](../../docs/screenshots/modos/catalog/catalog-pt.png) |
| Difficulty | [Previous table](./professional-menu-redesign/december-28/difficulty-pt-before.png) | [Selected level](../../docs/screenshots/modos/catalog/difficulty-pt.png) |

### Visual changes

- The title fades into the office. The final letter of the drawn wordmark carries the same
  lightning cutout as the app icon. The logo keeps its single roll from 1 to 0 when motion is enabled.
- The highlighted row carries its own background and arrow. This removes the old cable path,
  position measurements and resize observer. Each catalog choice has a distinct decorative
  icon. The text still supplies its accessible name.
- The mode preview gives the scenario title the most space. The level comparison keeps the numbers
  aligned, leaves absent facts blank and marks the selected heading in amber. In a panel up to 660 px wide,
  the details of the selected level occupy the space below the three choices.
- The master stays horizontal. Five independent channels turn upright when the panel has room.
  At phone widths, the shortcuts use two columns. The active section follows focus or scrolling.
- The Academy screenshot now waits for the selected lesson. The operations capture pauses the
  test session before loading each checkpoint. These changes affect the capture scripts only.

The server room, office geometry, simulation rules, language dictionaries and saved games are unchanged.

### Responsive evidence

| Viewport | Observed behavior |
| --- | --- |
| 390 × 844 | The [title](./professional-menu-redesign/december-28/title-390-pt.png), [mixer](./professional-menu-redesign/december-28/audio-390-pt.png), [catalog](./professional-menu-redesign/december-28/catalog-390-pt.png) and [level details](./professional-menu-redesign/december-28/difficulty-390-pt.png) fit a single column. |
| 821 × 720 | The [level summary](./professional-menu-redesign/december-28/difficulty-821-pt.png) adapts to the space beside the navigation. The full Continue button remains visible. |
| 1280 × 720 | [Graphics](./professional-menu-redesign/december-28/graphics-1280-pt.png) stays selected after crossing the breakpoint from a phone. Its focused control stays in view. |

The [layout test](../../frontend/e2e/menu-layout.spec.ts) also checks the final title action at
360 × 640 and a five-point change to the music volume while master volume stays unchanged.
The [social preview](../../frontend/public/og-image.png) uses a 1200 × 630 capture of the English
opening screen with the development version hidden.

### Verification on December 28

| Check | Local result |
| --- | --- |
| Frontend | 1,006 tests passed in 106 files during the redesign. Two new unit tests cover current-section tracking and distinct catalog icons. The subsequent menu and settings runs passed 64 tests in seven files and 43 tests in three files. These runs overlap. |
| Chromium | 43 distinct cases passed across several runs. The selection covered menu navigation, campaign, smoke tests, responsive behavior and gallery scenarios. Each batch used one worker with automatic retries disabled. The support test clock used one second per tick. |
| Build | TypeScript, ESLint with zero warnings and the production build passed. |
| Compiled PWA | Three cases passed for spectator mode, service worker update and offline shell, and patrol animation with and without reduced motion. |
| Hosted build | Two test accounts on a disposable local Docker stack passed HTTPS login, WSS, ten hosted games, idempotent commands, checkpoint, daily and career isolation, and logout. The stack was removed after validation. |
| [Gallery](../../docs/screenshots/README.md) | Refreshed 36 English and Portuguese pairs, including both sign-in screens before invite entry. All 192 gallery PNGs are paired, indexed and 1600 × 1000. |

The first run of the operations capture attempted to load a checkpoint before pausing. One cold
start exceeded the initial title wait. A later capture timed out during a machine suspension.
After the capture fixes, both languages completed on a fresh server. The Spanish test with reduced
motion also caught the Graphics selection scrolling out of view when changing layouts. The console
now observes its final size and restores the focused control. The final batch passed all seven
cases for the two main menu captures, the two Support Company runs and the three layout languages.

This review used Chromium with resized windows. It did not include a physical phone, a screen reader,
a cross-browser run or new frame-rate benchmarks. The December 23 metrics describe the earlier
design. The backend and unrelated browser suites were outside this visual review.
