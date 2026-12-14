# Analyzer refactor — summary

Date: 2026-12-14
Repo: `D:\desk\projs\nfsu2-tuning`
Scope: make `src/analyzer/app.ts` readable again by splitting it into modules, move the
hand-inlined PDF writer into its own module, and keep behaviour identical.

Everything below was done repo-local. No system installs, no browser downloads, no
Playwright/Chrome installs.

---

## 1. Decisions

### PDF backend: our own writer, packaged as a module

The operator asked for an npm library instead of the inlined writer, "one that allows full
parity". Measured with the repo's own esbuild (minified, iife, realistic usage):

| Backend | added bytes | userscript result |
|---|---|---|
| our writer, split into `pdf/` | 0 | ~323 KB |
| `pdf-lib@1.17.1` | 513 KB | ~830 KB |
| `jspdf@4.2.1` | 822 KB | ~1.14 MB |

Features that mattered (OCG layers, outlines, internal anchor links, Helvetica metrics,
PNG alpha → SMask, Flate) were surveyed against jsPDF, pdf-lib, pdfkit and pdfmake:

- **No browser JS PDF writer supports OCG layers.** jsPDF's source contains zero
  `/OCProperties` or `BDC`; pdf-lib only offers raw dictionaries; pdfkit has an open
  "layers?" issue; pdfmake has none. Full parity therefore needs custom code on every
  backend, which is exactly the code we already have.
- jsPDF does ship outline + link annotations + standard-font widths, i.e. it would save
  some code, at 2.5× the bundle for a script that was just optimized down to 318 KB.

How OCG is actually used: only in `drawLines()`, one optional-content group per **named
chart series** (`/OC /L1 BDC … EMC` plus `/OCProperties` in the catalog), so a reader can
toggle individual chart lines. Nothing else in the report uses layers.

**Decision: keep the writer, move it to `src/analyzer/pdf/`.** It is ~455 lines /
15 KB of source, imports nothing, and is bundled like `fflate`. `jspdf` was removed from
`package.json` (it was only ever installed for the swap that did not happen).

### Behaviour preservation over cleanup

Extraction is deliberately mechanical: function bodies were moved verbatim, and the few
things they closed over are now read through thin adapters so that **call sites did not
change**. Cleanups that would alter behaviour (deduplicating table definitions, replacing
memoised caches, fixing stale-state quirks) were left for later.

---

## 2. Current module map

