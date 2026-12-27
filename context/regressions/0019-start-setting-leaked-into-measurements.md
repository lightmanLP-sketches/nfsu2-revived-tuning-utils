# REG-0019 — The Start/End setting changed the measured numbers

- **Status:** fixed
- **Area:** analyzer / clamp window
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The regressions this file pins"
- **Guard:** test/start-alignment.test.ts — "the start setting moves the drawn track, never the measurements"

## What regressed

Full start changed the head-to-head totals and the section times — the display window leaked into the measured range.

The measured range is always the shared stretch both recordings cover, independent of the Start setting. The setting only moves the drawn track (Full reaches back to the earliest first sample); the measured range and drawn end do not move.
