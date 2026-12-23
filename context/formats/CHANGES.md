# Pending format changes

Table of every pending format change for the current integration onto `experimental/main`. Newest at the top; one row per change.

## Temporary version v4-blackbox (pending approval)

| Source commit | Format change | Fields | Notes |
|---|---|---|---|
| `cf229ac` Record the game's sector crossings, the track outline and the parts fitted | Adds game sector fields, car parts and track outline facts under temporary v4-blackbox; v3 stays locked | `sector.crossings`, `sector.lap`, `sector.n`, `sector.count`, `sector.ms`, `sector.pb`, `sector.valid`, `upgrades`, `route.*` | Track outline and parts/sector features; reasons and code grounding: `context/formats/v4-blackbox.md`. |
| `36daecb` Record the race fields the v3 format takes in | Adds the game's newer race facts to the recorder under temporary v4-blackbox; v3 stays locked | `race.reverse`, `race.laps`, `race.position`, `race.routeKey`, `race.standingStart`, `race.lapValid`, `race.aborted`, `race.gapAheadMs`, `race.gapBehindMs` | `race.length` dropped as unneeded (no code consumer). Reasons, meaning and necessity: `context/formats/v4-blackbox.md`. |
