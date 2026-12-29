# HIST-0056 — Nothing is stored while the car is driven

- **Date:** 2026-12-29
- **Area:** storage, delta times, live telemetry, game input
- **Regressions:** [REG-90021](../regressions/90021-free-layout-waited-for-the-graphics-card.md), [REG-90022](../regressions/90022-userscript-storage-rewritten-while-driving.md)
- **Issue:** [ISSUE-0030](../issues/0030-controls-hang-while-driving.md)

## Context

Three fixes had made saving "asynchronous" (REG-0089, REG-0091, REG-0092, HIST-0048) and the controls still hung. Slices, idle time and promises
only arrange what the page does itself. Two things hold up the keys from outside of it: waiting for the graphics card, and work in
the browser's own process. Neither has a cheap moment while the game runs, so neither may happen while driving.

## Decision

- `DrivingGate` knows from the car feed whether the car is driven: it moves, or stands on the grid. It is not when it stood for 5 s, in a menu,
  a pause or a replay, or when the page is in the background.
- `SettingsStorage` keeps records (and settings the tools change by themselves, `setItemAtRest`) until then. One write per name is left of many.
  Reading gives what waits, so nothing else has to know: a cooled lap can be read back before it was stored,
  and whoever waits for a write to end does not wait for the car.
- A setting changed by hand is stored at once: whoever clicks in a menu is not steering, and the analyzer may read it a second later.
- Leaving the page (`pagehide`, or the tab going to the background) stores everything at once. No write waits for another there.
- The same for all builds, though only the userscript needs it: one path to test, and the promise is easy to check.
- Pixels of a canvas on the screen are never read (`getImageData`, `drawImage` into another canvas, `toDataURL`).
- `returnKeyboardToGame` gives the focus back to what had it when a control of ours lets go of it.

## What it costs

If the browser crashes or the computer goes off, the times since the last stop are lost. Before it was the last two seconds.

## Left out

The userscript's store still grows with every lap (about 78 KB each, twice for a best) and with every file opened in the analyzer inside the game, and it is read
whole at the start of the game.
A store of its own would need the page's IndexedDB, which is not ours to use (zero-mark contract).
