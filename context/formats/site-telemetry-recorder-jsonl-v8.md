# site-telemetry-recorder-jsonl-v8

- Format: `site-telemetry-recorder-jsonl`
- Version: 8
- Status: stable

Built-in site Telemetry recorder JSONL v8 (trace `rig-telemetry`): adds v8 Telemetry recorder export fields (race position/time, best lap, drift, engine load, brake temps, hydraulics, turbo state, drive split, burnout, manual, car key, area, finish reason, units, dents, wheel grip).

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
| `race_position` | `race_position` | External `race_position` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | `src/analyzer/features/race-sheets.ts` `lastValue('race_position')` and `src/analyzer/features/race-story.ts` `buildStory` read `race_position`. |
| `race_time_s` | `race_time_s` | External `race_time_s` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | `src/analyzer/analysis/setup-evidence.ts` reads `race_time_s`, `src/analyzer/features/race-sheets.ts` uses it for `raceMs`, and `src/analyzer/features/race-story.ts` `buildStory` destructures it. |
| `best_lap_s` | `best_lap_s` | External `best_lap_s` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `best_lap_s`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `drift_pending` | `drift_pending` | External `drift_pending` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `drift_pending`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `drift_mult` | `drift_mult` | External `drift_mult` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `drift_mult`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `engine_load` | `engine_load` | External `engine_load` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | Only `src/analyzer/feed-columns.ts` lists `engine_load` in `NUMERIC_COLUMNS`; no other analyzer code reads it; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `manual` | `manual` | External `manual` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | Only `src/analyzer/feed-columns.ts` lists `manual` in `NUMERIC_COLUMNS`; no analyzer code reads the telemetry `manual` column; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `car_key` | `car_key` | External `car_key` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads the `car_key` column; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `src/blackbox/recorder/RecorderFields.ts` writes it from feed `carKey`. |
| `area` | `area` | External `area` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads the telemetry `area` column; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `brake_temp_fl` | `brake_temp_fl` | External `brake_temp_fl` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_fl` after brake views moved to reported brake torque; `TELEMETRY_RECORDER_JSONL_V8_ADDITIONS` maps it and `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `brake_temp_fr` | `brake_temp_fr` | External `brake_temp_fr` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_fr` after brake views moved to reported brake torque; `TELEMETRY_RECORDER_JSONL_V8_ADDITIONS` maps it and `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `brake_temp_rl` | `brake_temp_rl` | External `brake_temp_rl` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_rl` after brake views moved to reported brake torque; `TELEMETRY_RECORDER_JSONL_V8_ADDITIONS` maps it and `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `brake_temp_rr` | `brake_temp_rr` | External `brake_temp_rr` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `brake_temp_rr` after brake views moved to reported brake torque; `TELEMETRY_RECORDER_JSONL_V8_ADDITIONS` maps it and `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `hydraulics_state` | `hydraulics_state` | External `hydraulics_state` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `hydraulics_state`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `hydraulics_mode` | `hydraulics_mode` | External `hydraulics_mode` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `hydraulics_mode`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `turbo_state` | `turbo_state` | External `turbo_state` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `turbo_state`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `drive_split` | `drive_split` | External `drive_split` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `drive_split`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `burnout` | `burnout` | External `burnout` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `burnout`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `finish_reason` | `finish_reason` | External `finish_reason` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer or delta consumer reads `finish_reason`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `units` | `units` | External `units` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No telemetry consumer reads `units`; analyzer `units` is the display setting `S.units` in `src/analyzer/app/library.ts`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys. |
| `dents` | `dents` | External `dents` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | No analyzer consumer reads `dents`/`damage_dents`; `JsonlTelemetryPipeline` preserves `TELEMETRY_RECORDER_JSONL_V8` keys and `telemetryRecorderJsonlV8Format` locks the field. |
| `wheel_grip` | `wheel_grip` | External `wheel_grip` field in Telemetry recorder JSONL v8 | Telemetry recorder export version v8 introduced it | Read and preserve the site v8 recording value | `src/analyzer/parse.ts` reads the canonical Telemetry recorder JSONL key through `JSONL_FIELDS`; `src/analyzer/screens/wheels.ts` builds `GRIP` from `wheel_grip_0`..`3` and checks `lap.c.wheel_grip_0`. |
