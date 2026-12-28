# HIST-0048 — Free roam delta writes joined the shared deferred delta writer

- **Date:** 2026-12-29
- **Area:** delta times / storage, free roam persistence, game input
- **Regressions:** [REG-0092](../regressions/0092-roam-sync-write-blocked-input.md), [REG-0089](../regressions/0089-best-lap-save-blocked-input.md), [REG-0076](../regressions/0076-telemetry-save-blocked-game.md)

## Context

The new free roam delta split storage work out of the finish path only partially: `RoamStore.keep()` called `write()` synchronously, which serialized the whole stretch (`JSON.stringify`) and immediately queued `settingsStorage.writeRecord` inside the gate-crossing feed handler. In the userscript build the queued `GM_setValue` is synchronous, so finishing a stretch could steal input for a moment. Race laps already deferred writes through idle time, but each path had its own copy of the scheduling logic.

## Decision

- Added `DeferredRecordWriter` in `src/delta`: one shared idle write queue for delta persistence. It coalesces work by key, runs at most one record task at a time inside an 8 ms idle budget, yields to the next idle slice when needed, and can drop pending work on save-off/clear.
- `DeltaRepository` now uses it for lap puts, compatibility migration, and stored-title updates; `RoamStore` uses it for free roam stretch records.
- Free roam records keep the same rules as race laps: shared `SettingsStorage` (`record:delta:roam:`), save toggle, clear/restore/backup, damaged-record tolerance, and no serialization on the feed/finish path.
- `RoamStore` clears pending writes when saving is turned off or records are cleared; in-memory best/newest still update immediately.

## Verification

- `npm run typecheck`
- `npm test` — 459/459, including the new `delta-free-roam` guard that proves no backend write happens synchronously in `keep()` and one lands after the idle flush.
- `npm run build`
