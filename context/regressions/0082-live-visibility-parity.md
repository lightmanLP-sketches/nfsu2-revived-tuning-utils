# REG-0082 — Live overlay visibility, resize and background parity

- **Area:** live telemetry / overlay, free layout, Blackbox panel
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts`, `src/meta/tests/recorder-panel.test.ts`

## Symptom

- The Blackbox recorder panel stayed visible outside driving gameplay, while the
  live overlay hid.
- Telemetry settings hid together with the hidden live overlay, even though the
  menu is meant to stay usable outside the game.
- The default (UG) stacked background used `rgba(8, 10, 14, ...)` while free
  pieces used `rgba(4, 16, 15, ...)`; borderless also hid the resize grip.

## Fix

- `src/common/gameplay-visibility.ts` is shared by the live overlay and the
  Blackbox panel; `#nfsu2-blackbox.bx-idle` hides the panel in menus/photo modes.
- `.bxl-idle:not(.bxl-menu-open)` hides the live content only; when the menu is
  open the box collapses to zero size and keeps `.bxl-menu` visible.
- UG stacked and free backgrounds share the same colour/alpha; resize grips stay
  visible in borderless mode on both stacked and free layouts.
- The complementary blue zone keeps its normal zone look, is dimmed like the
  yellow and red zones, and has no effect at 0 RPM; the active arc runs from 0 to
  the current RPM and turns blue inside the blue zone, then green, amber in yellow
  and red at the red zone like the other zones.
