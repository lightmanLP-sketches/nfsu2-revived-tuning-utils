# Analyzer deduplication (sector, slider/part catalog, Dyno presentation)

Date: 2026-12-24. Scope: todo #15, from the whole-PR architecture report
([subagent-reports/07-2026-12-24-pr-diff-arch.md](0025-subagent-reports/README.md)).

## Changes

- Shared game-sector observation in `src/common/telemetry/SectorObservation.ts`:
  sector bounds/default count, finite field parsing, `readSectorObservation()` for
  the live/recorder message shape, and `formatClockTime()` rounding before the
  minute split. Live `SectorSplits` uses it; analyzer `game-sectors.ts` uses its
  `SectorObservation` type/default count; `analyzer/format.ts` `fmtT` shares the
  clock formatter. This also fixes `splitTime(59999)` -> `1:00.00` (regression
  assertion in `sector-splits.test.ts`).
- One slider/part catalog in `src/analyzer/analysis/tuning-catalog.ts`:
  `SLIDER_DEFINITIONS` owns slider names, parts, advice wording and typed-setup
  rows; `PART_NAMES`, `NOTCHES`, `SAME_RATIO`, `MAX_TIER` live there. `tune-sliders`,
  `tuning`, `setup-advice` and `dyno-card` read the catalog instead of keeping
  duplicate maps/row lists.
- Dyno card presentation/export moved to `src/analyzer/features/dyno-presentation.ts`
  (`DynoPresentation`: speed/speedText, HTML, text title/body, canvas options and
  file name). `DynoCards` keeps orchestration (choosing run/comparison/card, drawn
  map, redraw, offered recording).

## Verification

`npm run typecheck`, `npm test` (297/297), `npm run build` pass.
