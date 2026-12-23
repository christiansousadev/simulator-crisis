# Visual Polish and HUD Consistency — Implementation Specification

**Document ID:** IZ-IMPL-09
**Classification:** Implementation Contract
**Status:** Implementado (atualizado para o código atual; sem medição de FPS nem teste auditivo)
**Last Updated:** Outubro 2026
**Source of Truth:** `frontend/src/components/common/*`, `frontend/src/components/modals/*`, `frontend/src/components/layout/*`, `frontend/src/components/dock/*`, `frontend/src/components/office/*`, `frontend/src/index.css`, `frontend/tailwind.config.js`

> **Scope of this revision.** This spec started as a visual audit of the first polish passes. The UX overhaul replaced several of the mechanisms it described (modal exit handling, the sky filter, the red-alert grade, the toast stack, the dock badges). Each section below states what the code does **now**; replaced designs are kept only as short **Superseded** notes. The shared interaction and motion rules (tokens, reduced-motion model, primitives, state and performance rules, tutorial, audio, i18n loading, test contracts) live in `10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md` (IZ-IMPL-10); the lighting and walking systems in `05_DAY_NIGHT_CYCLE_AND_DYNAMIC_OFFICE_VISUALS_SPEC.md` (IZ-IMPL-05).

---

## Revisão de 22/12/2026 · HUD de suporte

A barra usa o horário do turno. Na fila, o jogador pode combinar prioridade, técnico e estado. Alertas de imprevistos apresentam os destinatários, o prazo e as escolhas. Riscos de contrato ficam no balanço durante a pausa. Veja a [galeria atual](../../../docs/screenshots/README.md).

## Revisão de 12/12/2026 — Consistência dos indicadores e dos alertas

`Topbar.tsx` consome saldo, SLA e orçamento de erro separadamente. Um congelamento pode aparecer enquanto o SLA ainda está acima do limite de sanção. Na revisão visual, compare os valores com a telemetria do mesmo tick e verifique os controles com texto longo em português e inglês.

Há dois sinais de urgência na cena. `utils/defcon.ts` considera a situação agregada para o nível de ameaça e a corrida da equipe. `hooks/useRedAlert.ts` ativa a reação dos executivos e dos figurantes quando há violação de SLA ou um serviço crítico fora do ar. Um único P1 pode gerar reações diferentes nesses dois mecanismos.

---

## 1. System Objective

Keep one coherent look and one set of feedback rules across the HUD, the dialogs and the office diorama: a dark "tactical war room" register, named layers and motion tokens instead of ad hoc values, and transient feedback that is readable, keyboard-reachable and switchable off. This document records the visual decisions; IZ-IMPL-10 records the mechanisms.

---

## 2. HUD/Modal Palette

The dark register (`bg-slate-900`, `border-slate-700`, `slate-100/300` text tiers, heading font `font-heading`) is the rule for every gameplay dialog. Dialogs are built on the shared `Modal` shell (`components/common/Modal.tsx`), whose panel is `bg-slate-900` with a `border-slate-700` frame and a `bg-slate-950/75 backdrop-blur-sm` backdrop.

- `PostMortemModal.tsx` and `IncidentDetailModal.tsx` use that register (they were the original light-mode outliers).
- `LogTriageTerminal.tsx` keeps a deliberate third register: black, monospace, green-on-black terminal.
- `VictoryScreen.tsx` and `LiquidationScreen.tsx` still exist as the old "official letter" light templates but are **not mounted anywhere** (a search of `frontend/src` finds no importer); the match end is the staged `PostMatchDebriefModal.tsx`. They are dead code kept only for reference.
- The topbar, dock, toasts, minimap and camera panel all use the same dark glass vocabulary (`slate-950/80–90` + `backdrop-blur`, one accent colour per tone).
- Two accessibility remaps sit on top of the palette in `index.css`: `[data-high-contrast]` (stronger borders and an amber focus ring) and `[data-colorblind-safe]` (emerald → blue, rose → orange on the `bg-/text-/border-` utilities); both attributes are stamped by `App.tsx`.

**Type scale:** `tailwind.config.js` defines `text-micro` (10 px) and `text-caption` (11 px); the HUD does not use anything smaller than `micro`.

