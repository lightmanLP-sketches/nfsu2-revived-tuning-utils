# REG-0016 — A shorter recording appeared to cover the longer recording's tail

- **Status:** fixed
- **Area:** analyzer / measurements
- **Source:** context/history/0003-0003-analyzer-start-alignment.md; test/clamp-window.test.ts
- **Guard:** test/clamp-window.test.ts — "a recording that stops earlier cannot report a shorter time"

## What regressed

A shorter recording has no samples for the tail of a longer one. Reading that tail used to return its last sample, pretending it was there seconds earlier and reporting a shorter time over the same road.

The shared window stops at the nearest last sample, and a range leaving the window is not measured (`segment()` returns `null`).
