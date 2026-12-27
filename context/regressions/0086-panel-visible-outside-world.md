# REG-0086 — Recorder panel stayed visible in the game menu

- **Area:** live telemetry, Blackbox recorder / gameplay visibility
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts` (gameplay visibility assertions)

## Symptom

The shared gameplay visibility helper only inspected `state`, so a car message with `car:false` or stale state still showed the Blackbox panel in menus/garages. It also hid the HUD during race countdowns because `state.driving` is false there even though the HUD is up, unlike the game's own `car && world && !menu` rule.

## Fix

`shouldShowGameplayOverlay` now treats `car:false` as hidden, gates on `state.world` and ignores `state.driving` so countdowns keep the HUD; menus, pause, photo, drone, skate and hidden HUD still hide. Both the recorder panel and live overlay consume the same rule.
