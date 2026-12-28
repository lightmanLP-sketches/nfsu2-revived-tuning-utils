# REG-90020 — Telling a race sheet from a recording read the whole recording

- **Status:** fixed
- **Area:** analyzer / loading, responsiveness
- **Source:** `src/common/telemetry/compat/pipeline/site/race-sheet/csv/v1/SiteRaceSheetCsvV1Pipeline.ts`, `src/analyzer/parse.ts`, `src/analyzer/ui/loading.ts`
- **Guard:** `src/meta/tests/analyzer-responsive.test.ts`

## What regressed

Every CSV dropped on the analyzer is first asked whether it is a race sheet. The check only needs the column names
but parsed the complete file with the quote-aware reader, in one go, before the sliced reading began: 6.2 s without
a pause for a 55 MB recording on a slowed-down machine, more than the reading itself. All slicing after it (HIST-0043,
ISSUE-0018) could not help. The slices themselves were counted in rows (4,096), which is several frames of work.

## Fix

- the check reads the first line that is not blank
- the reader walks the lines instead of splitting the whole text first, makes room for all rows at once, and asks for a
  pause every 64 rows; whether it waits is decided by the clock (`CooperativeWork`: 11 ms of work per frame, 5 ms next
  to the game), not by a number of rows
- compressed recordings are read a few columns at a time and are not written to text and read back any more
- saving a recording, and reading all of them again after a change of the pedal settings, go in slices too
