# ISSUE-0027 — Consider bundling delta times with Blackbox in widgets

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** widgets / delta times / blackbox / live telemetry / build

## Complaint

> рассмотреть возможность бандлить дельты с блекбоксом в виджетах

## Context

Today the widget targets are split between Blackbox and Live Telemetry:

- The Blackbox widget entry (`src/blackbox/targets/widget/index.ts`) calls `startBlackbox(..., { live: false, drag: false, optionsMenu: false })`. `startBlackbox` (`src/blackbox/ui/start.ts`) still calls `installDelta()`, but the widget has no live overlay or delta UI; its host manifest exposes only `delta_enabled` (`src/blackbox/targets/widget/widget.json`), mapped to the shared `dEnabled` setting in `src/blackbox/targets/widget/settings.ts`.
- The Live Telemetry widget entry (`src/live/targets/widget/index.ts` -> `installLiveWidget` in `src/live/targets/widget/host.ts`) bundles its own `DeltaService` and connects the car feed. `src/meta/scripts/build.mjs` (`liveWidgetSpecs`) builds the full Live widget and one widget per part; only the full widget and the individual `delta` widget get the delta settings (`delta_enabled`, `delta_target`, `delta_roam`), and each widget is an isolated iframe.
- Widgets run in the site's sandbox (`widget-sandbox.html`, opaque origin); the Blackbox widget has its own session state/export host and the Live widget has its own `DeltaService` instance. There is no shared page storage/global between separate widgets, and the live widget help already says free-roam delta times are for the session only.

## Desired outcome

Investigate whether delta times can/should be bundled with Blackbox in the widget builds, and document the options and trade-offs before implementing. Questions to settle: should the Blackbox widget include the delta widget/part or provide a delta service to another widget; how would delta records, settings and live delta be shared between isolated widget iframes (host API/settings bridge vs one combined widget); how would this interact with Blackbox's existing `installDelta()` call that currently has no delta UI, and with the full/individual Live widget variants and widget pack build? Evaluate bundle size, duplicate `DeltaService` instances, host capabilities/limitations, persistence limits in widgets, and whether a combined widget is actually useful to users. Record a recommendation (including "leave split" if justified) rather than guessing.
