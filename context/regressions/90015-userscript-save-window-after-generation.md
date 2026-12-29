# REG-90015 — Userscript Save window appeared only after generating the take

- **Status:** fixed
- **Area:** blackbox / userscript save, browser download
- **Source:** `src/common/io/BrowserDownload.ts`, `src/meta/scripts/build.mjs`
- **Guard:** `src/meta/tests/save-once.test.ts` — "a userscript sandbox reaches the page Save window through unsafeWindow" and "a userscript sandbox prefers the page Save window over its broken global wrapper (REG-90015)"; `src/meta/tests/recorder-panel.test.ts` — the main Save handler must call `saveTakeWith` without a timer before it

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

### Still failing in Chrome Tampermonkey (2026-12-27)

Chrome Tampermonkey 5.5.1 exposes a `showSaveFilePicker` function on the
sandbox `globalThis`/`window`, but calling it rejects with
`TypeError: Illegal invocation`. `saveDialog()` checked `globalThis` first and
returned that broken wrapper, so it never reached the working page picker at
`unsafeWindow.showSaveFilePicker`; the error was swallowed and the save fell
back to generating the ZIP and downloading it, with no Save window. The page
window candidates are now queued before the sandbox global, and the test above
keeps the broken-wrapper case guarded.

### Recurrence (2026-12-29, `4f86c00`)

The Save button's new `Saving…` state wrapped `saveTakeWith` in
`await new Promise(resolve => setTimeout(resolve, 0))` so the panel could paint
first. That moved `showSaveFilePicker` out of the click's user gesture: the
picker rejected in the timer task, `BrowserDownload.saveTake` swallowed the
error and fell back to generating the take and starting a download without any
Save window. `runTakeSave` now calls `saveTakeWith` directly inside the click;
the dialog itself paints while it is open, and cooperative builders yield
afterwards. Guarded in `recorder-panel.test.ts`.
