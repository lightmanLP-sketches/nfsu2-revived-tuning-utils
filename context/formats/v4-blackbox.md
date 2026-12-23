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

## Added fields

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `race.reverse` | `race_reverse` | Direction of the race: reverse or forward. | The game sends it as a race flag and direction is part of the route identity. | Route naming, delta route key and matching laps on normal/reverse variants. | `src/analyzer/routes.ts` `gameName` reads `race_reverse` to append " (reverse)"; `src/analyzer/feed-columns.ts` maps `race.reverse` to it. Removing it changes that name. |
| `race.laps` | `race_laps` | Race lap count set by the event. | The game sends the event's lap count with the current race facts. | Race sheets, race story and lap/validity boundaries. | No analyzer consumer reads `race_laps`; `src/blackbox/recorder/RecorderFields.ts` writes it via `EXTRA_FIELDS_V4_TEMPORARY` and `src/analyzer/feed-columns.ts` only lists it in `NUMERIC_COLUMNS`. |
| `race.length` | `race_length_m` | Lap or sprint length in metres. | The game sends the route length; the analyzer and delta times need the route scale. | Route/sector alignment, race sheets and distance comparisons. | No consumer reads `race_length_m`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY`/`recorderColumn`, and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.position` | `race_position` | Current race position of the player. | The game sends the player's place in the race. | Race sheets, results and race story. | No consumer reads `race_position`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.routeKey` | `race_route_key` | Canonical route identity `<map>:<track>:<f or r>`, empty outside a race. | Localized track names are not safe route identifiers; the game sends a canonical key. | Matching laps and sectors across languages and reverse variants in delta times and analyzer. | No consumer reads `race_route_key`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.standingStart` | `race_standing_start` | Whether the run started from a standstill. | The game marks standing-start runs; lap facts depend on it. | Delta times clean-lap facts, lap validity and race sheets. | No consumer reads `race_standing_start`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.lapValid` | `race_lap_valid` | Whether the game considers the lap valid. | The game provides its own validity fact. | Filtering clean laps, delta times, best laps and race sheets. | No consumer reads `race_lap_valid`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.aborted` | `race_aborted` | Whether the lap was aborted. | The game flags aborted laps separately from invalid ones. | Lap facts in delta times, analyzer and race sheets. | No consumer reads `race_aborted`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.gapAheadMs` | `race_gap_ahead_ms` | Gap to the car ahead in milliseconds. | The game sends the gap to the car ahead in ms. | Race sheets, results and gap context. | No consumer reads `race_gap_ahead_ms`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
| `race.gapBehindMs` | `race_gap_behind_ms` | Gap to the car behind in milliseconds. | The game sends the gap to the car behind in ms. | Race sheets, results and gap context. | No consumer reads `race_gap_behind_ms`; `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4_TEMPORARY` and `compat` pipelines preserve it; dropping it only removes this recorded column. |