| File | Lines | Responsibility |
|---|---|---|
| `src/analyzer/app/index.ts` | 1225 | `createAnalyzer(scope)`: closure state and the factory wiring blocks, in dependency order, ending in `return load`. Was 5026 when the split began, 6598 prettified. |
| `src/analyzer/app/library.ts` | 263 | `createLibrary(deps)` → the routes/stats/groups adapters, `rebuild`, `groupRoutes`, the corner cache, `STATS` and `aggregate`. `ALL`/`ROUTES`/`SEGS`/`VALID`/`REF`/`LEN`/`isCircuit`/`routeId`/`carSel`/`refKey`/`library`/`cornerCache` stay in `index.ts` behind accessors (`cornerCache` because `createReferenceLap` and `createToolbar` reset it from outside). |
| `src/analyzer/app/replay.ts` | 191 | `createReplay(deps)` → the playback loop, `tick`, the HUD frame, the scrubber and the replay tab's view (assigns `V.replay`); owns `playing`/`last`. `clock`/`follow`/`leader`/`rate` stay in `index.ts` for the video exporter, the scrubber and the keyboard. |
| `src/analyzer/format.ts` | 38 | `esc`, `num`, `fmtT`, `km`, `mean`, `med`, `pctl`, `spd`, `unit` (pure; units passed in). |
| `src/analyzer/parse.ts` | 87 | `NEED`, `compatText`, `readColumns`, `parse`, `makeRun`, `record`. |
| `src/analyzer/storage.ts` | 38 | `createStorage({off,onError})` → IndexedDB `runs` store, `saveRun`. |
| `src/analyzer/routes.ts` | 283 | laps/crossings/segments/align/route grouping/reference choice (pure, settings as args). |
| `src/analyzer/stats.ts` | 291 | events, per-lap stats, sections, corners, corner detail/reasons, theoretical, spread. |
| `src/analyzer/groups.ts` | 65 | group segment selection and the averaged lap. |
| `src/analyzer/draw.ts` | 413 | canvas primitives, `drawLines`, `drawMap`, table canvas renderers; palette via accessor. |
| `src/analyzer/tables.ts` | 85 | `Cell`/`Column`/`Row`/`Table` types, `cell`, `textCols`, `htmlTable`; re-exports `tables/data.ts` so callers keep one import. |
| `src/analyzer/tables/data.ts` | 388 | Every table producer (`boardTableOf`, `sectionTableOf`, `lapTimeTableOf`, `libraryTableOf`, `versusTableOf`, `lossTableOf`, `consistencyTableOf`, `techTableOf`, `shiftTableOf`, `tipsOf`, `handlingTableOf`, `suspensionTableOf`, `setupHistoryOf`, `setupTableOf`, `eventTableOf`, `group*Of`), `TECH`/`BANDS` data, `who`/`bestOf`/`startAffected`/`cornerRows`/`handling`/`setupKey` helpers. All take a `d` bag. |
| `src/analyzer/replay.ts` | 161 | replay geometry + `drawRace`/`drawHud`/`gapText`/`span` (clock stays in app). |
| `src/analyzer/pdf/*` | 479 | afm widths, WinAnsi, `n2`, `PdfCtx` (canvas-shaped op recorder), `createPdf` (OCG/outlines/annots/xref/deflate), index. |
| `src/analyzer/save/host.ts` | 42 | `createSaveHost({document,msg})` → `askFileName`/`saveFile`/`stampName`; owns the cached downloads handle `dl`. |
| `src/analyzer/save/blob.ts` | 92 | `toBlob`, `makeZip` (store-only zip, raw deflate for backups). |
| `src/analyzer/save/csv.ts` | 101 | `createCsv(deps)` → `saveCompatCsv`/`cornerCsvTable`/`saveCsv`; imports `fromRuns` and `cell`. |
| `src/analyzer/save/video.ts` | 115 | `createVideo(deps)` → `renderVideo`/`dropVideo`/`makeVideo`/`state()`; owns the `video` binding, swaps the palette per frame. |
| `src/analyzer/save/replay-page.ts` | 39 | `createReplayPage(deps)` → the standalone ghost-replay HTML page. |
| `src/analyzer/save/report-page.ts` | 51 | `createReportPage(deps)` → the self-contained analyzer page and its reader. |
| `src/analyzer/save/backup.ts` | 48 | `createBackup(deps)` → `saveBackup`/`unzipText`/`fromBackup`. |
| `src/analyzer/report/theme.ts` | 16 | `createThemeSwap` → `withTheme` (swap the palette binding, restore in `finally`). |
| `src/analyzer/report/route.ts` | 15 | `createRouteLine` → the one-line route/footer description. |
| `src/analyzer/report/layout.ts` | 197 | `createLayout` → `PW`/`PH`/`M` + `document_` page cursor and page primitives. |
| `src/analyzer/report/parts.ts` | 69 | `createParts` → `cover`/`lapBars`/`snapshots`. |
| `src/analyzer/report/docs.ts` | 305 | `createDocs` → `summaryDoc`/`fullDoc`/`cornerDoc` plus `DOCS`/`DOCNAME`; the only module that knows all table producers. |
| `src/analyzer/report/images.ts` | 84 | `createImages` → `tableImage`/`imageTables`/`shareCard`/`savePng`. |
| `src/analyzer/report/emit.ts` | 49 | `createEmit` → `saveCornerPicture`/`savePdf`/`saveReportPng`; keeps `savePdf`'s hand-rolled swap with no `finally`. |
| `src/analyzer/screens/nav.ts` | 25 | `TABS`, `SIMPLE_HIDE`, `PICKS`, `visibleTabsOf`, `navHtml` (pure). |
| `src/analyzer/screens/shell.ts` | 131 | `createShell` → `view`/`toast`/`msg`/`selected`/`h`/`h3`/`opts`/`add`/`tiles`/`summaryTiles`/`card`; owns `toastTimer` and `undoFn` (`clearTimer`, `getUndo`). |
| `src/analyzer/screens/charts.ts` | 130 | `createCharts` → `chart`/`paint`/`repaint`/`barsChart`/`series`/`legend`/`diffChannel`; owns `pending`; `linked`/`zoom`/`cursor`/`onCursor` stay in app.ts behind accessors. |
| `src/analyzer/screens/map.ts` | 120 | `createMaps` → `mapCard`; owns `mapModes`/`pinned`, `mapLap` stays in app.ts. |
| `src/analyzer/screens/{overview,laps,versus,tune}.ts` | 56/64/131/133 | one factory per tab, `createX(deps) → { view }`. |
| `src/analyzer/screens/{corners,car,chartmap,driving}.ts` | 154/97/100/30 | tab views; `corners.ts` also exports `closeupDraw`, `car.ts` also `gripDraw`/`WHEELS` (both used by the report). |
| `src/analyzer/screens/{setups,share,settings}.ts` | 54/83/97 | tab views; `share.ts` is the Export & backup tab. |
| `src/analyzer/claude.ts` | 300 | `createClaude(deps)` → `getAnswers`/`setAnswers`/`getDraft`/`setDraft`/`stopAsk`/`QUESTIONS`/`buildPrompt`/`canAsk`/`copyBrief`/`ask`; owns the answers list and the `AbortController`; assigns `V.ask`. |
| `src/analyzer/ui/actions.ts` | 181 | `createFileActions` / `createViewActions` / `createAskActions` → the 37 `ACT` handlers, grouped by what they touch. app.ts spreads them back into one table, so every `data-act` name is unchanged. Reassigned bindings (`va`, `vb`, `zoom`, `lapsOpen`, `clip`, `picked`, `follow`, `clock`, `cornerSel`, `S`, `linked`) arrive as accessors. |
| `src/analyzer/ui/runs.ts` | 60 | `createRuns(deps)` → `armed`/`run`/`removeRecording`/`restoreRecordings`. The delete/undo pair has to restore groups, route and the Claude answers together. |
| `src/analyzer/ui/start.ts` | 78 | `createStart(deps)` — the boot IIFE (look, then embedded report / saved library, then `refresh`/`render` and the EMBED ready post) and the Blackbox iframe bridge. Runs as soon as it is built, where the IIFE used to sit; every `torn` guard reads `getTorn()`. |
| `src/analyzer/ui/listeners.ts` | 549 | `createListeners(deps)` → `teardown`, `isTorn`. Click/change/input/keydown, the per-control handlers, drag and drop, the resize timer, and teardown; owns `torn`, `dragTimer`, `rt`, `lastW`, `hasFiles`. Generated by an AST pass: `x = v` became `setX(v)` (which returns the value, exactly like the assignment did) and every live read became `getX()`. |
| `src/analyzer/ui/frame.ts` | 185 | `createFrame(deps)` → `refresh`/`showTab`/`render`. 56 deps: every binding the section reassigns (`tab`, `picked`, `zoom`, `cursor`, `linked`, `target`, `mapLap`, `SEGS`, `VALID`, `ROUTES`, `library`, `clip`, `va`, `vb`, `cornerSel`, `clock`, `refKey`, `leader`, `suspKey`, `lapsOpen`, `onCursor`) arrives as a `set*`. |
| `src/analyzer/ui/toolbar.ts` | 165 | `createToolbar(deps)` → `renderDock`/`zoomUI`/`measure`/`jumpTo`. |
| `src/analyzer/ui/busy.ts` | 55 | `createBusy(deps)` → `job`/`painted` (owns `jobStop` accessors); `createColumns(deps)` → `split`. |
| `src/analyzer/ui/loading.ts` | 127 | `createLoading(deps)` → `load` + `getPendingGroup`/`setPendingGroup`; reads `torn` through a thunk so every await keeps its guard. |
| `src/analyzer/ui/nitrous.ts` | 53 | `createNitrous(deps)` → `nosBursts`/`nosTable`. |
| `src/analyzer/ui/reference.ts` | 79 | `createReferenceLap(deps)` → `refState`/`setRef`/`refSelect`. |
| `src/analyzer/ui/presets.ts` | 177 | `createPresets(deps)` → `PRESETS`/`PKEYS`/`snapshot`/`emptyGroups`/`custom`/`applyPreset`/`autoFill`/`handGroups`. |
| `src/analyzer/screens/index.ts` | 393 | `createScreens(deps)` — builds each factory, assembles the `V` registry, returns the surface app.ts destructures. App-reassigned state comes in as getters, late consts (`refState`, `watchBtn`, `lead`, `PRESETS`, `shareCard`) as thunks. |
| ~~`src/analyzer/report/layout.ts`~~ | `createLayout(deps)` → `PW`/`PH`/`M` + `document_`: page cursor, `page`/`room`/`mark`/`heading`/`table`/`block`/`lines`/`legendRow`/`chart`/`contents`. Theme, accent, route line and `LEN` come in as accessors. |
| `src/analyzer/standalone.ts` | 4 | entry point, unchanged. |

