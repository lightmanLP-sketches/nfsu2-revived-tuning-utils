# REG-0075 — Live overlay `parts` tree was fake OOP; replaced with real typed components

- **Status:** fixed
- **Area:** architecture / live overlay, add-on boundary, rendering
- **Source:** removed `src/live/parts/*` and `src/live/kit.ts`; new `src/live/overlay/*`
- **Guard:** `src/meta/tests/live-overlay.test.ts` — catalog/OOP boundary and no `src/live/parts`/`kit.ts`; behavior smoke in Playwright Firefox over built live userscript

## What regressed

The live overlay's `parts/` directory was a pile of functions dressed in OOP
shape: every widget inherited `LivePart`, took a god `DrawingKit` through a
`WidgetRenderContext`-free `(style, kit, car, width)` signature, and drew against
one mutable runtime bag. `DrawingKit` mixed canvas text/bar/ring primitives,
theme, settings, speed/rev/tire calculations, and delta caching; `LiveCatalog`
kept six parallel id-keyed maps including `DRAW`/`ALT` closures. Add-on tuple
styles were not normalised through the same definition model (REG-90001 finding).

## Fix (burned and rebuilt)

- Removed `src/live/parts/` and `src/live/kit.ts`.
- `WidgetDefinition` owns immutable metadata/looks/look resolution.
- `CanvasSurface` owns only styled canvas primitives (`text`, `label`, `bar`,
  `mapRing`); `TelemetryFrame` is a per-frame read-only telemetry model
  (`number`, `clamp`, `revs`, `revZone`, `speedOf`, `gearText`, `tireState`,
  `nitrousMaximum`, delta/sectors/history); `DeltaSnapshotCache` owns versioned
  delta reads.
- Each overlay widget is a standalone class implementing `LiveWidget` with
  `render({ surface, telemetry, width, look, styleOf })`: `DialWidget`,
  `SpeedWidget`, `RpmWidget`, `PedalsWidget`, `BoostWidget`, `TireSlipWidget`,
  `GForceWidget`, `RaceWidget`, `HistoryGraphWidget`, `DeltaWidget`.
- `LiveCatalog` registers widgets, normalises styles once through
  `WidgetDefinition`, resolves looks and calls `widget.render(context)`; no
  `DRAW`/`ALT` maps or part base class.
- `AddonWidget` adapts the public `AddonPartDefinition`/`AddonDrawingKit` callback
  contract (including legacy tuple styles and string `theme`) without coupling
  built-ins to it. `OverlayPainter` builds the surface/frame context; runtime no
  longer carries a `kit`.
