# Shared storage across builds — research and design

Date: 2026-12-23. Issue: [ISSUE-0001](../issues/0001-one-shared-settings-and-recordings-storage.md).

## What the browser permits

- `chrome.storage.local` / `browser.storage.local` is one store per **extension
  ID**, shared by that extension's content scripts and extension pages (including
  the analyzer iframe), but not by a separately installed extension and not by a
  web page.
- Userscript `GM_getValue` / `GM_setValue` storage is one store per **userscript**;
  another userscript (e.g. the live overlay) cannot read it directly. Userscripts
  can list their keys with `GM_listValues`.
- Content scripts see the game page's origin, but the zero-mark contract
  (`nfsu2.xyz/feeds.html`) allows extension storage only — no page
  `localStorage`/`sessionStorage`. IndexedDB on the game page is therefore not a
  shared-store option for the extension/userscript builds.
- A widget runs in an opaque sandbox origin; its host owns its settings. It
  cannot reach the extension/userscript store, which the developer accepted.
- A plain standalone analyzer page has no extension/userscript API and cannot
  reach their stores at all; browser security has no cross-origin shared store
  without a server or an extension bridge.

## Chosen method

One logical storage layer with the same names and value shape on every host:

- **One owner per game page.** The recorder's `SettingsStorage` is the single
  store for recorder and live settings. The live overlay reads and writes it
  through the synchronous page bridge (`shared-storage` service); it no longer
  keeps a second copy. A one-time copy moves old live-only values into the owner.
- **Same extension storage inside the analyzer.** The extension analyzer iframe
  opens the same `chrome.storage.local` store as the recorder for `bbx-settings`
  and for saved takes (`record:run:<id>`).
- **Userscript analyzer uses the recorder's `SettingsStorage`** (`GM_*`), so the
  same settings and takes are visible to the recorder and the in-page analyzer.
  The userscript viewer no longer disables its recorder library.
- **Standalone page uses one IndexedDB database** (`blackbox-analyzer`) with the
  same `kv:` keys; old `runs` are migrated once. It cannot see the extension /
  userscript store because of browser origin isolation.
- **Records are namespaced inside that one store** (`record:run:<id>`), not kept
  in a separate per-site, per-build or per-game-version store. If a record ever
  needs a partition, the flag belongs on the record itself. Existing delta lap
  records stay in the same host storage they already used.
- **Widgets remain on the host's settings API** (opaque sandbox, accepted).

## Hardening included

- Host storage calls have a timeout and fail into a session-only store instead of
  hanging startup.
- Old page `localStorage` settings are migrated only when the host store has no
  value; a stale page copy never overwrites a newer host value.
- Queued writes ignore late echoes of an earlier write, so memory is not rolled
  back.
- The page-bridge endpoint accepts only known setting keys, bounded key lengths
  and bounded values.
- Import/reset waits for the single storage queue, so live settings are stored
  before the reload.

## Limits

A browser extension build, a userscript build and a standalone page are different
origins/owners and cannot physically share one store without a server or a
host extension bridge. They now share one schema, key set and record layout; on
the game page the recorder is the one owner for everything present.
