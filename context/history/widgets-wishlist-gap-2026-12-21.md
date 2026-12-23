# Widgets wishlist vs current platform (2026-12-21)

Source checked: `context/game-docs/snapshots/2026-12-21/widgets.txt`,
`context/game-docs/snapshots/2026-12-21/feeds.txt` and the repository widget
targets (`src/blackbox/targets/widget/`). This records which items from the
widget wishlist are already available, partially available, or still missing.

## Wishlist items

1. **Quick/more accessible widgets menu** — open widgets quickly, tweak settings,
   export current telemetry from a popup instead of `F9 > Settings > Widgets`.
   - Status: **partial / mostly missing**.
   - Available: `Mods > Widgets` (UG2), top-level `Widgets` (MW), and
     `F9 > Settings > Widgets` (both games). F9 has live settings, per-setting
     reset, `My Colors` swatches, undimmed HUD preview, **Arrange overlays**,
     **Log**, cards and hotkeys.
   - Missing: a dedicated quick popup, global widget-menu hotkey or a host
     "export current telemetry" button in the widgets menu. Widgets can trigger
     `exportFile()` (`'download'` capability; direct click download or 3-slot
     `Export: {label}` FIFO). No `openMenu`/quick-widget-menu method is listed
     in the SDK types.

2. **Intercommunication between widgets, widget packs, shared settings** —
   recorder as overlay feeding analyzer as a separate dock; intercom scoped to
   a pack; pack-level common settings.
   - Status: **missing**.
   - Widgets remain isolated opaque-origin iframes. `BroadcastChannel`,
     `WebSocket`, `RTCPeerConnection` and similar APIs are frozen; there is no
     widget-to-widget channel or intercom capability.
   - No widget packs/groups; only single-widget ZIP bundles.
   - `manifest.settings[].group` is only visual grouping in the host settings
     UI. No shared settings across widgets. Only `savedColors()`, `lang` and
     `layout` are host-shared data.

3. **Resizable dock / separate window / analyzer preview** — cannot fit the
   analyzer into a fixed dock and there is no iframe/window to resize.
   - Status: **partial**.
   - Dock is still a fixed 320 px rail (`#widget-dock`), max 1 active, no
     resizing. No separate floating-window layer.
   - Since 18 December 2026 there is a host-framed workspace modal:
     capability `'modal'`, `openModal()` / `closeModal()` / `isModalOpen()` /
     `setBusy()`, ~92% centered and 100% expandable, without reloading the
     widget iframe. `'modal'` event reports `{ open, expanded, width, height }`
     on open/resize/expand/close. This is the closest fit for a large analyzer
     preview.

4. **Port live telemetry to a widget** — at least intercom and common settings.
   - Status: **platform-ready, our widget missing**.
   - The page platform supports `overlay`/`dock`/`headless` layers and feeds
     `car`, `view`, `audio`, `standings`, `route`, `sector` plus derived events.
   - In this repository live telemetry is still extension/userscript only; the
     live widget target/build remains deferred (see `src/live/` and build/CI
     notes).

5. **Marketplace listing** — publish/install widgets from a catalog.
   - Status: **missing**.
   - Available only: **Add widget** / drag-and-drop `.html`/`.zip`, built-in
     **Try an example** starters, **Watch file**/**Watch folder** hot-reload,
     Widget Playground, and OBS/`dash.html` multi-widget host-push. No public
     widget catalog or marketplace install flow.

## Existing primitives useful for the wishlist

- Host-framed resizable/expandable modal (`'modal'`) — base for large analyzer
  view; watchdog 15 s while modal open, up to 30 s with `setBusy(true)`.
- `'download'` with `exportFile()` and staged `Export:` bar — base for quick
  telemetry export.
- `'storage-large'` (`store.*`, 64 MB), `'storage'` (4 MB KV), `'clipboard'`,
  `'beep'`/`playSound`, `manifest.hotkeys`, `settings` schema with `group`,
  `showIf`, `button`, `action` events.
- `savedColors()`, `lang`, `layout.menuSafeRect`/`remote`, `project()` for 3D.
- OBS/dash host-push demonstrates host-side bundle transfer/cache and settings
  sync, but is not general inter-widget messaging.
