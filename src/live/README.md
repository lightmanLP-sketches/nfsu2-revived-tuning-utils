# Live telemetry

Separate page module for the live telemetry overlay. It is built as its own
extension (`build/live/extension/nfsu2-live-telemetry-extension.zip`) and userscript
(`build/live/script/nfsu2-live-telemetry.user.js`), not bundled into Blackbox.
Blackbox only renders the Live button in its panel and hides it until the live
module attaches and removes the hiding class.

- `index.ts` mounts the overlay window and hands its pages to the settings window (`src/common/ui/settings-window.ts`); `installLive()` waits for and
  attaches to the existing `#nfsu2-blackbox` panel's Live button. It works for
  both same-world and separately isolated extension/userscript worlds.
- `overlay/` has the typed widget architecture: `CanvasSurface` (styled canvas
  primitives), `TelemetryFrame` (per-frame read model), `WidgetDefinition` (looks and
  metadata), `LiveWidget`/`WidgetRenderContext` (component contract), `AddonWidget`
  (public add-on adapter), `DeltaSnapshotCache` and `widgets/` (delta, dial, speed,
  rpm, pedals, boost, tyres, g-forces, race, history graph). The widget target is
  telemetry-only: it ships no delta, corner-guide or race parts and no delta settings;
  lap times and delta in widgets are shown by the Blackbox widget.
- `sector-splits.ts` turns the game's sector crossings into the splits that flash on the
  delta and its pips.
- `engine.ts` computes rev bands (peak torque, shift point from gearing, limiter) for the gauges.
- Settings are kept in this extension's own storage (`src/common/storage/`), never in the
  page's `localStorage`. `settings-exchange.ts` hands them to Blackbox over the page bridge
  for its Settings file, and takes over what an older Blackbox kept for the overlay.
- `store.ts` validates the overlay's own settings; `free-layout.ts`,
  `controls.ts`, `menu.ts`, `paint.ts`, `loop.ts`, `looks.ts` and
  `live-button.ts` hold the layer, controls, painting and calculations.
- `addons.ts` exposes `window.SLPTuningUtils_NFSU2Live.addPart` for add-ons.
- `addons/braking-point.ts` is the corner guide add-on; `installLive()` installs it
  through the add-on API.
- It listens through `src/common/feed.ts` (same-world feed event plus the
  document relay bus for separate extension/userscript worlds).
- It reads shared page APIs through `src/common/page-api.ts`: direct globals
  (`SLPTuningUtils_NFSU2Common`, `Delta`, `Theme`) when in the same world, or a
  synchronous JSON DOM request/response bridge to Blackbox's published services
  when separate. Delta route points are cached on the live side and sent once
  per route.
- Shared styles, fonts and the feed/page bridge live in `src/common/`; live
  target wrappers live in `targets/extension/index.ts` and
  `targets/script/index.ts`. It imports no Blackbox source modules.
