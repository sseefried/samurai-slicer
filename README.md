# Samurai Slicer

Samurai Slicer is a Phaser + Vite project with two selectable game entry points:

- `game 1`: arcade platformer prototype (movement, jump, slash projectile, stars/bombs scoring loop).
- `game 2`: Matter-physics polygon-slicing prototype that cuts a character image into 3 convex pieces.

## Setup

```bash
npm install
```

## Running

Game selection is passed as the first argument to `dev`:

```bash
npm run dev 1
npm run dev 2
```

If no numeric game argument is passed, the default is `1`.

## Build

```bash
npm run build
npm run preview
```

## Scripts

- `npm run dev [game] [vite args...]`
  - starts Vite through `scripts/dev.mjs`
  - sets `VITE_GAME_ENTRY` for runtime game selection
  - forwards additional Vite flags (for example: `npm run dev 2 -- --port 5180`)
- `npm run build`
  - production build with Vite
- `npm run preview`
  - serves the production build
- `npm run polygon:print -- <imagePath> <id> <sampleStep>`
  - prints precomputed polygon JSON to stdout
  - used to generate data for `src/data/polygon-assets.js`

## Controls

### Game 1

- `Left/Right Arrow`: move
- `Up Arrow` or `Space`: jump
- `Shift`: slash + fire projectile
- `Space` on game over: restart scene

### Game 2

- no direct controls; this is an automatic physics simulation scene

## Screenshot Utility

Use:

```bash
scripts/capture-screenshots.sh
```

Defaults:

- output directory: `scratch/<timestamp>`
- `scratch/` is git-ignored and intended for temporary artifacts

## Polygon Data Workflow

`game 2` can consume precomputed polygon data to avoid expensive runtime extraction.

1. Print polygon data JSON:

```bash
npm run polygon:print -- samurai-big-profile.png samurai-big-profile 2
```

2. Copy JSON values into `src/data/polygon-assets.js`:
   - `precomputedHullSource`
   - `precomputedPiecePolygonsSource`
   - `cuts` (if needed)

If precomputed data is missing, runtime falls back to image-based derivation.

## Architecture

### Libraries

- `Phaser 3`
  - rendering, input, animation
  - Arcade Physics for `game 1`
  - Matter Physics for `game 2`
- `Vite`
  - dev server and bundling
- Node scripts
  - `scripts/dev.mjs` for game selection and environment handoff
  - `scripts/print-polygon-data.mjs` for offline polygon precompute output
  - `scripts/capture-screenshots.sh` for headless screenshot capture

### Runtime Design

- Single runtime entry file: `src/main.js`
- Runtime selection:
  - reads `import.meta.env.VITE_GAME_ENTRY`
  - maps to launcher functions `createGame1` / `createGame2`
- `game 1` and `game 2` are intentionally independent scene configs with different physics engines

### Game 2 Data Pipeline

- `src/data/polygon-assets.js`
  - declarative config and optional precomputed geometry
- `src/utils/polygon-asset.js`
  - image cutout cleanup (checkerboard/background removal)
  - hull extraction fallback when precomputed geometry is absent
- `src/main.js`
  - applies cut lines to produce 3 convex piece polygons (unless precomputed pieces are provided)
  - builds Matter bodies from piece polygons and masks textures to match piece geometry

### Design Philosophy

- Keep experimentation fast:
  - one command selects one prototype (`1` or `2`)
  - avoid over-abstracting scene logic until behavior stabilizes
- Prioritize visible correctness in slice simulation:
  - geometry first (hulls/cuts/polygons), then physics tuning (density/friction/damping)
- Make expensive geometry derivation optional:
  - precompute once, store data, load instantly at runtime
- Keep scratch outputs disposable:
  - screenshots and temporary analysis artifacts live under `scratch/`
