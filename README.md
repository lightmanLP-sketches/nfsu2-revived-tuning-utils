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
screen. Source: `src/archived/accel-graph/`.

### 3. Analyzer - compare runs

![Analyzer report](assets/analyzer.png)

A standalone single-page telemetry viewer (`src/analyzer/index.html`). Drop one or more
CSVs or `rig-telemetry` JSONL files - Blackbox takes, or the site's own session
export - and it shows a
lap/sprint breakdown: leaderboard, seconds lost per 500 m section, a route map
coloured by speed, corner-by-corner tables, charts over distance, consistency
and a theoretical-best pace. Everything is local.

The same page is bundled in Blackbox as the **View** overlay, so a finished take
can be inspected without leaving the game.

## Installation

### Extensions (Chrome / Edge, Manifest V3)

1. Get the unpacked extension folder, either
   - download and unzip [`nfsu2-blackbox-extension.zip`](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-blackbox-extension.zip)
     and/or [`nfsu2-accel-meter-extension.zip`](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-accel-meter-extension.zip)
     from the rolling `latest` release, or
   - build it yourself: `npm install && npm run build`, then use
     `build/blackbox/extension` and/or `build/accel-graph/extension`.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. **Load unpacked** and pick the Blackbox and/or Accel Meter folder.
5. Reload the game page (`https://nfsu2.xyz/...`).

Each extension's own README has the details (`src/blackbox/README.md`,
`src/archived/accel-graph/README.md`).

### Userscripts

Both tools also ship as single `.user.js` files for Tampermonkey / Violentmonkey /
Greasemonkey, built from the same sources. They are CI output, not files in the
repo: each build is attached to the rolling [`latest`
release](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/tag/latest)
and managers follow those asset URLs, so an installed script keeps updating by
itself.

| Userscript | Extension | Install |
|---|---|---|
| `nfsu2-blackbox.user.js` | Blackbox | [install](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-blackbox.user.js) |
| `nfsu2-accel-meter.user.js` | Accel Meter | [install](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-accel-meter.user.js) |

Open an install link in a browser that has the manager installed and accept the
prompt.

The only build output under version control is a pair of stubs,
`build/nfsu2-blackbox.user.js` and `build/nfsu2-accel-meter.user.js`. They exist
because installs made before the move to releases still poll their old raw URL;
they carry the previous patch version and send those installs on to the release
assets.

### Analyzer

Open the standalone page in a browser (works offline), or use Blackbox **View**:

- built locally: `build/analyzer/index.html` (source: `src/analyzer/`)
- hosted: <https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/analyzer/index.html>

GitHub Pages serves the whole build output, with a landing page at
<https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/>.

## Publishing

`build/` is a CI artifact, not a source tree. `npm run build` writes every host
into it, and `.github/workflows/ci.yml` decides where each part goes:

| Output | Destination |
|---|---|
| `build/scripts/*.user.js` | assets of the rolling `latest` release — the install and update URLs |
| `build/extensions/*.zip` | assets of the rolling `latest` release — the extension folders, zipped |
| `build/index.html`, `build/landing.css`, `build/analyzer/`, `build/<tool>/widget/`, `build/<tool>/extension/` | the GitHub Pages site, deployed from the build artifact |
| `build/nfsu2-*.user.js` | committed to the repo, as the legacy stubs |
| experimental build (`node scripts/build.mjs --experimental`) | the same site tree published under <https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/> |

The workflow runs on every pull request (tests, plus `npm run build:check`, which
fails when the sources changed without the stubs being rebuilt) and on pushes to
`master` or `experimental/main` (build both channels, upload the stable
userscripts and extension zips to the `latest` release, deploy Pages with stable
at the root and experimental under `/experimental`). Experimental downloads stay
site-local under `/experimental/scripts/` and `/experimental/extensions/` and
never touch the stable release. The pre-commit hook runs the same check.

One-time repository setup: **Settings → Pages → Build and deployment → Source:
GitHub Actions**.

### Releasing a version

1. Bump `version` in `src/<tool>/manifest.json`.
2. `npm run build`, then commit the sources together with the rebuilt
   `build/nfsu2-*.user.js` stubs.
3. Push to `master`; CI attaches the new scripts to the `latest` release and
   redeploys Pages.

The `@version` in the published header is what makes a manager install the new
build. `legacyVersion` in `scripts/build.mjs` is separate: it is the header
version of the committed stubs, and it only needs bumping when an update has to
reach installs that are still on the pre-release raw URLs.

## Maintenance

### ShadowDOM in userscripts

The site sends `frame-src https://challenges.cloudflare.com`, so an iframe to
the Analyzer page cannot be shown, and `style-src 'self'` blocks `<style>`
elements. That is why the packaged userscripts do not embed the Analyzer the way
the extension does: the script target renders the same analyzer page into a
**Shadow DOM** window inside the page, and adopts the CSS as constructable
stylesheets (which CSP does not restrict).

The extension build is unaffected and still uses a normal iframe.

For maintainers: the shim lives in
`src/blackbox/targets/script/shadow-document.ts` (`createShadowDocument()`) and is
imported by the script target only, so the extension sources stay clean. It gives
the analyzer a `document`-shaped proxy for the shadow root, so the analyzer code
itself needs no edits. If the analyzer starts using something the proxy does not
cover, the build fails with a message instead of shipping a broken overlay.
Because the analyzer's own app source is embedded twice (the running copy plus
the copy it exports inside saved reports), `nfsu2-blackbox.user.js` is a few
hundred kB larger than the extension folder.