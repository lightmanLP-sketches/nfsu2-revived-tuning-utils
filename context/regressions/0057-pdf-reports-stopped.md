# REG-0057 — The summary and full PDF reports could not be made

- **Status:** fixed
- **Area:** analyzer / PDF, corner picture
- **Source:** src/analyzer/pdf/canvas.ts, src/analyzer/report/emit.ts
- **Guard:** `src/meta/tests/analyzer-reports.test.ts`

## What regressed

The PDF surface lost `translate`, `rotate`, `scale`, `closePath` and `roundRect` when the analyzer
became modules. The reports draw cars and hits with them, so both stopped with "That did not
work: translate is not a function", in 4.3.0 as well. The corner PDF does not use them and worked.

Found with it: **Save picture** on Corners always saved T1, because the picked corner came as a
getter that was read as a number.

These exports (with REG-0054 to REG-0056) broke without anyone noticing because no test makes the
files. Before a release, press every export button once and open what it saves.
