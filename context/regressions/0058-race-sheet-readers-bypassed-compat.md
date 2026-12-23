# REG-0058 — Race sheet readers bypassed the compat layer

- **Status:** fixed
- **Area:** analyzer / external formats
- **Source:** src/analyzer/features/race-sheets.ts
- **Guard:** `src/meta/tests/format-versions.test.ts` — race sheet JSON/CSV manifests; `src/meta/tests/analyzer-race-sheets.test.ts` — "race sheet readers are versioned compat pipelines"

## What regressed

A ported race sheet feature parsed the site's signed JSON and CSV result sheets directly inside the analyzer:
its own JSON detection, its own CSV parser, and its own field cleaning. This bypassed the compat
container -> format -> pipeline boundary and left an external format unversioned, so fields or a newer
sheet revision could be slipped in without a locked manifest or a version check.

## Rule and fix

- External readings go through `src/common/telemetry/compat`: container parses bytes/text, format-version
  descriptors define locked fields and version detection, pipelines close one container + format pair.
- Race sheets have their own versioned formats: `site-race-sheet-json` v1 and `site-race-sheet-csv` v1,
  with locked manifests `context/formats/site-race-sheet-json-v1.md` and
  `context/formats/site-race-sheet-csv-v1.md`.
- JSON sheets with another `schemaVersion` or CSV files with a different header are not read as v1.
- The analyzer keeps only pairing/story logic (`features/race-sheets.ts`); file reading goes through the
  compat race sheet pipeline registry (`RaceSheetPipelineRegistry`).
