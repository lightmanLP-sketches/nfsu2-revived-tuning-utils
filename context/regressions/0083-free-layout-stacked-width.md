# REG-0083 — Free layout pieces inherited the stacked window width

- **Area:** live telemetry / free layout sizing
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts` (`free layout removes turned-off pieces...`)

## Symptom

With the stacked overlay resized or set to Two columns, switching to Free made every floating piece use the stacked `state.w` (for example 655px) as its base width, so small parts blew up and covered the screen.

## Fix

Free pieces use their own base width (`BASE_W` times per-part `wscale`) for drawing, trimming and position seeding instead of the stacked window width. Stacked resizing no longer leaks into free layout.
