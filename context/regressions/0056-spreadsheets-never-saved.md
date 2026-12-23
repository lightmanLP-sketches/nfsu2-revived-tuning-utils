# REG-0056 — No table could be saved as a spreadsheet

- **Status:** fixed
- **Area:** analyzer / export
- **Source:** src/analyzer/save/csv.ts
- **Guard:** `src/meta/tests/analyzer-spreadsheets.test.ts`

## What regressed

The tables for pictures come as `[title, table]`. The spreadsheet writer used the pair as the table,
so leaderboard, sections, lap times, grid and notebook failed with "Cannot read properties of
undefined", in 4.3.0 as well. Only the corners' CSV, which has a table of its own, worked.
