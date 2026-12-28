# Funnel Vision

A storm chasing game made for CrazyGames. Drive up to a tornado, film it, drive back out to upload the footage, and get paid. Closer pays more; getting taken costs most of it. The camera always looks at the storm, so up is closer and down is escape.

Kept apart from the arcade on purpose: nothing in `src/` uses it and it uses nothing from there.

| Folder | What |
|---|---|
| `src/sim.js`, `src/data.js`, `src/career.js` | The rules, every number, and the career. No page or 3D code, so tests run them directly |
| `src/view.js`, `src/models.js`, `src/palettes.js` | The 3D picture |
| `src/ui.js`, `style.css` | Everything written on the screen |
| `src/sound.js` | Sound and music, made in code |
| `src/portal.js` | The only file that talks to CrazyGames |
| `qa/` | Rules tests, bot drivers, balance reports, page checks |
| `tools/build.mjs` | The upload |

## Run, check, build

- Run: any static server on this folder, then open `index.html`. `?test` puts the game's insides on `window.__fv`.
- Rules: `npm test`. Balance: `npm run balance`.
- Page: `.github/workflows/funnel-vision.yml` plays it in Chromium at CrazyGames' frame sizes and on phones.
- Upload file: `npm install --no-save esbuild` once, then `npm run build` writes `dist/funnel-vision.zip` (about 200 KB).

## Submitting

1. Basic Launch needs no SDK. Upload the zip as an HTML5 game.
2. If CrazyGames offers Full Launch, add their SDK script (address in their docs) before `game.js` in `index.html`; `src/portal.js` picks it up. Its calls follow the documented v3 names and have never run against the real SDK, so try them in their preview tool first.
3. This repo and its GitHub Pages site are public. If you want CrazyGames' web exclusivity bonus, don't merge this folder until that is decided, or keep it off Pages: a playable copy elsewhere may break the terms.

## The listing

`LISTING.md` has the text to paste. The pictures and videos come from the game itself, drawn without a browser. They need `gl` (10.0.0-rc.4), `pngjs` and `three` in the folder `NODE_MODULES` points to, plus `xvfb-run`, `ffmpeg` and Python's Pillow:

- `tools/listing/make.sh OUT_DIR` makes the three covers and both videos.
- `tools/listing/lettering.mjs` is the title, drawn as cut letters rather than set in a font. After a change run `node tools/listing/logo.mjs` to update the game's copy (`src/logo.js`).
- `tools/listing/scenes.json` lists the moments in the videos: real chases by a test driver, at normal speed. `movie.py` draws the game's own display over them.
