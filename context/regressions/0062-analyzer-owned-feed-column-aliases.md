# REG-0062 — Analyzer owned feed-column aliases outside versioned compat

- **Status:** fixed
- **Area:** analyzer / recording column compatibility
- **Source:** `src/analyzer/feed-columns.ts`, `src/analyzer/parse.ts`, `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts`
- **Guard:** `src/meta/tests/analyzer-feed-columns.test.ts` (v4 compat owns every temporary Blackbox feed spelling; analyzer reads raw feed CSV as canonical columns; analyzer has no private alias table)

## What regressed

The PR added a second feed-name mapping inside the analyzer (`feed-columns.ts`
`EXTRA_SOURCE`) for `wheels.brakeGlow.*` and other feed spellings. The analyzer
already consumes versioned compat names from `src/common/telemetry/compat/`;
duplicating mappings in the analyzer bypassed the latest Blackbox version's
source table and let old/new raw names drift apart from the recorder schema.

## Rule and fix

- Compat adapters own every external recording/feed spelling; the analyzer
  reads canonical snake_case columns only and never builds its own alias table.
- Temporary v4 Blackbox compat source table now carries the v4 race feed
  aliases (`race.position`, `race.routeKey`, `race.standingStart`,
  `race.lapValid`, `race.aborted`, `race.gapAheadMs`, `race.gapBehindMs`,
  `race.reverse`, `race.laps`) beside the sector aliases, matching the latest
  recorder version `V4_COLUMN_TEMPORARY`.
- The analyzer keeps only dynamic `info.*` columns and its transform steps
  (`blankNumericToNull`, `fillOlderTakes`, calibration/input detection).
