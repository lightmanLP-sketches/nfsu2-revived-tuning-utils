# REG-0091 — Delta lap persistence split extension/userscript and blocked input in userscript

- **Status:** fixed
- **Area:** delta times / storage, userscript fallback, best-lap finish
- **Source:** `src/delta/DeltaRepository.ts`, `src/delta/DeltaRecordStore.ts`, `src/delta/compat/DeltaExtensionLapsCompatV1.ts`, `src/delta/DeltaBackup.ts`, `src/delta/DeltaLapStore.ts`, `src/blackbox/settings/settings-file.ts`
- **Guard:** `src/meta/tests/delta-targets.test.ts`, `src/meta/tests/delta-game-facts.test.ts`

## What regressed

Delta storage detected only `chrome.storage.local`. Userscript builds had no such API, so they fell back to rewriting the whole `nfsu2-blackbox-best` array through synchronous `JSON.stringify` on every lap finish. Large histories blocked game input, userscript storage diverged from extension storage, and old `b:<id>` extension records were not moved to the current shared record layout.

## Fix

All builds now persist one delta lap per shared-storage record through `SettingsStorage` (extension `chrome.storage`, userscript `GM_*`, standalone IndexedDB backend), with idle per-lap writes and no whole-history rewrite. Versioned compat adapters read old extension `b:<id>` records and the old `nfsu2-blackbox-best` array, migrate them into the shared records, and clear old keys only after successful writes. Backup/restore and settings import/export use the same record store.
