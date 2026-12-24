# site-lap-recorder-csv-v1

- Format: `site-lap-recorder-csv`
- Version: 1
- Status: stable

Built-in site Lap recorder CSV v1 (`laps-<track>.csv`, 14 columns). Separate widget from the site's built-in Telemetry recorder.

Fields are locked to this version: the test `src/meta/tests/format-versions.test.ts` fails if the code field set differs from the lists below. Adding or removing a field requires a new version file with an entry for every added field: why it is added, what it is for, and why we cannot do without it.

## Locked CSV fields

```text
time_s
frame
track
lap
speed_kmh
rpm
gear
throttle
brake
steer
pos_x
pos_y
pos_z
slip_deg
```

## Added fields