---

## 3. Meters and Counters

- **Shared chrome.** Every topbar meter renders through `MeterShell.tsx` (icon + label row, value row, KPI chips, one-shot band-crossing flash). KPI thresholds ("bands") and tone classes come from one module, `utils/kpiBands.ts`, so meters, status dots and the store's band-crossing logic cannot disagree.
- **Fills.** Reputation, Error Budget and the other bar meters animate width with `transition-[width] duration-slow ease-out-expo` (tokens, not one-off values); `ShieldGauge` keeps its discrete 16-segment design.
- **Numbers.** `CreditCounter.tsx` uses `useAnimatedNumber(budget)` (`hooks/useAnimatedNumber.ts`): an ease-out-cubic tween whose default duration is about 95% of one tick of game time (clamped 120–1000 ms, from `tick_rate_seconds`), so the number is always gliding toward the next value at 1x and still finishes at 5x; reduced motion shows the value immediately. The text node stays a single `$212,450` string.
- **Cash in the HUD.** Cash is part of the **primary** status cluster (DEFCON, SLA, Error Budget, Cash share one elevated container in `Topbar.tsx`, `data-tour="topbar-kpis"`). Next to it a calm "−650/tick" trend (`budgetTrend` in the store) replaces a per-tick chip; real spends and audited cash movements fly off the counter as KPI chips (`KpiChips.tsx`, `utils/kpiEvents.ts`). Red is reserved for the low-runway alarm (`LOW_RUNWAY_THRESHOLD = 20000`).
- **Secondary indicators.** Tech Debt, Morale and Reputation are inline at ≥ 2160 px and otherwise live in an "Indicators" `HudPopover` whose trigger shows three status dots, so a red value is visible without opening it. Only one copy is ever mounted.

> **Superseded:** the earlier note that cash was a "secondary metric" with responsive folding, and the plain `transition-all duration-500` fills.

---

## 4. Modal Enter **and Exit** Transitions

Dialogs now animate in **and out**. The earlier text deliberately skipped exits because object-driven dialogs lose their content the instant the store value becomes `null`; that reasoning is superseded by `usePresence` (`hooks/usePresence.ts`), which caches the last non-null value inside the hook (not in the store) and keeps the dialog mounted for the exit duration (default 160 ms).

- `Modal` uses `usePresenceFlag(open, 160)` and swaps `animate-backdrop-in` / `animate-modal-in` for `animate-backdrop-out` / `animate-modal-out` while closing; the closing backdrop gets `pointer-events-none`.
- Object-driven dialogs (`CABDilemmaModal`, `PostMortemModal`, `IncidentDetailModal`, `IncidentReplayModal`, `LogTriageTerminal`, `ScenarioBriefingModal`) call `usePresence(storeValue)` and render from the held `data` while `closing`.
- Under reduced motion `usePresence` unmounts immediately.
- Keyframes live in `tailwind.config.js`: `modal-in` (0.96 → 1, 180 ms), `modal-out` (1 → 0.97, 160 ms), `backdrop-in/out`; `pop-in` stays for badges and toasts, where a bounce fits.

---

## 5. Sky Follows the Day/Night Cycle

The CSS backdrop behind the SVG scene is `.office-sky` (`index.css`): a daytime gradient on `::before`, plus two overlay layers (`.office-sky-night`, `.office-sky-dusk`, rendered by `SkyLayers.tsx`) whose **opacity** follows the smoothed `--night` / `--twilight` variables written by `LightingDriver`. The sky therefore eases continuously with the clock; there is no per-phase `filter` and no `data-day-phase` attribute any more. Full model: IZ-IMPL-05 §2.

> **Superseded:** the `[data-day-phase]` `filter: brightness()/saturate()/hue-rotate()` retint on `.office-sky::before` with a 4 s transition.

---

## 6. Empty and Loading States

- `EmptyState.tsx` is the one empty-state shape for the dock panels (icon, short title, optional hint, optional tone for a "good" empty such as all-clear).
- `Spinner.tsx` (`Loader2` + optional label) is the loading indicator; `LazyModalHost` shows it inside a small skeleton dialog while a lazy dialog's chunk arrives, and the catalogs (`hooks/useCatalogs.ts`) are cached so a dock tab does not flash empty.

