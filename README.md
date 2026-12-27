# nfsu2-revived-tuning-utils

Tuning utilities for NFSU2 (`nfsu2.xyz`), built on the game page's read-only
`car` feed: record it, watch it live, and analyse it afterwards.

Collection of tuning utils. Author credits come from [`project.json`](project.json).

![BLACKBOX](assets/cover.png)

- Website: [stable](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/) · [experimental](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/)
- Feature manual (PDF): [stable](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/manual/BLACKBOX-5.4.3-feature-documentation.pdf) · [experimental](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/manual/BLACKBOX-5.4.3-feature-documentation.pdf)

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
as raw telemetry - one row per game frame, every field exactly as the game sent it,
nothing sampled or derived. Takes are saved as compressed ZIP (Parquet + metadata) by
default; CSV and JSONL are selectable in the recorder's ⚙ options.

- **Record / Stop** take a recording; **Save** downloads the finished take.
- The header shows live rows, seconds, Hz and the current car state.
- **start when the car moves** begins on its own once you are actually rolling
  (not on the grid).
- **View** opens the take in the Analyzer (below) in a window over the game.

Use it to compare tunings in a spreadsheet or in the Analyzer. Source:
`src/blackbox/`.

### 2. Analyzer - compare runs

![Analyzer report](assets/analyzer.png)

A standalone single-page telemetry viewer (`src/analyzer/index.html`). Drop one or more
CSVs, `rig-telemetry` JSONL files or compressed Blackbox ZIP takes — Blackbox recordings,
the site's built-in Telemetry recorder export, or the site's built-in Lap recorder CSV — and it shows a
lap/sprint breakdown: leaderboard, seconds lost per 500 m section, a route map
coloured by speed, corner-by-corner tables, charts over distance, consistency
and a theoretical-best pace. It also reads the race sheets of nfsu2.xyz, draws the game's own
road and sectors, and has an experimental Tuning screen (Dyno card, what each change did,
setup advice). Everything is local.

The full feature manual is built from [`resources/manual/`](resources/manual/chapters/00-cover.html) via [`src/meta/docs/`](src/meta/docs/README.md) with `npm run manual`. CI builds it after `npm run build` and publishes it under the landing page (`manual/` stable, `experimental/manual/` preview); the landing page links to it.

The same page is bundled in Blackbox as the **View** overlay, so a finished take
can be inspected without leaving the game.

### 3. Converter - change telemetry format

A standalone page (`src/converter/index.html`) that converts a telemetry take between supported formats and containers: CSV, JSONL and compressed BLACKBOX ZIP (v3 and v4 Parquet takes). Drop a file in, pick the target container and format, and download the converted file. Everything runs in the browser; files never leave your computer.


## Installation

### Extensions (Chrome / Edge, Manifest V3)

1. Get the unpacked extension folder, either
   - download and unzip [`nfsu2-blackbox-extension.zip`](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-blackbox-extension.zip)
     from the rolling `latest` release, or
   - build it yourself: `npm install && npm run build`, then use
     `build/blackbox/extension`.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. **Load unpacked** and pick the Blackbox folder.
5. Reload the game page (`https://nfsu2.xyz/...`).

Each extension's own README has the details (`src/blackbox/README.md`).

### Userscripts

Blackbox and Live Telemetry also ship as single `.user.js` files for Tampermonkey / Violentmonkey /
Greasemonkey, built from the same sources. They are CI output, not files in the
repo: each build is attached to the rolling [`latest`
release](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/tag/latest)
and managers follow those asset URLs, so an installed script keeps updating by
itself.

| Userscript | Extension | Install |
|---|---|---|
| `nfsu2-blackbox.user.js` | Blackbox | [install](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-blackbox.user.js) |

Open an install link in a browser that has the manager installed and accept the
prompt.

No build output is committed to the repo. `npm run build` writes the current tree to
`build/`:

```text
build/
  landing/          includes manual/BLACKBOX-<version>-feature-documentation.pdf when npm run manual ran
  analyzer/
  <tool>/
    script/       userscript
    extension/    unpacked folder + its zip
    widget/       widget bundle zip
```

CI builds the stable and experimental worktrees with the same script, lays them out as
`build/main/` and `build/experimental/`, serves only the landing pages and analyzers from
`build/site/`, and attaches the userscripts, extension zips and widget zips to the rolling
releases (`latest` for main, `preview` for experimental).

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
| `build/main/<tool>/script/*.user.js`, `extension/*.zip`, `widget/*.zip` (CI layout) | assets of the rolling `latest` release — the install and update URLs |
| `build/experimental/<tool>/script/*.user.js`, `extension/*.zip`, `widget/*.zip` | assets of the rolling `preview` release |
| `build/main/landing/` + `build/main/analyzer/` | the GitHub Pages site root |
| `build/experimental/landing/` + `build/experimental/analyzer/` | the Pages site under <https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/> |

The workflow runs on every pull request (tests and type check when configured)
and on pushes to `master` or `experimental/main` (build both channels, upload the
stable assets to the `latest` release and experimental assets to the `preview`
release, deploy Pages with the stable landing and analyzer at the root and
experimental under `/experimental`).

One-time repository setup: **Settings → Pages → Build and deployment → Source:
GitHub Actions**.

### Releasing a version

1. Bump `version` in `src/<tool>/package.json`.
2. Commit the sources.
3. Push to `master`; CI attaches the new scripts to the `latest` release and
   redeploys Pages.

The `@version` in the published header is what makes a manager install the new
build. Built userscripts are written to `build/<tool>/script/` locally (and `build/<channel>/<tool>/script/`
in CI); that layout is fixed — do not move it.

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

## Archived

### Accel Meter - archived source

![Accel overlay](assets/accel-meter.png)

The old acceleration overlay is archived under `src/archived/accel-graph/`.
It is kept as source only: it is not a workspace package, not built and not
shipped.
