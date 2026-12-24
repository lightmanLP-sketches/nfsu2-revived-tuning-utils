# Compat pipeline consolidation

Date: 2026-12-24

## What changed

- `FormatAdapter` is now a thin compatibility facade over canonical versioned pipelines (CSV/JSONL pairs), not a second generic parser/writer. The old `.read/.write/.detect/.mapName/.map*` surface stays.
- Telemetry format files are descriptor data built through `FormatFactory`; repetitive v7-v11/v1-v3 format and pipeline classes became descriptor constants / `new CsvTelemetryPipeline(format)` exports.
- `compat-in.toColumns` delegates to the pipeline registry + site CSV writer, adding only the two derived columns (`dt_s`, `distance_m`) that analyzer fallback/export expects.
- `TelemetryPipelineRegistry` and `RaceSheetPipelineRegistry` share the generic `PipelineRegistry` detection/index base.
- Recorder feed column tables are derived from compat source tables via `RecorderFeedSource`; v4 temporary feed columns come from `BLACKBOX_EXTRAS_V4_TEMPORARY`. The resulting `V3_COLUMN` and `V4_COLUMN_TEMPORARY` tables are byte-for-byte equivalent to the previous mappings.

## Verification

`npm test` 293 pass, `npm run typecheck` clean, `npm run build` clean. Format manifests/locked fields untouched.