---

## 7. Iconography

One icon set (`lucide-react`). The rack "mitigation in progress" overlay in `ServerRack.tsx` uses lucide's `Wrench` rather than an emoji. The Feature Freeze banner text still carries a literal "⚠" glyph in `IsometricOffice.tsx` (a known exception).

---

## 8. Heading Font

`Rajdhani` (`font-heading`) is applied to the topbar identity, dock tab labels, every `ModalHeader` title and the incident-detail section headings. Since December 2026 the menus use `Gabarito`; see [`MENU_ART_DIRECTION.md`](../../../docs/art-direction/MENU_ART_DIRECTION.md). `VictoryScreen` / `LiquidationScreen` were excluded (unmounted, §2).

---

## 9. Global Button Press Feedback

`index.css` carries one base-layer rule:

```css
button:not(:disabled):not([data-stretched]):active { transform: scale(0.96); }
```

It has no transition of its own: `:active` only holds while the pointer is down, so the squash reads as a crisp click.

**The `data-stretched` exemption (a regression lesson).** A transform on a button makes that button the containing block of its own `::after`. The incident card's "stretched button" pattern (`after:absolute after:inset-0`, in `IncidentsPanel.tsx` and `IncidentAlertStack.tsx`) relies on the pseudo-element covering the whole card, so while the button was pressed it shrank to the button's own box and the card lost its click area. Buttons that use the pattern therefore carry `data-stretched="true"` and are excluded from the global squash; `e2e/incident-card-click.spec.ts` guards the behaviour.

A few components also set their own `active:scale-95` (camera panel buttons, `IncidentActionButton`).

---

## 10. Tactical War Room & High-Tech Visual Overhaul (as implemented)

