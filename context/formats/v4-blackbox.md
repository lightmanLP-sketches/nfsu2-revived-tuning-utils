# v4-blackbox

- Format: `v4-blackbox`
- Version: 4
- Status: stable
- Code: `RECORDER_FORMAT` and `EXTRA_FIELDS_V4` in `src/blackbox/recorder/RecorderFields.ts`
- Change list: `context/formats/CHANGES.md`

Locked stable version. v4 was approved from the temporary development version; its field set
is now fixed and the test `src/meta/tests/format-versions.test.ts` fails if the code differs
from the locked lists below. Adding, removing or renaming a field in v4 requires the next
version.

Fields inherit the v3-blackbox naming style. Every field added in v4 has the rows below:
its meaning, why it was added, what it is for, and why we cannot do without it.

## Locked CSV fields

```text
time_s
dt_s
frame
car_model
car_key
speed_mps
speed_kmh
rpm
rpm_redline
gear
throttle
brake
handbrake
clutch
steer
steer_deg
boost
nitrous
slip_deg
pos_x
pos_y
pos_z
vel_x
vel_y
vel_z
accel_x
accel_y
accel_z
yaw
pitch
roll
distance_m
lap
lap_time_s
progress
drift_score
race_kind
race_name
race_laps
race_reverse
recorded_at
best_lap
track
map
district
area
state_finished
race_lap_time
race_time_s
best_lap_s
race_position
race_standing_start
race_lap_valid
race_aborted
race_route_key
race_length_m
race_big_race
race_gap_ahead_ms
race_gap_behind_ms
laps_completed
race_finishes
drive_split
burnout
turbo_state
drift_pending
drift_mult
brake_temp_fl
brake_temp_fr
brake_temp_rl
brake_temp_rr
wheel_slip_fl
wheel_slip_fr
wheel_slip_rl
wheel_slip_rr
wheel_ground_0
wheel_ground_1
wheel_ground_2
wheel_ground_3
wheel_grip_0
wheel_grip_1
wheel_grip_2
wheel_grip_3
hydraulics_state
hydraulics_mode
vel_local_x
vel_local_y
vel_local_z
events_impact_dir_z
car_present
lights
signals_left
signals_right
signals_hazards
signals_gps
signals_lit
body_hood
body_trunk
body_door_left
body_door_right
horn
neon_on
neon_color_r
neon_color_g
neon_color_b
damage_on
damage_dents
drift_on
drift_handling
cruise_on
cruise_target
wheel_spin_0
wheel_spin_1
wheel_spin_2
wheel_spin_3
wheel_hot_brakes
wheel_brake_glow_0
wheel_brake_glow_1
wheel_brake_glow_2
wheel_brake_glow_3
wheel_brake_torque_0
wheel_brake_torque_1
wheel_brake_torque_2
wheel_brake_torque_3
car
signals.left
signals.right
signals.hazards
signals.gps
signals.lit
body.hood
body.trunk
body.doorLeft
body.doorRight
neon.on
neon.color.0
neon.color.1
neon.color.2
damage.on
damage.dents
drift.on
drift.handling
cruise.on
cruise.target
wheels.spin.0
wheels.spin.1
wheels.spin.2
wheels.spin.3
wheels.hotBrakes
wheels.brakeGlow.0
wheels.brakeGlow.1
wheels.brakeGlow.2
wheels.brakeGlow.3
wheels.brakeTorque.0
wheels.brakeTorque.1
wheels.brakeTorque.2
wheels.brakeTorque.3
state.finished
race.lapTime
race.raceTime
events.impactDir.2
hydraulics.state
hydraulics.mode
wheels.grip.0
wheels.grip.1
wheels.grip.2
wheels.grip.3
wheels.brakeTemp.0
wheels.brakeTemp.1
wheels.brakeTemp.2
wheels.brakeTemp.3
race.reverse
race.laps
race.position
race.routeKey
race.standingStart
race.lapValid
race.aborted
race.gapAheadMs
race.gapBehindMs
sector.crossings
sector.lap
sector.n
sector.count
sector.ms
sector.pb
sector.valid
sector_crossings
sector_lap
sector_n
sector_count
sector_ms
sector_pb
sector_valid
```

## Locked JSONL fields

