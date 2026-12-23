# REG-0071 — Settings and windows were left on the game's page

- **Status:** fixed
- **Area:** blackbox, live / settings, windows
- **Source:** nfsu2.xyz/feeds.html, "Zero-mark extension contract" (19 December 2026)
- **Guard:** `src/meta/tests/settings-storage.test.ts` — "no code on the game page uses the
  page's storage"; `src/meta/tests/page-mount.test.ts`

## What regressed

The site asks extensions to keep nothing in its `localStorage`, to put no element with an `id`
directly under `<html>`, `<body>` or `#stage`, and to stay inside the overlay it names. Up to
4.3.0 every setting was in the page's `localStorage` and the windows were put on `<body>` and
`#stage`.

Settings are now in the extension's or userscript manager's storage
(`src/common/storage/`), loaded once before the start and written through; what an older
release left on the page is moved over and removed there. Windows go inside the site's overlay
through `src/common/ui/page-mount.ts`, which also follows full screen. The recorder and the
overlay are separate extensions, so the Settings file asks the overlay for its settings over the
page bridge.

Found on the way: locking the overlay in one tab left the recorder's lock button in another tab
showing the old state.
