# site-race-sheet-json-v1

- Format: `site-race-sheet-json`
- Version: 1
- Status: stable

Site signed race sheet JSON v1 (after an online race; Friends & crews link). Result rows only, no telemetry.

Fields are locked to this version: the test `src/meta/tests/format-versions.test.ts` fails if the code field set differs from the list below. Adding or removing a field requires a new version file with an entry for every added field: why it is added, what it is for, and why we cannot do without it.

## Locked JSON fields

```text
schemaVersion
sheetId
game
source
rev
timestampUtc
track
mode
laps
reverse
ranked
evenCars
heat
heats
results
sig
results.place
results.name
results.car
results.totalMs
results.bestLapMs
results.gapMs
results.points
results.status
sig.alg
sig.keyId
sig.value
```

## Added fields
