# Pending format changes

Table of every pending format change for the current integration onto `experimental/main`. Newest at the top; one row per change.

## Temporary version v4-blackbox (pending approval)

| Source commit | Format change | Fields | Notes |
|---|---|---|---|
| local review adaptation | Renames optional car-info snapshot columns in temporary v4-blackbox from dotted `info.*` to site snake_case `info_<snake>`; legacy dotted names remain readable through compat | `info_power`, `info_driver`, `info_dyno_setup`, `info_dyno_sliders_*`, `info_upgrades_*`, `info_route_*` and the other dynamic car-info columns; `recorded_at`/`best_lap` unchanged | Reasons and mapping: `context/formats/v4-blackbox.md`; guard REG-0063 and `src/common/telemetry/compat/format/blackbox/InfoColumns.ts`. |
| `fe5a8e5` Analyzer: game sectors, race sheets, Dyno card, setup advice, tires and brakes | Adds versioned compat readers for the site's signed race sheets JSON v1 and CSV v1; no recorder/telemetry format changes | `sheetId`, `timestampUtc`, `track`, `mode`, `laps`, `results.*`, `sig.*` (JSON); 19 locked CSV columns | Race sheet import now goes through compat container/format/pipeline; reasons and fields: `context/formats/site-race-sheet-json-v1.md`, `context/formats/site-race-sheet-csv-v1.md`. |
| `cf229ac` Record the game's sector crossings, the track outline and the parts fitted | Adds game sector fields, car parts and track outline facts under temporary v4-blackbox; v3 stays locked | `sector.crossings`, `sector.lap`, `sector.n`, `sector.count`, `sector.ms`, `sector.pb`, `sector.valid`, `upgrades`, `route.*` | Track outline and parts/sector features; reasons and code grounding: `context/formats/v4-blackbox.md`. |
| `36daecb` Record the race fields the v3 format takes in | Adds the game's newer race facts to the recorder under temporary v4-blackbox; v3 stays locked | `race.reverse`, `race.laps`, `race.position`, `race.routeKey`, `race.standingStart`, `race.lapValid`, `race.aborted`, `race.gapAheadMs`, `race.gapBehindMs` | `race.length` dropped as unneeded (no code consumer). Reasons, meaning and necessity: `context/formats/v4-blackbox.md`. |
