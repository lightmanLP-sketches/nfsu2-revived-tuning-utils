# Blackbox PR1 review 2 — approved fields only, no on-change compression

Date: 2026-12-15
Branch: `experimental/blackbox-3.3.0-recorder`
Base: `b7768a0` (review 1)
Scope: `src/blackbox/core/recorder.ts`, `src/blackbox/README.md`,
`test/recorder-race-data.test.ts`, `context/history/field-coverage.csv`

## Review status

This is review 2, not an approval of PR1. The extra fields PR1 proposed have
**not** been approved. Only the fields already marked in
`context/history/field-coverage.csv` are supposed to be written by Blackbox.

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


### What PR1's unapproved fields were used for

No reason was found to write these fields into the CSV. Most had no reader in
the repo at all; the two used for file names are read from the live feed message
by `notePlace()`, so recording them as columns was unnecessary.

| Field(s) | Used in PR1 code? | Use / reason |
|---|---|---|
| `district` | Only for the file name | `notePlace()` reads the live `message.district` to suggest `<district> free roam`; no need to write it as a column |
| `race.reverse` | Only for the file name | `notePlace()` reads the live `message.race.reverse` to add `reverse` to a race name; no need to write it as a column |
| `map`, `units`, `input.device`, `input.family` | No | Recorded only; no consumer in the repo |
| `state.race`, `state.countdown`, `state.finished`, `state.paused`, `state.driving`, `state.replay` | No | Recorded only; no consumer in the repo. (`state.driving` is read by the existing auto-start check from the live message, not from the new column.) |
| `race.laps`, `race.position`, `race.racers`, `race.lapTime`, `race.bestLap`, `race.raceTime`, `race.length`, `race.driftPending`, `race.driftMultiplier` | No | Recorded only; no consumer in the repo. `race.laps` has an older canonical mapping to `race_laps`, but nothing reads it. |
| `info.*` car facts from `car-info`: `info.recordedAt`, name, drivetrain, rearShare, mass, rating, topSpeed, power, torque curve, gears, gearRatios, reverseRatio, finalDrive, nitrousMax, boostMax, Dyno slot, stance | Only recorded | `handleCarInfo()`/ `addCarFacts()` exist only to write these columns; the repo analyzer does not read them. |

## Written-on-change rejected

CSV is not a compressed format. PR1's `ON_CHANGE`, `onlyChanges()` and `~`
empty sentinel are removed. Every column is written on every row at full
precision; unchanged values are repeated, never blanked.

## Table update

In `context/history/field-coverage.csv` the two hydraulics rows now show
`blackbox = present` and `analyzer = not used` instead of the old
`not recorded, add`.

## Verification

- `npm test`: 31 passing (the PR1 on-change and car-facts tests were replaced by
  tests that assert the approved columns are present, unapproved columns are
  absent, every row carries the values, and the existing comma/file-name/
  analyzer-compatibility checks still pass).
- `npm run build:check`: clean after rebuilding `build/nfsu2-blackbox.user.js`.
