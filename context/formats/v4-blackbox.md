# v4-blackbox

- Format: `v4-blackbox`
- Version: 4
- Status: temporary
- Code: `RECORDER_FORMAT` and `EXTRA_FIELDS_V4_TEMPORARY` in `src/blackbox/recorder/RecorderFields.ts`
- Change list: `context/formats/CHANGES.md`

**Temporary during development.** v4 accumulates field additions for one approval. It is not a
stable format and must not become the norm; it must identify itself as temporary (status here,
`RECORDER_FORMAT.status` and the format label in code/UI). On approval it becomes stable; no
field may be added to a stable version.

Fields inherit the v3-blackbox naming style. Every field added in v4 needs the rows below:
its meaning, why it was added, what it is for, and why we cannot do without it.

## Car-info columns (temporary v4)

The optional car-info snapshot block uses the same site snake_case naming as the rest of
the format: `info_<snake_case>`, with nested keys and array indexes joined by `_` (for
example `info_power`, `info_gear_ratios_0`, `info_dyno_setup`,
`info_dyno_sliders_front_springs`, `info_upgrades_engine`, `info_route_track`,
`info_driver`). `recorded_at` and `best_lap` remain unprefixed take metadata. Older
recordings that wrote dotted `info.*` names are still read through the compat layer and
normalized to these canonical names; new recordings must not write dots.

