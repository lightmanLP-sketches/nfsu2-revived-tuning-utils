# REG-90015 — Userscript Save window appeared only after generating the take

- **Status:** fixed
- **Area:** blackbox / userscript save, browser download
- **Source:** `src/common/io/BrowserDownload.ts`, `src/meta/scripts/build.mjs`
- **Guard:** `src/meta/tests/save-once.test.ts` — "a userscript sandbox reaches the page Save window through unsafeWindow"

## What regressed

In a userscript manager with `GM_*` grants the script runs in a sandbox whose
`globalThis` does not expose Chrome's `showSaveFilePicker`. `BrowserDownload`
therefore took the download fallback, generated the whole ZIP first and only
then clicked the download link. Chrome's native Save dialog opened after the
generation (30 s on a large junction take) instead of before it.

## Fix

`saveDialog()` now searches the page window exposed as `unsafeWindow` /
`wrappedJSObject` before falling back, and the userscript metadata declares
the `unsafeWindow` grant. The native Save window is opened before the take is
parsed, converted or compressed.
