# site-telemetry-jsonl-v9

- Format: `site-telemetry-jsonl`
- Version: 9
- Status: stable

site rig-telemetry JSONL v9: adds v9 race fields (standing start, lap validity, aborted, route key, laps/racers/length, last lap, big race, gaps) and input analog fields.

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
| `race_standing_start` | `race_standing_start` | External `race_standing_start` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_standing_start`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_lap_valid` | `race_lap_valid` | External `race_lap_valid` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_lap_valid`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_aborted` | `race_aborted` | External `race_aborted` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_aborted`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_route_key` | `race_route_key` | External `race_route_key` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_route_key`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_laps` | `race_laps` | External `race_laps` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_laps`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_racers` | `race_racers` | External `race_racers` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_racers`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_length_m` | `race_length_m` | External `race_length_m` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_length_m`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `last_lap_s` | `last_lap_s` | External `last_lap_s` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `last_lap_s`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_big_race` | `race_big_race` | External `race_big_race` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_big_race`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_gap_ahead_ms` | `race_gap_ahead_ms` | External `race_gap_ahead_ms` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_gap_ahead_ms`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `race_gap_behind_ms` | `race_gap_behind_ms` | External `race_gap_behind_ms` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `race_gap_behind_ms`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `input_analog` | `input_analog` | External `input_analog` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `input_analog`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `input_analog_throttle` | `input_analog_throttle` | External `input_analog_throttle` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `input_analog_throttle`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `input_analog_brake` | `input_analog_brake` | External `input_analog_brake` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `input_analog_brake`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
| `input_analog_steer` | `input_analog_steer` | External `input_analog_steer` field in site JSONL v9 | Site export version v9 introduced it | Read and preserve the site v9 recording value | No analyzer consumer reads `input_analog_steer`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V9` keys, so removing it drops this key from v9 JSONL conversion. |
