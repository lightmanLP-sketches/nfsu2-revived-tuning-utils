# REG-0084 — Free pieces showed a double frame and clipped the canvas by a border

- **Area:** live telemetry / free layout frame, backing
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts` (free CSS frame assertions)

## Symptom

Free pieces combined a duplicated CSS border/panel frame with the canvas backing plate, producing double frames/backgrounds. The 1px CSS border also took part of the box width, shifting the canvas 1px and clipping its right/bottom edge. A later attempt copied the full panel theme frames (map double ring, retro glow, digi brackets, Claude shadow) and changed the default radius; that was new styling, not the original live frame.

## Fix

The canvas backing plate is not drawn in free layout; the single CSS theme frame draws both the frame and the backing darkening, so no second rounded rectangle appears and no CSS border clips the canvas. The stacked overlay frame remains the canonical reference. See REG-0087 for the final theme frame and borderless rules.
