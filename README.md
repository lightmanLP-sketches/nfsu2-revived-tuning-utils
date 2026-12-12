# nfsu2-revived-tuning-utils

Tuning utilities for NFSU2 (`nfsu2.xyz`), built on the game page's read-only
`car` feed: record it, watch it live, and analyse it afterwards.

Collection of tuning utils vibecoded by @lightmanLP and SCANDALOUZ.

## NOTICE

This project is almost fully vibecoded.
It does work, and code is pretty short to verify.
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

A standalone single-page telemetry viewer (`src/analyzer.html`). Drop one or more
Blackbox CSVs and it shows a lap/sprint breakdown: leaderboard, seconds lost per
500 m section, a route map coloured by speed, corner-by-corner tables, charts
over distance, consistency and a theoretical-best pace. Everything is local.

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
Tampermonkey / Violentmonkey / Greasemonkey. Rebuild them with:

```sh
npm install
npm run build
```

| File | Extension |
|---|---|
| `build/nfsu2-blackbox.user.js` | Blackbox |
| `build/nfsu2-accel-meter.user.js` | Accel Meter |

### Analyzer

Open `src/analyzer.html` in a browser (works offline), or use Blackbox **View**.

## Repo layout

| Path | What is there |
|---|---|
| `src/` | the three tools (two extensions, one analyzer page) |
| `build/` | packaged `.user.js` files, rebuilt on each commit |
| `dataset/` | Blackbox CSV recordings |
| `outputs/` | generated reports and figures |
| `sketches/` | Python analysis/plotting scripts |
| `assets/` | screenshots used in this README |

## Packaging

The pre-commit hook (via [prek](https://github.com/j178/prek) / pre-commit)
rebuilds `build/*.user.js` on every commit, so a push always carries fresh
installable userscripts. Install the hook once with:

```sh
uv tool install prek
prek install
```

If the extension sources changed, the hook regenerates the files and stops the
commit once ("files were modified by this hook"). Stage them and commit again:

```sh
git add build && git commit
```

Unchanged sources produce identical files, so ordinary commits pass untouched.
