# REG-90019 — A fall and a reset were drawn as road

- **Status:** fixed
- **Area:** analyzer / track map, road band, distance along the lap
- **Source:** `src/analyzer/analysis/lost-ground.ts`, `parse.ts`, `routes.ts`, `replay/road.ts`, `replay/driven-road.ts`, `replay/track-centre.ts`
- **Guard:** `src/meta/tests/analyzer-lost-ground.test.ts`

## What regressed

The distance along a lap and the road band were made from every sample. A car that fell off the road and was
put back widened the road to the canyon's floor (the blob on Deadfall Junction, ISSUE-0009), and the metres it
flew, slid and drove twice were counted as track. Only steps over 25 m were left out, which some resets are not.

## Fix

A step the car's speed explains less than a third of is a displacement; those within a second are one reset.
The car was at the place it is put back at before, so everything between the two visits is no part of the
track: it adds no distance, keeps the place on the lap where the trouble began, and is left out of the road, the
maps' lines, the replay's trail and the share card. Time still passes there, so what the fall cost is seen
where it happened. The replay still shows the car falling. When no earlier visit is found the stretch begins
with the flight before the reset, or is the displacement alone. A recording whose speed and places do not fit
each other at all is left as it is.

Flights of half a second and more are no reset: they are the car's way along the lap and count as distance, but
they say nothing about where road is, so they no longer widen it.

The 28 recordings of `dataset/junction`: 15 have resets, all are found, and all 28 are 7,630 to 7,794 m long now.
