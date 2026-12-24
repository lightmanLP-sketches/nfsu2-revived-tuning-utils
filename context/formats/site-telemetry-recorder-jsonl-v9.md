# site-telemetry-recorder-jsonl-v9

- Format: `site-telemetry-recorder-jsonl`
- Version: 9
- Status: stable

Built-in site Telemetry recorder JSONL v9 (trace `rig-telemetry`): adds v9 race fields (standing start, lap validity, aborted, route key, laps/racers/length, last lap, big race, gaps) and input analog fields.

Fields are locked to this version: the test `src/meta/tests/format-versions.test.ts` fails if the code field set differs from the lists below. Adding or removing a field requires a new version file with an entry for every added field: why it is added, what it is for, and why we cannot do without it.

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
```

## Added fields

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `race_standing_start` | `race_standing_start` | External `race_standing_start` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | `src/analyzer/parse.ts` reads the canonical Telemetry recorder JSONL key through `JSONL_FIELDS`; `fillOlderTakes` fills gaps in older takes; `src/delta/DeltaTracker.ts` `startsRolling` reads live `race.standingStart`. |
| `race_lap_valid` | `race_lap_valid` | External `race_lap_valid` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No display or delta consumer reads `race_lap_valid`; `src/analyzer/parse.ts` reads the canonical Telemetry recorder JSONL key through `JSONL_FIELDS`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys. |
| `race_aborted` | `race_aborted` | External `race_aborted` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No display or delta consumer reads `race_aborted`; `src/analyzer/parse.ts` reads the canonical Telemetry recorder JSONL key through `JSONL_FIELDS`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys. |
| `race_route_key` | `race_route_key` | External `race_route_key` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | `src/analyzer/parse.ts` reads the canonical Telemetry recorder JSONL key through `JSONL_FIELDS`; `fillOlderTakes` fills gaps in older takes; `src/delta/DeltaTracker.ts` `routeKey` reads live `race.routeKey`. |
| `race_laps` | `race_laps` | External `race_laps` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | `src/analyzer/features/race-sheets.ts` calls `highest('race_laps')`; `src/delta/DeltaTracker.ts` reads live `race.laps` to detect multi-lap races. |
| `race_racers` | `race_racers` | External `race_racers` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `race_racers`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
| `race_length_m` | `race_length_m` | External `race_length_m` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `race_length_m`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `src/blackbox/recorder/RecorderFields.ts` writes it through `EXTRA_FIELDS_V4`. |
| `last_lap_s` | `last_lap_s` | External `last_lap_s` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `last_lap_s`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
| `race_big_race` | `race_big_race` | External `race_big_race` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `race_big_race`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
| `race_gap_ahead_ms` | `race_gap_ahead_ms` | External `race_gap_ahead_ms` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | `src/analyzer/features/race-story.ts` `buildStory` destructures `race_gap_ahead_ms` into `ahead` and uses it for `hasRivals` and story points. |
| `race_gap_behind_ms` | `race_gap_behind_ms` | External `race_gap_behind_ms` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | `src/analyzer/features/race-story.ts` `buildStory` destructures `race_gap_behind_ms` into `behind` and uses it for `hasRivals` and story points. |
| `input_analog` | `input_analog` | External `input_analog` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `input_analog`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
| `input_analog_throttle` | `input_analog_throttle` | External `input_analog_throttle` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `input_analog_throttle`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
| `input_analog_brake` | `input_analog_brake` | External `input_analog_brake` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `input_analog_brake`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
| `input_analog_steer` | `input_analog_steer` | External `input_analog_steer` field in Telemetry recorder JSONL v9 | Telemetry recorder export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer or delta consumer reads `input_analog_steer`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V9` keys and `telemetryRecorderJsonlV9Format` locks the field. |
