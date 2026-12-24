# site-telemetry-recorder-jsonl-v7

- Format: `site-telemetry-recorder-jsonl`
- Version: 7
- Status: stable

Built-in site Telemetry recorder JSONL v7 (trace `rig-telemetry`): baseline session recording fields (flat snake_case values, array keys, event counters).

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
```

## Added fields

