# Graphic Assets — Origin and Licence

All in-game graphics of IncidentZero are **procedurally drawn SVG written in this repository** and
are covered by the project's MIT licence (`LICENSE`). No third-party images, sprite sheets, 3D models,
textures or icon packs are bundled for the game world.

| Asset family | Where | Origin |
| --- | --- | --- |
| Characters (bodies, faces, hair, clothing, props in hand) | `frontend/src/components/office/characters/` | Authored in code (paths generated per frame from the rig) |
| Furniture, rooms, data center, decor | `frontend/src/components/office/*.tsx` | Authored in code (`IsoBox`, paths, gradients, patterns) |
| City, sky, exterior, weather | `SkylineBackdrop.tsx`, `SkyLayers.tsx`, `ExteriorGrounds.tsx`, `scene.css` | Authored in code / CSS |
| Character portraits (UI) | `frontend/src/components/common/CharacterPortrait.tsx` | Authored in code, seeded per id |
| UI glyphs | `lucide-react` (ISC licence, already a dependency) | Third-party icon font-free React components |
| Audio | `frontend/src/utils/audioEngine.ts`, `musicEngine.ts` | Procedural Web Audio, no files |
| PWA icons | `frontend/public/` | Project-authored |

Rules for new assets:

1. Prefer code-drawn SVG that follows `ART_DIRECTION.md`.
2. Any external asset must have a licence compatible with MIT, be recorded in this table with its
   source URL and licence, and be stored under `frontend/public/assets/<family>/`.
3. Never reproduce characters, logos or recognizable art of existing games or companies.
