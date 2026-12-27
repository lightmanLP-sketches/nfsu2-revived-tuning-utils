# Live overlay resize distorted the aspect ratio

- **Area:** live telemetry / stacked overlay resize
- **Status:** fixed
- **Guard:** `src/meta/tests/recorder-panel.test.ts` (resize places the new width before redraw) and `src/meta/tests/live-overlay.test.ts`

## What happened

Dragging the live overlay's resize corner updated `state.w` and redrew the canvas before `place()` applied the new width. The canvas was then stretched to the new CSS width while keeping the previous height, so a square dial became a rectangle until the next redraw.

## Fix

The pointermove path now calls `place()` (and `placeMenu()`) before redrawing; the resize handler only marks the overlay dirty. Canvas height is recalculated from the final width, preserving the aspect ratio.
