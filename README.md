# Sweep 'em

A static, mobile-friendly infinite Minesweeper game. No server, build step, framework, or account is required.

## Run locally

Open `index.html` in a browser, or serve this folder with any static file server. ES modules generally require a local server rather than opening the file directly.

For example:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Publish with GitHub Pages

1. Create a GitHub repository.
2. Upload the contents of this folder to the repository root.
3. In **Settings → Pages**, choose **Deploy from a branch**.
4. Select your default branch and `/ (root)`, then save.
5. Open the published Pages URL.

## Project structure

- `index.html` — screen structure and accessible controls.
- `styles.css` — all visual styling and responsive layout.
- `js/config.js` — central gameplay constants.
- `js/world.js` — deterministic, infinite mine generation.
- `js/game.js` — input, rendering, digging, flags, and locked zones.
- `js/save.js` — local progress and settings persistence.
- `js/main.js` — menu, settings modal, and screen coordination.

## Gameplay rules

- The world is an unbounded grid. Drag to pan; use the mouse wheel or `+` / `-` to zoom.
- Click/tap a cell to dig. Right-click or enable **Flag mode** to flag it.
- Empty cells automatically reveal neighbouring safe cells.
- Digging a mine locks a 6 × 6 square including the mine (offsets −2 through +3 on each axis).
- Progress is saved in `localStorage` on this device and browser.

## Adding features

Keep new gameplay rules in `js/game.js` or add a focused module under `js/`. Keep world-generation logic in `js/world.js`, persistent data in `js/save.js`, and user-facing settings in `js/main.js` plus the settings markup in `index.html`. Add new persistent fields to both `SaveManager.save()` and `Game.loadOrCreate()`.

The mine field is deterministic for each world seed. `World.hash()` is the single source of truth for mine placement, which means exploring the same coordinate after reloading always gives the same result.
