# 0042 — Profiling build findings and parquet save hot path

Date: 2026-12-28

## Profiling build

The compile-time `--profile` flag (`__PROFILE__`) builds the normal userscript
output layout with in-page profiling enabled. Normal builds define
`__PROFILE__ = false` and esbuild removes the profiler monitor, HUD CSS and all
instrumentation calls from the bundle. Profiling HUDs are labelled by tool
(`PROFILE · BLACKBOX` / `PROFILE · LIVE`) and downloads are named
`nfsu2-profile-<tool>-<time>.json` so the right profile is collected when both
scripts are installed. The HUDs share a vertical stack container instead of
overlapping.

The first profiling HUD was itself a stall: it called `profiler.report()` and a
full `profiler.snapshot()` per metric every second. It now uses a short metric
list, one `profiler.metric(name)` per line, and at most 1024 samples per metric.

## Clean blackbox profile (343.6 s session, 8424-row junction take)

- `save.total`: 24.0 s
  - dialog + writable delivery: ~3.4 s
  - `save.prepare`: 3.16 s (`prepare.feed` 3.03 s; `prepare.column` 0.10 s)
  - `save.zip`: 17.43 s
    - `write.parquet`: 16.90 s
    - `parquet.encode`: 16.30 s
    - `parquet.columns`: 0.59 s
    - `write.meta.*`: ~0.14 s
    - `write.zip` / deflate / assemble: ~0.39 s
- `coop.slice`: avg 46.6 ms, p95 94.6 ms, max 3.12 s (first slice after the
  Save dialog also includes the idle period before the first yield).
- `recorder.flatten`: 1.63 ms per car message, 13.7 s total during recording.
- `feed.publish`: 1.75 ms avg per message; `recorder.feed`: 1.09 ms avg.

## Cause and fix

`ParquetFrameTable` used `rowGroupSize: [1000, 100000]`. For an 8424-row take
that made only two row groups: 1000 rows and then 7424 rows. Hyparquet yields
between columns and row groups, so most columns were encoded as one large
synchronous slice, blocking the game main thread during the save. The row group
size is now a constant 1000, keeping every column/group step short so the
cooperative writer yields between them. The take size was confirmed against the
saved zip (8424 rows, 94 meta columns, 2.38 MB meta.json, 3.28 MB parquet).

## Follow-up

The next profile still showed `write.parquet` around 31 s, with `coop.slice`
averaging 22 ms. A 1000-row row group repeats dictionary sampling, statistics
and column metadata nine times for an 8050-row take. `ParquetFrameTable` now
uses 4096-row row groups and 8 KiB pages: fewer column chunks (about 2x faster
Parquet encode on the saved take) while page-level yields keep cooperative
slices near the old row granularity. The analyzer also receives live View
takes as canonical columns directly, without CSV serialization or reparsing;
`View` takes stay in memory instead of being persisted as empty CSV records.
