# 02 — pr-settings-review

- Subagent: `pr-settings-review`
- Completed: `2026-12-23T15:04:55.095Z`
- Source order: 2

---

## Review: settings storage/permissions/migration & page mounting (c5606b4..pr/blackbox-5.2)

### Findings

1. **Medium — stale page value overwrites newer stored settings.** `src/common/storage/SettingsStorage.ts:70-77`: `takeFromPage` unconditionally calls `setItem` for every page key, even when `backend.load` already returned a value. A profile with both a leftover 4.3.0 page key and a 5.1.x extension key will discard the newer setting. `src/meta/tests/settings-storage.test.ts:68-77` currently asserts this precedence. Prefer page only as fallback (or version-tag), test that case.

2. **Medium — live overlay leaves/ignores old page settings without recorder.** `src/live/targets/extension/index.ts:14` and `script/index.ts:12` pass `page = null`; `src/live/settings-exchange.ts:27` only adopts recorder-held keys. If the overlay starts before the recorder publishes `common`, or recorder is absent, 4.3.0 live keys stay in page `localStorage` (REG-0046) and are never migrated. `settings-exchange.test.ts` covers only recorder-present flow.

3. **Medium-low — reload can race pending overlay writes.** `src/blackbox/settings/settings-file.ts:80` and `:93` await only recorder `settingsStorage.settled()`; live writes go asynchronously across the bridge (`live-settings.ts:26-29`, `settings-exchange.ts:19-20`) and are not awaited. The 900 ms reload / post-reset reload can lose imported/reset live settings. Also `installLiveSettings` does not await held-key writes.

4. **Low-medium — new bridge endpoint lacks input limits/origin checks.** `src/live/settings-exchange.ts:29-35` publishes `live-settings.read/write` over document events with no caller validation and no size cap, unlike import (`settings-file.ts:68`). Any page script can inject arbitrarily large strings into the overlay’s extension storage; `read` also returns stored settings. Existing `PageBridge` also trusts all DOM requests.

5. **Low — storage promises can hang startup.** `src/common/storage/backends.ts:34-51`: `chrome.storage` get/set/remove wrappers have no error or timeout paths. If callbacks never fire, `SettingsStorage.open()` never resolves and target startup is gated on it (`blackbox/targets/...:35`, `live/targets/...:14`). `open` catches rejections only.

6. **Low — own-write echo race.** `SettingsStorage.ts:84-89` filters echoes by comparing current memory; with two queued writes, an earlier `onChanged` can roll memory backward and notify listeners before the later change arrives.

### Test coverage
Good: migration, cross-tab adopt, failing backend, userscript backend, page-mount/container/fullscreen, manifest identity. Missing: both-present migration precedence, live-without-recorder, pending live writes before reload, bridge payload limits, hanging storage callbacks.

### OK
- Manifests: both `5.2.0`; Blackbox keeps `storage`, `unlimitedStorage`; live adds `storage`; distinct fixed keys/Gecko ids; guarded by `targets.test.ts`.
- Widget feeds include `standings` (`widget.json`, `widgets.json`).
- Page mount uses an id-less `display:contents` wrapper, pointer-events handling and fullscreen/top-layer fallback; covered by `page-mount.test.ts`.
- REG-0046 guard scans Blackbox/live/common for `localStorage`/`sessionStorage`; no unsafe HTML injection found in changed settings code.
