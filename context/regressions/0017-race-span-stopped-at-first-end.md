# REG-0017 — The race span stopped at the first recording's end

- **Status:** fixed
- **Area:** analyzer / replay span
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The regressions this file pins"
- **Guard:** test/start-alignment.test.ts — "the race runs to the last recording end, never to the first"

## What regressed

The Common start / End setting was wired into the playback clock, so the race stopped dead at 30.37 s when the first recording ended while the other car was still rolling — the race was "finished" before everyone finished.

The End switch is gone. The span runs to the last recorded moment of the group, never the first recording's end.
