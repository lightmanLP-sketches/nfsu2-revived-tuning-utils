# REG-0014 — Reads outside the clamp window returned a nearby sample instead of null

- **Status:** fixed
- **Area:** analyzer / measurements
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "the filtering layer"
- **Guard:** test/clamp-window.test.ts — "nothing can be read outside the window", "the head of the earlier window is outside the measured range", "the head to head is zero for the same play, in every mode and reference"

## What regressed

Recordings are mapped onto one distance scale and clamped to the stretch every recording covers. A read outside that stretch answered with the last/first sample the search happened to clamp to, so a difference in recording length (up to 0.55 s on the test files) came out as a difference in driving time.

`at()` and `segment()` return `null` outside the shared window; measurements only read that window. The earlier window's head is outside the measured range.