### The structs

`src/analyzer/contracts.ts` declares the shapes a factory takes, and a factory
asks for the structs it needs instead of thirty loose keys:

| Struct | Members |
|---|---|
| `Sel` | `S, ALL, ROUTES, SEGS, VALID, REF, LEN, isCircuit, routeId, carSel, refKey, library, cornerCache` |
| `View` | `tab, sort, picked, extra, cornerSel, suspKey, lapsOpen, jobStop, clip, zoom, linked, cursor, mapLap, mapMode, onCursor, target, va, vb` |
| `Clock` | `clock, follow, leader, rate` |
| `Scope` | `document, $, h, add, h3, opts, scroll, addEventListener` |
| `Fmt`, `Themeish`, `Notice` | the formatters, the theme and its export swap, the busy line and the toast |

`app/index.ts` builds each one once, as **accessor properties over the bindings it
already owns** (`get SEGS() { return SEGS; }, set SEGS(v) { SEGS = v; }`). So the
state keeps exactly one owner, there is no second copy to drift, and modules read
and write plain fields — `sel.SEGS`, `view.tab`, `clock.rate` — rather than calling
`getSEGS()` at every use. Anything that is just a value (`spd`, `PAL`, `esc`,
`circuit`) stays a plain key: a module that formats a speed has no business holding
the whole selection.

