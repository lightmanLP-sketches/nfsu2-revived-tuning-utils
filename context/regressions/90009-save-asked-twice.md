# REG-90009 — Saving a take asked for its name twice

- **Status:** fixed
- **Area:** blackbox / recorder save (extension, userscript)
- **Source:** `src/common/io/BrowserDownload.ts`, `src/blackbox/ui/control.ts`, `src/blackbox/ui/options.ts`
- **Guard:** `src/meta/tests/save-once.test.ts`

## What regressed

Save asked for a file name in a prompt and then opened the browser's own Save window, which asks
again. The window came with the choice of formats; the prompt before it stayed.

## Fix

Where the browser has a Save window (Chrome, Edge) only that one asks. Elsewhere (Firefox) BLACKBOX
asks, and "Ask for a file name" in the recorder's options turns it off, for a browser that is set to
ask where to save every download: a page cannot see that setting.
