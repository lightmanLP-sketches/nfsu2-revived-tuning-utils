# site-telemetry-recorder-csv-v1

- Format: `site-telemetry-recorder-csv`
- Version: 1
- Status: stable

Built-in site Telemetry recorder CSV v1 (session export): default 36-column export plus opt-in Full CSV columns. Owned by the site; mirrored here for reading and conversion.

Fields are locked to this version: the test `src/meta/tests/format-versions.test.ts` fails if the code field set differs from the lists below. Adding or removing a field requires a new version file with an entry for every added field: why it is added, what it is for, and why we cannot do without it.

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
```

## Added fields

