# HIST-0049 — Master switch for delta times

- **Date:** 2026-12-29
- **Area:** delta times / settings, blackbox and live widget settings
- **Tests:** `blackbox-delta-wiring`, `delta-targets`

## Context

Delta times had separate session-saving and free-roam toggles, but no way to turn all delta timing and recording off. Even with saving disabled, the runtime still processed the car feed, tracked laps, offered best laps and fed the live delta/braking point widgets.

## Decision

- Added the `dEnabled` / `delta_enabled` master setting (default on) in Blackbox's Delta times section, the Blackbox widget manifest and the live widget settings.
- `DeltaService.setEnabled(false)` cuts the delta tracker off: feed messages are ignored, the active race/roam state is reset, `read()` returns an idle disabled state, and the live overlay hides the delta and braking point parts.
- Saved delta times are untouched; turning the setting back on resumes timing from the next lap/gate without deleting or rewriting prior data.
- `DeltaApi` gained `setEnabled`/`enabled`, and the shared settings listeners apply the master switch together with target/save/roam settings.
