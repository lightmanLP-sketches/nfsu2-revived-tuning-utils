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
| `race.reverse` | `race_reverse` | Direction of the race: reverse or forward. | The game sends it as a race flag and direction is part of the route identity. | Route naming, delta route key and matching laps on normal/reverse variants. | Normal and reverse laps of the same track become indistinguishable; route keys and delta comparisons are wrong. |
| `race.laps` | `race_laps` | Race lap count set by the event. | The game sends the event's lap count with the current race facts. | Race sheets, race story and lap/validity boundaries. | A sprint and a multi-lap race cannot be told apart; lap/race bounds are wrong. |
| `race.length` | `race_length_m` | Lap or sprint length in metres. | The game sends the route length; the analyzer and delta times need the route scale. | Route/sector alignment, race sheets and distance comparisons. | Sprint length and lap baselines are missing; sector and distance facts cannot be checked. |
| `race.position` | `race_position` | Current race position of the player. | The game sends the player's place in the race. | Race sheets, results and race story. | The player's place and race results cannot be shown or reconstructed. |
| `race.routeKey` | `race_route_key` | Canonical route identity `<map>:<track>:<f or r>`, empty outside a race. | Localized track names are not safe route identifiers; the game sends a canonical key. | Matching laps and sectors across languages and reverse variants in delta times and analyzer. | Routes break when the game language changes or a reverse track is selected. |
| `race.standingStart` | `race_standing_start` | Whether the run started from a standstill. | The game marks standing-start runs; lap facts depend on it. | Delta times clean-lap facts, lap validity and race sheets. | Standing-start laps are scored like flying laps; delta facts and comparisons are wrong. |
| `race.lapValid` | `race_lap_valid` | Whether the game considers the lap valid. | The game provides its own validity fact. | Filtering clean laps, delta times, best laps and race sheets. | Invalid laps count as clean laps and can become false bests. |
| `race.aborted` | `race_aborted` | Whether the lap was aborted. | The game flags aborted laps separately from invalid ones. | Lap facts in delta times, analyzer and race sheets. | Aborted laps are treated as completed clean laps. |
| `race.gapAheadMs` | `race_gap_ahead_ms` | Gap to the car ahead in milliseconds. | The game sends the gap to the car ahead in ms. | Race sheets, results and gap context. | The gap to the car ahead is lost in race sheets and results. |
| `race.gapBehindMs` | `race_gap_behind_ms` | Gap to the car behind in milliseconds. | The game sends the gap to the car behind in ms. | Race sheets, results and gap context. | The gap to the car behind is lost and the race gap picture is incomplete. |