`app.ts` wiring pattern (kept for the remaining extractions):

```ts
const { store, saveRun } = createStorage({ off: () => …, onError: (m) => toast(m) });
const { theme, drawLines, drawMap, drawTable, … } = createDraw({ document, theme: () => TH, … });
const { duration, indexAt, drawRace, gapText, … } = createReplayGraphics({ … });
const stats = (s) => statsOf(s, S);            // settings-bound adapter
const segment = (s, a, b) => segmentOf(s, a, b, LEN);
const TD = () => ({ SEGS, VALID, REF, LEN, isCircuit, S, get sort() { return sort; }, … });
const boardTable = (list = SEGS, keys, pick) => tables.boardTableOf(TD(), list, keys, pick);
```

The `TD()` bag is rebuilt for every call because its members are read by value; a
module-level snapshot would keep the previous route's `SEGS`/`S`/`sort`.

Why adapters instead of passing state around: the closure owns mutable bindings
(`S`, `TH`, `SEGS`, `LEN`, `REF`, `sort`) that are **reassigned**, not mutated, so a
module cannot capture them. Accessors (`getS`, `setTheme`, `len`) keep every read live.

---

## 3. Verification

Five gates, all run after each extraction:

1. **Typecheck** — `tsc --noEmit` over `src/analyzer` + `src/lib`
   (`.cache/tsconfig.analyzer.json`). During the moves the useful signal was
   `Cannot find name`, which was **0** after every step; the ~370 pre-existing loose-type
   errors have since been cleaned up too (object literals that grow members, option bags,
   host globals), so the only remaining ones are the 14 in `src/lib/compat-in.ts`, which
   is deliberately left alone.
   esbuild alone would not catch a missed identifier — and a module nobody imports is
   silently tree-shaken out of the bundle, so each move also gets a grep of a string
   literal it owns in `build/blackbox/extension/analyzer.js`.
2. **Byte-identical PDF** — `.cache/parity/harness.ts` extracts the pre-refactor writer
   verbatim from `.cache/refactor-backup/app.prettified.ts`, paints the same two pages
   with both implementations (paths, dash/cap/join, clip, alpha, hex/rgb colours,
   left/center/right text, a layer, internal links, flat outline, plus a Cyrillic string
   that exercises the text→image + SMask path) and compares the PDF bytes.
   Result: **IDENTICAL**, 65,641 bytes, including xref offsets.
3. **Numeric data parity** — `.cache/parity/data.ts` runs the old closure version and the
   new modules over real takes and compares JSON: routes, laps, per-lap stats, corners,
   corner details, theoretical best, labels, spread.
   Result: **IDENTICAL** on `telemetry.csv`, `blackbox.csv` (circuit, multiple laps),
   `clutch-and-brake.csv`, and `fullclutch.csv` (no usable runs — empty case).

4. **Typed deps** — every factory declares the keys it destructures (`type
   CreateListenersDeps = { … }`). A wiring block in `app.ts` that forgets or misspells a
   key is then a compile error, not a boot crash. This replaced two hand-written audit
   scripts: one of them had been silently dropping `$` from a wiring block (its key
   extractor only matched `\w+`), the other could not see destructured declarations at
   all and let `imageTables`/`routeLine` through — the app threw `Cannot access it
   before initialization` and nothing else noticed.
