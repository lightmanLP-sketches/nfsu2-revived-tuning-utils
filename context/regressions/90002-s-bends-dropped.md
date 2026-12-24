# REG-90002 — S-bends, chicanes and esses were not found

- **Status:** fixed
- **Area:** analyzer / corners
- **Source:** src/analyzer/stats.ts
- **Guard:** `src/meta/tests/analyzer-4.2-core.test.ts` — "an S-bend with a straight piece between its halves stays a corner"

## What regressed

A corner has to turn for 85% of its length, which drops false corners from a noisy yaw rate. The
test ran over the whole corner, so the straight piece between the halves of an S-bend counted
against it, and 7 of the 22 corners of Bellavista reverse were missing. It now looks at the
turning pieces only. REG-0007 stays fixed: what is joined, and when, did not change.
