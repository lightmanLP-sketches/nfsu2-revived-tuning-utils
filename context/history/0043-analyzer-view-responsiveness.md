# Analyzer View responsiveness decisions

- The analyzer's View must not serialize a take to CSV just to read it back. The shared canonical telemetry table is the format; CSV/JSONL/ZIP stay adapters for files only.
- Do not build an intermediate canonical table in the View path. Keep the recorder's hot append path untouched and expose the recorded take as a zero-copy canonical view: columns with scale 1 alias the recorder arrays; only scaled and info columns materialize; the analyzer shallow-copies the columns record and copies only columns that are actually mutated.
- Opening the analyzer window must not block before the window appears: click handlers only create the light shell; mounting the application and preparing the take happen after the first paint.
- Both the game input and the analyzer UI stay responsive. Only the analysis computation is throttled: `prepare`, `Run` construction, recorded-library loading, lap/route work and heavy rendering run in small slices and yield to the event loop between them. Analysis may take longer; it must not freeze either side.
- Add profiling around `view.open`, `view.mount`, `view.prepare`, `view.buildRun` and `view.render`, plus guards that opening does not run heavy work synchronously and that live take columns stay untouched.

## Implementation notes

- The View path uses `buildRecorderTelemetryViewAsync`: feed columns with scale 1 alias the recorder's finalized arrays, scaled feed columns are materialized, and `info_*` columns stay sparse with the snapshot-row list (`infoRows`) attached to the take. Metadata columns that remain in `Run.c` stay dense.
- `makeRunFromTake` shallow-copies the columns record; transforms copy on write (blank numeric cells, older-take gap filling). `blankNumericToNull` skips `info_*` columns, and `takeCarInfos` only inspects snapshot rows when `infoRows` is known, otherwise only rows carrying an info value.
- `makeRunFromTakeInSlices` yields during analyzer-only column passes.
- The widget and userscript analyzer hosts show the light window and defer mounting the analyzer plus loading the take until after paint.
- CSV save is no longer synchronous: the recorder panel builds CSV with `buildRecorderCsvAsync`, and `BrowserDownload.saveTake` accepts an async CSV provider. The synchronous `state.csv` getter that froze the game on Save is not used on the save path.

## Unified take saving

Panel Save and best-lap Save now share one `TakeSaveFlow` (`src/blackbox/ui/TakeSaveFlow.ts`): lazy CSV/JSONL/ZIP providers, optional host Save dialog first (`ask`), cooperative builds, and the same direct-download fallback when the host has no dialog. Manual best-lap Save delegates through `SLPTuningUtils_NFSU2Rec.saveLap(..., ask=true)` so the Save dialog appears before any serialization; auto-save still skips the dialog. `BrowserDownload.saveTake` returns whether the user actually saved, so a cancelled dialog leaves the lap offer in place.
