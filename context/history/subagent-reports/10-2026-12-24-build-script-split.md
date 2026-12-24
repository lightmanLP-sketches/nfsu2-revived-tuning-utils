# 10 — build-script-split

- Subagent: `build-script-split`
- Completed: `2026-12-24T07:15:30.981Z`
- Source order: 10

---

## Build script analysis (`src/meta/scripts/build.mjs`, 783 lines)

### 1. How it works today

The script is a single top-level module with import-time source reads and one `run()` that stages everything into `build.next/`, then swaps it into `build/` at the end.

**Global configuration (lines 19–76)**
- `EXPERIMENTAL = process.argv.includes('--experimental')`
- Fixed output root `OUT = build`; **no channel subfolder in the build script** — CI creates `build/main` and `build/experimental` by copying each worktree's `build/`
- `RELEASE_TAG` (`latest` / `preview`) and `RELEASE_BASE` drive `@downloadURL`/`@updateURL` and landing download links
- `SANDBOX_EXCLUDES`, `GRANTS`, widget limits (`MAX_FILE_BYTES` 4 MB, `MAX_TOTAL_BYTES` 8 MB), `BANNED` extensions, `ID_PATTERN`
- `TOOLS` table is the only tool registry: `accel-graph` (archived, unlisted, own stylesheet), `blackbox` (analyzer, shared CSS, split widget), `live` (shared CSS, variant widgets)

**Import-time analyzer preparation (lines 163–211)**
- Reads `src/analyzer/index.html`, `src/analyzer/app.css`, and base64-encodes two Saira fonts from `resources/blackbox/fonts`
- Extracts `analyzerMarkup` from the body regex and **throws immediately if `<body> … <script src="app.js" defer>` is absent**
- Builds `analyzerCss` (fonts + plain CSS) and `shadowCss` (`:root` → `:host` + host sizing)
- These side effects happen on module import, even if a future module only wants one helper

**Core esbuild layer (lines 117–161)**
- `bundleOutputs(options)`: shared IIFE config (bundle, minify, `write:false`, silent, legal comments none, targets), appends `cssTextLfPlugin`, default `.woff2: binary` loader
- `bundleText(options)`: first output text
- `cssTextLfPlugin`: forces LF-normalised CSS through the text loader (platform determinism); note `buildExtension` passes its own `.css: text` loader too

**Analyzer embedding (lines 164–267)**
- `buildAnalyzer()`: bundles `src/analyzer/standalone.ts` for `chrome100`
- `assertEmbeddable(text, name)`: rejects literal `</script`
- `analyzerAssetsPlugin(appText, css)`: virtual module `virtual:analyzer-assets` exporting `ANALYZER_CSS`, `ANALYZER_REPORT_CSS`, `ANALYZER_MARKUP`, `ANALYZER_APP`
- `analyzerPage(appText, { inline })`: validates the `app.css` link, replaces CSS/script markers with functions (avoids `$&` replacement hazards), then re-extracts the island to assert the bundle survived byte for byte

**Metadata (lines 270–338)**
- `userScriptHeader(tool, manifest, version, url)`: fixed grants order, sandbox excludes, manifest matches, run-at, download/update URLs
- `extensionManifest(manifest, resources)`: MV3 wrapper preserving optional `key`, `browser_specific_settings`, `permissions`, `icons`, one content script (`content.js` + `app.css`), optional `web_accessible_resources`
- `widgetManifest(source, manifest)`: merges widget source JSON with manifest defaults and validates id/name/description lengths

**Landing page (lines 342–431)**
- HTML/attr escaping, `button()` markup
- `landingPage(entries)`: validates `landing.css` link, hides `listed:false`, picks main tool (`blackbox` preferred), fills six comment markers (`version`, `hero`, `manual-nav`, `manual`, `extensions`, `userscripts`, `widgets`), throws on missing markers; uses function replacements
- `copyFile`, `landingFiles()`: copies landing images, two woff2 fonts + license, and the 128 icon as `img/icon.png`
- Note landing links a manual PDF path (`manual/BLACKBOX-${version}-feature-documentation.pdf`) produced by `npm run manual`/CI, not by build.mjs

