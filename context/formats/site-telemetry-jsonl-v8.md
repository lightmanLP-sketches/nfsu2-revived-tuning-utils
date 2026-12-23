# site-telemetry-jsonl-v8

- Format: `site-telemetry-jsonl`
- Version: 8
- Status: stable

site rig-telemetry JSONL v8: adds v8 site export fields (race position/time, best lap, drift, engine load, brake temps, hydraulics, turbo state, drive split, burnout, manual, car key, area, finish reason, units, dents, wheel grip).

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
```

## Added fields

| Feed field | Column | Meaning | Why added | What it is for | Why we cannot do without it |
|---|---|---|---|---|---|
| `race_position` | `race_position` | External `race_position` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `race_position`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `race_time_s` | `race_time_s` | External `race_time_s` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `race_time_s`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `best_lap_s` | `best_lap_s` | External `best_lap_s` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `best_lap_s`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `drift_pending` | `drift_pending` | External `drift_pending` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `drift_pending`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `drift_mult` | `drift_mult` | External `drift_mult` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `drift_mult`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `engine_load` | `engine_load` | External `engine_load` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | `src/analyzer/feed-columns.ts` lists `engine_load` in `NUMERIC_COLUMNS`; `JsonlTelemetryPipeline` keeps `SITE_JSONL_V8` fields on read/write. No other consumer reads it. |
| `manual` | `manual` | External `manual` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | `src/analyzer/model.ts` and `src/analyzer/feed-columns.ts` use `manual`; `JsonlTelemetryPipeline` also keeps `SITE_JSONL_V8` fields on read/write. |
| `car_key` | `car_key` | External `car_key` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `car_key`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `area` | `area` | External `area` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `area`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `brake_temp_fl` | `brake_temp_fl` | External `brake_temp_fl` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_fl`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `brake_temp_fr` | `brake_temp_fr` | External `brake_temp_fr` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_fr`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `brake_temp_rl` | `brake_temp_rl` | External `brake_temp_rl` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_rl`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `brake_temp_rr` | `brake_temp_rr` | External `brake_temp_rr` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_rr`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `hydraulics_state` | `hydraulics_state` | External `hydraulics_state` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `hydraulics_state`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `hydraulics_mode` | `hydraulics_mode` | External `hydraulics_mode` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `hydraulics_mode`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `turbo_state` | `turbo_state` | External `turbo_state` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `turbo_state`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `drive_split` | `drive_split` | External `drive_split` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `drive_split`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `burnout` | `burnout` | External `burnout` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `burnout`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `finish_reason` | `finish_reason` | External `finish_reason` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `finish_reason`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `units` | `units` | External `units` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `units`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `dents` | `dents` | External `dents` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `dents`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
| `wheel_grip` | `wheel_grip` | External `wheel_grip` field in site JSONL v8 | Site export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `wheel_grip`; `JsonlTelemetryPipeline` reads/writes declared `SITE_JSONL_V8` keys, so removing it drops this key from v8 JSONL conversion. |
