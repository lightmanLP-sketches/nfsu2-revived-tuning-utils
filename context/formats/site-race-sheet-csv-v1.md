# site-race-sheet-csv-v1

- Format: `site-race-sheet-csv`
- Version: 1
- Status: stable

Site signed race sheet CSV v1 (`/api/results/<sheetId>.csv`, 19 columns, RFC-4180). Result rows only, no telemetry; signatures are carried as `sigKeyId`/`sig` text.

Fields are locked to this version: the test `src/meta/tests/format-versions.test.ts` fails if the code field set differs from the list below. Adding or removing a field requires a new version file with an entry for every added field: why it is added, what it is for, and why we cannot do without it.

## Locked CSV fields

```text
sheetId
timestampUtc
game
source
rev
track
mode
laps
evenCars
place
name
car
totalMs
bestLapMs
gapMs
points
status
sigKeyId
sig
```

## Added fields
