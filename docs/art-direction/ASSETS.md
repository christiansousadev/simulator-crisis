# Graphic Assets — Origin and Licence

All in-game graphics of IncidentZero are **procedurally drawn SVG written in this repository** and
are covered by the project's MIT licence (`LICENSE`). No third-party images, sprite sheets, 3D models,
textures or icon packs are bundled for the game world.

| Asset family | Where | Origin |
| --- | --- | --- |
| Characters (bodies, faces, hair, clothing, props in hand) | `frontend/src/components/office/characters/` | Authored in code (paths generated per frame from the rig) |
| Furniture, rooms, data center, decor | `frontend/src/components/office/*.tsx` | Authored in code (`IsoBox`, paths, gradients, patterns) |
| Interior material library (phase 11): floor patterns `fl-raised`, `fl-walnut`, `fl-noc`, `fl-cafe`, `fl-terrazzo`, `fl-oak-grain`; `mat-frost`, `glass-sheen`, `wall-plaster*`, `wall-feature`, `mat-tufted`, `mat-books-b`, `mat-rug-exec` | `FloorDecals.tsx` (`InteriorMaterials`, mounted once with `LightGradients`) | Authored in code (SVG patterns/gradients, grid-space floors via `GridFloor`) |
| Wayfinding plaques, aisle signs and painted interior labels (text from `src/i18n/interiorStrings.ts`) | `OfficeProps.tsx` (`WayfindingPlaque`), `PerimeterWalls.tsx`, `GlassWall.tsx`, `ServerRoom.tsx` | Authored in code |
| City, sky, exterior, weather | `SkylineBackdrop.tsx`, `SkyLayers.tsx`, `ExteriorGrounds.tsx`, `scene.css` | Authored in code / CSS |
| Character portraits (UI) | `frontend/src/components/common/CharacterPortrait.tsx` | Authored in code, seeded per id |
| UI glyphs | `lucide-react` (ISC licence, already a dependency) | Third-party icon font-free React components |
| Audio: engine, music, UI / alert / gameplay sounds | `frontend/src/utils/audioEngine.ts`, `musicEngine.ts`, `sound.ts` | Procedural Web Audio synthesis, original, MIT. No sample files |
| Audio: office foley (footsteps, typing, mouse, doors, chairs, coffee machine, equipment beeps, chatter murmur) | `frontend/src/utils/foley.ts`, `sfx.ts` | Procedural Web Audio synthesis (filtered noise + oscillators), original, MIT. No sample files |
| Audio: ambience beds (room tone, server ventilation, rain, distant city traffic, horns, drips) | `frontend/src/utils/ambientEngine.ts` | Procedural Web Audio synthesis, original, MIT. No sample files. See `docs/AUDIO.md` |
| Menu scenes, trophies, sign and paperwork | `frontend/src/components/menu/` | Authored in code. They reuse the office's furniture and character rig |
| Typefaces: Gabarito, Inter, Rajdhani | `frontend/src/assets/fonts/` | Third-party, SIL Open Font License 1.1. Licence texts beside the files; served locally, available offline |
| PWA icons | `frontend/public/` | Project-authored. `shield-alert.svg` is the source: the split-flap zero of the reception sign |

Rules for new assets:

1. Prefer code-drawn SVG that follows `ART_DIRECTION.md`.
2. Any external asset must have a licence compatible with MIT, be recorded in this table with its
   source URL and licence, and be stored under `frontend/public/assets/<family>/`.
3. Never reproduce characters, logos or recognizable art of existing games or companies.
