# REG-0066 — The road became tens of thousands of metres wide and the page froze

- **Status:** fixed
- **Area:** analyzer / road band
- **Source:** src/analyzer/replay/road.ts
- **Guard:** `src/meta/tests/analyzer-road.test.ts` — "the road is not widened for a car that left it"

## What regressed

`array.reduce(Math.max)` also hands `reduce`'s index and the array to `Math.max`, so the result was the index or NaN. A NaN width then never advanced the drawing loop. The reducer is called with two values only, and the loop always moves on.
