# REG-0059 — Compat renamed site race sheet fields to analyzer names

- **Status:** fixed
- **Area:** analyzer / external formats
- **Source:** `src/common/telemetry/compat/format/site/race-sheet/schema/RaceSheetSchema.ts`
- **Guard:** `src/meta/tests/compat-canonical-names.test.ts` — source-level checks "compat race sheet canonical schema keeps the site field names" and "compat telemetry canonical columns stay site-like snake_case"

## What regressed

The race sheet compat schema introduced an extra rename inside the canonical layer:
`sheetId` became `id`, `timestampUtc` became `finishedAt`, `results` became `rows`, and
`sig.alg`/`sig.keyId` became `signature.algorithm`/`signature.keyId`. Names should only move
from external spellings to the site-like canonical spelling, never to old analyzer names,
because the analyzer consumes compat directly.

## Rule and fix

- Compat keeps the site's field names: telemetry columns stay snake_case CSV names; race
  sheets keep `sheetId`, `timestampUtc`, `results`, `sig.alg`, `sig.keyId`.
- The analyzer derives its own values (such as epoch `finishedAt`) from those fields instead
  of making compat rename them.
