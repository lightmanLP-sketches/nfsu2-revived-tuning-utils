# nfsu2-revived-tuning-utils

Tuning utilities for NFSU2 (`nfsu2.xyz`), built on the game page's read-only
`car` feed: record it, watch it live, and analyse it afterwards.

Collection of tuning utils vibecoded by @lightmanLP and SCANDALOUZ.

## NOTICE

This project is almost fully vibecoded.
It does work, ~~and code is pretty short to verify~~ (I hope to make it readable and verifyable in future).
A lot of analysis-related things planned, work still in progress.

Nothing here is sent anywhere: the extensions read only the documented `car`
feed and the analyzer runs entirely in your browser.

## Utils

### 1. Blackbox - record the car feed

![Blackbox panel](assets/blackbox.png)

A Chrome/Edge (Manifest V3) extension that records **every** `car` feed message
as raw CSV - one row per game frame, every field exactly as the game sent it,
nothing sampled or derived.

- **Record / Stop** take a recording; **CSV** downloads the finished take.
- The header shows live rows, seconds, Hz and the current car state.
- **start when the car moves** begins on its own once you are actually rolling
  (not on the grid).
- **View** opens the take in the Analyzer (below) in a window over the game.

Use it to compare tunings in a spreadsheet or in the Analyzer. Source:
`src/blackbox/`.

### 2. Accel Meter - live acceleration

![Accel overlay](assets/accel-meter.png)

A small overlay above the game's speedometer showing the three components of the
feed's `accel` vector in m/s²:

- `x` forward (pulling / braking)
- `y` left
- `z` up (gravity left out by the game, so about -10 while falling)

The numbers are the game's own values with light smoothing for readability.
Drag it by the header to move it, `-` to minimize; it stays visible in full
screen. Source: `src/accel-graph/`.

### 3. Analyzer - compare runs

![Analyzer report](assets/analyzer.png)

A standalone single-page telemetry viewer (`src/analyzer/index.html`). Drop one or more
CSVs or `rig-telemetry` JSONL files - Blackbox takes, or the site's own session
export - and it shows a
lap/sprint breakdown: leaderboard, seconds lost per 500 m section, a route map
coloured by speed, corner-by-corner tables, charts over distance, consistency
and a theoretical-best pace. Everything is local.

The same page is bundled in Blackbox as the **View** overlay
(`src/blackbox/analyzer.html`), so a finished take can be inspected without
leaving the game.

## Installation

### Extensions (Chrome / Edge, Manifest V3)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. **Load unpacked** and pick `src/blackbox` and/or `src/accel-graph`.
4. Reload the game page (`https://nfsu2.xyz/...`).

Each extension's own README has the details (`src/blackbox/README.md`,
`src/accel-graph/README.md`).

### Userscripts

`build/` holds both extensions converted into single `.user.js` files with
[`to-userscript`](https://github.com/Explosion-Scratch/to-userscript), for
Tampermonkey / Violentmonkey / Greasemonkey. In a userscript manager, open the
install link and accept it:

| Userscript | Extension | Install |
|---|---|---|
| `nfsu2-blackbox.user.js` | Blackbox | [install](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/raw/refs/heads/master/build/nfsu2-blackbox.user.js) |
| `nfsu2-accel-meter.user.js` | Accel Meter | [install](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/raw/refs/heads/master/build/nfsu2-accel-meter.user.js) |

They are rebuilt from source with:

```sh
npm install
npm run build
```

### Analyzer

Open `src/analyzer.html` in a browser (works offline), or use Blackbox **View**.


## Maintenance

### ShadowDOM in userscripts

The site sends `frame-src https://challenges.cloudflare.com`, so an iframe to
the Analyzer page cannot be shown, and `style-src 'self'` blocks `<style>`
elements. That is why the packaged userscripts do not embed the Analyzer the way
the extension does: `scripts/postbuild.mjs` renders the same `analyzer.html` and
`analyzer.js` into a **Shadow DOM** window inside the page, and adopts the CSS as
constructable stylesheets (which CSP does not restrict).

The extension build is unaffected and still uses a normal iframe.

For maintainers: the shim lives in `scripts/postbuild.mjs` (`shadowDocument()`),
not in `src/blackbox/`, so the extension sources stay clean. It gives the
analyzer a `document`-shaped proxy for the shadow root, so the analyzer code
itself needs no edits. If the analyzer starts using something the proxy does not
cover, the build fails with a message instead of shipping a broken overlay.
Because the analyzer's own app source is embedded twice (the running copy plus
the copy it exports inside saved reports), `nfsu2-blackbox.user.js` is a few
hundred kB larger than the extension folder.

The packaging step also removes `to-userscript`'s blob-script probe: it appends a
`blob:` script on every page load to test for support, which this CSP can only
block, so it would log a blocked-script error in the console each time.