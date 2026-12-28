# REG-0090 — Localized track names leaked into labels, file names and route identity

- **Status:** fixed
- **Area:** blackbox / place names, best-lap names, analyzer naming, delta times / route matching
- **Source:** `src/common/telemetry/track-names.ts`, `src/blackbox/recorder/PlaceFormatter.ts`, `src/analyzer/routes.ts`, `src/delta/DeltaRanking.ts`, `src/delta/DeltaGeometry.ts`
- **Guard:** `src/meta/tests/track-names.test.ts`, `src/meta/tests/recorder-race-data.test.ts`, `src/meta/tests/analyzer-4.2-core.test.ts`

## What regressed

The live feed's `race.name` is localized (`Трасса Бэйвью`, `Заезд 5: ...`), and
recorder file names, the best-lap offer and analyzer labels used it verbatim.
Delta route matching compared only that localized `race` string, so changing the
game language split the same route into separate laps.

## Fix

The game's English track-name table (forward and reverse names from the English
language dump) now resolves stable display names by track number or
`race.routeKey` (`canonicalTrackName` / `canonicalRouteName` /
`trackIdFromRouteKey`). Recorder place names, best-lap names, analyzer `gameName`
and delta `routeLabel` use these names when the track is known. Delta matching
(`sameRoute`, best lookups and race grouping) prefers the canonical route key
when both sides have one and falls back to the old localized race name for older
laps.
