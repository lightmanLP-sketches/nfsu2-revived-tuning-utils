# Live overlay OOP refactor (REG-0075)

- Date: 2026-12-24
- Area: `src/live/overlay`, `src/live/catalog.ts`, `src/live/paint.ts`, `src/live/runtime.ts`, `src/live/addons.ts`, `src/live/types.ts`
- Flow: `context/flows/refactoring.md`
- Related histories read first: REG-90001, subagent reports 06/07/09 (`live part` review findings), REG-0040, REG-90000.

## What burned

`src/live/parts/*` (11 files) and `src/live/kit.ts` were removed. They only looked
OOP: `LivePart` subclasses drew through a god `DrawingKit` (`text/bar/ring` +
theme + units + revs + tire state + delta cache on mutable `ctx`), while
`LiveCatalog` duplicated dispatch into `DRAW`/`ALT` closure maps. This also kept
the add-on style tuple/string theme regressions possible.

## New structure

- `src/live/overlay/WidgetDefinition.ts` — immutable widget metadata/looks.
- `CanvasSurface.ts` — styled canvas primitives only.
- `TelemetryFrame.ts` — read-only per-frame telemetry model (`HISTORY_MS`, tire/rev/speed/gear/lapClock).
- `DeltaSnapshotCache.ts` — delta service caching by message + settings version.
- `Widget.ts` — `LiveWidget` and `WidgetRenderContext` contract.
- `AddonWidget.ts` — public add-on callback adapter (legacy tuple styles, string `theme`).
- `widgets/` — `DeltaWidget`, `DialWidget`, `SpeedWidget`, `RpmWidget`, `PedalsWidget`, `BoostWidget`, `TireSlipWidget`, `GForceWidget`, `RaceWidget`, `HistoryGraphWidget`; each implements `LiveWidget.render(context)` directly.
- `LiveCatalog` registers typed widgets, resolves looks, owns presets/readiness; `OverlayPainter` builds surface/frame context and delegates to catalog; runtime no longer stores a kit.
- Add-ons register through `registerAddon(part)`; add-on tuple styles are normalised once by `WidgetDefinition`.

## Behavior and verification

- `npm run typecheck` pass.
- `npm test`: 306 tests pass (updated live-overlay guards for new API + no `src/live/parts`/`kit.ts`; added REG-0075).
- `npm run build`: all targets pass (blackbox, live script/extension/widgets, converter, analyzer, landing).
- Playwright Firefox over built `build/live/script/nfsu2-live-telemetry.user.js` standalone host: booted without Blackbox, opened overlay, received car/car-info/sector feed messages, drew non-empty canvas, menu lists built-in widgets + `cue` add-on and normalised look selects; switching dial style redraws; no page errors.
- Landing: made "unzip the individual-widget pack first" bold (`src/landing/index.html`).