5. **Bundle owner string** — after every move, grep a string literal the new module owns
   in `build/blackbox/extension/analyzer.js`. esbuild treats an undeclared name as a global
   and tree-shakes a module nobody imports, so a move can "pass" tsc and build while the
   code is silently absent from the bundle. This happened once: `tables/data.ts` vanished
   until `tables.ts` re-exported it.

Build: `npm run build` passes; output stays minified (analyzer bundle 167 KB, userscript
378 KB, widget zip 355 KB). Every extraction costs ~1 KB of minified adapters; the
baseline before the splits was 139 KB / 323 KB / 296 KB. Typecheck is at 14 errors, all
of them in `src/lib/compat-in.ts`; everything the refactor produced or touched is clean.

6. **Boot check in a real browser** — `playwright open --channel chrome
   file:///…/build/blackbox/extension/analyzer.html` (the installed Chrome, no browser
   download), then `playwright screenshot --channel chrome …` to look at it. This is the
   only gate that catches a bundle that compiles and bundles but cannot boot. It found a
   genuine one: the page template used `String.replace(needle, appText)` and the minified
   bundle contains `$&&`, so `$&` spliced the matched text into the middle of the script
   and the rest of the bundle rendered as page text. The fix is a replacer function, and
   the build now asserts that the embedded payload equals the bundle byte for byte.

Repro:

```sh
npx esbuild .cache/parity/harness.ts --bundle --format=esm --platform=node --outfile=.cache/parity/out.mjs && node .cache/parity/out.mjs
npx esbuild .cache/parity/data.ts --bundle --format=esm --platform=node --outfile=.cache/parity/data.mjs
for f in dataset/tests/{telemetry,blackbox,clutch-and-brake,fullclutch}.csv; do node .cache/parity/data.mjs "$f"; done
npx --no-install tsc -p .cache/tsconfig.analyzer.json   # only compat-in.ts may report errors
npm run build && grep -c "Corner by corner" build/blackbox/extension/analyzer.js
playwright screenshot --channel chrome --wait-for-timeout 1500 \
  "file:///$PWD/build/blackbox/extension/analyzer.html" .cache/boot.png
```

Tooling note: `prettier` and `typescript` are installed with `--no-save`. A later
`npm install` prunes them; reinstall both in one command when needed
(`npm i prettier@3 typescript@5 --no-save --no-package-lock`).

---

## 4. What is left

The app lives in `src/analyzer/app/`: `index.ts` (1225) is closure state plus the factory
wiring blocks in dependency order, `library.ts` (263) the routes/laps/statistics adapters,
`replay.ts` (191) the playback loop. Importers have to name `app/index` explicitly, because
`./app` resolves to `app.css` before the directory.

Done, in order:

1. PDF writer → `pdf/*`, byte-identical output.
2. Table producers → `tables/data.ts` behind the `TD()` bag.
3. `saving files` → `save/*` + `report/*`.
4. Tab bar → `screens/nav.ts`; the whole screen half → `screens/*`, assembled by
   `screens/index.ts`.
5. `ask Claude` → `claude.ts`; busy line, two columns, toolbar, reference lap, nitrous,
   presets, screen frame, loading → `ui/*`.
6. The `ACT` table → `ui/actions.ts` (three factories spread back into one table), the
   delete/undo pair → `ui/runs.ts`, every listener and timer → `ui/listeners.ts`,
   `busy()` → `ui/busy.ts`.
7. The boot and the iframe bridge → `ui/start.ts`.

Commits: `09529d5` (tables/report/save/screens, 5026 → 2512), `9662dcc` (claude + chrome,
2512 → 1888), `c2f73f4` (audit script + report), `b0a29f6` (ACT/runs/listeners, 1888 →
1476), `7aa0c0a` (audit fix + report), the start slice (1476 → 1428), then the repair pass:
typed deps everywhere (the two audit scripts are gone), the `$&` template fix in
`scripts/build.mjs` with a byte-for-byte assertion, and `storage.ts` failing in four
seconds instead of hanging the boot forever when IndexedDB is blocked.

Optional leftovers, none of them required:

| Candidate | Why it is still there |
|---|---|
| `createReplay` | the clock (`clock/playing/follow/leader/rate`) is read by the video exporter, the scrubber and the keyboard, so a factory would need ~40 accessors to save ~100 lines. |
| Typing the deps bags further | the keys are typed now (presence is checked by tsc), but every value is `any`; the remaining work is giving those values real types, which is a typing task, not a moving task. |
| `S` as a class | the settings object is mutated in place and rebound on reset (`S = { ...DEF, groups }`, which drops `refs`/`tab`/`route` on purpose). Changing that shape changes behaviour. |

