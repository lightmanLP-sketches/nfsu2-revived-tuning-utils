# REG-90009 — Saving a take asked for its name twice

- **Status:** fixed
- **Area:** blackbox / recorder save (extension, userscript)
- **Source:** `src/common/io/BrowserDownload.ts`, `src/blackbox/ui/control.ts`, `src/blackbox/ui/options.ts`
- **Guard:** `src/meta/tests/save-once.test.ts`

## What regressed

Save asked for a file name in a prompt and then opened the browser's own Save window, which asks
again. The window came with the choice of formats; the prompt before it stayed.

## Fix

Where the browser has a File System Access Save window (`showSaveFilePicker`, Chrome/Edge) only that
one asks. Where it does not (Firefox, Safari, shells without the API), BLACKBOX no longer asks by
default: the `<a download>` name is suggested, so the browser either autosaves under that name or
opens its own Save As — never two prompts. "Ask for a file name" in the recorder's options can turn
BLACKBOX's own prompt on when the browser saves without asking. A page cannot see the browser's
"ask where to save" download setting, so asking by default would double-prompt Firefox/Safari users
who enabled it.
