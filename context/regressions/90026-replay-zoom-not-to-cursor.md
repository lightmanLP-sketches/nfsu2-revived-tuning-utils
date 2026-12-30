# REG-90026 — Replay wheel zoom moved the view to the centre instead of the cursor

- **Status:** fixed
- **Area:** analyzer / replay, track camera
- **Source:** `src/analyzer/app/replay.ts`, `src/analyzer/replay/zoom.ts`
- **Guard:** `src/meta/tests/analyzer-replay.test.ts` ("replay track zoom keeps the point under the cursor fixed")

## What regressed

Scrolling over the Replay canvas changed the zoom multiplier around the canvas centre, so the point under the cursor moved away while zooming.

## Fix

The wheel handler passes the pointer position relative to the canvas into `camZoom`. In the track camera `panForZoom` shifts the pan by the zoom factor so the world point under the cursor stays fixed; the `+` and `−` buttons still zoom around the centre.
