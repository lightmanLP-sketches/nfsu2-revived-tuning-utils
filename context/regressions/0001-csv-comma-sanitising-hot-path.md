# REG-0001 — Comma sanitising regex ran on every CSV cell

- **Status:** fixed
- **Area:** recorder / CSV hot path
- **Source:** context/history/0004-0004-blackbox-pr1-review-1.md
- **Guard:** test/recorder-race-data.test.ts — "a name with a comma does not add a column"

## What regressed

PR1 ran `String(value).replace(/\s*[,\r\n]+\s*/g, ' ')` on every cell of every row (~106 columns at ~60 Hz), including numbers and booleans. That paid a string conversion and a global regex on the recording hot path for fields that cannot contain delimiters.

Numbers and booleans stay on plain `String(value)`. Strings check `indexOf(',')`, `indexOf('\n')` and `indexOf('\r')` first, and only scan manually when a delimiter is actually present. A race name containing a comma still cannot shift CSV columns.
