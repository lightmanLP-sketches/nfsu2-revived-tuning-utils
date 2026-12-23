# REG-0055 — A saved interactive report never opened

- **Status:** fixed
- **Area:** analyzer / export
- **Source:** src/analyzer/save/report-page.ts, src/analyzer/app/environment.ts
- **Guard:** `src/meta/tests/analyzer-architecture.test.ts` — "a saved report carries every part of the page", "a saved report gives its recordings back"

## What regressed

Since the analyzer became modules, `REPORT` is true or false, but the reader of a saved report still
used it as the element that holds the recordings. Every report stopped on "Loading your recordings…",
in 4.3.0 as well. The reader looks the element up itself now.

Behind it: a report copies the parts of the page from a list, and `#sheetsonly`, `#clearer` and
`#cropper` were missing from it. The list is `PAGE_PARTS` now, and the guard compares it with the page.
