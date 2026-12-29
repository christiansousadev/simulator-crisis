# Graphic Assets — Origin and Licence

The isometric office, its characters and the menu scenes are SVG graphics drawn in this repository.
The project's [MIT licence](../../LICENSE) covers the original artwork. The table distinguishes
those assets from the fonts and interface icons supplied by third parties.

| Asset family | Where | Origin |
| --- | --- | --- |
| Characters (bodies, faces, hair, clothing, props in hand) | `frontend/src/components/office/characters/` | Authored in code (paths generated per frame from the rig) |
| Furniture, rooms, data center, decor | `frontend/src/components/office/*.tsx` | Authored in code (`IsoBox`, paths, gradients, patterns) |
| Interior material library (phase 11): floor patterns `fl-raised`, `fl-walnut`, `fl-noc`, `fl-cafe`, `fl-terrazzo`, `fl-oak-grain`; `mat-frost`, `glass-sheen`, `wall-plaster*`, `wall-feature`, `mat-tufted`, `mat-books-b`, `mat-rug-exec` | `FloorDecals.tsx` (`InteriorMaterials`, mounted once with `LightGradients`) | Authored in code (SVG patterns/gradients, grid-space floors via `GridFloor`) |
| Wayfinding plaques, aisle signs and painted interior labels (text from `src/i18n/interiorStrings.ts`) | `OfficeProps.tsx` (`WayfindingPlaque`), `PerimeterWalls.tsx`, `GlassWall.tsx`, `ServerRoom.tsx` | Authored in code |
| City, sky, exterior, weather | `SkylineBackdrop.tsx`, `SkyLayers.tsx`, `ExteriorGrounds.tsx`, `scene.css` | Authored in code / CSS |
| Character portraits (UI) | `frontend/src/components/common/CharacterPortrait.tsx` | Authored in code, seeded per id |
| Menu action and game icons | [MenuGlyph.tsx](../../frontend/src/components/menu/MenuGlyph.tsx) | Original SVG paths in a 24 × 24 view box. Each icon inherits the colour of the current row. |
| Interface symbols including the audio channel icons | `lucide-react` (ISC licence) | Third-party React components |
| Audio: engine, music, UI / alert / gameplay sounds | `frontend/src/utils/audioEngine.ts`, `musicEngine.ts`, `sound.ts` | Procedural Web Audio synthesis, original, MIT. No sample files |
| Audio: office foley (footsteps, typing, mouse, doors, chairs, coffee machine, equipment beeps, chatter murmur) | `frontend/src/utils/foley.ts`, `sfx.ts` | Procedural Web Audio synthesis (filtered noise + oscillators), original, MIT. No sample files |
| Audio: ambience beds (room tone, server ventilation, rain, distant city traffic, horns, drips) | `frontend/src/utils/ambientEngine.ts` | Procedural Web Audio synthesis, original, MIT. No sample files. See `docs/AUDIO.md` |
| Menu scenes, trophies and paperwork | `frontend/src/components/menu/` | Original artwork. The scenes reuse office furniture and the character rig. |
| Lettering and circuit traces | [Wordmark.tsx](../../frontend/src/components/menu/Wordmark.tsx) and [traces.svg](../../frontend/src/components/menu/traces.svg) | Original SVG lettering with a lightning bolt cut through the golden zero. The traces sit behind the menu options. |
| Typefaces: Gabarito, Inter, Rajdhani | `frontend/src/assets/fonts/` | Third-party, SIL Open Font License 1.1. Licence texts beside the files; served locally, available offline |
| Browser, home screen and PWA icons | [shield-alert.svg](../../frontend/public/shield-alert.svg), `favicon.ico`, `apple-touch-icon.png`, `pwa-*.png`, `maskable-icon-512x512.png` in `frontend/public/` | The app mark uses the zero from the wordmark on a dark blue background. |
| Social preview | [og-image.png](../../frontend/public/og-image.png) | A 1200 × 630 view of the title and office, referenced by the Open Graph and Twitter tags in [index.html](../../frontend/index.html). |
