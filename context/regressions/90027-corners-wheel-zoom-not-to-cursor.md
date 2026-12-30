# REG-90027 — Corners close-up wheel zoom moved the view around the centre

- **Status:** fixed
- **Area:** analyzer / Corners, close-up stage
- **Source:** `src/analyzer/stage/corner.ts`, `src/analyzer/replay/zoom.ts`
- **Guard:** `src/meta/tests/analyzer-replay.test.ts` ("corner close-up zoom keeps the point under the cursor fixed")

## What regressed

Scrolling over the Corners close-up scaled the canvas around its centre; the point under the cursor moved away while zooming. Replay's track camera already kept the cursor point fixed.

## Fix

The wheel handler passes the pointer position relative to the canvas into the shared zoom helper. `panForCanvasZoom` shifts the close-up pan by the zoom factor so the point under the cursor stays fixed; `+`, `−` and `Fit` keep their existing behaviour.