**Converter page (lines 433–459)**
- Builds `src/converter/converter.ts` as IIFE (duplicates base esbuild options instead of using `bundleOutputs`)
- Minifies `converter.css` and `landing.css` via duplicated `esbuild.transform` wrappers

**Packaging (lines 461–502, 610–654)**
- `extensionAsset(tool)`: `<userscript stem>-extension.zip`
- `zipDirectory(dir, target)`: sorted traversal, skips its own target to avoid recursive inclusion, deflate level 9, fixed `1980-01-01` timestamp for byte-identical zips
- Widget archive: store-only entries (`level: 0`) with the same fixed timestamp; validates total/per-file size and banned extensions
- Live widget pack: when `tool.widgetVariants` yields >1 widget, takes `widgets[0]` as full, replaces `-telemetry` with `-widgets` for pack id (throws otherwise), nests individual zips inside the pack zip; landing offers only full + pack

**Host builds (lines 504–654)**
- `publishedRel(tool)` → `tool.dir/script/tool.userScript`
- `buildExtension(tool, manifest, appBundle)`: bundles `targets/extension/index.ts`, writes `content.js`, panel CSS, copies shared fonts/icons into the extension folder (when dirs exist), adds `fonts/*.woff2` to resources, writes manifest, writes analyzer `analyzer.js` + `analyzer.html` for analyzer tools, returns extension zip path
- `buildUserScript(tool, manifest, appBundle)`: bundles `targets/script/index.ts`, injects analyzer virtual module only for analyzer tools (`shadowCss`), prepends metadata header
- `buildWidget(tool, manifest, appBundle, spec)`: reads `widget.json` unless spec supplied; analyzer tools get `ANALYZER_CSS` virtual module; `splitWidget` tools use ESM + `splitting` + `outdir` (`app.js`, `chunk-[hash].js` from `write:false` outputs), others single `app.js` IIFE; replaces widget page `<title>`, concatenates panel CSS + widget `page.css`, writes `widget.json`/`index.html`/app files/`app.css`, validates declared `entry` exists, enforces limits, zips

**Live variant specs (lines 657–748)**
- `LIVE_THEMES` and `liveWidgetSpecs(widgetDir)`: derives from `widgets.json` one full widget (`__LIVE_FULL__: true`, all parts, full settings) plus one widget per part (`lightmanlp.nfsu2-live-<part.id>`, `__LIVE_FULL__: false`, per-part settings). Substantial domain logic embedded in the build script

**Orchestration / error handling (lines 750–783)**
- `run()`: deletes/recreates `build.next`, builds analyzer bundle + asserts embeddable, writes standalone analyzer page (`inline: true`), iterates `TOOLS`: load manifest → extension → userscript → widgets (variants or single unless `widget !== false`) → optional live pack → push landing entry → log summary line with sizes and `rel()` paths
- Writes landing HTML/CSS/files, converter HTML/CSS/JS
- Swaps staging into `build/`: `rmSync(OUT)` then `renameSync(NEXT, OUT)`
- Top-level `try/catch`: on failure deletes `build.next`, prints error, claims `build/` untouched, exits 1 (note: `OUT` is only removed at the very end, so true for build-stage failures)

### 2. Shared state, ordering, duplication

- **Module-global mutable/config state:** `EXPERIMENTAL`, `RELEASE_BASE`, `OUT`, `NEXT`, `TOOLS`, `ZIP_DATE`, parsed analyzer `shell`/markup/CSS. Helpers close over these (`rel` hardcodes `NEXT`, `landingPage` reads `EXPERIMENTAL`/`RELEASE_BASE`, `analyzerAssetsPlugin` reads module-level `analyzerCss`/`analyzerMarkup`).
- **Ordering dependencies:** analyzer bundle must exist before userscript/extension/widget/landing; extension copies fonts/icons only when `shared`; landing entries require widget pack ordering (`widgets[0]` must be full); `build.next` must be renamed only after every stage succeeds.
- **Duplicated logic:** esbuild base config between `bundleOutputs` and `buildConverterJs`; CSS minification between `converterCss` and `landingCss`; zip entry construction between `zipDirectory` and widget/live-pack writers (different compression settings by design); font path construction between `fontFace` and `landingFiles`;

