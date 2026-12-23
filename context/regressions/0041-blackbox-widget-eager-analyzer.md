# REG-0041 — Blackbox widget loaded the whole analyzer on first paint

- **Status:** fixed
- **Area:** Blackbox widget target / startup bundle
- **Symptom:** The Blackbox widget parsed and executed the analyzer (and its
  embedded standalone report bundle) before the recorder panel could appear.
  The widget entry was a single `app.js` of 1,285,413 bytes; the live widget
  was ~141 KB for comparison.
- **Cause:** `targets/widget/index.ts` statically imported `analyzer-host.ts`,
  which statically imported the analyzer app and `ANALYZER_APP` / `ANALYZER_CSS`
  / `ANALYZER_MARKUP` virtual assets.
- **Fix:** Added `LazyWidgetAnalyzerHost` (`analyzer-loader.ts`). It keeps the
  trusted `openModal()` call synchronous, then loads `./analyzer-host` with a
  literal dynamic `import()`. The Blackbox widget is built as split ES modules
  (`app.js` + chunks, page uses `type="module"`). The host still mounts the
  same analyzer in the host modal when it arrives.
- **Guard:** `src/meta/tests/targets.test.ts` checks that the widget entry does
  not import `analyzer-host`, the loader uses dynamic import, and the build
  enables module splitting for the widget. Also guards that `shadow-document`
  is not imported/shared by the widget.
- **Verification:** `npm test` (169 pass) and `npm run typecheck` pass.
  `npm run build` produces:
  - `app.js` 191,822 bytes (entry with recorder UI)
  - shared chunk 166,188 bytes (telemetry/fflate/parquet, no Shadow DOM)
  - lazy analyzer chunk 928,356 bytes
  Playwright Firefox + site `/dash.html` upload mounted the widget in ~0.8 s;
  opening **View** loaded the analyzer chunk in ~0.4 s with no page errors.
