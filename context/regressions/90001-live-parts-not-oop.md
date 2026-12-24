# REG-90001 — Live overlay parts were loose shared-context callbacks, not normal OOP modules

- **Status:** fixed (2026-12-24, REG-0075)
- **Area:** architecture / live overlay widgets, delta ownership
- **Source:** removed `src/live/parts/*`, `src/live/kit.ts`; current `src/live/overlay/*`, `src/live/catalog.ts`, `src/live/paint.ts`, `src/live/runtime.ts`, `src/live/addons.ts`, `src/live/targets/widget/host.ts`, `src/delta/*`
- **Guard:** `src/meta/tests/live-overlay.test.ts` — no `src/live/parts` or `kit.ts`, catalog uses typed widget dispatch; plus `context/regressions/0075-live-overlay-fake-oop-parts.md`

## Status note (2026-12-24)

Delta moved to shared `src/delta` by developer decision. The remaining live
overlay architecture was burned and rebuilt under `src/live/overlay` as typed
widgets with explicit render context; `src/live/parts` and `src/live/kit.ts` no
longer exist. Details and residual history are in REG-0075.

## What regressed

Former `src/live/parts/` files looked like classes (`LivePart` subclasses) but
were a procedural dump behind a service-locator `DrawingKit` over mutable runtime
`ctx`. Parallel `DRAW`/`ALT` closure maps duplicated dispatch, legacy tuple styles
leaked into some add-ons, and the live widget imported Blackbox delta bootstrap.

## Rule

The live overlay widgets are typed components under `src/live/overlay`:
immutable `WidgetDefinition` metadata, `CanvasSurface` primitives, `TelemetryFrame`
read model, `LiveWidget.render(WidgetRenderContext)` implementations, and a
`LiveCatalog` that owns registration/look resolution without callback maps. No
`parts` directory or service-locator drawing kit belongs in `src/`.