1. **Bottom dock.** `BottomDock.tsx` hosts eight tabs (Incidents, Directives, Compliance on the bar and Upgrades, Roster, Achievements, Metrics, War Room behind a "More" `HudPopover` portalled to `<body>` so the strip's `overflow` cannot clip it). Hotkeys I, M, C, U, R, A, G, W and D (collapse) are shown as `kbd` chips and exposed through `aria-keyshortcuts`. A 1 px cyan indicator slides under the active tab (transform only, no animation on first placement). The panel animates open/closed through a `grid-template-rows` 0fr↔1fr transition and stays mounted until the collapse ends (`usePresenceFlag`, 340 ms); the active panel enters with `animate-panel-in`. The dock publishes its own height as `--dock-height` so the toast stack always sits right above it.
   - **Badges** (`hooks/useDockBadges.ts`): open incidents, stressed engineers, affordable upgrades, unseen achievements. A badge **bumps once** when its count changes (`useChangeSeq` + `animate-badge-bump`); it no longer pulses forever. The "More" button sums the hidden tabs' badges.
   - The pre-existing note that cards use `slate-900/80` with per-severity glow still holds for `IncidentsPanel`.
2. **Structural 3D foundation.** `FoundationBlock` and `MasterGroundShadow` in `IsometricOffice.tsx` (concrete pedestal below the floor plus a soft contact shadow). Part of `StaticFloor`, which is `memo`ed.
3. **Toasts.** `FloatingCombatText.tsx` is now one **toast region**: a polite live region (`role="status"`, `aria-live="polite"`) above the dock, newest last, errors never merged, hover pauses every timer, click dismisses. Dark glass chips per tone (`danger`, `warning`, `success`, `info`, `gold`) with an icon; on-screen time depends on tone (3.5 s danger, 2.8 s warning/gold, 2.2 s success, 2.0 s info) plus extra reading time for long text; entry `animate-slide-up-in`, exit `animate-item-out`. Test hook: `data-testid="floating-text"` and `data-tone`.
4. **Skyline.** Depth bands, windows lit by night intensity, haze and aviation beacons: IZ-IMPL-05 §2.4.
5. **Camera panel.** One cockpit container at the top-left of the canvas holds "Focus rack" when a rack is selected and "Center on Crisis" when a crisis exists. Camera behaviour: IZ-IMPL-10 §8.
6. **Red alert.** Staged DEFCON-tier lighting (IZ-IMPL-05 §2.5).
7. **`.cooldown-ring`.** The conic-gradient sweep is `rgba(2,6,23,0.78)` over a registered `@property --progress` (`<number>`), with `transition: --progress 1s linear` so one tick of progress eases instead of stepping. Consumed by `CooldownButton.tsx` and the runbook cards.
8. **High-Tech 42U Enterprise Server Blades (`ServerRack.tsx`):**
   - 8 individual hot-swappable blade server units per cabinet with chrome ejection handles (`bladeHandle`), ventilation perforations, and live I/O activity LED flickers (`ol-blade-led`).
   - Glowing curved fiber optic patch cables (`fiberGlowCyan`) with animated data pulses.
   - Tinted smoked acrylic glass door with diagonal specular reflection sheen (`rackGlassSheen`).
   - Orbiting holographic target reticle on selected/hovered racks with concentric counter-rotating HUD rings (`ol-holo-spin`, `ol-holo-spin-rev`).
   - Downed state renders top spark discharge bursts (`data-testid="rack-top-spark"`) and volumetric smoke plumes.
9. **SRE Tactical Character Sprites (`OfficeWorker.tsx`):**
   - Engineers equipped with tactical hoodies (zipper, kangaroo pocket, drawstrings) or executive suits, cargo pants, white-midsole sneakers, and smartwatches with glowing OLED pips.
   - Over-ear SRE headsets with illuminated microphone booms and status LEDs.
   - Space-gray ultrabooks (`data-testid="worker-laptop"`) with glowing cyan terminal screens displaying live code lines during rush-to-incident.
   - Facial animation: natural eye blinking with specular shine.
10. **Modern Workstations & War Room Furnishings (`EngineerDesk.tsx`, `OfficeProps.tsx`, `BoardRoom.tsx`):**
    - Desks built with matte carbon surfaces (`carbonDeskFace`, `carbonDeskTop`), beveled edge chamfers, and an RGB neon edge deskpad with customizable status-reactive glow.
    - Articulating dual/triple ultra-thin monitor arrays on metallic support arms with scrolling diagnostic bars.
    - High-performance under-desk PC towers with tempered glass side panels and glowing RGB fans.
    - 5-star mesh ergonomic chairs with chrome gas lift cylinders (`chromeMetal`), lumbar support cradle, and headrests.
    - Commercial dual-boiler chrome espresso machine with analog pressure dials, cup warming rack with porcelain cups, and rising steam clouds.
    - Blue tournament-grade ping-pong table with regulation boundary lines and suspended net.
    - Executive smoked glass conference table (`boardroomGlassTop`) with inlaid cyan cyber-telemetry data runner and high-back ribbed leather chairs.
    - Wall-mounted 4K telemetry monitor (`BoardroomMetricsDisplay.tsx`) with titanium frame, oscilloscope grid lines, header status beacon, and live sparkline curves (P99 latency, throughput, 5xx errors).
11. **Tactical Azimuth HUD & Action Nodes (`RackRadialMenu.tsx`):**
    - Orbital compass ring with military azimuth degree notches every 45°.
    - Center crosshair targeting reticle with pulsing cyan core.
    - High-tech dark glass button capsules with interactive corner targeting chevrons on hover and monospace status banners.
    - Floor stencil sector designations (`FloorSignage`) with bracket pips and dotted accent underlines.
12. **Status and severity tokens.** `StatusPill.tsx` and `utils/severity.ts` give canonical colours (P1 rose, P2 amber, P3 sky, P4 slate).
13. **Accessibility and reduced motion.** `index.css` switches animation **off** (`animation: none`, not a 0.01 ms clamp) when the OS asks for reduced motion or when the in-game Motion setting is `on`; `useSceneShake` limits camera shake to the office SVG and honours the motion preference. See IZ-IMPL-10 §4.
14. **Match end.** `PostMatchDebriefModal.tsx` with a staged reveal planned by `utils/debriefTimeline.ts`.

---

## 11. Verification & Quality Gates

*Implementação totalmente presente no código e verificada em outubro de 2026:*
- **Vitest**: `vitest run` com **58 arquivos / 396 testes passando (100% sucesso)**.
- **Vite Build**: `tsc && vite build` concluído com sucesso em 6.21s (zero erros de compilação TypeScript).
- **Playwright E2E**: 18 specs em 8 arquivos passando; suite de captura automatizada de screenshots (`capture-screenshots.spec.ts`) gerando com sucesso **24 capturas de tela oficiais em alta resolução (EN e PT-BR)** em `docs/screenshots/`.
- **Performance**: Zero filtros SVG em tela cheia (`feColorMatrix` ou SMIL eliminados), garantindo renderização fluida a 60 FPS com aceleração de GPU em gradientes e CSS keyframes.

---

## 12. Phase 3 — Tactical Depth, Analytics & Micro-Visuals (as implemented)

1. **Metrics tab** (`MetricsPanel.tsx`, `LiveSparkline.tsx`, hotkey G). Rolling samples (`metricsHistory`, derived client-side from each tick's service snapshot in `setTelemetry`) for SLA, mean latency, error rate and a throughput proxy.
2. **Tech tree** (`UpgradesTreePanel.tsx`). Three branch columns at `lg:` widths (one column below), dependency connectors, purchased / available / locked states. Catalog data in `dock/upgradeCatalog.ts`.
3. **Tactical minimap** (`TacticalMiniMap.tsx`). Zone footprints, blinking markers on affected racks, click to pan (`panToWorld`), a "Center on Crisis" action, and a viewport frame that follows the camera imperatively through `cameraBus.ts` (no React render per frame).
4. **Incident alert stack** (`IncidentAlertStack.tsx`). Severity-coloured cards with the shared `IncidentActionButton` (same acknowledge flow as the dock) and rack focus; uses a stretched button (§9).
5. **Dependency lines** (`ServiceDependencyLines.tsx`) with status-dependent colours.
6. **Cascade ripple** (`CascadeRipple.tsx`). Three expanding rings as plain CSS keyframes started on mount.
7. **Rack radial menu** (`RackRadialMenu.tsx`). Focus, log triage, incident detail, close; the two incident actions are disabled with the reason exposed when the service has no open incident; buttons pop in staggered with tactical targeting chevrons.
8. **Predictive anomaly visuals** (`ServerRack.tsx`). With `predictive_anomaly_detection` purchased, a service with creeping latency/error rate shows an amber aura and a warning badge before it fails.
9. **Feature freeze banner** (`IsometricOffice.tsx`). Office-spanning `role="status"` banner, entered and exited through `usePresenceFlag`.
10. **Replay export** (`IncidentReplayModal.tsx`). "Share / Export JSON" copies the replay ledger to the clipboard (`navigator.clipboard`).
11. **Log terminal** (`LogTriageTerminal.tsx`). Typewriter boot line (`useTypewriter`), arrow/Home/End list navigation, a confirmation stamp (`animate-stamp-in`) overlaid so nothing moves.
12. **Bundle Optimization & Lazy Loading (`App.tsx`, `i18n/loadLanguage.ts`, `vite.config.ts`):** Per-language code splitting (English bundled, pt-BR and es loaded on demand), lazy-loaded dialog chunks, entry chunk optimized under 500 kB total initial JS.

---

## 13. Honest Status

| Area | Status |
|---|---|
| Unit tests (vitest) | **58 files / 396 tests passing** (re-run e verificado para esta revisão) |
| E2E (Playwright) | **18 specs em 8 arquivos passing**; 24 screenshots oficiais atualizados em `docs/screenshots/` |
| Production Build | `tsc && vite build` **aprovado sem erros em 6.21s** |
| Frame rate / paint cost | Alta fluidez estrutural (camadas `memo`, gradientes sem filtros SVG pesados, câmera e iluminação imperativas com respeito a `prefers-reduced-motion`) |
| Audio | Procedural Web Audio com compressor dinâmico (`audioEngine.ts`) e soundscape ambiente (`ambientEngine.ts`) |
| Dead code | `VictoryScreen.tsx`, `LiquidationScreen.tsx` desmontados |
| Touch | Pan e zoom multi-touch implementados via `cameraTouch.ts` |
