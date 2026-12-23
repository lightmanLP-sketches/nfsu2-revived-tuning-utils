# REG-0065 — A driven line poked out of the grey road at some zooms

- **Status:** fixed
- **Area:** analyzer / Corners, Replay, track maps
- **Source:** src/analyzer/replay/road.ts
- **Guard:** `src/meta/tests/analyzer-road.test.ts` — "no driven line leaves the road, with and without the outline, at every line difference"

## What regressed

The road was as wide as the driven points, but a line has a thickness of its own: zoomed out, half a line is more metres than the margin. `roadDraw` now takes the thickness of the widest line and adds what is missing. The band is also checked point by point in tight bends, where the sideways distance runs short. A car that really left the road (a loose surface that is the exception on the route) is not a reason to widen it.