[... result abbreviated; full output remains in the child session ...]

ng:** `src/meta/docs/screenshots.py` reads `build/analyzer/index.html`; `src/meta/docs/build.py` writes under `build/landing/manual/`; docs README assumes `npm run build` creates `build/landing/`.
- **Git/ignore/regressions:** `build/` ignored; flat legacy files must not exist (`build/nfsu2-*.user.js`).

### 4. Splitting plan

Proposed folder `src/meta/build/` with small ES modules, `src/meta/scripts/build.mjs` reduced to CLI entry that constructs paths/channel config and calls the orchestrator. Keep the CLI output and all file layout identical.

| Module | Responsibility / boundaries | Inputs → outputs |
|---|---|---|
| `src/meta/build/config.mjs` | Pure constants and tool registry: `TOOLS`, `GRANTS`, `SANDBOX_EXCLUDES`, limits, `BANNED`, `ID_PATTERN`, `ZIP_DATE`, `LIVE_THEMES`; path resolution helpers (`createPaths(root, next)`, `toolSrc`, `panelCssPath`, `publishedRel`, `extensionAsset`) | `root`, `next` → path strings, config objects. No fs reads except caller-driven `readText`. |
| `src/meta/build/fs.mjs` (or `io.mjs`) | `readText`, `writeText`, `copyFile`, `copyDir`, `relUnder(next, file)`, `zipDirectory` (sorted/deflated/fixed-time), `zipEntries(files, level)` | paths/data → files, bytes. Shared deterministic zip helper used by extension and widgets. |
| `src/meta/build/bundle.mjs` | `createBundler({ platform targets, cssTextLfPlugin, woff2 loader })`: `bundleOutputs`, `bundleText`, `minifyCss`; one place for base esbuild options (replaces `buildConverterJs`/`converterCss`/`landingCss` duplication) | esbuild options → outputs/text/CSS. No knowledge of tools or paths beyond entry points. |
| `src/meta/build/analyzer.mjs` | Load analyzer shell/styles/fonts lazily (`loadAnalyzerAssets(resources)`), extract markup with validation, `createShadowCss`, `buildAnalyzerBundle`, `assertEmbeddable`, `analyzerAssetsPlugin`, `renderAnalyzerPage` (inline/non-inline + island check) | resources/src paths, bundler, app text → analyzer assets object/plugin/page HTML. Reads/validates on call, not import. |
| `src/meta/build/metadata.mjs` | Pure manifest/header builders: `userScriptHeader`, `extensionManifest`, `widgetManifest` (validates id/name/description), shared escaping helpers or separate `landing` escapes | tool descriptor, manifest, version, release URLs → header string / manifest objects. |
| `src/meta/build/landing.mjs` | `landingPage(entries, { experimental, releaseBase })`, `copyLandingFiles(paths)`; marker validation and escaping stay here | entries, config, paths → HTML/site assets. |
| `src/meta/build/converter.mjs` | `buildConverter(srcDir, outDir, bundler)` for HTML copy, minified CSS, IIFE JS | paths, bundler → files under `next/converter`. |
| `src/meta/build/widtool.mjs` (or `targets/`) | Split host builders: `extensionHost.mjs`, `userscriptHost.mjs`, `widgetHost.mjs`; each takes `{ tool, manifest, appBundle, analyzerAssets, bundler, paths }` and returns output descriptor/zip path. Widget module owns split vs single bundling, page title/CSS merge, limit checks; extension module owns resource discovery and zipping. |
| `src/meta/build/live-widgets.mjs` | Pure `liveWidgetSpecs(catalog)` moved out of build script (and optional spec types/docs); no fs reading inside if catalog injected | `widgets.json` object → widget specs with defines/settings |
| `src/meta/build/packaging.mjs` (or inside live-widgets + widgetHost) | Live individual-widget pack creation (`createWidgetPack`) and download-entry derivation | built widget descriptors, manifest → pack zip path + landing download entries |
| `src/meta/build/pipeline.mjs` | `runBuild({ root, experimental, nextDir, outDir, log })`: staging lifecycle, analyzer-first ordering, tool loop, entry aggregation, landing/converter emission, atomic swap; returns/throws; CLI handles cleanup of `next` and exit code | options → staged outputs, log lines. Dependency-injected fs/paths so tests could call it without real swap. |
| `src/meta/scripts/build.mjs` | Thin CLI facade: parse `--experimental`, resolve root/paths/release URLs, call `runBuild`, catch → remove `build.next`, print `build: ...`, exit 1. Keep top-level doc comment and CLI behavior. | argv → build/ output or exit code. |

