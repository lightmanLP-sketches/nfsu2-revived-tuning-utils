# REG-0002 — Unapproved PR1 fields were written to the CSV

- **Status:** fixed
- **Area:** recorder / CSV schema
- **Source:** context/history/0005-0005-blackbox-pr1-review-2.md
- **Guard:** test/recorder-race-data.test.ts — "only the approved table fields are added, and every row carries them"

## What regressed

PR1 wrote fields the field-coverage table did not approve: `map`, `district`, `units`, `input.*`, `state.*`, extra `race.*` children and `info.*` car facts. Most had no reader in the repo; `district`/`race.reverse` were only read from the live message by `notePlace()`.

Only the approved fields are written now: `race.driftScore`, `race.kind`, `race.lap`, `race.lastLap`, `race.name`, `race.progress`, `track`, `hydraulics.state` and `hydraulics.mode`, alongside the fields already recorded. The unapproved columns and the `car-info` column handler were removed. File naming still uses the live feed message.
