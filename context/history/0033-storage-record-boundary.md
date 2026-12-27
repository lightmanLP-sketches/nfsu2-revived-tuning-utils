# Storage boundary cleanup

Date: 2026-12-24

- `RecordStore<T>` / `SettingsRecordStore<T>` (`src/common/storage/RecordStore.ts`) is the typed recording boundary. `AnalyzerStorage` implements it directly (`list/save/saveRun/remove/clear`) and no longer emulates an `IDBObjectStore` with callback-box casts over `SettingsStorage`; the standalone IndexedDB fallback keeps explicit transactions.
- Shared key ownership lives in `src/common/storage/keys.ts`: store/key constants, `RESET_KEYS`, live/setting key predicates and export/import key predicates. Blackbox settings file export/import/reset uses those helpers; delta preferences and size-check exclusions retain previous behavior.
- Shared validation primitives (`isRecord`, `isFiniteNumber`, `isNumberInRange`, `SAFE_SETTING_TEXT`) live in `src/common/settings/validation.ts` and are reused by live, blackbox store and analyzer settings validation.
- ISSUE-0001 / REG-0060 preserved: recorder owns the game-page store, live proxies it, analyzer uses the same shared store or its own standalone IndexedDB kv schema; all tests and build stay green.