Two decisions left open, both behaviour-changing (do not "fix" them while moving):

1. **`TH` ownership** — reassigned by `theme()` and by `withTheme()`'s save/restore. Keep it
   in `app.ts` (current) or make it a stable object mutated in place; the latter simplifies
   modules but changes the temporary-swap pattern.
2. **`S` rebound on settings reset** — intentional, see above.

### How the last two blocks were moved

`events` (577 lines) and `start` were too interleaved for hand-editing, so the move ran as a
TypeScript AST pass: parse `app.ts` with parent pointers, walk the statements in the section,
and rewrite only the closure-level bindings that are reassigned — `x = v` becomes `setX(v)`
(which returns the value, exactly like the assignment did) and live reads become `getX()`.
Property names, object keys and string literals are left alone because the pass checks the
node's parent rather than matching text. It emits the module, the dep list and the app.ts
wiring, which is why the dep bags line up with what the body actually uses.

Two traps worth knowing: the program's `SourceFile`s do not keep parent pointers (use
`ts.createSourceFile(..., true)` for a syntax-only pass), and an accessor name must be built
from the binding, not from the module's `getX` spelling — `getALL` maps to `ALL`, `getClock`
maps to `clock`.

## 5. Quirks preserved on purpose

- `stats()`/`events()` memoise on the segment (`s.st`, `s.ev`), so a settings change that
  does not rebuild segments keeps stale numbers — same as before.
- `corners()` is cached by `REF.key + LEN`; changing `S.section` or crop with the same
  reference keeps the old corner list.
- `rebuild()` returns early when no route qualifies, leaving `LEN`/`REF` from the previous
  rebuild (visible in the parity harness as a stale `len`).
- The PDF cover prints `new Date().toLocaleDateString()`, so PDF bytes are date-dependent
  by design; everything else in the writer is deterministic (fixed producer, no
  creation/mod dates).
- `NFSU2_NO_STORE` short-circuits storage per call, so the userscript view never rewrites
  the library.

## 6. After the refactor: the defects the two-logger comparison found

`dataset/tests/telemetry.csv` (the site's session export) and `dataset/tests/blackbox.csv`
(our recorder) are the same run. Running both through the analyzer exposed defects that no
amount of code reading had caught, because each logger carries a different subset of the
channels:

- corners and lateral g read only `ang_vel_z`, which the site export does not carry, so an
  export got zero corners and a null g. `yawRateOf()` rebuilds the rate from unwrapped `yaw`
  (0.93 correlation with the measured channel), and a corner found that way is labelled
  `derived`.
- a channel absent from the file was reported as a measured zero: "no wheelspin, no lockup, no
  impacts". Absent is `null` now, which `format.num` already drew as `–`.
- a recording that starts mid-launch was scored as a standing start, and `chooseRef` sorts by
  time, so a clipped lap became the reference and poisoned every delta.
- the corner merge rule (`gap < 90 && span < 450`) fused four corners into one 340 m blob.
- `impactDv` is latched, so `dv > 5` matched hundreds of frames; a hit is a counter increment.
- theoretical best with a single recording restated that lap as a gain.

Committed in `b0be73a`. The junction check for those corners was rebuilt from the raw CSV
columns only, not from the analyzer. The parity harness in `.cache/parity/` keeps its
"old vs new" data comparison, so its `DIFFERENT` output now means "these are the intended
changes"; the post-fix numbers live in `.cache/parity/baseline/`.

## 7. The code review

`docs/analyzer-code-review-2026-12-14.md` is the post-refactor quality pass: 26 findings over
`src/analyzer/**` plus a correctness-suspects section. The small ones landed in `3f2bca7`
(theme restores in a `finally`, one CSV filename helper, one order key, one per-route loop,
guards instead of ducking, dead code, typed anchors, honest error text, comments that no longer
point at `app.ts`). The structural ones are still open and each needs its own commit: one
channel table instead of four, a declared contract for `RouteGroup.finish`/`.cache`, one owner
for the `V` tab registry, typed row attributes instead of regexing HTML strings, the
`PAGE` constants, `Scope` covering window size/raf/now, teardown for the document handlers,
and the whitespace-only reindent of the modules that still carry the extraction indent.
