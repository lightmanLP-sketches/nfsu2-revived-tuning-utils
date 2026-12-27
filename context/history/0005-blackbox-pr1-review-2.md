# Blackbox PR1 review 2 — approved fields only, no on-change compression

Date: 2026-12-15
Branch: `experimental/blackbox-3.3.0-recorder`
Base: `b7768a0` (review 1)
Scope: `src/blackbox/core/recorder.ts`, `src/blackbox/README.md`,
`test/recorder-race-data.test.ts`, `context/history/0009-0009-field-coverage.csv`

## Review status

This is review 2, not an approval of PR1. The extra fields PR1 proposed have
**not** been approved. Only the fields already marked in
`context/history/0009-0009-field-coverage.csv` are supposed to be written by Blackbox.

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

In `context/history/0009-0009-field-coverage.csv` the two hydraulics rows now show
`blackbox = present` and `analyzer = not used` instead of the old
`not recorded, add`.

## Verification

- `npm test`: 31 passing (the PR1 on-change and car-facts tests were replaced by
  tests that assert the approved columns are present, unapproved columns are
  absent, every row carries the values, and the existing comma/file-name/
  analyzer-compatibility checks still pass).
- `npm run build:check`: clean after rebuilding `build/nfsu2-blackbox.user.js`.

## Later decision — `units` field is unnecessary

`units` is not needed outside the analyzer, and the analyzer does not need it
either: the recorder will not record it. The PR 4.2 auto-unit idea
(`unitsPicked` and the `units` extra/sticky feed column) was never wired and
was removed. Speed display stays a user setting (`units`: `kmh` / `mph`).
This is a historical decision note: do not add `units` back to the recorder
or to the analyzer's feed columns.

## Later decision — `input.device` / `input.family` are unnecessary

The recorder will not record `input.device` or `input.family`. No consumer
needs them: `input.family` had none, and `input.device` was only a cosmetic
label in the Driving "Input detected" summary. Analog/on-off pedal and steering
detection is computed from the control channels (`inputKind` / `inputRanges`),
not from these columns. The PR 4.2 feature document only mentioned input device
in the recorder CSV appendix, never as an analyzer requirement. Removed from
the analyzer's extra/sticky columns and the Driving display.

## Future recorder fixes (for the blackbox merge)

Decisions from the analyzer-session field review (for the future blackbox
recorder merge; no recorder code is changed on `experimental/main`):

State:
- `state.paused` is **not recorded as a column**. Telemetry capture must pause
  while the game is paused (do not append paused-frame samples; resume after).
- `state.driving`, `state.replay` and `state.race` have no CSV consumer and are
  not recorded (live code reads them straight from the message where needed).
- `state.finished` is useful (finish time / start-finish detection) and **shall
  be recorded**.
- `state.countdown` has no demonstrated analyzer benefit; do not record it.
  The analyzer's countdown-start parsing (`r.green`/`r.i0`) is removed.

Race:
- **Keep for the blackbox merge:** `race.lapTime` and `race.raceTime`
  (player's current lap clock and seconds since race start; the analyzer's
  `start-finish` uses them as fallback game-finish times, with `race.lastLap`).
  The analyzer itself does not map them now; document for later.
- **Do not record:** `race.racers` (live overlay only), `race.bestLap` (no
  consumer; not `info.bestLap`), `race.driftPending`, `race.driftMultiplier`.
- `race.reverse`, `race.length`, `race.position` are not recorded in CSV:
  `reverse` is only useful live (suggested file name / display), `length` has
  no consumer, `position` is live-overlay only (reads the live feed). The
  analyzer keeps `race.reverse` mapping for route naming; `race.length` and
  `race.position` mappings are removed.
- `input.device`, `input.family` and `units` stay rejected (CH-023/024).
- Approved existing fields (`race.driftScore`, `race.kind`, `race.lap`,
  `race.lastLap`, `race.name`, `race.progress`, `track`, `map`, `district`)
  remain recorded.

Optional car-data block (separate from feed columns; analyzer side exists now,
recorder side is the blackbox merge plan):
- Car facts come from the game's `car-info` message and are optional: written
  only when the recorder has a matching car-info for the driven car; absent
  takes/old recorders/site exports have none.
- Write car facts as `info.*` columns on **one row per car/tune state**: the
  take's first row, then a single row whenever the car or any car fact (tune)
  changes; between changes `info.*` stays blank. A take can hold several
  tunes/cars. This is the single accepted one-row-per-change exception; all
  other CSV columns stay full on every row, and no `ON_CHANGE`/`onlyChanges()`/
  `~` compression is used anywhere (REG-0003). Take metadata is separate:
  `info.recordedAt` is the recorder's wall-clock start on the first row;
  `info.bestLap` is optional extra metadata. Neither is a game car fact.
- Keep car facts: `info.drivetrain`, `info.rearShare`, `info.mass`,
  `info.power`, `info.topSpeed`, `info.gears`, `info.gearRatios.*`,
  `info.reverseRatio`, `info.finalDrive.*`, `info.curve.rpm.*`, `info.curve.torque.*`,
  `info.nitrousMax`, `info.boostMax`. `topSpeed`/`gears` stay with car data.
- Keep the Dyno slot as a non-counted label: `info.dyno.setup`, `info.dyno.custom`
  (the game reports the active slot and custom flag, not the values inside it).
- Drop: `info.name` (use `carModel`), and cosmetics `info.rating`,
  `info.stance.*` (`stance` may only change looks).
- Analyzer canonical names follow the site's `suggested` snake_case style in
  `src/analyzer/car-info.ts` (`rear_share`, `gear_ratios`, `reverse_ratio`, `final_drive`,
  `curve_rpm`, `curve_torque`, `nitrous_max`, `boost_max`, `dyno_setup`,
  `dyno_custom`, `drivetrain`, `mass`, `power`, `top_speed`, `gears`);
  `recorded_at`/`best_lap` are
  separate take metadata. When the block is absent `run.info` is `null` and
  every consumer degrades explicitly.


### Blackbox merge task: recorder writes sparse car-info snapshots

- [ ] In the blackbox recorder (`pr/blackbox-4.2` / merge), store a complete car-info snapshot on the row where the take starts and on the single row where any car fact or the car changes; leave `info.*` blank on all other rows. The snapshot includes `info.dyno.setup` and `info.dyno.custom` (displayed label, not tune evidence); do not write `info.stance.*`, `info.rating` or `info.name`. `info.recordedAt` stays take-start metadata on the first row. Do not add on-change compression for any other column (REG-0003). Today's PR recorder writes car facts on the first row only; it must emit the same snapshot again at each car/tune change (including tune changes during one take).
- [x] Analyzer follow-up (this branch): row-scoped `info.*` snapshots implemented in `car-info.ts`/`parse.ts`; segments resolve active snapshot via `infoAt`; grouping/cards/gears/Claude use active tune. Keep first-snapshot fallback for old takes.
