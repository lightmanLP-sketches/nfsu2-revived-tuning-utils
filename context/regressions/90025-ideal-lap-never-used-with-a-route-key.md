# REG-90025 — "Your ideal lap" was made but never raced against

- **Status:** fixed
- **Area:** delta times / ideal lap
- **Source:** `src/delta/DeltaIdealBuilder.ts`, `src/delta/DeltaReferenceResolver.ts`
- **Guard:** `src/meta/tests/delta-targets.test.ts`, "ideal lap: the fastest half of each lap, stitched together (bayview:4001:f)"

## What regressed

With Race against "Your ideal lap" the delta stayed on the best lap, tagged "best (making your ideal lap)", in every race. The builder keeps the ideal under the car and the route
key; the resolver looked for it under the car and the race's name. The game gives every race a route key, so the two never met. The test drove a race without one and passed.

## Fix

One function names it for both (`DeltaIdealBuilder.keyOf`). The test runs with and without a route key.