## Added fields

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `race.reverse` | `race_reverse` | Direction of the race: reverse or forward. | The game sends it as a race flag and direction is part of the route identity. | Route naming, delta route key and matching laps on normal/reverse variants. | `src/analyzer/routes.ts` `gameName` reads recorded `race_reverse`; live feed `race.reverse` is used by `src/blackbox/delta/DeltaTracker.ts` `raceKey` and `src/blackbox/recorder/PlaceFormatter.ts`. |
| `race.laps` | `race_laps` | Race lap count set by the event. | The game sends the event's lap count with the current race facts. | Race sheets, race story and lap/validity boundaries. | `src/analyzer/features/race-sheets.ts` calls `highest('race_laps')`; live `race.laps` is also read by `src/blackbox/delta/DeltaTracker.ts` to detect multi-lap races. |
| `race.position` | `race_position` | Current race position of the player. | The game sends the player's place in the race. | Race sheets, results and race story. | `src/analyzer/features/race-sheets.ts` reads `race_position` via `lastValue`, and `src/analyzer/features/race-story.ts` `buildStory` destructures it into places. |
| `race.routeKey` | `race_route_key` | Canonical route identity `<map>:<track>:<f or r>`, empty outside a race. | Localized track names are not safe route identifiers; the game sends a canonical key. | Matching laps and sectors across languages and reverse variants in delta times and analyzer. | `src/blackbox/delta/DeltaTracker.ts` `routeKey` reads live `race.routeKey`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4_TEMPORARY` maps the recorded feed name to `race_route_key`, and `fillOlderTakes` fills gaps in older takes. |
| `race.standingStart` | `race_standing_start` | Whether the run started from a standstill. | The game marks standing-start runs; lap facts depend on it. | Delta times clean-lap facts, lap validity and race sheets. | `src/blackbox/delta/DeltaTracker.ts` `startsRolling` reads live `race.standingStart`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4_TEMPORARY` maps the recorded feed name to `race_standing_start`, and `fillOlderTakes` fills gaps in older takes. |
| `race.lapValid` | `race_lap_valid` | Whether the game considers the lap valid. | The game provides its own validity fact. | Filtering clean laps, delta times, best laps and race sheets. | No display or delta consumer reads `race_lap_valid`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4_TEMPORARY` maps it, `fillOlderTakes` fills gaps in older takes, and `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY`. |
| `race.aborted` | `race_aborted` | Whether the lap was aborted. | The game flags aborted laps separately from invalid ones. | Lap facts in delta times, analyzer and race sheets. | No display or delta consumer reads `race_aborted`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4_TEMPORARY` maps it, `fillOlderTakes` fills gaps in older takes, and `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY`. |
| `race.gapAheadMs` | `race_gap_ahead_ms` | Gap to the car ahead in milliseconds. | The game sends the gap to the car ahead in ms. | Race sheets, results and gap context. | `src/analyzer/features/race-story.ts` `buildStory` destructures `race_gap_ahead_ms` into `ahead` and uses it for `hasRivals` and story points. |
| `race.gapBehindMs` | `race_gap_behind_ms` | Gap to the car behind in milliseconds. | The game sends the gap to the car behind in ms. | Race sheets, results and gap context. | `src/analyzer/features/race-story.ts` `buildStory` destructures `race_gap_behind_ms` into `behind` and uses it for `hasRivals` and story points. |
| `sector.crossings` | `sector_crossings` | Counter of sector crossings latched by the recorder; rises at each new crossing. | The game sends sector crossing messages with the standings feed and the recorder latches them per row. | Marks the row where a new sector line was crossed in latched takes. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_crossings` to detect latched crossing changes. |
| `sector.lap` | `sector_lap` | Lap number of the latest sector crossing. | The game includes the lap number in each sector crossing message. | Attributes each sector crossing to its lap in the analyzer. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_lap` when building a sector crossing. |
| `sector.n` | `sector_n` | Index of the sector line crossed, starting at 1. | The game numbers the sector line in each sector crossing message. | Identifies which sector line was crossed for sector analysis and delta timing. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_n` as the crossing's sector index. |
| `sector.count` | `sector_count` | Number of sector lines on the current track. | The game reports the sector count with each crossing. | Tells the analyzer how many sectors a lap is divided into. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_count` for each crossing. |
| `sector.ms` | `sector_ms` | Time of the crossed sector in milliseconds. | The game reports the sector time in its crossing message. | Shows and compares sector times in the analyzer. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_ms` as the crossing time. |
| `sector.pb` | `sector_pb` | Whether the sector time is the session's personal best. | The game marks a personal-best sector in its crossing message. | Highlights best sectors in analyzer sector views. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_pb` as `isSessionBest`. |
| `sector.valid` | `sector_valid` | Whether the sector crossing is valid. | The game marks validity in its sector crossing message. | Separates clean sector times from invalid ones in the analyzer. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_valid` as `isClean`. |

## Added car-info fields (temporary v4)

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `upgrades` | `info_upgrades_*` | Parts fitted: tier per part and unique-part list from the game's car-info message. | The game sends the car's fitted parts with car-info. | Tells tunes apart and feeds the Dyno card and setup advice. | `src/analyzer/car-info.ts` `upgradesAtRow` reads `info_upgrades_*`; `src/analyzer/analysis/tuning.ts` `partsFact` and `src/analyzer/features/dyno-card.ts` use `upgrades` to show parts and tune differences. |

## Compressed container (temporary v4)

Compressed `v4-blackbox` ZIP stores `meta.json` and `telemetry.parquet`; when the take
has the game's track outline (`info_route_*`), that outline is written to a separate
`track.json` with the string fields `track`, `closed`, `points` and `sectors`, and is not
duplicated in `meta.meta_columns`. Opening older v4 ZIPs with route columns in
`meta.json` still works; stable compressed v3 keeps its locked `meta.json` +
`telemetry.parquet` layout and does not write `track.json`.

## Added route facts (temporary v4)

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `route` | `info_route_*` | The game's track outline: track id, closed flag, rounded points and sector shares as one-off facts. | The game sends a route message with the track outline beside the car feed. | Draws the game's own road and sector lines in the analyzer. | `src/blackbox/recorder/Recorder.ts` `handleRoute`/`outlineFacts` records `info_route_*`; `src/analyzer/track-outline.ts` `takeTrackOutline` reads it into `Run.outline` for analyzer maps and corners. |
