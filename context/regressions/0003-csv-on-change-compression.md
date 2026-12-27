# REG-0003 — CSV blanked unchanged cells with a ~ sentinel

- **Status:** fixed
- **Area:** recorder / CSV format
- **Source:** context/history/0005-0005-blackbox-pr1-review-2.md
- **Guard:** test/recorder-race-data.test.ts — "every row holds the values: no blanking of unchanged columns, no '~'"; test/analyzer-4.2-core.test.ts — "CSV rows are not compressed: blanks and ~ are not carried forward" (analyzer has no `carrySticky`/STICKY).

## What regressed

PR1 added `ON_CHANGE`, `onlyChanges()` and a `~` empty sentinel to blank unchanged cells between rows. CSV is not a compressed format and consumers must not have to reconstruct omitted values.

Every column is written on every row at full precision; unchanged values are repeated and `~` is never written.
