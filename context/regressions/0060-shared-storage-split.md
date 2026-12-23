# REG-0060 — Settings and recordings were split across tools and origins

- **Status:** fixed
- **Area:** storage / settings / recordings
- **Source:** src/live/settings-exchange.ts, src/analyzer/storage.ts, src/blackbox/settings/index.ts
- **Guard:** `src/meta/tests/settings-storage.test.ts` — "the live overlay reads and writes the recorder storage instead of a second store", "records live in the same shared storage...", "analyzer recordings use the same shared storage...", "every build routes settings and analyzer recordings through the shared store (ISSUE-0001)" (also the earlier storage tests in the same file)

## What regressed

The storage move left each tool with its own store: live kept a separate extension/
userscript store and merged it through a bridge, the extension analyzer iframe used
extension-origin `localStorage` and IndexedDB, the userscript viewer disabled its
recording library, and the standalone page kept settings and takes in two places.
A stale page setting could overwrite a newer host value, hanging callbacks could
block startup, and an earlier queued write's echo could roll newer settings back.

## Rule and fix

- The recorder's `SettingsStorage` is the one owner on the game page; live reads and
  writes it through the `shared-storage` page service, with only a one-time copy of
  old live-only values.
- The extension analyzer uses the extension's `chrome.storage.local` for both
  `bbx-settings` and `record:run:<id>`; the userscript analyzer uses the same
  recorder storage (GM); the standalone page uses one IndexedDB database with the
  same `kv:` keys and migrates old `runs`.
- Records stay in the same store; no per-site, per-build or per-game-version store.
- Host storage calls have a timeout; page migration never overwrites newer host
  values; queued-write echoes are ignored; bridge input is validated and bounded.
