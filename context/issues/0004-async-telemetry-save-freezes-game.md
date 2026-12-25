# ISSUE-0004 — Saving telemetry as ZIP hung the game with no way to control it

- **Source:** user
- **Status:** fixed
- **Area:** blackbox / recorder save, telemetry export, game responsiveness

## Complaint

Saving telemetry in ZIP format freezes the game while the user waits with no way to
control it. Follow-up question: can all telemetry files be written asynchronously?

## Cause

Saving a take built the whole ZIP + Parquet payload on the game page's main
thread in one synchronous pass (CSV read into columns, Parquet encoding, fflate
`zipSync` at level 6), and JSONL did the same synchronous text build. For long
takes this blocked the game loop and input until the file finished.

## Fix

CSV parsing/mapping, CSV/JSONL writing, Parquet column encoding/pages, metadata
JSON encoding and ZIP chunk compression now expose cooperative async paths that
yield to the event loop every few milliseconds. The recorder's Save button uses
those async paths for ZIP and JSONL; file picker/download remains unchanged.

- `src/common/async/CooperativeWork.ts` — time-sliced cooperative work, async UTF-8 encoding.
- `src/common/telemetry/compat/pipeline/text/CsvTelemetryPipeline.ts` — `readAsync`/`writeAsync`.
- `src/common/telemetry/compat/pipeline/text/JsonlTelemetryPipeline.ts` — `writeAsync`.
- `src/common/telemetry/compat/container/zip/ParquetFrameTable.ts` — `writeAsync` via `ParquetWriter` flush.
- `src/common/telemetry/compat/container/zip/TelemetryZipContainer.ts` — streaming chunked `serializeAsync`.
- `src/blackbox/ui/control.ts`, `src/common/io/BrowserDownload.ts` — Save awaits async providers.

Guard: `src/meta/tests/async-telemetry-write.test.ts` (sync/async output parity,
v3/v4 round-trip, event-loop heartbeats during export), plus a Playwright
Firefox check of the built Blackbox widget saving a 12,000-row ZIP (timers and
rAF stayed live; max heartbeat gap 63 ms during a 1.3 s save).
