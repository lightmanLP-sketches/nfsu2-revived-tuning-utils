# Settings migration, experimental build commit, and Save flow — 5.10.0

- **Date:** 2026-12-29
- **Area:** shared storage migration, settings UI, saving, release versioning
- **Related:** HIST-0053, ISSUE-0004

## Decisions

1. **Migrate old GM settings once at startup, by migration version.** A dedicated
   `UserscriptGmSettingsMigration` copies the old `kv:*` settings from `GM_getValue`
   into IndexedDB before the first settings load and stores
   `nfsu2-blackbox-storage-version` in the new store. The migration is gated by that
   version, so it runs once; a future settings migration can bump
   `SETTINGS_MIGRATION_VERSION` and run again. Old keys overwrite values already in
   the new store on that first migration; settings that exist only in the new store
   are left intact, so adding new settings does not break the old-settings move.
   After a successful copy the old GM setting keys are removed.
2. **Bump the published versions** so the installed userscript manager picks up the
   migration and storage changes: blackbox/live/analyzer `5.10.0`, common/delta
   `5.5.0`.
3. **Show the git commit in experimental/preview builds.** `build.mjs` injects
   `__BUILD_COMMIT__` from `git rev-parse --short=7 HEAD` when `release.latest` is
   false (preview channel), and leaves it empty for stable builds. The shared
   settings credit line appends the commit to the version, covering both the
   recorder and the live overlay menu.
4. **Save must run inside the button click.** The Save dialog must be opened
   synchronously from the Save click; no timer or await may run before
   `showSaveFilePicker`/fallback prompt. Generation stays async and the
   file is written through the picker's async writable stream. The old `setTimeout`
   before Save was removed; the test commit was renamed.
5. **Keep the shared storage abstractions** (`SettingsStorage`, `SettingsBackend`,
   `UserscriptBackend`); the userscript backend wraps IndexedDB with the one-time
   migration instead of replacing the interfaces.

## Implementation

- `src/common/storage/migrations/UserscriptGmSettingsMigration.ts`: version-gated
  copy + cleanup, tested by `src/meta/tests/settings-migration.test.ts`.
- `src/common/storage/host/userscript.ts`: `MigratingUserscriptBackend` delegates
  to `IndexedDbBackend`; legacy GM settings are read through the existing
  `UserscriptBackend` adapter only for the migration.
- `src/common/metadata/build.ts`: `BUILD_COMMIT` read from `__BUILD_COMMIT__`.
- `src/blackbox/settings/menu.ts`: credit line shows `BLACKBOX 5.10.0 (commit) · by …`
  in preview builds.
- `src/meta/scripts/build.mjs`: define `__BUILD_COMMIT__` for all bundles; add it
  to the replaced-build-flags check; updated the GM grants comment (GM is used only
  for the one-time settings migration).
- `src/blackbox/ui/control.ts`: Save dialog opens directly in the click gesture;
  regression guard in `recorder-panel.test.ts`.

## Deltas migrated too (2026-12-30)

Claude noted the settings migration left old delta records in GM storage behind. Under
`HIST-0053`/`HIST-0054` the same policy now covers all old `kv:record:delta:*` keys
(laps and free-roam stretches): they are copied into IndexedDB once, new-only keys
stay, copied old keys are removed, and the shared version marker stops later
launches from repeating the move. `SETTINGS_MIGRATION_VERSION` is bumped to 2 so
installs that already applied version 1 pick the delta records up; the copy is
still version-gated and tested in `src/meta/tests/settings-migration.test.ts`.
