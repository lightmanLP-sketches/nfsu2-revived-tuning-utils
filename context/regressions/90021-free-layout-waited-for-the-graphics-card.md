# REG-90021 — Measuring a floating part made the page wait for the graphics card

- **Status:** fixed
- **Area:** live telemetry / free layout, game input
- **Source:** `src/live/free-layout.ts`, `src/live/ink-bounds.ts`
- **Guard:** `src/meta/tests/controls-while-driving.test.ts`

## What regressed

`FreeLayout.trim()` finds the see-through margins of a part. It copied the part's canvas into a small one and read that
one's pixels. The part's canvas lives on the graphics card, so the copy cannot be made before the card has finished everything
it was given earlier, the game's frames included, and the page waits. The page is where the keys come in: the car went on with
the last ones pressed.

It ran for each part, 8 times in its first 5.6 s and every 10 s afterwards. A part is new when it appears: the delta part with a
free roam run, the race parts at a start and a finish. Hence "when delta saves", "on finishes" and "random corners".

It went unseen because a test browser draws canvases without a card, where the copy is free.

## Measured

One race lap or 28 s of free roam, key presses all the way, the latest key:

| | before | after | overlay closed |
|---|---|---|---|
| 5 parts, free roam | 132 ms | 5 ms | 8 ms |
| 11 parts, a race with its finish | 241 ms, 17 long tasks | 16 ms, none | |
| 11 parts, a card 7 times as busy | 564 ms | 7 ms | |
| 11 parts, processor slowed to a quarter | 258 ms | 23 ms | |

## Fix

The part is drawn a second time into a canvas the browser keeps in main memory (`willReadFrequently` from the start) and
measured there. A canvas on the screen is never read.
