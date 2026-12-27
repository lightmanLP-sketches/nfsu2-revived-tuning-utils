# REG-0013 — A max accumulator initialised at Infinity hid the shared window

- **Status:** fixed
- **Area:** analyzer / clamp window
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The regressions this file pins"
- **Guard:** test/clamp-window.test.ts — "the shared window is the stretch of road every recording of the group covers", "the start setting moves the drawn track, never the measurements"

## What regressed

An accumulator for the shared window was initialised at `Infinity`, so `clamp()` silently fell back to "everything" and Common and Full drew the same range.

The shared window is the intersection of every recording's first and last sample, and the drawn range follows it rather than falling back to unbounded data.