**Suggested migration order**
1. Extract pure constants/config + fs/zip + bundler helpers; re-export or keep aliases in `build.mjs` so the script still runs.
2. Move analyzer asset preparation to lazy loader + embedding module; verify analyzer page byte-for-byte assertion still passes and standalone/extension/widget embedding unchanged.
3. Extract metadata and landing/converter modules.
4. Split host builders and live-widget spec/pack modules; move orchestration into `pipeline.mjs`; reduce `build.mjs` to CLI.
5. Update source-text tests in `src/meta/tests/targets.test.ts`, `recorder-panel.test.ts`, `analyzer-architecture.test.ts` to point at the new modules (or, if preserving those assertions in `build.mjs` is required, keep compatibility snippets/exports — not recommended long term).

### 5. Migration risks / guards to watch

- **Source-text tests are the biggest hazard.** Many assertions regex-match `src/meta/scripts/build.mjs` directly; moving strings to new files will fail tests even when behavior is identical. Plan must include updating test targets (and possibly making build logic testable via imports rather than text matching).
- **Deterministic output:** fixed `ZIP_DATE`, sorted directory traversal, deflate level 9 for extensions vs store-only for widgets, and `cssTextLfPlugin` LF normalization must remain identical or committed/CI checks and reproducible artifacts may drift.
- **Staging/cleanup semantics:** `build.next` cleanup on failure, leaving `build/` untouched until final rename, and removal of old `build/` at swap must be preserved; avoid early `rmSync(OUT)`.
- **Import-time throws:** moving analyzer HTML validation behind a loader removes import side effects but must still fail before writing partial artifacts and with informative messages.
- **Fixed layout contracts (REG-0029/0030/0031):** `build/<tool>/{script,extension,widget}`, extension zip inside extension folder, landing under `next/landing`, converter under `next/converter`, no channel segment in build script, no flat legacy files.
- **Release asset naming/URLs:** `--experimental` → `preview` release download URLs; stable → `latest`; userscript update URLs and landing links derive from same `RELEASE_BASE`; CI expects `*/script/*.user.js`.
- **Shared-tool assets:** `shared` controls panel stylesheet choice, font/icon copying, and `web_accessible_resources`; archived accel-graph must keep its own CSS and skip shared resources.
- **Analyzer virtual module plugin:** both plugin variants differ by CSS (`shadowCss` for userscript, `analyzerCss` for widget) — preserve that distinction; plugin must stay a real esbuild plugin, not shared-scope concatenation (analyzer architecture guard forbids `analyzer-parts`).
- **Widget specifics:** blackbox split bundle emits `app.js` + `chunk-*.js` with ESM/splitting; live variants rely on `__LIVE_FULL__`/`__LIVE_PARTS__` defines and full-widget-first ordering for the `-widgets` pack; pack naming throws if id lacks `-telemetry`.
- **Landing markers/manual:** missing marker checks must stay; manual PDF link path/version formatting must remain exactly as CI and `src/meta/docs/build.py` expect.
- **Cross-tool consumers:** `screenshots.py` reads `build/analyzer/index.html`; docs build writes `build/landing/manual/`; CI copies conditional converter folder; keep these output paths unchanged.
