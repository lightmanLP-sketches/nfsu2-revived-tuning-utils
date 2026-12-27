# REG-0079 — Free layout parts missed the stacked resize corner and See-through alpha

- **Area:** live telemetry / free layout, widget parity
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts` and `src/meta/tests/recorder-panel.test.ts`

## Symptom

In the free ("individual parts") layout, parts had no bottom-right resize corner even though the stacked overlay did, and the theme background rules used fixed alpha values instead of `--bxl-alpha`, so the See-through slider changed the stacked window but not the floating parts.

## Fix

Each free piece now creates the same `.bxl-grip` corner as the stacked overlay (hidden when locked, hover-only in borderless), dragging it updates the part's `wscale`, and the theme background rules use `var(--bxl-alpha)` like the stacked window. The widget target has no window frame and its host owns the size, so borderless and resize remain inapplicable there; its backing plate stays controlled by `plate`.
