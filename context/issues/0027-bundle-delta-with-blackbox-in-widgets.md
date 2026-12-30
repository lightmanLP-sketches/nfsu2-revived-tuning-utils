# ISSUE-0027 — Consider bundling delta times with Blackbox in widgets

- **Source:** developer
- **Kind:** task
- **Status:** fixed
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

## Requirements and ownership (2026-12-30)

**Scope:** widget targets only. This is not about extension, userscript, page overlays or the analyzer.

| Requirement | Owner / target | Current state |
|---|---|---|
| Delta tracking, lap/sprint detection, targets, free-roam stretches and delta storage | **Blackbox widget** (Blackbox owns the delta/lap domain) | Blackbox widget runs a hidden `DeltaService` + `BestLapRecorder`; no visible delta or lap-time view; only `★ New best` offer row |
| Best-lap capture/save/offer (`BestLapRecorder`, `best-offer.ts`) | **Blackbox widget** | Works only because `startBlackbox` calls `installDelta()`; currently coupled to hidden delta |
| Visible delta and lap-time UI in a widget | **Blackbox widget only** | Missing; to be added as a widget-only view |
| Live Telemetry widget freight | **No delta and no lap times** | Currently violates: Live widget has its own `DeltaService`, `DeltaWidget`, `RaceWidget`, `delta`/`race` parts (on by default) and its own delta/roam settings handling |
| Delta/lap settings | **Blackbox widget settings**; universal toggles reused | Currently only `delta_enabled` is mapped in Blackbox widget; Live widget reads `delta_target`/`delta_roam`/`delta_roam_laps` for its duplicate service |

## Decision (2026-12-30)

1. **Remove delta and lap times from the Live Telemetry widget target.** No `DeltaService`, `DeltaWidget`, `RaceWidget`, `delta`/`race` parts, delta settings or delta imports there; Live widget stays telemetry-only.
2. **Keep lap times and delta in the Blackbox widget target.** Give them a view in the Blackbox widget; that view is widget-only and must not be added to extension, userscript, page overlay or standalone analyzer.
3. **Hide/show that view from Blackbox widget settings.** Reuse the existing universal toggles rather than inventing parallel ones.
4. **Make the settings unambiguous.** Determine whether lap times and delta currently share toggles or have separate ones, and label them clearly so the user can tell exactly what is turned on or off.

## Still to settle before implementation

- Shared vs separate toggle semantics for lap times and delta in Blackbox widget settings (currently `delta_enabled` is the only mapped key; clarify labels and whether lap times have their own switch).
- Widget persistence: site sandbox provides host storage (`getKV`/`setKV`, `store.*`), but our widget target opens `settingsStorage` without a backend; decide/fix storage for Blackbox-widget delta/lap data instead of assuming the sandbox forgets.

## Outcome (2026-12-30)

- **Live Telemetry widget** is telemetry-only: removed its `DeltaService`, `DeltaWidget`, `RaceWidget`, `delta`/`race`/`cue` parts and delta/roam settings; `cue` corner-guide freight was also removed from the live widget target so it stays clean.
- **Blackbox widget** now shows lap times and delta in a widget-only view (`src/blackbox/targets/widget/lap-delta-view.ts`) owned by Blackbox's hidden `DeltaService`/`BestLapRecorder`; the view is not used by extension, userscript, page overlay or analyzer.
- Settings have clear separate toggles and group `Lap times and delta`: `show_lap_times` (Blackbox widget) and universal `delta_enabled` (also stops delta timing). `force_english` remains the widget language switch.
- Guarded by `src/meta/tests/targets.test.ts` and `src/meta/tests/live-overlay.test.ts`; widget feed relay fix (`f8412242`, REG-90031) keeps the widget target receiving the car feed.
- Persistence follow-up for widget storage is not required for this implementation: the widget keeps its existing session behavior; broader recording banks are tracked separately in ISSUE-0033.
