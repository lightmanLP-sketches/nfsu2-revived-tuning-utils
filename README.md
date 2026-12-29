# nfsu2-revived-tuning-utils

Tuning utilities for Need for Speed Underground 2 on `nfsu2.xyz`, built on the
game page's read-only car feed.

![BLACKBOX](assets/cover.png)

- Website: [stable](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/) / [experimental](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/)

## NOTICE

This project is almost fully vibecoded.
It does work, ~~and code is pretty short to verify~~ (I hope to make it readable and verifyable in future).
A lot of analysis-related things planned, work still in progress.

Nothing here is sent anywhere: the extensions read only the documented `car`
feed and the analyzer runs entirely in your browser.

## Tools

### Blackbox - record the car feed

![Blackbox panel](assets/blackbox.png)

Records every `car` feed message (one row per game frame, no sampling or derived
values) to a compressed ZIP (Parquet + metadata) by default, or CSV / JSONL.
Record and stop by hand or let a take start when the car moves and stop off the
throttle. Takes open straight into the analyzer.

Source: [`src/blackbox/`](src/blackbox/).

### Live Telemetry - overlay

Live delta to your best/newest/picked/ideal lap, corner guide (brake, lift,
throttle, nitrous), sector splits, dial, pedals and more. Separate overlay script
for the game page.

Source: [`src/live/`](src/live/).

### Analyzer - compare runs

![Analyzer replay](assets/analyzer.png)

Standalone telemetry viewer. Drop CSV, JSONL or compressed Blackbox ZIP takes
(or race sheets / game saves) and get lap and corner breakdowns, ghost replay,
charts, the game's own road, race results and tuning analysis. Everything stays
local in the browser. The same analyzer is bundled into Blackbox's **View**
button.

Source: [`src/analyzer/`](src/analyzer/). Full manual: [`resources/user_manual/`](resources/user_manual/) via [`src/user_manual/`](src/user_manual/).

### Converter - change telemetry format

Standalone page that converts a take between CSV, JSONL and compressed Blackbox
ZIP containers/formats. Drop the file, pick a target, download the result. Runs
in the browser.

Source: [`src/converter/`](src/converter/). Open [stable](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/converter/index.html) / [experimental](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/converter/index.html).

### Languages

Every tool and the manual speak the 22 languages of nfsu2.xyz and Bulgarian. The translations are plain JSON files in
[`src/locales/`](src/locales/README.md) and `src/user_manual/locales/`; they were made by an AI, and corrections are welcome.

## Installation

### Userscripts

Requires Tampermonkey, Violentmonkey or Greasemonkey. Install links:

- [Blackbox](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-blackbox.user.js)
- [Live Telemetry](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-live-telemetry.user.js)
- Experimental builds: [preview release](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/tag/preview)

Managers follow the release asset URLs and update themselves.

### Extensions (Manifest V3)

Chrome, Edge and other Chromium browsers:

1. Download and unzip [`nfsu2-blackbox-extension.zip`](https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/releases/latest/download/nfsu2-blackbox-extension.zip), or build it with `npm install && npm run build` and use `build/blackbox/extension`.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. **Load unpacked** and pick the unzipped folder.
4. Reload `https://nfsu2.xyz/`.

Firefox:

- Temporary: unzip, open `about:debugging#/runtime/this-firefox`, press **Load Temporary Add-on** and pick `manifest.json`. Lasts until Firefox restarts.
- Permanent (unsigned): Developer Edition, Nightly or ESR only. Set `xpinstall.signatures.required` to `false` in `about:config`, pack the folder contents at the archive root as `.xpi`, then use `about:addons` -> **Install Add-on From File**. Regular Firefox requires an AMO-signed add-on.

### Analyzer

- Built locally: `build/analyzer/index.html`
- Hosted: [stable](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/analyzer/index.html) / [experimental](https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils/experimental/analyzer/index.html)

## Development

Install dependencies first: `npm install`, `pip install --group user-manual` for the manual and `git lfs pull`. Python dependency groups for each target live in [`pyproject.toml`](pyproject.toml); `--group all` installs every target's group.

Tasks live in [`Justfile`](Justfile); run `just` to list them:

```sh
just build        # writes build/<tool>/{script,extension,widget} and site pages
just check        # typecheck and tests
just user_manual  # build/user_manual/BLACKBOX-<version>-feature-documentation.pdf, and .html in every language
```

The raw npm scripts still work directly (`npm run build`, `npm test`, `npm run typecheck`).

### Profiling builds

Profiling is a compile-time build flag: `npm run build -- --profile` (or
`node src/meta/scripts/build.mjs --profile`) builds the normal output layout
with `__PROFILE__ = true`, so the userscripts start with the in-page profiler
enabled and show a small HUD in the bottom-right corner. Normal builds use
`__PROFILE__ = false` and omit the profiler monitor and instrumentation
completely. The page API `window.SLPTuningUtils_NFSU2Profile` (profile build
only) exposes `enable()`, `disable()`, `reset()`, `report()`, `log()`,
`download()` and `dump()`; the HUD's Download button saves the full
metrics/events snapshot as JSON.

`build/` is a CI artifact and is not committed. `master` publishes stable assets
to the `latest` release; `experimental/main` publishes preview assets to `preview`.

## Archived

### Accel Meter - archived source

![Accel overlay](assets/accel-meter.png)

The old acceleration overlay is kept as source only under
[`src/archived/accel-graph/`](src/archived/accel-graph/). It is not a workspace package, not built and not
shipped.
