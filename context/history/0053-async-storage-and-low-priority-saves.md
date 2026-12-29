# Async userscript storage and low-priority delta saves — decisions

- **Date:** 2026-12-29
- **Area:** shared storage / userscript backend, delta persistence, input responsiveness
- **Related:** HIST-0052, ISSUE-0001, ISSUE-0004, REG-0060, REG-0076, REG-0089, REG-0091, REG-0092

## Context

HIST-0052 recorded that delta saves still block the game main thread in userscript
builds: `GM_setValue` / `GM_deleteValue` are synchronous, `JSON.stringify` of lap and
free-roam records runs in one task, and `DeferredRecordWriter` forces the flush with
`requestIdleCallback(..., { timeout: 2000 })` while the player is still driving. The
user asked to remove the synchronous storage path entirely and make saving low priority
behind the game and driving input.

## Decisions

1. **Keep the storage abstractions and the convenient shared API.** `SettingsStorage`,
   `SettingsBackend`, `UserscriptBackend` and the host mountpoints stay as abstractions;
   only the runtime backend used by userscript targets changes. The async interface is
   the contract.
2. **Use IndexedDB for all userscript storage** (settings and all records, including
   `record:delta:lap:*` and `record:delta:roam:*`). The database is shared across tools
   on the same origin (recorder and live overlay on `nfsu2.xyz`) and standalone analyzer.
   The database name is centralized (`blackbox`) instead of `blackbox-analyzer`.
3. **Destroy old GM storage.** Existing fifth-release GM data is not migrated and the
   userscript code no longer calls GM storage. The metadata grants themselves stay: dropping
   them changed the manager sandbox mode and regressed the Save window/name prompt order
   (REG-90015). A major-version bump on the experimental channel covers the reset.
4. **Implement cross-tab change notification for IndexedDB.** If settings/records can
   change in another tab/window, `IndexedDbBackend.watch()` must report those changes
   (BroadcastChannel), not remain a no-op.
5. **Update tests**: remove assertions that mount the GM userscript backend; keep tests
   for the abstractions and add guards for the async IndexedDB path.
6. **Low-priority saving policy**: saving is a background task with a small slice budget,
   never a forced 2-second idle timeout. No synchronous storage call may run on the main
   thread in the delta path; record serialization is sliced cooperatively so a finish
   never blocks the game or input.

## Implementation (2026-12-29)

- `src/common/storage/IndexedDbBackend.ts`: database name/version centralized as
  `blackbox` / version 2; constructor accepts name/version; `watch()` now listens on a
  `BroadcastChannel` (`blackbox-storage`) and `write()` announces committed changes, so
  settings/records changed in another tab/window are picked up.
- `src/common/storage/host/userscript.ts`: `userscriptHostBackend()` now returns
  `new IndexedDbBackend()`; the `UserscriptBackend` abstraction stays in
  `src/common/storage/backends.ts`, but the userscript runtime no longer uses GM storage.
- `src/meta/scripts/build.mjs`: GM storage grants restored as metadata-only sandbox
  compatibility (no GM calls remain); `unsafeWindow` stays for the Save window.
- Old GM data is abandoned (per decision 3); no GM migration path is kept.
- `src/common/io/BrowserDownload.ts`: `saveDialog()` trusts only a picker found on the
  page window when `unsafeWindow`/`wrappedJSObject` exists, so a broken sandbox wrapper
  cannot make the Save dialog appear only after generation (REG-90015).
- `src/analyzer/storage/IndexedDbRunStore.ts`: fallback store uses the shared
  `blackbox` database/version and creates both `kv` and `runs` stores on upgrade.
- `src/common/async/jsonInSlices.ts`: now slices long arrays and nested objects as well
  as long strings, recursively, yielding through `CooperativeWork` every 16 items; output
  equals `JSON.stringify`.
- `src/delta/DeltaRecordStore.ts` and `src/delta/roam/RoamStore.ts`: delta lap/roam
  serialization uses `jsonInSlices` with the existing `CooperativeWork` budget instead of
  a single synchronous `JSON.stringify`; cancelled writes skip the storage call.
  `ITEMS_PER_SLICE` stays 16; constants are not retuned without profile data.
- `src/delta/DeferredRecordWriter.ts`: removed `requestIdleCallback(..., { timeout: 2000 })`
  and the forced timeout. Work is scheduled with `scheduler.postTask(...)`
  `{ priority: 'background' }` when available, else `setTimeout(0)`; the existing 8 ms
  `FLUSH_BUDGET_MS` (from HIST-0042/HIST-0048) is kept until profile data justifies a change.
  Added cancellation generation (`clear()` invalidates running writes) and `settled()` so
  reads wait for queued delta writes before reading stored points.
- `src/delta/DeltaRepository.ts`: `warm`, `readStoredPoints`, `storedRecords`, `put`,
  `migrateCompat` and `updateStoredTitle` cooperate with the new cancellation/settled
  contract, so a picked lap/ideal read sees pending writes and a clear/restore cannot be
  overwritten by an in-flight write.
- Tests: updated `delta-free-roam.test.ts` background-write expectation and delta timing
  waits; added a `target-build-split.test.ts` guard checking the IndexedDB userscript host
  (no GM calls), kept sandbox grants, BroadcastChannel key-filtered `watch()`, absence of `requestIdleCallback`
  timeout in `DeferredRecordWriter`, background priority, and `jsonInSlices` use in delta
  stores.

## Verification

- `npm run typecheck` passed.
- `npm test` passed: 474/474.
- `npm run build` passed; built userscript metadata has only `@grant unsafeWindow`.