```text
time
time_s
dt
dt_s
frame
speed
speed_mps
speed_kmh
speed_fwd
rpm
rpm_redline
gear
throttle
brake
handbrake
clutch
steer
steer_deg
steer_angle
boost
nitrous
nitrous_on
turbo
slip_deg
slip_angle
pos
pos_x
pos_y
pos_z
vel
accel
yaw
pitch
roll
airborne
distance
distance_m
lap
lap_time
lap_time_s
race_progress
progress
drift_score
race_kind
car_model
race_name
race_reverse
track
map
district
input_device
wheel_slip_long
wheel_slip_lat
wheel_susp
wheel_surface
wheel_ground
wheel_slip_fl
wheel_slip_fr
wheel_slip_rl
wheel_slip_rr
ang_vel
brake_temp
shifts_up
events_shifts_up
shifts_down
events_shifts_down
impacts
events_impacts
impact_dv
events_impact_dv
impact_speed
events_impact_speed
impact_with
events_impact_with
landings
events_landings
landing_speed
events_landing_speed
landing_air
events_landing_air
nitrous_starts
events_nitrous_starts
resets
events_resets
repairs
events_repairs
laps_completed
race_finishes
race_position
race_time_s
best_lap_s
drift_pending
drift_mult
engine_load
manual
car_key
area
brake_temp_fl
brake_temp_fr
brake_temp_rl
brake_temp_rr
hydraulics_state
hydraulics_mode
turbo_state
drive_split
burnout
finish_reason
units
dents
wheel_grip
race_standing_start
race_lap_valid
race_aborted
race_route_key
race_laps
race_racers
race_length_m
last_lap_s
race_big_race
race_gap_ahead_ms
race_gap_behind_ms
input_analog
input_analog_throttle
input_analog_brake
input_analog_steer
sector_crossings
sector_lap
sector_n
sector_count
sector_ms
sector_pb
sector_valid
recorded_at
best_lap
```

## Added fields

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `race.reverse` | `race_reverse` | Direction of the race: reverse or forward. | The game sends it as a race flag and direction is part of the route identity. | Route naming, delta route key and matching laps on normal/reverse variants. | `src/analyzer/routes.ts` `gameName` reads recorded `race_reverse`; live feed `race.reverse` is used by `src/delta/DeltaTracker.ts` `raceKey` and `src/blackbox/recorder/PlaceFormatter.ts`. |
| `race.laps` | `race_laps` | Race lap count set by the event. | The game sends the event's lap count with the current race facts. | Race sheets, race story and lap/validity boundaries. | `src/analyzer/features/race-sheets.ts` calls `highest('race_laps')`; live `race.laps` is also read by `src/delta/DeltaTracker.ts` to detect multi-lap races. |
| `race.position` | `race_position` | Current race position of the player. | The game sends the player's place in the race. | Race sheets, results and race story. | `src/analyzer/features/race-sheets.ts` reads `race_position` via `lastValue`, and `src/analyzer/features/race-story.ts` `buildStory` destructures it into places. |
| `race.routeKey` | `race_route_key` | Canonical route identity `<map>:<track>:<f or r>`, empty outside a race. | Localized track names are not safe route identifiers; the game sends a canonical key. | Matching laps and sectors across languages and reverse variants in delta times and analyzer. | `src/delta/DeltaTracker.ts` `routeKey` reads live `race.routeKey`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4` maps the recorded feed name to `race_route_key`, and `fillOlderTakes` fills gaps in older takes. |
| `race.standingStart` | `race_standing_start` | Whether the run started from a standstill. | The game marks standing-start runs; lap facts depend on it. | Delta times clean-lap facts, lap validity and race sheets. | `src/delta/DeltaTracker.ts` `startsRolling` reads live `race.standingStart`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4` maps the recorded feed name to `race_standing_start`, and `fillOlderTakes` fills gaps in older takes. |
| `race.lapValid` | `race_lap_valid` | Whether the game considers the lap valid. | The game provides its own validity fact. | Filtering clean laps, delta times, best laps and race sheets. | No display or delta consumer reads `race_lap_valid`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4` maps it, `fillOlderTakes` fills gaps in older takes, and `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4`. |
| `race.aborted` | `race_aborted` | Whether the lap was aborted. | The game flags aborted laps separately from invalid ones. | Lap facts in delta times, analyzer and race sheets. | No display or delta consumer reads `race_aborted`; `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts` `BLACKBOX_EXTRAS_V4` maps it, `fillOlderTakes` fills gaps in older takes, and `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4`. |
| `race.gapAheadMs` | `race_gap_ahead_ms` | Gap to the car ahead in milliseconds. | The game sends the gap to the car ahead in ms. | Race sheets, results and gap context. | `src/analyzer/features/race-story.ts` `buildStory` destructures `race_gap_ahead_ms` into `ahead` and uses it for `hasRivals` and story points. |
| `race.gapBehindMs` | `race_gap_behind_ms` | Gap to the car behind in milliseconds. | The game sends the gap to the car behind in ms. | Race sheets, results and gap context. | `src/analyzer/features/race-story.ts` `buildStory` destructures `race_gap_behind_ms` into `behind` and uses it for `hasRivals` and story points. |
| `sector.crossings` | `sector_crossings` | Counter of sector crossings latched by the recorder; rises at each new crossing. | The game sends sector crossing messages with the standings feed and the recorder latches them per row. | Marks the row where a new sector line was crossed in latched takes. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_crossings` to detect latched crossing changes. |
| `sector.lap` | `sector_lap` | Lap number of the latest sector crossing. | The game includes the lap number in each sector crossing message. | Attributes each sector crossing to its lap in the analyzer. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_lap` when building a sector crossing. |
| `sector.n` | `sector_n` | Index of the sector line crossed, starting at 1. | The game numbers the sector line in each sector crossing message. | Identifies which sector line was crossed for sector analysis and delta timing. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_n` as the crossing's sector index. |
| `sector.count` | `sector_count` | Number of sector lines on the current track. | The game reports the sector count with each crossing. | Tells the analyzer how many sectors a lap is divided into. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_count` for each crossing. |
| `sector.ms` | `sector_ms` | Time of the crossed sector in milliseconds. | The game reports the sector time in its crossing message. | Shows and compares sector times in the analyzer. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_ms` as the crossing time. |
| `sector.pb` | `sector_pb` | Whether the sector time is the session's personal best. | The game marks a personal-best sector in its crossing message. | Highlights best sectors in analyzer sector views. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_pb` as `isSessionBest`. |
| `sector.valid` | `sector_valid` | Whether the sector crossing is valid. | The game marks validity in its sector crossing message. | Separates clean sector times from invalid ones in the analyzer. | `src/analyzer/analysis/game-sectors.ts` `crossingsOf` reads `sector_valid` as `isClean`. |

