# Blackbox PR1 review 2 — approved fields only, no on-change compression

Date: 2026-12-15
Branch: `experimental/blackbox-3.3.0-recorder`
Base: `b7768a0` (review 1)
Scope: `src/blackbox/core/recorder.ts`, `src/blackbox/README.md`,
`test/recorder-race-data.test.ts`, `sketches/field-coverage.csv`

## Review status

This is review 2, not an approval of PR1. The extra fields PR1 proposed have
**not** been approved. Only the fields already marked in
`sketches/field-coverage.csv` are supposed to be written by Blackbox.

Review 2 therefore removes the unapproved PR1 columns and finishes the
approved set from the table.

### Approved additions now recorded

Exactly the table's remaining `recommended = x` items:

- `race.driftScore`, `race.kind`, `race.lap`, `race.lastLap`, `race.name`,
  `race.progress`
- `track`
- `hydraulics.state`, `hydraulics.mode` — recorded from the site telemetry's
  `hydraulics` object, using the site names (`hydraulics.state`,
  `hydraulics.mode`)

All of these are written on every row, along with every car field Blackbox
already recorded (including the table's `recommended = /` items `clutch` and
`distance`).

### PR1 things not on the table and not approved

Removed from the recorder pending separate approval:

- `map`, `district`, `units`
- `input.device`, `input.family`
- `state.race`, `state.countdown`, `state.finished`, `state.paused`,
  `state.driving`, `state.replay`
- the other `race.*` children that came from the broad `race` whitelist:
  `race.reverse`, `race.laps`, `race.position`, `race.racers`, `race.lapTime`,
  `race.bestLap`, `race.raceTime`, `race.length`, `race.driftPending`,
  `race.driftMultiplier`
- `info.*` car facts from the `car-info` message: `info.recordedAt`, name,
  drivetrain, rearShare, mass, rating, topSpeed, power, torque curve, gears,
  gearRatios, reverseRatio, finalDrive, nitrousMax, boostMax, Dyno slot and
  stance. The `car-info` listener/handler is removed with them.

File naming stays: it is not a CSV column and only uses values already on the
wire (`race.name`, `race.reverse`, `district`, `carModel`).

## Written-on-change rejected

CSV is not a compressed format. PR1's `ON_CHANGE`, `onlyChanges()` and `~`
empty sentinel are removed. Every column is written on every row at full
precision; unchanged values are repeated, never blanked.

## Table update

In `sketches/field-coverage.csv` the two hydraulics rows now show
`blackbox = present` and `analyzer = not used` instead of the old
`not recorded, add`.

## Verification

- `npm test`: 31 passing (the PR1 on-change and car-facts tests were replaced by
  tests that assert the approved columns are present, unapproved columns are
  absent, every row carries the values, and the existing comma/file-name/
  analyzer-compatibility checks still pass).
- `npm run build:check`: clean after rebuilding `build/nfsu2-blackbox.user.js`.
