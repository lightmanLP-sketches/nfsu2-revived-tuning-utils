# HIST-0044 — Compile-time target mounts

- **Date:** 2026-12-28
- **Area:** build / targets, storage mountpoints, widget/extension/userscript/standalone separation

## Decision

Build outputs receive a compile-time `__TARGET__` (`extension`, `userscript`, `widget`, `standalone`) through esbuild `define`. Target-dependent branches use direct comparisons so esbuild folds them and drops the unused host code.

Host-specific work is mounted by small target entry modules where possible:

- shared storage backends are constructed in `src/common/storage/host/{extension,userscript}.ts` and passed into `settingsStorage.open` / `installLive` by target entries;
- the extension update check is passed as `StartOptions.updater` only by the extension target;
- the extension analyzer page has its own entry `src/analyzer/extension.ts` using `chrome.storage`, while `src/analyzer/standalone.ts` uses its IndexedDB backend only;
- `AnalyzerStorage` carries the direct IndexedDB fallback only in the standalone target; extension and widget builds do not include it;
- feed source (widget host API vs game page postMessage), widget-only storage guards, menu/update hints and the old extension delta compat adapter are compile-time guarded;
- `hostBackend()` / `hasHostBackend()` runtime probing was removed; `SettingsStorage.hasBackend()` tells whether a host backend was mounted.

## Verification

- `npm run typecheck`
- `npm test` (425+ tests, including `target-build-split.test.ts`)
- `npm run build`
- Bundle checks: userscript has no `chrome.storage`/`getManifest`, extension content has no `GM_*`, widget has no chrome/GM storage code, extension analyzer has no `indexedDB` fallback. Widget still carries the analyzer app text for report export, but its executed app code uses no localStorage/IndexedDB store.
