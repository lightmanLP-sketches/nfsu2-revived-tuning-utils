# REG-90010 — Line difference made the whole road two or four times as wide

- **Status:** fixed
- **Area:** analyzer / Corners
- **Source:** `src/analyzer/replay/road.ts`, `src/analyzer/stage/corner.ts`
- **Guard:** `src/meta/tests/analyzer-road.test.ts` — "a line difference widens the road only where the lines need it (REG-90010)"

## What regressed

At a line difference of ×2 or ×4 the road's width was multiplied too, also where every lap drove the
same line. A 20 m road became an 80 m field, and the insides of bends folded into points. The player
opened at ×2, so this was the first thing seen.

## Fix

The road keeps its width, and each side moves out by itself only as far as a spread line needs
(`spreadGrowth`). A line keeps up to 1.5 m of the room it really had to the edge. No point is
moved more than 15 m, so small gaps get the full factor and large ones less. Sector lines, tightest
points and barriers follow the edge as drawn. The player opens at true size.

Checked on six recordings, 105 corners at ×1, ×2 and ×4: no line leaves the road; on Bellavista the
mean width is 21.0, 21.7 and 24.7 m (it was multiplied by 2 and 4 before).
