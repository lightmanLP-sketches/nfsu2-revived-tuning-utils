# REG-90003 — Converter could not open v4 takes and dropped v4 race facts on JSONL export

- **Status:** fixed
- **Area:** converter / telemetry compat / v4-blackbox
- **Source:** `src/converter/converter.ts`, `src/common/telemetry/compat/pipeline/TelemetryPipelineRegistry.ts`, `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4JsonlFormat.ts`
- **Guard:** `src/meta/tests/compat-adapters.test.ts` — "v4 JSONL pipeline preserves v4 race facts, sectors and metadata" and "converter detects both v4 ZIP and v4 JSONL inputs"

## What regressed

The converter hardcoded the v3 compressed ZIP pipeline, so current recorder v4 ZIP takes failed with a version mismatch. The text path had no v4 JSONL pipeline in the registry, so v4 JSONL takes fell back to the CSV pipeline and failed. Writing v4 JSONL used only site JSONL v7 plus sector fields, silently dropping race facts (`race_laps`, `race_position`, `race_route_key`, etc.) and take metadata (`recorded_at`, `best_lap`).

## Fix

The converter detects v4 vs v3 ZIP pipelines. A v4 JSONL format/pipeline is registered in `telemetryPipelines`, shares one v4 JSONL field list with the legacy adapter, and includes site JSONL v9 race fields, v4 sector fields and take metadata.
