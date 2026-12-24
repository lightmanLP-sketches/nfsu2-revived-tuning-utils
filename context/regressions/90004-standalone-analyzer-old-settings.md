# REG-90004 — Standalone analyzer ignored old page settings after the shared storage move

- **Status:** fixed
- **Area:** analyzer / settings / shared storage
- **Source:** `src/analyzer/standalone.ts`, `src/common/storage/SettingsStorage.ts`
- **Guard:** `src/meta/tests/settings-storage.test.ts` — "every build routes settings and analyzer recordings through the shared store (ISSUE-0001)"

## What regressed

The standalone analyzer opened `SettingsStorage` with `page = null`, so `takeFromPage()` never ran and an existing `bbx-settings` value in page `localStorage` was ignored. Users upgrading saw defaults and the stale key stayed behind.

## Fix

Open with the default page storage so old `bbx-settings` is migrated once into the analyzer's shared host/IndexedDB store, while a newer host value still wins and the page key is removed.