## Car-info columns (v4)

The optional car-info snapshot block uses the same site snake_case naming as the rest of
the format: `info_<snake_case>`, with nested keys and array indexes joined by `_` (for
example `info_power`, `info_gear_ratios_0`, `info_dyno_setup`,
`info_dyno_sliders_front_springs`, `info_upgrades_engine`, `info_route_track`,
`info_driver`). `recorded_at` and `best_lap` remain unprefixed take metadata. Older
recordings that wrote dotted `info.*` names are still read through the compat layer and
normalized to these canonical names; new recordings must not write dots.

## Added car-info fields (v4)

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `upgrades` | `info_upgrades_*` | Parts fitted: tier per part and unique-part list from the game's car-info message. | The game sends the car's fitted parts with car-info. | Tells tunes apart and feeds the Dyno card and setup advice. | `src/analyzer/car-info.ts` `upgradesAtRow` reads `info_upgrades_*`; `src/analyzer/analysis/tuning.ts` `partsFact` and `src/analyzer/features/dyno-card.ts` use `upgrades` to show parts and tune differences. |

## Compressed container (v4)

Compressed `v4-blackbox` ZIP stores `meta.json` and `telemetry.parquet`; when the take
has the game's track outline (`info_route_*`), that outline is written to a separate
`track.json` with the string fields `track`, `closed`, `points` and `sectors`, and is not
duplicated in `meta.meta_columns`. Opening older v4 ZIPs with route columns in
`meta.json` still works; stable compressed v3 keeps its locked `meta.json` +
`telemetry.parquet` layout and does not write `track.json`.

## Added route facts (v4)

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `route` | `info_route_*` | The game's track outline: track id, closed flag, rounded points and sector shares as one-off facts. | The game sends a route message with the track outline beside the car feed. | Draws the game's own road and sector lines in the analyzer. | `src/blackbox/recorder/Recorder.ts` `handleRoute`/`outlineFacts` records `info_route_*`; `src/analyzer/track-outline.ts` `takeTrackOutline` reads it into the `Run` `outline` field for analyzer maps and corners. |
