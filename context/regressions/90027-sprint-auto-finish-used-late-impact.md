# REG-90027 — Auto sprint finish used a late impact instead of the common finish

- **Status:** fixed
- **Area:** analyzer / routes, sprint finish
- **Source:** `src/analyzer/routes.ts` (`sprintFinish`, `sprintRoadEnd`)
- **Guard:** `src/meta/tests/analyzer-sprint-finish.test.ts`

## What regressed

On point-to-point routes, `sprintFinish` returned the first qualifying late impact minus 40 m, so a long run that ended in an impact set a finish beyond the end of normal runs. Those runs were all marked `incomplete (X km)` on the leaderboard even though they covered the common finish.

## Fix

The late impact is now only used as the road-end bound. The auto finish is the shortest full run (at least 90% of the road end), so clearly short partial runs do not pull it down and normal runs reach the shared finish. A saved manual finish still wins.
