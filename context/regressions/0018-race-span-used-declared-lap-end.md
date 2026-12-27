# REG-0018 — The race span used the declared lap end instead of the last sample

- **Status:** fixed
- **Area:** analyzer / replay span
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The regressions this file pins"
- **Guard:** test/start-alignment.test.ts — "the race runs to the last recording end, never to the first" (asserts duration against data ends, not endOf)

## What regressed

The span used `s.end` / `s.time` (the finish crossing), which can be 0.03 s before the last sample. The last frame was never drawn and the cars froze while still moving.

The span reads each segment's last recorded time, so the final frame is included.
